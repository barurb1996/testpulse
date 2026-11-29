import test from 'node:test'
import assert from 'node:assert/strict'
import { publicProject } from '../src/project-view.js'

test('a project response never carries the stored webhook or repository token', () => {
  const view = publicProject({
    id: 'i', slug: 's', name: 'n', createdAt: new Date(0), slackWebhookUrl: 'https://hooks.slack.com/services/SECRET-HOOK',
    repoUrl: 'https://example.com/r.git', repoToken: 'SECRET-TOKEN', repoBranch: null, testPath: null, appCodePath: null, junitPath: null, lastScanAt: null
  })
  assert.ok(!/SECRET/.test(JSON.stringify(view)), JSON.stringify(view))
  assert.equal(view.slackWebhookUrl, '<configured>')
  assert.ok(!('repoToken' in view))
})
