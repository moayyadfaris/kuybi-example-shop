/**
 * The service for integration tests: its API and worker on a database of their own, and a
 * stand-in for Kuybi that publishes a key and answers session checks.
 */
import { INestApplication, INestApplicationContext } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { Test } from '@nestjs/testing'
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer, Server } from 'node:http'
import { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from 'pg'
import request from 'supertest'
import { DataSource } from 'typeorm'

import { configureApp } from '@core/app/app.setup'
import { KuybiKeys } from '@core/service-auth'

export interface Person {
  id: string
  /** Authorization header for requests as this person */
  auth: { Authorization: string }
  /** Ends the session in Kuybi; the token itself stays valid until it expires */
  signOut: () => void
}

export interface ProductsRequest {
  method?: string
  url?: string
  authorization?: string
  body: unknown
}
export type ProductsAnswer = (
  request: ProductsRequest
) => { status: number; body: object } | undefined

export interface ServiceApp {
  http: () => ReturnType<typeof request>
  /** Someone who signed in to Kuybi and has these roles there */
  person: (...roles: string[]) => Person
  /** Authorization header of a service, with Kuybi's token for calling `audience` */
  service: (name: string, audience?: string) => { Authorization: string }
  dataSource: DataSource
  close: () => Promise<void>
}

const env = process.env
const database = `${env.TEST_DB_NAME || 'orders_test'}_service`
const connection = {
  host: env.TEST_DB_HOST || 'localhost',
  port: Number(env.TEST_DB_PORT || 5432),
  user: env.TEST_DB_USERNAME || 'postgres',
  password: env.TEST_DB_PASSWORD || 'postgres'
}

async function onServer(...statements: string[]): Promise<void> {
  const client = new Client({ ...connection, database: 'postgres' })
  await client.connect()
  try {
    for (const statement of statements) await client.query(statement)
  } finally {
    await client.end()
  }
}

async function startKuybi() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test' }
  const ended = new Set<string>()
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

  const server: Server = createServer((req, res) => {
    if (req.url === '/.well-known/jwks.json') return res.end(JSON.stringify({ keys: [jwk] }))
    if (req.url === '/oauth/token') {
      const token = service('orders', 'products').Authorization.slice('Bearer '.length)
      return res
        .setHeader('Content-Type', 'application/json')
        .end(JSON.stringify({ access_token: token, token_type: 'Bearer', expires_in: 600 }))
    }
    res.statusCode = ended.has(req.headers.authorization ?? '') ? 401 : 204
    return res.end()
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))

  const bearer = (claims: object) => {
    const exp = Math.floor(Date.now() / 1000) + 600
    const content = `${encode({ alg: 'ES256', kid: 'test' })}.${encode({ iss: 'kuybi', exp, ...claims })}`
    const signature = sign('sha256', Buffer.from(content), {
      key: privateKey,
      dsaEncoding: 'ieee-p1363'
    })
    return { Authorization: `Bearer ${content}.${signature.toString('base64url')}` }
  }

  const person = (...roles: string[]): Person => {
    const id = randomUUID()
    const email = `${id}@example.com`
    const auth = bearer({ sub: id, email, roles, sid: randomUUID(), aud: 'kuybi' })
    return { id, auth, signOut: () => void ended.add(auth.Authorization) }
  }
  const service = (name: string, audience = 'orders') =>
    bearer({ sub: `service:${name}`, aud: `kuybi:${audience}` })
  const { port } = server.address() as AddressInfo
  return { person, service, server, url: `http://127.0.0.1:${port}` }
}

/** `answer` decides what the stand-in for Products says; undefined closes the connection */
async function startProducts(answer: ProductsAnswer) {
  const server = createServer((req, res) => {
    let text = ''
    req.on('data', chunk => (text += chunk))
    req.on('end', () => {
      const reply = answer({
        method: req.method,
        url: req.url,
        authorization: req.headers.authorization,
        body: JSON.parse(text)
      })
      if (!reply) return res.destroy()
      res.writeHead(reply.status, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify(reply.body))
    })
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  return { server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` }
}

export async function startService(answer: ProductsAnswer): Promise<ServiceApp> {
  const logs = mkdtempSync(join(tmpdir(), 'service-test-'))
  const kuybi = await startKuybi()
  const products = await startProducts(answer)
  await onServer(
    `DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`,
    `CREATE DATABASE "${database}"`
  )
  Object.assign(env, {
    ENV_FILE: '/dev/null',
    NODE_ENV: 'test',
    CORS_ORIGIN: '*',
    LOG_DIR: logs,
    LOG_LEVEL: 'silent',
    // Tests send many requests from one address; how many depends on the machine's speed
    THROTTLE_LIMIT: '100000',
    KUYBI_URL: kuybi.url,
    KUYBI_SERVICE_NAME: 'orders',
    KUYBI_SERVICE_SECRET: `kuybi_svc_${'x'.repeat(43)}`,
    PRODUCTS_URL: products.url,
    DB_HOST: connection.host,
    DB_PORT: String(connection.port),
    DB_USERNAME: connection.user,
    DB_PASSWORD: connection.password,
    DB_NAME: database,
    REDIS_HOST: env.TEST_REDIS_HOST || 'localhost',
    REDIS_PORT: env.TEST_REDIS_PORT || '6379',
    REDIS_DB: env.TEST_REDIS_DB || '15',
    REDIS_QUEUE_DB: env.TEST_REDIS_QUEUE_DB || '14'
  })

  // After the settings above: these read them while loading
  const { ServiceDataSource } = await import('@service/database/data-source')
  const { AppModule } = await import('@service/app.module')
  const { WorkerModule } = await import('@service/worker.module')

  await ServiceDataSource.initialize()
  await ServiceDataSource.runMigrations({ transaction: 'each' })

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
  const app: INestApplication = moduleRef.createNestApplication({ logger: false })
  configureApp(app)
  await app.init()
  await app.get(KuybiKeys).refresh()
  const worker: INestApplicationContext = await NestFactory.createApplicationContext(WorkerModule, {
    logger: false
  })

  return {
    http: () => request(app.getHttpServer()),
    person: kuybi.person,
    service: kuybi.service,
    dataSource: ServiceDataSource,
    close: async () => {
      await worker.close()
      await app.close()
      await ServiceDataSource.destroy()
      for (const { server } of [kuybi, products]) {
        await new Promise(resolve => {
          server.close(resolve)
          server.closeAllConnections()
        })
      }
      await onServer(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`)
      rmSync(logs, { recursive: true, force: true })
    }
  }
}
