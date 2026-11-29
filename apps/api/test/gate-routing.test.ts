// The gate must hold for every spelling of a path the router accepts. These run against the real app (all real
// routes, real router) over a real socket; no database is needed because a refused request never reaches a query.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import Fastify from 'fastify'
import { registerAuthGate } from '../src/gate.js'

process.env.DATABASE_URL = 'postgres://unused:unused@127.0.0.1:1/unused'
process.env.ADMIN_PASSWORD = 'correct horse battery staple'

type App = Awaited<ReturnType<typeof import('../src/app.js').buildApp>>
let app: App
let port = 0

/** Sends the request target byte for byte (`inject` would normalise it). */
function send(to: number, method: string, target: string, headers: Record<string, string> = {}): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: to, method, path: target, headers }, res => {
      res.resume()
      res.on('end', () => resolve(res.statusCode ?? 0))
    })
    req.on('error', reject)
    req.end()
  })
}

before(async () => {
  const { buildApp } = await import('../src/app.js')
  app = await buildApp({ logger: false })
  await app.listen({ port: 0, host: '127.0.0.1' })
  port = (app.server.address() as AddressInfo).port
})

after(async () => { await app.close() })

test('anonymous callers cannot reach a handler through percent-encoding or an absolute-form target', async () => {
  for (const [method, target] of [
    ['GET', '/%61pi/projects'],
    ['GET', '/a%70i/projects/demo/docs'],
    ['GET', '/api/%70rojects/demo/coverage'],
    ['GET', 'http://example.invalid/api/projects'],
    ['HEAD', '/%61pi/runs?project=demo'],
    ['PATCH', '/%61pi/projects/demo'],
    ['DELETE', '/%61pi/projects/demo/docs/00000000-0000-0000-0000-000000000000'],
    ['POST', '/%61pi/projects/demo/gap-analyze'],
    ['POST', '/%61pi/projects/demo/codebase-scan'],
    ['POST', '/%61pi/runs'],
    ['GET', '/%61pi/admin/projects']
  ]) {
    assert.equal(await send(port, method, target), 401, `${method} ${target}`)
  }
})

test('a project token cannot reach admin-only routes by respelling them', async () => {
  const gated = Fastify()
  registerAuthGate(gated, { insecureNoAuth: false, tokenSlug: async () => 'alpha', runSlug: async () => null })
  const ok = async () => ({ ok: true })
  gated.get('/api/projects', ok)
  gated.patch('/api/projects/:slug', ok)
  gated.get('/api/projects/:slug/repo', ok)
  gated.post('/api/projects/:slug/scan', ok)
  gated.post('/api/projects/:slug/digest/send', ok)
  await gated.listen({ port: 0, host: '127.0.0.1' })
  const to = (gated.server.address() as AddressInfo).port
  try {
    for (const [method, target] of [
      ['GET', '/api/project%73'],
      ['PATCH', '/api/project%73/alpha'],
      ['PATCH', 'http://example.invalid/api/projects/alpha'],
      ['GET', '/api/projects/alpha/%72epo'],
      ['POST', '/api/projects/alpha/%73can'],
      ['POST', '/api/projects/alpha/digest/%73end']
    ]) {
      assert.equal(await send(to, method, target, { authorization: 'Bearer tp_alpha' }), 403, `${method} ${target}`)
    }
  } finally {
    await gated.close()
  }
})
