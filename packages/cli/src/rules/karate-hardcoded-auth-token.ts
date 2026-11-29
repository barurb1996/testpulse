import type { Issue } from '../types.js'
import type { KarateScenario } from '../parsers/karate.js'

const BEARER_JWT = /Bearer\s+eyJ[A-Za-z0-9._-]{20,}/
const API_KEY_HEADER = /\b(x-api-key|apikey|api[-_]?key)\s*[:=]\s*['"][A-Za-z0-9._-]{20,}['"]/i
const BASIC_AUTH = /Basic\s+[A-Za-z0-9+/=]{20,}/

export function karateHardcodedAuthToken(scenario: KarateScenario): Issue[] {
  const issues: Issue[] = []
  for (const step of scenario.steps) {
    const match = BEARER_JWT.exec(step.text) || API_KEY_HEADER.exec(step.text) || BASIC_AUTH.exec(step.text)
    if (!match) continue
    // name the kind of credential, never quote it: messages travel to CI logs, PR comments and servers
    const kind = BEARER_JWT.test(match[0]) ? 'Bearer token' : BASIC_AUTH.test(match[0]) ? 'Basic auth credential' : 'API key'
    issues.push({
      rule: 'karate-hardcoded-auth-token',
      severity: 'critical',
      message: `Hardcoded ${kind} in step — move to karate-config.js / env var`,
      line: step.line
    })
  }
  return issues
}
