// Needs the CLI built: pnpm --filter testpulse run build
import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'path'
import { fileURLToPath } from 'url'
import { loadCli } from '../src/cli-modules.js'
import { summarizeScan } from '../src/scan-report.js'
import { chunked } from '../src/db/chunks.js'

const corpus = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'packages', 'cli', 'test', 'corpus')

test('a scan stores repository-relative paths and the same score the CLI would report', async () => {
  const { analyzeDirectory, computeScore } = await loadCli()
  const outcome = await analyzeDirectory(path.join(corpus, 'ai-slop'), { skipIgnores: true })
  const report = summarizeScan(outcome, corpus, computeScore)
  assert.ok(report.issues.length > 0 && report.issues.every(i => i.file.startsWith('ai-slop/')), report.issues[0]?.file)
  const tests = outcome.results.reduce((n, r) => n + (r.tests ?? 0), 0)
  assert.ok(tests > 0)
  const count = (s: string) => report.issues.filter(i => i.severity === s).length
  assert.equal(report.score, computeScore({ tests, files: report.filesScanned, cleanFiles: 0, critical: count('critical'), warning: count('warning'), info: count('info') }).score)
})

test('bulk inserts are sliced below the Postgres parameter limit', () => {
  const slices = chunked(Array.from({ length: 20_001 }, (_, i) => i))
  assert.equal(slices.length, 21)
  assert.ok(slices.every(s => s.length * 10 < 65_535))
  assert.equal(slices.flat().length, 20_001)
})
