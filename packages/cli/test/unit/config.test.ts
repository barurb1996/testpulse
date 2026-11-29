import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'fs/promises'
import os from 'os'
import path from 'path'
import { loadConfig } from '../../src/utils/config.js'

test('an empty or cache-only .testpulse directory does not hide the project configuration above it', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'tp-config-'))
  try {
    await mkdir(path.join(dir, '.testpulse'))
    await writeFile(path.join(dir, '.testpulse', 'config.json'), '{ "rules": { "no-assertion": "off" } }')
    await mkdir(path.join(dir, 'e2e', '.testpulse', 'cache'), { recursive: true })
    const resolved = await loadConfig(path.join(dir, 'e2e'))
    assert.equal(resolved.config?.rules?.['no-assertion'], 'off')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
