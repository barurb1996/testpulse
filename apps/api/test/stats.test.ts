import test from 'node:test'
import assert from 'node:assert/strict'
import { intParam, percentile } from '../src/stats.js'

test('p95 is the nearest rank, not the one below it', () => {
  assert.equal(percentile([1, 9], 95), 9)
  assert.equal(percentile([5], 95), 5)
  assert.equal(percentile(Array.from({ length: 10 }, (_, i) => i + 1), 95), 10)
  assert.equal(percentile(Array.from({ length: 100 }, (_, i) => i + 1), 95), 95)
})

test('numeric query parameters fall back and clamp', () => {
  assert.equal(intParam(undefined, 15, 1, 100), 15)
  assert.equal(intParam('abc', 15, 1, 100), 15)
  assert.equal(intParam('-3', 15, 1, 100), 1)
  assert.equal(intParam('1e9', 15, 1, 100), 100)
})
