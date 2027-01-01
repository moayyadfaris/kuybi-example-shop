import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { before, test } from 'node:test'

import {
  admin,
  ask,
  inside,
  newProduct,
  person,
  placeOrder,
  request,
  settled,
  stockOf
} from './shop.mjs'

let boss, ann, bob

before(async () => {
  boss = await admin()
  ann = await person('Ann')
  bob = await person('Bob')
})

test('a person signs in once, orders, and gets the stock', async () => {
  const product = await newProduct(boss, 10)

  const placed = await placeOrder(ann, product, 2)
  assert.equal(placed.status, 201)
  assert.equal(placed.data.status, 'pending')

  const order = await settled(ann, placed.data)
  assert.equal(order.status, 'confirmed')
  assert.equal(order.unitPriceCents, 250)
  assert.equal(await stockOf(ann, product), 8)
})

test('a person may not do the work of an admin or of a service', async () => {
  const product = await newProduct(boss, 10)
  const mine = (await placeOrder(ann, product, 1)).data

  const create = { token: ann, body: { name: 'Mine', priceCents: 1, stock: 1 } }
  assert.equal((await request('POST', '/products', create)).status, 403)
  assert.equal((await request('GET', '/products')).status, 401)

  // Someone else's order looks like one that does not exist
  assert.equal((await request('GET', `/orders/${mine.id}`, { token: bob })).status, 404)
  assert.ok((await ask('GET', `/orders/${mine.id}`, { token: boss })).id)

  // Reserving is not public, and the token of a person, even an admin, does not open it inside
  const body = { productId: product.id, quantity: 1 }
  const path = `/reservations/${randomUUID()}`
  assert.equal((await request('PUT', path, { token: boss, body })).status, 404)
  const url = `http://products:4061/api/v1${path}`
  const asPeople = [ann, boss].map(token => ({ method: 'PUT', url, body, token }))
  assert.deepEqual(await inside(asPeople), [401, 401])
})

test('the token of Orders opens the reservations of Products and nothing else', async () => {
  const product = await newProduct(boss, 10)
  const products = 'http://products:4061/api/v1'
  const statuses = await inside(
    [
      {
        method: 'PUT',
        url: `${products}/reservations/${randomUUID()}`,
        body: { productId: product.id, quantity: 1 }
      },
      { method: 'GET', url: `${products}/products` },
      { method: 'POST', url: `${products}/products/${product.id}/stock`, body: { quantity: 5 } },
      { method: 'GET', url: 'http://orders:4062/api/v1/orders' },
      { method: 'GET', url: 'http://kuybi:4040/api/v1/users' }
    ].map(each => ({ ...each, asOrders: true }))
  )
  assert.deepEqual(statuses, [200, 401, 401, 401, 401])
  assert.equal(await stockOf(boss, product), 9)
})

test('the same request again is the same order', async () => {
  const product = await newProduct(boss, 10)
  const key = randomUUID()

  const first = await placeOrder(ann, product, 3, key)
  const again = await placeOrder(ann, product, 3, key)
  assert.equal(again.status, 201)
  assert.equal(again.data.id, first.data.id)

  await settled(ann, first.data)
  assert.equal(await stockOf(ann, product), 7)
})

test('the same request ten times at once is one order', async () => {
  const product = await newProduct(boss, 10)
  const key = randomUUID()

  const answers = await Promise.all(Array.from({ length: 10 }, () => placeOrder(ann, product, 3, key)))
  // 409: the first one was still being worked on, so the client has to ask again
  assert.deepEqual(answers.map(({ status }) => status).filter(s => s !== 201 && s !== 409), [])
  const ids = new Set(answers.filter(({ status }) => status === 201).map(({ data }) => data.id))
  assert.equal(ids.size, 1)

  const [id] = ids
  await settled(ann, { id })
  const ordersOfProduct = (await ask('GET', '/orders?limit=100', { token: ann })).filter(
    ({ productId }) => productId === product.id
  )
  assert.equal(ordersOfProduct.length, 1)
  assert.equal(await stockOf(ann, product), 7)
})

test('with more orders at once than stock, exactly the stock is sold', async () => {
  const product = await newProduct(boss, 5)

  const people = Array.from({ length: 12 }, (_, i) => (i % 2 ? ann : bob))
  const orders = await Promise.all(
    people.map(async token => {
      const { status, data } = await placeOrder(token, product, 1)
      assert.equal(status, 201)
      return settled(token, data)
    })
  )

  const count = status => orders.filter(order => order.status === status).length
  assert.equal(count('confirmed'), 5)
  assert.equal(count('rejected'), 7)
  assert.equal(await stockOf(boss, product), 0)
})
