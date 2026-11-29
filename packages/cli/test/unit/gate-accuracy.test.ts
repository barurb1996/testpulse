// Cases where the quality gate used to pass, or fail, for the wrong reason.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'child_process'
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'fs/promises'
import os from 'os'
import path from 'path'
import { analyzeDirectory } from '../../src/analyzer.js'
import { computeSecurityCoverage } from '../../src/security/coverage.js'
import { cliRoot } from './helpers.js'

const bin = path.join(cliRoot, 'dist', 'index.js')
const run = (args: string[]) => spawnSync(process.execPath, [bin, ...args], { encoding: 'utf-8', timeout: 60_000, maxBuffer: 64 * 1024 * 1024 })
const PW = "import { test, expect } from '@playwright/test'\n"

async function project(files: Record<string, string>): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'tp-gate-'))
  for (const [rel, text] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dir, rel)), { recursive: true })
    await writeFile(path.join(dir, rel), text)
  }
  return dir
}

test('--changed-since keeps non-ASCII file names and works through a symlinked directory', async () => {
  const dir = await project({ 'tests/a.spec.ts': `${PW}test('a', async () => { expect(1).toBe(1) })\n` })
  const link = `${dir}-link`
  try {
    const git = (...args: string[]) => assert.equal(spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: dir }).status, 0, args.join(' '))
    git('init', '-q'); git('add', '.'); git('commit', '-qm', 'one'); git('tag', 'base')
    await writeFile(path.join(dir, 'tests', 'użytkownik.spec.ts'), `${PW}test('empty', async () => {})\n`)
    git('add', '.'); git('commit', '-qm', 'two')
    await symlink(dir, link, 'junction')
    for (const target of [path.join(dir, 'tests'), path.join(link, 'tests')]) {
      const r = run([target, '--changed-since', 'base', '--format', 'json'])
      const files = JSON.parse(r.stdout).files.map((f: { file: string }) => f.file)
      assert.deepEqual(files, ['tests/użytkownik.spec.ts'], target)
      assert.equal(r.status, 1, target)
    }
  } finally {
    await rm(link, { force: true, recursive: true })
    await rm(dir, { recursive: true, force: true })
  }
})

test('JSX specs are analysed, and a file that cannot be parsed is reported instead of counted clean', async () => {
  const dir = await project({ 'comp.spec.tsx': `${PW}test('renders', async ({ mount }) => { await mount(<button />) })\n`, 'broken.spec.ts': 'test(\n' })
  try {
    const out = await analyzeDirectory(dir)
    const by = new Map(out.results.map(r => [path.basename(r.file), r]))
    assert.ok(by.get('comp.spec.tsx')!.issues.some(i => i.rule === 'no-assertion'))
    assert.equal(by.get('comp.spec.tsx')!.parseError, undefined)
    assert.ok(by.get('broken.spec.ts')!.parseError)
    const text = run([dir, '--no-exit']).stdout
    assert.match(text, /Could not be analysed \(1\)[\s\S]*broken\.spec\.ts/)
    assert.match(text, /Clean files:\s+0% \(0\/2\)/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test('focused describe blocks are critical in every spelling', async () => {
  const forms = ['test.only', 'test.describe.only', 'test.describe.serial.only', 'test.describe.parallel.only', 'describe.only', 'it.only']
  const dir = await project({ 'a.spec.ts': PW + forms.map(f => `${f}('x', () => {})`).join('\n') + "\nfoo.describe.only('x', () => {})\n" })
  try {
    const found = (await analyzeDirectory(dir)).results[0].issues.filter(i => i.rule === 'playwright-test-only')
    assert.deepEqual(found.map(i => i.message.split(' ')[0]), forms)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test('dependencies and build output are not analysed', async () => {
  const empty = `${PW}test('dep', async () => {})\n`
  const dir = await project({ 'node_modules/d/x.spec.ts': empty, 'dist/y.spec.ts': empty, 'a/target/z.spec.ts': empty, 'e2e/ok.spec.ts': empty })
  try {
    assert.deepEqual((await analyzeDirectory(dir)).results.map(r => path.relative(dir, r.file).replace(/\\/g, '/')), ['e2e/ok.spec.ts'])
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test('piped machine output is complete when the gate fails', async () => {
  const dir = await project({ 'a.spec.ts': PW + Array.from({ length: 800 }, (_, i) => `test('empty ${i}', async () => {})`).join('\n') })
  try {
    const r = run([dir, '--format', 'json'])
    assert.equal(r.status, 1)
    assert.ok(r.stdout.length > 200_000)
    assert.equal(JSON.parse(r.stdout).files.length, 1)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test('security coverage sees every outcome of repeated calls in one scenario', async () => {
  const dir = await project({
    'o.feature': ['Feature: o', 'Scenario: both', "  Given url 'https://api.invalid'", "  And path '/orders/1'", '  When method get', '  Then status 200',
      "  Given path '/orders/1'", '  When method get', '  Then status 401'].join('\n')
  })
  try {
    const out = await analyzeDirectory(dir)
    assert.equal(out.endpoints.length, 2)
    const report = computeSecurityCoverage([{ verb: 'GET', path: '/orders/:id', secured: true, responseCodes: ['200', '401'] }], out.endpoints)
    assert.ok(!report.gaps.some(g => g.check === 'missing-unauthenticated-test'), JSON.stringify(report.gaps))
  } finally { await rm(dir, { recursive: true, force: true }) }
})
