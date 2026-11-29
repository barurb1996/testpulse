export type IssueSeverity = 'critical' | 'warning' | 'info'
export type RuleCategory = 'ai-slop' | 'security-hygiene' | 'security-coverage' | 'ai-app'

export interface Issue {
  rule: string
  severity: IssueSeverity
  message: string
  line: number
  fingerprint?: string
  scenarioName?: string
  category?: RuleCategory
  suggestion?: string
}

export interface AnalysisResult {
  file: string
  issues: Issue[]
  /** Number of test cases found in the file; the denominator of the density score. */
  tests?: number
  /** Why the file could not be analysed. Such a file is not a clean one. */
  parseError?: string
}

export interface EndpointCoverage {
  verb: string
  path: string
  file: string
  line: number
  scenarioName: string
  via: 'direct' | 'helper'
  kinds?: Array<'happy' | 'unauth' | 'forbidden' | 'cross-user' | 'invalid-input'>
  status?: number | null
}

export interface ScenarioRunResult {
  suite: string
  name: string
  classname: string | null
  status: 'pass' | 'fail' | 'skip' | 'error'
  durationMs: number | null
  failureMessage: string | null
  failureDetail: string | null
}
