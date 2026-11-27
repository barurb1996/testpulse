import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePlaywright } from '../../src/parsers/playwright.js'
import { scanSecurityHygiene } from '../../src/rules/security-hygiene.js'

const run = (body: string, rule: string) => parsePlaywright(`import { test, expect } from '@playwright/test'\ntest('t', async ({ page }) => {\n${body}\n})`, 'x.spec.ts').filter(i => i.rule === rule).map(i => i.line)

test('missing-await: a dropped Playwright call is reported', () => {
  assert.deepEqual(run(`  page.click('#go')\n  page.getByRole('button').click()\n  page.goto('/x')`, 'missing-await'), [3, 4, 5])
})

test('missing-await: a promise that is stored, grouped, returned or voided is consumed', () => {
  const body = `  const posts = page.waitForResponse(r => r.ok())
  await page.click('#go')
  await posts
  await Promise.all([page.waitForResponse(r => r.ok()), page.click('#a')])
  void page.click('#b')`
  assert.deepEqual(run(body, 'missing-await'), [])
})

test('missing-await: DOM methods on non-Playwright receivers (jsdom unit tests) are not reported', () => {
  const body = `  const box = container.querySelectorAll('[role=checkbox]')[3] as HTMLElement
  box?.click()
  input.focus()
  const x = list.filter(c => c.getAttribute('role') === 'menuitem')`
  assert.deepEqual(run(body, 'missing-await'), [])
})

const secrets = (src: string) => scanSecurityHygiene(src, {}).filter(i => i.rule === 'hardcoded-secret').length

test('hardcoded-secret: obvious stand-ins are not reported', () => {
  for (const line of [
    `data: { apiKey: '1234567890' }`,
    `accessToken: 'xoxb-fake-token-for-testing'`,
    `password: 'not-used'`,
    `body: { password: 'old-password', newPassword: 'new-password' }`,
    `private_key: "-----BEGIN PRIVATE KEY-----\\nTEST_KEY\\n-----END PRIVATE KEY-----\\n"`
  ]) assert.equal(secrets(line), 0, line)
})

test('hardcoded-secret: real-looking credentials are still reported', () => {
  for (const line of [
    `const t = 'ghp_abcdefghijklmnopqrstuvwxyz0123456789'`,
    `password: 'x7Qm92LkZ4vB'`,
    `accessToken: 'xoxb-1234567890-abcdefghijkl'`
  ]) assert.ok(secrets(line) >= 1, line)
})

import fs from 'fs'
import os from 'os'
import path from 'path'
import { analyzeDirectory } from '../../src/analyzer.js'

test('Playwright files are recognised by import, not only by the .spec.ts suffix', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tp-pw-'))
  const pw = `import { test } from '@playwright/test'\ntest('x', async ({ page }) => { await page.goto('/') })\n`
  const unit = `import { it } from 'vitest'\nit('x', () => { })\n`
  try {
    for (const [n, body] of Object.entries({ 'a.e2e.ts': pw, 'b.test.ts': pw, 'c.spec.js': pw, 'd.test.ts': unit, 'e.e2e.ts': unit })) fs.writeFileSync(path.join(dir, n), body)
    const out = await analyzeDirectory(dir, { skipIgnores: true })
    const analysed = out.results.map(r => path.basename(r.file)).sort()
    assert.deepEqual(analysed, ['a.e2e.ts', 'b.test.ts', 'c.spec.js'])
    assert.ok(out.results.find(r => r.file.endsWith('a.e2e.ts'))!.issues.some(i => i.rule === 'no-assertion'))
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('conditional-in-test: guard clauses and conditional skips are fine, real branching is not', () => {
  const body = `  if (!adminUser) { throw new Error('no admin') }
  if (browserName === 'webkit') test.skip()
  if (await dialog.isVisible()) { await dialog.getByRole('button').click() }`
  assert.deepEqual(run(body, 'playwright-conditional-in-test'), [5])
})

test('swallowed-error: tool-acknowledged empty catch and DELETE cleanup are deliberate; a bare one is not', () => {
  const body = `  try { await a() } catch {} // eslint-disable-line no-empty
  await fetch(url, {method: 'DELETE', headers}).catch(() => {})
  try { await b() } catch {}`
  assert.deepEqual(run(body, 'swallowed-error'), [5])
})

test('no-assertion: page-object matchers (toBeVisible, toContainText) count as assertion helpers', () => {
  const src = `import { test } from '@playwright/test'
test('ok', async ({ pw }) => { const { channelsPage } = await pw.login(); await channelsPage.toBeVisible() })
test('bad', async ({ pw }) => { const { channelsPage } = await pw.login(); await channelsPage.goto() })`
  const lines = parsePlaywright(src, 'x.spec.ts').filter(i => i.rule === 'no-assertion').map(i => i.line)
  assert.deepEqual(lines, [3])
})

test('no-css-selector: lone #id and test-hook attributes are fine, class and structural selectors are not', () => {
  const body = `  page.locator('#submit')
  page.locator('[data-testid="save"]')
  page.locator('.btn-primary')
  page.locator('[data-testid="row"] > div')`
  assert.deepEqual(run(body, 'no-css-selector'), [5, 6])
})

test('cucumber-java: a line is reported once, even when one-line step methods precede it', async () => {
  const { parseCucumberJava } = await import('../../src/parsers/cucumber-java.js')
  const src = `import io.cucumber.java.en.When;
public class S {
  @When("a") public void a() { click(); }
  @When("b") public void b() { click(); }
  @When("c")
  public void c() throws Exception {
    Thread.sleep(1000);
  }
}`
  const sleeps = parseCucumberJava(src, 'S.java').filter(i => i.rule === 'cucumber-java-explicit-sleep').map(i => i.line)
  assert.deepEqual(sleeps, [7])
})
