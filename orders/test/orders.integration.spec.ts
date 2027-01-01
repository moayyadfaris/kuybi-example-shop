/** Orders over real HTTP, PostgreSQL and Redis */
import { randomUUID } from 'node:crypto'

import { Person, ProductsAnswer, ProductsRequest, ServiceApp, startService } from './service-app'

const ORDERS = '/api/v1/orders'

describe('Orders', () => {
  let service: ServiceApp
  let ann: Person
  let bob: Person
  /** What the stand-in for Products answers, and what it was asked */
  let products: ProductsAnswer
  let asked: ProductsRequest[] = []
  const reserved = { status: 200, body: { data: { status: 'reserved', unitPriceCents: 250 } } }
  const rejected = { status: 200, body: { data: { status: 'rejected', unitPriceCents: null } } }

  const place = (person: Person, body: object = { productId: randomUUID(), quantity: 2 }) =>
    service.http().post(ORDERS).set(person.auth).send(body)
  const read = (person: Person, path = '') =>
    service
      .http()
      .get(ORDERS + path)
      .set(person.auth)

  beforeAll(async () => {
    service = await startService(request => {
      asked.push(request)
      return products(request)
    })
    ann = service.person('user')
    bob = service.person('user')
  }, 60_000)

  beforeEach(() => {
    asked = []
    products = () => reserved
  })

  afterAll(() => service?.close())

  it('has migrations that match its entities', async () => {
    const pending = await service.dataSource.driver.createSchemaBuilder().log()
    expect(pending.upQueries.map(({ query }) => query)).toEqual([])
  })

  it('takes an order from someone who signed in to Kuybi, and nobody else', async () => {
    const productId = randomUUID()
    const { body } = await place(ann, { productId, quantity: 2, userId: bob.id }).expect(201)
    expect(body.data).toMatchObject({
      userId: ann.id,
      productId,
      quantity: 2,
      status: 'pending',
      unitPriceCents: null
    })
    await service.http().post(ORDERS).send({ productId, quantity: 2 }).expect(401)
    await place(service.person('a-role-not-listed')).expect(403)
    // A service has no orders of its own, whoever it is
    await service.http().get(ORDERS).set(service.service('products')).expect(401)
  })

  it("hides someone else's order, except from an admin", async () => {
    const { id } = (await place(ann).expect(201)).body.data
    await read(ann, `/${id}`).expect(200)
    await read(bob, `/${id}`).expect(404)
    expect((await read(bob).expect(200)).body.data).toEqual([])

    const admin = service.person('admin')
    await read(admin, `/${id}`).expect(200)
    const all: { id: string }[] = (await read(admin).expect(200)).body.data
    expect(all.map(order => order.id)).toContain(id)
  })

  it('places one order when the request is repeated with the same key', async () => {
    const cat = service.person('user')
    const body = { productId: randomUUID(), quantity: 1 }
    const send = (key: string) => place(cat, body).set('Idempotency-Key', key)
    const key = randomUUID()
    const first = await send(key).expect(201)
    const second = await send(key).expect(201)
    expect(second.body.data.id).toBe(first.body.data.id)

    // At the same moment: one is saved, the others get its answer or are told to wait
    const other = randomUUID()
    const answers = await Promise.all(Array.from({ length: 5 }, () => send(other)))
    expect(
      answers.map(({ status }) => status).filter(status => ![201, 409].includes(status))
    ).toEqual([])
    expect((await read(cat).expect(200)).body.data).toHaveLength(2)
  })

  const settled = async (person: Person, id: string) => {
    for (let i = 0; i < 80; i++) {
      const { data } = (await read(person, `/${id}`).expect(200)).body
      if (data.status !== 'pending') return data
      await new Promise(resolve => setTimeout(resolve, 250))
    }
    throw new Error('the order is still pending')
  }

  it('asks Products as the service orders, and confirms the order with its price', async () => {
    const { id, productId } = (await place(ann).expect(201)).body.data
    expect(await settled(ann, id)).toMatchObject({ status: 'confirmed', unitPriceCents: 250 })
    const mine = asked.filter(({ url }) => url === `/api/v1/reservations/${id}`)
    expect(mine).toHaveLength(1)
    expect(mine[0]).toMatchObject({ method: 'PUT', body: { productId, quantity: 2 } })
    const claims = mine[0].authorization?.split('.')[1] ?? ''
    expect(JSON.parse(Buffer.from(claims, 'base64url').toString())).toMatchObject({
      sub: 'service:orders',
      aud: 'kuybi:products'
    })
  })

  it('rejects the order when there is not enough stock', async () => {
    products = () => rejected
    const { id } = (await place(ann).expect(201)).body.data
    expect(await settled(ann, id)).toMatchObject({ status: 'rejected', unitPriceCents: null })
  })

  it('tries again until Products gives a clear answer', async () => {
    const answers = [undefined, { status: 503, body: {} }, { status: 200, body: {} }]
    products = () => (answers.length ? answers.shift() : reserved)
    const { id } = (await place(ann).expect(201)).body.data
    expect(await settled(ann, id)).toMatchObject({ status: 'confirmed' })
    // Always about the same order, which is what makes it safe
    const urls = asked.map(({ url }) => url)
    expect(urls.filter(url => url === `/api/v1/reservations/${id}`)).toHaveLength(4)
  }, 40_000)

  it('refuses input it cannot store', async () => {
    const productId = randomUUID()
    for (const quantity of [0, -1, 1.5, 1001, null]) {
      await place(ann, { productId, quantity }).expect(400)
    }
    await place(ann, { productId: 'tea', quantity: 1 }).expect(400)
  })
})
