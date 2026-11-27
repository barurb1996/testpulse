import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'fs'
import path from 'path'
import { analyzeDirectory } from '../../src/analyzer.js'
import { corpus } from './helpers.js'

/**
 * Labelled regression corpus for the Selenium (Java) rules: every `// expect: rule` marker must produce exactly that
 * finding on the next line, every `// ok` marker none, and nothing unmarked may be reported at all.
 */
test('selenium corpus: findings match the labels, nothing more, nothing less', async () => {
  const dir = path.join(corpus, 'selenium')
  const out = await analyzeDirectory(dir, { skipIgnores: true })
  const reported = new Map<string, Set<string>>() // `${file}:${line}` -> rules
  for (const r of out.results) {
    for (const i of r.issues.filter(x => x.rule.startsWith('selenium-'))) {
      const key = `${path.relative(dir, r.file).replace(/\\/g, '/')}:${i.line}`
      reported.set(key, (reported.get(key) ?? new Set()).add(i.rule))
    }
  }
  const expected = new Map<string, Set<string>>()
  const okLines = new Set<string>()
  for (const rel of ['pages/LoginPage.java', 'tests/LoginTest.java', 'steps/CheckoutSteps.java']) {
    const lines = fs.readFileSync(path.join(dir, rel), 'utf-8').split(/\r?\n/)
    lines.forEach((text, idx) => {
      const exp = /\/\/\s*expect:\s*([\w-]+)/.exec(text)
      if (exp) expected.set(`${rel}:${idx + 2}`, new Set([exp[1]]))   // idx is 0-based, the finding is on the next line
      if (/^\s*\/\/\s*ok\s*$/.test(text)) okLines.add(`${rel}:${idx + 2}`)
    })
  }
  // the finding for an annotated method is reported on its first annotation line, which is the line after the marker
  const problems: string[] = []
  for (const [key, rules] of expected) {
    const got = reported.get(key)
    if (!got || ![...rules].every(r => got.has(r))) problems.push(`missing ${[...rules].join(',')} at ${key} (got ${got ? [...got].join(',') : 'nothing'})`)
  }
  for (const key of okLines) if (reported.has(key)) problems.push(`false positive at ${key}: ${[...reported.get(key)!].join(',')}`)
  for (const key of reported.keys()) if (!expected.has(key)) problems.push(`unexpected finding at ${key}: ${[...reported.get(key)!].join(',')}`)
  assert.deepEqual(problems, [])
})
