/** Products and reservations over real HTTP, PostgreSQL and Redis */
import { randomUUID } from 'node:crypto'

import { Person, ServiceApp, startService } from './service-app'

const PRODUCTS = '/api/v1/products'

describe('Products', () => {
  let service: ServiceApp
  let ann: Person
  let admin: Person

  const add = async (stock: number, priceCents = 250) =>
    (
      await service
        .http()
        .post(PRODUCTS)
        .set(admin.auth)
        .send({ name: `Tea ${randomUUID()}`, priceCents, stock })
        .expect(201)
    ).body.data
  const stockOf = async (id: string): Promise<number> =>
    (await service.http().get(`${PRODUCTS}/${id}`).set(ann.auth).expect(200)).body.data.stock
  const reserve = (
    productId: string,
    quantity: number,
    orderId: string = randomUUID(),
    auth = service.service('orders')
  ) => service.http().put(`/api/v1/reservations/${orderId}`).set(auth).send({ productId, quantity })

  beforeAll(async () => {
    service = await startService()
    ann = service.person('user')
    admin = service.person('admin')
  }, 60_000)

  afterAll(() => service?.close())

  it('has migrations that match its entities', async () => {
    const pending = await service.dataSource.driver.createSchemaBuilder().log()
    expect(pending.upQueries.map(({ query }) => query)).toEqual([])
  })

  it('lets everyone who signed in read, and only an admin change', async () => {
    const { id } = await add(3)
    const http = service.http
    await http().get(PRODUCTS).expect(401)
    const list = await http().get(PRODUCTS).set(ann.auth).expect(200)
    expect(list.body.data.map((product: { id: string }) => product.id)).toContain(id)

    const body = { name: 'Mine', priceCents: 1, stock: 1 }
    await http().post(PRODUCTS).set(ann.auth).send(body).expect(403)
    await http().patch(`${PRODUCTS}/${id}`).set(ann.auth).send({ priceCents: 1 }).expect(403)
    await http().post(`${PRODUCTS}/${id}/stock`).set(ann.auth).send({ quantity: 1 }).expect(403)

    const changed = await http()
      .patch(`${PRODUCTS}/${id}`)
      .set(admin.auth)
      .send({ priceCents: 300 })
      .expect(200)
    expect(changed.body.data).toMatchObject({ priceCents: 300, stock: 3 })
    await http().get(`${PRODUCTS}/${randomUUID()}`).set(ann.auth).expect(404)
  })

  it('adds stock once when the request is repeated with the same key', async () => {
    const { id } = await add(1)
    const key = randomUUID()
    for (let i = 0; i < 2; i++) {
      await service
        .http()
        .post(`${PRODUCTS}/${id}/stock`)
        .set(admin.auth)
        .set('Idempotency-Key', key)
        .send({ quantity: 5 })
        .expect(200)
    }
    expect(await stockOf(id)).toBe(6)
  })

  it('reserves stock for the service orders, and for nobody else', async () => {
    const { id } = await add(5)
    await reserve(id, 1, randomUUID(), ann.auth).expect(401)
    await reserve(id, 1, randomUUID(), admin.auth).expect(401)
    await reserve(id, 1, randomUUID(), service.service('billing')).expect(403)
    await reserve(id, 1, randomUUID(), service.service('orders', 'orders')).expect(401)
    await service.http().get(PRODUCTS).set(service.service('orders')).expect(401)
    expect(await stockOf(id)).toBe(5)

    const { body } = await reserve(id, 2).expect(200)
    expect(body.data).toMatchObject({ status: 'reserved', quantity: 2, unitPriceCents: 250 })
    expect(await stockOf(id)).toBe(3)
  })

  it('gives an order its first answer again, whatever changed meanwhile', async () => {
    const { id } = await add(2)
    const [served, refused] = [randomUUID(), randomUUID()]
    const first = (await reserve(id, 2, served).expect(200)).body.data
    expect((await reserve(id, 1, refused).expect(200)).body.data).toMatchObject({
      status: 'rejected',
      unitPriceCents: null
    })

    const http = service.http
    await http().patch(`${PRODUCTS}/${id}`).set(admin.auth).send({ priceCents: 999 }).expect(200)
    await http().post(`${PRODUCTS}/${id}/stock`).set(admin.auth).send({ quantity: 9 }).expect(200)
    expect((await reserve(id, 2, served).expect(200)).body.data).toEqual(first)
    expect((await reserve(id, 1, refused).expect(200)).body.data.status).toBe('rejected')
    expect(await stockOf(id)).toBe(9)
    // The same order cannot ask for something else
    await reserve(id, 3, served).expect(409)
  })

  it('takes the stock once when the same order asks many times at once', async () => {
    const { id } = await add(10)
    const orderId = randomUUID()
    const answers = await Promise.all(Array.from({ length: 10 }, () => reserve(id, 3, orderId)))
    expect(answers.map(({ status }) => status)).toEqual(Array(10).fill(200))
    expect(new Set(answers.map(({ body }) => body.data.status))).toEqual(new Set(['reserved']))
    expect(await stockOf(id)).toBe(7)
  })

  it('sells exactly what is there when many orders come at once', async () => {
    const { id } = await add(5)
    const answers = await Promise.all(Array.from({ length: 20 }, () => reserve(id, 1)))
    const statuses = answers.map(({ body }) => body.data.status)
    expect(statuses.filter(status => status === 'reserved')).toHaveLength(5)
    expect(statuses.filter(status => status === 'rejected')).toHaveLength(15)
    expect(await stockOf(id)).toBe(0)
  })

  it('rejects an order for a product that does not exist', async () => {
    const { body } = await reserve(randomUUID(), 1).expect(200)
    expect(body.data.status).toBe('rejected')
  })

  it('refuses input it cannot store', async () => {
    const { id } = await add(1)
    for (const quantity of [0, -1, 1.5, 'two', undefined]) {
      await reserve(id, quantity as number).expect(400)
    }
    await reserve(id, 1, 'not-a-uuid').expect(400)
    // The stock is not for setting: it only goes up by a delivery, and down by an order
    await service.http().patch(`${PRODUCTS}/${id}`).set(admin.auth).send({ stock: 99 }).expect(200)
    expect(await stockOf(id)).toBe(1)
  })
})
