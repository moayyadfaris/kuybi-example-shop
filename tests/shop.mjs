// What the tests need to use the running shop the way people and services do
import { execFile, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { promisify } from 'node:util'

const { SHOP_PORT = '4000', MAIL_PORT = '8025', JAEGER_PORT = '16686' } = process.env
const { ADMIN_PASSWORD, TEST_PASSWORD } = process.env
if (!ADMIN_PASSWORD || !TEST_PASSWORD) {
  throw new Error('Run ./setup, and then: node --env-file=.env --test --test-concurrency=1 "tests/*.test.mjs"')
}

/** `docker compose ...`, and what it printed */
export const compose = async (...args) =>
  (await promisify(execFile)('docker', ['compose', ...args])).stdout

/** Asks until `check` returns something, or fails */
export async function eventually(what, check, seconds = 30) {
  const end = Date.now() + seconds * 1000
  for (;;) {
    const found = await check()
    if (found) return found
    if (Date.now() > end) throw new Error(`Still waiting after ${seconds} seconds: ${what}`)
    await sleep(250)
  }
}

/** A request to the one public address */
export async function request(method, path, { token, body, headers } = {}) {
  const response = await fetch(`http://localhost:${SHOP_PORT}/api/v1${path}`, {
    method,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
      ...headers
    },
    body: body && JSON.stringify(body)
  })
  const text = await response.text()
  const json = response.headers.get('content-type')?.includes('json') ? JSON.parse(text) : undefined
  return { status: response.status, data: json?.data, text, headers: response.headers }
}

/** The same, for a request that must work */
export async function ask(method, path, options) {
  const { status, data, text } = await request(method, path, options)
  if (status >= 300) throw new Error(`${method} ${path}: ${status} ${text}`)
  return data
}

async function login(email, password) {
  for (;;) {
    const answer = await request('POST', '/auth/login', { body: { email, password } })
    if (answer.status !== 429) return answer.data?.accessToken
    // Five a minute are allowed, which two runs in a row can reach
    await sleep(1000 * Number(answer.headers.get('retry-after') ?? 5))
  }
}

async function mailbox(path) {
  return (await fetch(`http://localhost:${MAIL_PORT}/api/v1/${path}`)).json()
}

/** Signs up, and opens the link in the email. Only the first run on a new shop does this. */
async function signUp(firstName, email) {
  const body = { email, password: TEST_PASSWORD, firstName, lastName: 'Example' }
  const { status, text } = await request('POST', '/auth/register', { body })
  // 409: a run that was stopped before it opened the link
  if (status !== 201 && status !== 409) throw new Error(`Sign up: ${status} ${text}`)
  const verification = await eventually(`the email to ${email}`, async () => {
    const { messages } = await mailbox(`search?query=${encodeURIComponent(`to:"${email}"`)}`)
    for (const { ID } of messages) {
      const found = /verify-email\?token=([\w-]+)/.exec((await mailbox(`message/${ID}`)).Text)
      if (found) return found[1]
    }
  })
  await ask('POST', '/auth/verify-email', { body: { token: verification } })
}

export async function person(firstName) {
  const email = `${firstName.toLowerCase()}@example.com`
  const token = await login(email, TEST_PASSWORD)
  if (token) return token
  await signUp(firstName, email)
  return login(email, TEST_PASSWORD)
}

export const admin = () => login('admin@kuybi.dev', ADMIN_PASSWORD)

/** Every test has a product of its own, so that it knows the stock */
export const newProduct = (token, stock) =>
  ask('POST', '/products', {
    token,
    body: { name: `Test ${randomUUID()}`, priceCents: 250, stock }
  })

export const stockOf = async (token, { id }) => (await ask('GET', `/products/${id}`, { token })).stock

export const placeOrder = (token, product, quantity, key = randomUUID(), headers) =>
  request('POST', '/orders', {
    token,
    body: { productId: product.id, quantity },
    headers: { 'Idempotency-Key': key, ...headers }
  })

/** The order, once Orders knows what Products said */
export const settled = (token, { id }, seconds) =>
  eventually(`order ${id} is settled`, async () => {
    const order = await ask('GET', `/orders/${id}`, { token })
    return order.status !== 'pending' && order
  }, seconds)

/**
 * Requests from inside the network, where the proxy is not in between. They run in the worker of
 * Orders, the only place with its secret. `asOrders` uses a token that Kuybi gives for it.
 */
export async function inside(requests) {
  const script = `
    const { KUYBI_URL, KUYBI_SERVICE_NAME: name, KUYBI_SERVICE_SECRET: secret } = process.env
    const answer = await fetch(KUYBI_URL + '/oauth/token', {
      method: 'POST',
      headers: { Authorization: 'Basic ' + btoa(name + ':' + secret) },
      body: new URLSearchParams({ grant_type: 'client_credentials', audience: 'products' })
    })
    const { access_token } = await answer.json()
    const statuses = []
    for (const { method, url, body, token, asOrders } of JSON.parse(process.argv[1])) {
      const { status } = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + (asOrders ? access_token : token)
        },
        body: body && JSON.stringify(body)
      })
      statuses.push(status)
    }
    console.log(JSON.stringify(statuses))`
  const node = ['node', '--input-type=module', '-e', script, JSON.stringify(requests)]
  return JSON.parse(await compose('exec', '-T', 'orders-worker', ...node))
}

/**
 * Holds the row of an order in the database, so that nobody can change it until the returned
 * function is called
 */
export async function lockOrder({ id }) {
  const psql = spawn('docker', [
    ...['compose', 'exec', '-T', 'postgres'],
    ...['psql', '-U', 'postgres', '-d', 'orders', '-v', 'ON_ERROR_STOP=1']
  ])
  let printed = ''
  psql.stdout.on('data', chunk => (printed += chunk))
  psql.stdin.write(`BEGIN; SELECT id FROM orders WHERE id = '${id}' FOR UPDATE;\n`)
  await eventually('the lock', () => printed.includes(id))
  return () =>
    new Promise(resolve => {
      psql.on('close', resolve)
      psql.stdin.end('ROLLBACK;\n')
    })
}

/** Ends the database sessions that wait for a lock, together with what they wanted to save */
export const endWaitingSessions = () =>
  compose(
    ...['exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-c'],
    `SELECT pg_terminate_backend(pid) FROM pg_stat_activity
     WHERE datname = 'orders' AND wait_event_type = 'Lock'`
  )

/** The names of the services that took part in a trace, once it has all of `expected` */
export const servicesInTrace = (traceId, expected) =>
  eventually(`the trace ${traceId} has ${expected}`, async () => {
    const response = await fetch(`http://localhost:${JAEGER_PORT}/api/traces/${traceId}`)
    if (!response.ok) return undefined
    const [trace] = (await response.json()).data
    const names = new Set(Object.values(trace.processes).map(({ serviceName }) => serviceName))
    return expected.every(name => names.has(name)) && [...names].sort()
  })
