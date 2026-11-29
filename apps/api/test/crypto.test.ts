import test from 'node:test'
import assert from 'node:assert/strict'
import { decryptIfNeeded, encryptIfNeeded } from '../src/crypto.js'
import { slackText } from '../src/webhook.js'

test('an undecryptable secret yields null, never the ciphertext; legacy plaintext passes through', () => {
  const saved = process.env.ENCRYPTION_KEY
  try {
    process.env.ENCRYPTION_KEY = '1'.repeat(64)
    const stored = encryptIfNeeded('s3cret')!
    assert.equal(decryptIfNeeded(stored), 's3cret')
    assert.equal(decryptIfNeeded('https://hooks.slack.com/legacy'), 'https://hooks.slack.com/legacy')
    process.env.ENCRYPTION_KEY = '2'.repeat(64)
    assert.equal(decryptIfNeeded(stored), null)
    delete process.env.ENCRYPTION_KEY
    assert.equal(decryptIfNeeded(stored), null)
  } finally {
    if (saved === undefined) delete process.env.ENCRYPTION_KEY
    else process.env.ENCRYPTION_KEY = saved
  }
})

test('Slack control sequences in names are escaped', () => {
  assert.equal(slackText('<!channel> a & b'), '&lt;!channel&gt; a &amp; b')
})
