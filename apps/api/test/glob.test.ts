import test from 'node:test'
import assert from 'node:assert/strict'
import { compileGlobs, MAX_PATH_LENGTH } from '../src/glob.js'

const m = (glob: string, path: string) => compileGlobs([glob])(path)

test('glob semantics: ** crosses segments, * and ? stay inside one, everything else is literal', () => {
  assert.ok(m('**/internal/**', '/api/internal/users'))
  assert.ok(m('**/internal/**', '/internal/users'))
  assert.ok(m('/admin/**', '/admin/a/b'))
  assert.ok(!m('/admin/**', '/admin'))
  assert.ok(m('/users/*', '/users/:id'))
  assert.ok(!m('/users/*', '/users/:id/orders'))
  assert.ok(m('/v?/x', '/v1/x'))
  assert.ok(!m('/v?/x', '/v/x'))
  assert.ok(m('/a.b+(c)', '/a.b+(c)'))
  assert.ok(!m('/a.b', '/aXb'))
  assert.ok(m('?', 'a'))
})

test('no globs block nothing; an implausibly long path counts as blocked', () => {
  assert.equal(compileGlobs([])('/x'), false)
  assert.equal(compileGlobs(['/nothing'])('/' + 'a'.repeat(MAX_PATH_LENGTH)), true)
})

test('pathological globs finish quickly', () => {
  const started = Date.now()
  const worst = compileGlobs(Array.from({ length: 5 }, () => '**a'.repeat(60) + 'b'))
  for (let i = 0; i < 20; i++) assert.equal(worst('a'.repeat(MAX_PATH_LENGTH)), false)
  assert.ok(Date.now() - started < 5000, `took ${Date.now() - started} ms`)
})
