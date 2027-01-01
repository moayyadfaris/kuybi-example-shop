// Adds three products, and the account with which Orders calls Products. Prints the secret of
// that account if it made one: Kuybi shows it only once.
const KUYBI = 'http://kuybi:4040/api/v1'
const PRODUCTS = 'http://products:4061/api/v1'

const catalogue = [
  { name: 'Coffee mug', priceCents: 1250, stock: 100 },
  { name: 'Notebook', priceCents: 800, stock: 50 },
  { name: 'Poster', priceCents: 2000, stock: 5 }
]

let token
async function call(url, body, headers = {}) {
  const response = await fetch(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...headers
    },
    body: body && JSON.stringify(body)
  })
  return { status: response.status, body: await response.json() }
}

function must({ status, body }, what) {
  if (status >= 300) throw new Error(`${what}: ${status} ${JSON.stringify(body)}`)
  return body.data
}

async function serviceSecret() {
  const account = { name: 'orders', description: 'Reserves stock in Products' }
  const created = await call(`${KUYBI}/service-accounts`, account)
  // It exists when an earlier setup stopped before the secret was saved
  if (created.status !== 409) return must(created, 'Service account').secret
  return must(await call(`${KUYBI}/service-accounts/orders/secrets`, {}), 'Second secret').secret
}

const login = { email: 'admin@kuybi.dev', password: process.env.ADMIN_PASSWORD }
token = must(await call(`${KUYBI}/auth/login`, login), 'Sign in as the admin').accessToken

const products = must(await call(`${PRODUCTS}/products`), 'Products')
for (const product of catalogue) {
  if (products.some(({ name }) => name === product.name)) continue
  must(await call(`${PRODUCTS}/products`, product), product.name)
}

if (!process.env.ORDERS_SERVICE_SECRET) console.log(await serviceSecret())
