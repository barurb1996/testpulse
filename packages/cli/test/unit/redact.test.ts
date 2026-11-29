import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'fs/promises'
import os from 'os'
import path from 'path'
import { redactSecrets } from '../../src/utils/redact.js'
import { scanSecurityHygiene } from '../../src/rules/security-hygiene.js'
import { analyzeDirectory } from '../../src/analyzer.js'

const SECRET = 'Zq8vTr2LmP9xKd4w'
const basic = Buffer.from('svc-user:' + SECRET).toString('base64')

test('redaction covers the forms credentials actually take in test code and config', () => {
  for (const sample of [
    `-----BEGIN RSA PRIVATE KEY-----\n${SECRET}${SECRET}\n-----END RSA PRIVATE KEY-----`,
    `const key = "-----BEGIN PRIVATE KEY-----\\n${SECRET}${SECRET}"`,
    `const db = 'postgres://admin:${SECRET}@db.internal:5432/app'`,
    `const db = 'postgres://admin:pw@${SECRET}@db.internal/app'`,
    `headers: { Authorization: 'Bearer ${SECRET}' }`,
    `* header Authorization = 'Basic ${basic}'`,
    `{ "password": "${SECRET}!#" }`,
    `const password: string = "${SECRET}!#"`,
    `const accessToken = '${SECRET}'`,
    `'x-api-key': '${SECRET}'`,
    `API_KEY=${SECRET}`,
    `export DB_PASSWORD=${SECRET}`,
    `spring.datasource.password=${SECRET}`
  ]) {
    const out = redactSecrets(sample)
    assert.ok(!out.includes(SECRET) && !out.includes(basic), `${sample}\n -> ${out}`)
  }
})

test('redaction keeps references, prose and line numbers', () => {
  for (const fine of [
    `password: process.env.PW`, `const token = getToken()`, `token = response.body.token`, `test('Basic authentication is required')`,
    `Authorization: \`Bearer \${token}\``, `* def password = '#(password)'`, `const tokenUrl = '/oauth/token'`, `API_KEY=\${API_KEY}`
  ]) assert.equal(redactSecrets(fine), fine)
  const pem = `a\n-----BEGIN PRIVATE KEY-----\n${SECRET}\n-----END PRIVATE KEY-----\nb`
  assert.equal(redactSecrets(pem).split('\n').length, pem.split('\n').length)
})

test('quoted JSON keys, typed declarations and Basic auth are detected', () => {
  for (const line of [`{ "password": "Zq8!vTr2#LmP9x" }`, `const password: string = "Zq8!vTr2#LmP9x"`, `headers: { Authorization: 'Basic ${basic}' }`]) {
    const found = scanSecurityHygiene(line).filter(i => i.rule === 'hardcoded-secret')
    assert.equal(found.length, 1, line)
    assert.ok(!found[0].message.includes('vTr2') && !found[0].message.includes(basic.slice(4)), found[0].message)
  }
  assert.equal(scanSecurityHygiene(`Authorization: 'Basic ${Buffer.from('test-user:dummy').toString('base64')}'`).length, 0)
})

test('no finding message repeats a credential from the analysed file', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'tp-redact-'))
  try {
    const jwt = `eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhZG1pbi11c2VyIn0.${SECRET}`
    await writeFile(path.join(dir, 'a.feature'), [
      'Feature: auth', 'Scenario: leaks',
      "  Given url 'https://api.invalid/x'",
      `  * header Authorization = 'Basic ${basic}'`,
      `  * header Authorization = 'Bearer ${jwt}'`,
      `  * header x-api-key = '${SECRET}${SECRET}'`,
      `  * print 'password=' , { password: '${SECRET}' }`,
      `  * eval karate.sleep(5) // token = '${SECRET}'`,
      `  * url 'https://admin:${SECRET}@api.invalid/y'`,
      '  When method get'
    ].join('\n'))
    const out = await analyzeDirectory(dir)
    const rules = out.results.flatMap(r => r.issues.map(i => i.rule))
    assert.ok(rules.includes('karate-hardcoded-auth-token') && rules.includes('karate-print-in-test'), rules.join())
    const text = JSON.stringify(out.results)
    for (const leak of [SECRET, basic.slice(0, 20), jwt.slice(0, 20)]) assert.ok(!text.includes(leak), `${leak} in ${text}`)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('code and documents are redacted before they are uploaded', async () => {
  const { scanCodebase, summarizeForPrompt } = await import('../../src/codebase.js')
  const { parseDocFile } = await import('../../src/docs.js')
  const dir = await mkdtemp(path.join(os.tmpdir(), 'tp-upload-'))
  try {
    await writeFile(path.join(dir, 'app.config.ts'), `export const config = { dbPassword: '${SECRET}', url: 'postgres://u:${SECRET}@db/x' }\n`)
    await writeFile(path.join(dir, 'notes.md'), `# Setup\nAPI_KEY=${SECRET}\n`)
    const files = await scanCodebase(dir)
    assert.equal(files.length, 1)
    assert.ok(!JSON.stringify(files.map(f => f.content)).includes(SECRET) && !summarizeForPrompt(files).includes(SECRET))
    const doc = await parseDocFile(path.join(dir, 'notes.md'))
    assert.ok(!JSON.stringify(doc).includes(SECRET), JSON.stringify(doc))
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('a test name with line breaks cannot start a new output line', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'tp-inject-'))
  try {
    await writeFile(path.join(dir, 'a.spec.ts'), "import { test } from '@playwright/test'\ntest('a\\n::error::injected', async () => {})\n")
    const out = await analyzeDirectory(dir)
    const messages = out.results.flatMap(r => r.issues.map(i => i.message))
    assert.ok(messages.some(m => m.includes('injected')) && messages.every(m => !/[\r\n]/.test(m)), messages.join())
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('redaction and detection stay fast on adversarial input', () => {
  const n = 200_000
  for (const text of ['TOKEN'.repeat(n / 5) + '!', 'a.'.repeat(n / 2) + '!', 'password' + ' '.repeat(n) + 'x', '-----BEGIN PRIVATE KEY-----'.repeat(2000),
    `token="${'a'.repeat(n)}`, 'a://' + ':'.repeat(n), 'API_KEY= \n'.repeat(n / 10)]) {
    const started = Date.now()
    redactSecrets(text)
    scanSecurityHygiene(text)
    assert.ok(Date.now() - started < 3000, `${text.slice(0, 30)} took ${Date.now() - started} ms`)
  }
})
