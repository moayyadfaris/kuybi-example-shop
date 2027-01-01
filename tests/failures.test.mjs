// Each test breaks a part of the running shop for real, and brings it back
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { afterEach, before, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

import {
  admin,
  ask,
  compose,
  endWaitingSessions,
  eventually,
  lockOrder,
  newProduct,
  person,
  placeOrder,
  request,
  servicesInTrace,
  settled,
  stockOf
} from './shop.mjs'

/** The pause before the next try doubles each time, so what comes back is not noticed at once */
const PATIENCE = 120

let boss, ann

before(async () => {
  boss = await admin()
  ann = await person('Ann')
})

// Also after a test that failed halfway
afterEach(() => compose('up', '-d', '--wait'))

const place = async (product, quantity) => {
  const { status, data, text } = await placeOrder(ann, product, quantity)
  assert.equal(status, 201, text)
  return data
}

/** The proxy needs a moment to notice that a service stopped or came back */
const answers = (status, path) =>
  eventually(`${path} answers ${status}`, async () => {
    // Until it has noticed, it may close the connection without an answer
    const response = await request('GET', path, { token: ann }).catch(() => undefined)
    return response?.status === status
  })

test('Products is stopped: orders are accepted, and confirmed once it is back', async () => {
  const product = await newProduct(boss, 10)
  await compose('stop', 'products')
  await answers(503, '/products')

  const orders = [await place(product, 1), await place(product, 2)]
  await sleep(3000)
  for (const { id } of orders) {
    assert.equal((await ask('GET', `/orders/${id}`, { token: ann })).status, 'pending')
  }

  await compose('up', '-d', '--wait', 'products')
  for (const order of orders) {
    assert.equal((await settled(ann, order, PATIENCE)).status, 'confirmed')
  }
  await answers(200, '/products')
  assert.equal(await stockOf(ann, product), 7)
})

test('the worker is killed after Products reserved and before Orders saved it: one reservation', async () => {
  const product = await newProduct(boss, 10)
  await compose('stop', 'orders-worker')
  const order = await place(product, 4)

  // While the order is locked, the worker can reserve but cannot save the answer
  const unlock = await lockOrder(order)
  try {
    await compose('start', 'orders-worker')
    await eventually('Products reserved', async () => (await stockOf(ann, product)) === 6, PATIENCE)
    await compose('kill', 'orders-worker')
    // PostgreSQL does not notice at once, and would still save what the worker had sent
    await endWaitingSessions()
  } finally {
    await unlock()
  }
  assert.equal((await ask('GET', `/orders/${order.id}`, { token: ann })).status, 'pending')

  // Takes about a minute: only then does the queue take the job back from a worker that is silent
  await compose('start', 'orders-worker')
  const { status, unitPriceCents } = await settled(ann, order, PATIENCE)
  assert.deepEqual({ status, unitPriceCents }, { status: 'confirmed', unitPriceCents: 250 })
  assert.equal(await stockOf(ann, product), 6)
})

test('Kuybi is stopped: people who signed in still order, and orders are still confirmed', async () => {
  const product = await newProduct(boss, 10)
  // The services have the public keys by now, and the worker has a token for Products
  await settled(ann, await place(product, 1), PATIENCE)

  await compose('stop', 'kuybi', 'kuybi-worker')
  // Nobody can sign in, and nothing else of Kuybi works
  await answers(503, '/users/me')

  assert.equal((await settled(ann, await place(product, 2))).status, 'confirmed')
  assert.equal(await stockOf(ann, product), 7)
})

test('Products is replaced while orders arrive: none is lost', async () => {
  const product = await newProduct(boss, 1000)

  let replaced = false
  const replacing = compose('up', '-d', '--wait', '--no-deps', '--force-recreate', 'products').finally(
    () => (replaced = true)
  )
  const orders = []
  while (!replaced) {
    orders.push(await place(product, 1))
    await sleep(200)
  }
  await replacing
  assert.ok(orders.length > 10, `only ${orders.length} orders arrived meanwhile`)

  for (const order of orders) {
    assert.equal((await settled(ann, order, PATIENCE)).status, 'confirmed')
  }
  await answers(200, '/products')
  assert.equal(await stockOf(ann, product), 1000 - orders.length)
})

test('one trace shows an order from the request to the stock', async () => {
  const product = await newProduct(boss, 10)
  const traceId = randomBytes(16).toString('hex')
  const traceparent = `00-${traceId}-${randomBytes(8).toString('hex')}-01`

  const { data } = await placeOrder(ann, product, 1, undefined, { traceparent })
  await settled(ann, data, PATIENCE)

  const parts = ['orders', 'orders-worker', 'products']
  assert.deepEqual(await servicesInTrace(traceId, parts), parts)
})
