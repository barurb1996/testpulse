import test from 'node:test'
import assert from 'node:assert/strict'
import { indexTargets, normalisePath } from '../src/path-match.js'

const targets = [
  { verb: 'GET', path: '/orders/:id' }, { verb: 'DELETE', path: '/users/{userId}' }, { verb: 'GET', path: '/users' },
  { verb: 'GET', path: '/admin/users' }, { verb: 'GET', path: '/api/health' }
]
const hit = (verb: string, path: string, base: string[] = []) => indexTargets(targets, base).match({ verb, path }).map(t => t.path)

test('parameter spellings are equivalent', () => {
  for (const p of ['/orders/42', '/orders/:var', '/orders/#(orderId)', '/orders/{id}', 'https://x.example/orders/3f2b8c1a-9d4e-4f6a-8b2c-1a2b3c4d5e6f?x=1'])
    assert.deepEqual(hit('get', p), ['/orders/:id'], p)
  assert.deepEqual(hit('DELETE', '/users/:uuid'), ['/users/{userId}'])
  assert.equal(normalisePath('//a//b/'), '/a/b')
})

test('base prefixes are accepted, other prefixes are different endpoints', () => {
  for (const p of ['/:var/orders/:var', '/api/v2/orders/1', '/rest/orders/1']) assert.deepEqual(hit('GET', p), ['/orders/:id'], p)
  assert.deepEqual(hit('GET', '/shop/orders/1'), [])
  assert.deepEqual(hit('GET', '/shop/orders/1', ['/shop']), ['/orders/:id'])
  assert.deepEqual(hit('GET', '/billing/users'), [])
})

test('a pathological path is matched in bounded time', () => {
  const started = Date.now()
  assert.deepEqual(hit('GET', '/v1'.repeat(200_000)), [])
  assert.ok(Date.now() - started < 2000, `took ${Date.now() - started} ms`)
})

test('the most specific path wins and the verb must match', () => {
  assert.deepEqual(hit('GET', '/api/admin/users'), ['/admin/users'])
  assert.deepEqual(hit('GET', '/api/health'), ['/api/health'])
  assert.deepEqual(hit('POST', '/users'), [])
  assert.equal(indexTargets(targets, []).covered([{ verb: 'GET', path: '/users' }, { verb: 'GET', path: '/users' }]).size, 1)
})
