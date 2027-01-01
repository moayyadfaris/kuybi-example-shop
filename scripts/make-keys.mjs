// The key that signs the tokens of people and services. Only Kuybi can read it; the others
// fetch its public half.
import { generateKeyPairSync } from 'node:crypto'
import { chownSync, existsSync, renameSync, writeFileSync } from 'node:fs'

const file = '/keys/jwt-keys.json'
const NODE_USER = 1000

if (!existsSync(file)) {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const key = { kid: 'example-1', ...privateKey.export({ format: 'jwk' }) }
  writeFileSync(`${file}.new`, JSON.stringify({ keys: [key] }), { mode: 0o600 })
  chownSync(`${file}.new`, NODE_USER, NODE_USER)
  renameSync(`${file}.new`, file)
}
