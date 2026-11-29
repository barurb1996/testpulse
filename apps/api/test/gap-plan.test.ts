import test from 'node:test'
import assert from 'node:assert/strict'
import { maxEndpointsPerRequest, planGapAnalysis } from '../src/gap-plan.js'

const c = (targetId: string, hash = 'h1') => ({ targetId, hash })

test('unchanged endpoints are cached; changed and new ones are due', () => {
  const previous = new Map([['a', { hashes: new Set(['h1']), analysedAt: 1 }], ['b', { hashes: new Set(['old']), analysedAt: 2 }]])
  const plan = planGapAnalysis([c('a'), c('b'), c('n')], previous, { force: false, limit: 10 })
  assert.deepEqual(plan.selected.map(s => s.targetId), ['n', 'b'])
  assert.equal(plan.cached, 1)
  assert.equal(plan.skippedByLimit, 0)
})

test('one request never exceeds the limit, and forced runs rotate to the oldest analyses', () => {
  const previous = new Map([['a', { hashes: new Set(['h1']), analysedAt: 30 }], ['b', { hashes: new Set(['h1']), analysedAt: 10 }], ['c', { hashes: new Set(['h1']), analysedAt: 20 }]])
  const plan = planGapAnalysis([c('a'), c('b'), c('c')], previous, { force: true, limit: 2 })
  assert.deepEqual(plan.selected.map(s => s.targetId), ['b', 'c'])
  assert.equal(plan.skippedByLimit, 1)
})

test('the limit comes from the environment only when it is a positive integer', () => {
  assert.equal(maxEndpointsPerRequest(undefined), 100)
  assert.equal(maxEndpointsPerRequest('-1'), 100)
  assert.equal(maxEndpointsPerRequest('25'), 25)
})
