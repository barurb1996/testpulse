# Changelog

## 0.4.1 — 2026-12-08

Security and accuracy fixes for the CLI, the GitHub Action and the self-hosted dashboard.

**Before upgrading:** the quality gate may now fail where it passed before. It detects more credentials, reports `test.describe.only`, and analyses `.tsx`/`.jsx` specs that were silently skipped. The Action's default `~0.4.0` picks up this version automatically; the fixes to the Action itself need `@v0.4.1`.

### Security — update self-hosted servers
- **Authentication bypass fixed.** The API authorized requests by their raw URL while the router decodes it, so anonymous callers could read and change project data, and project tokens could reach some admin-only routes. `PATCH /api/projects/:slug` also returned the stored repository token and Slack webhook (encrypted when `ENCRYPTION_KEY` is set, otherwise in clear). If untrusted people could reach the server: update, check that the configured webhook is yours, and without `ENCRYPTION_KEY` replace the repository token and webhook. Project API tokens were not exposed.
- Client-supplied path globs could block the server (ReDoS); `X-Forwarded-For` could evade rate limits with `TRUST_PROXY=true` (it now means one proxy, or give the number); a project token could delete other projects' documents; MFA codes could be guessed without limit by a signed-in session; tighter SSRF, repository path, stored-secret and Slack handling.
- LLM spend is capped per request and `forceRefresh` needs an admin session.

### Security — CLI and Action
- `karate-hardcoded-auth-token` printed the credential it found. If it ran on real credentials, rotate them and remove old CI logs and PR comments.
- Wider credential redaction, applied to every finding message and to `scan-codebase` and `ingest-docs` uploads. Basic auth, quoted JSON keys and typed declarations are now detected.
- `judge` follows imports only inside the git repository; its cache moved to the user cache directory (`TESTPULSE_CACHE_DIR`).
- The Action no longer lets analysed code issue workflow commands.

### Fixed
- Quality gate: `--changed-since` with non-ASCII names or symlinks, `test.describe.only`, JSX specs, unparsable files counted as clean, truncated piped output, SARIF not uploaded on failure.
- `node_modules` and build output are no longer analysed. A `.testpulse` directory counts only if it holds `config.json` or `ignores.json`.
- `security-coverage` no longer drops repeated calls or treats a leading base URL variable as a path segment.
- Dashboard: coverage path matching (extra prefixes other than `/api`, `/rest`, `/vN` now need `COVERAGE_BASE_PATHS`), repository scan score, atomic run storage, p95, history limited to the latest `HISTORY_RUN_LIMIT` runs, per-project panel state, repository and webhook settings.

## 0.4.0 — 2026-11-27

Fewer false alarms on large real suites, a score that means something on them, and early Selenium support.

### Score (breaking change)
- **Score formula changed (version 2).** The score is now a density, `100 × (1 − weight / tests / 3)` with weights 10 / 3 / 1 for critical / warning / info and at least 10 tests, instead of `100 − 10·critical − 3·others`, which was 0 for any suite with more than about 34 findings (12 of 18 real repositories scored 0). The report adds a grade (A–F, a critical caps it at B), the share of clean files, the number of tests analysed and findings per 100 tests; JSON gets `grade`, `scoreVersion`, `tests`, `cleanFilesPercent`, `findingsPer100Tests`. Exit code on critical issues is unchanged. Scores from before and after are not comparable (`min-score` thresholds and dashboard history may need adjusting). See docs/CONFIG.md.

### Selenium (Java), new and early
- Selenium (Java), early: JUnit/TestNG `@Test` methods, Cucumber step definitions and Page Objects get five rules (`selenium-no-assertion`, `selenium-thread-sleep`, `selenium-empty-catch`, `selenium-tautological-assertion`, `selenium-implicit-plus-explicit-wait`). No full Java parser: regex plus brace matching on source with comments and strings blanked. Validated on 14 public repositories; see docs/VALIDATION.md for what that does and does not show.
- `selenium-no-assertion` now resolves page-object and step-helper methods across files: a test that calls a project method which asserts (directly or through other project methods) is fine, and a `verifyX()` that only reads the page no longer counts as an assertion just because of its name. Methods defined outside the scanned sources keep the name-based trust. Labelled fixtures in `packages/cli/test/corpus/selenium` guard the rules.

### Playwright
- Playwright files are now also recognised when they import `@playwright/test`, whatever the suffix (`*.e2e.ts`, `*.test.ts`, `*.spec.js`); unit tests with the same suffix (vitest, jest) stay out. cal.com went from 18 to 76 analysed files.
- `missing-await` (critical) now reports only a Playwright call whose result is thrown away. A promise that is assigned (`const p = page.waitForResponse(..)`), grouped in `Promise.all`, returned or voided is consumed, and DOM methods that are synchronous in jsdom unit tests (`el?.click()`, `input.focus()`, `getAttribute`) are reported only when the receiver is clearly Playwright (`page`, a locator chain, `this.` in a page object). Trade-off: a locator held in a plain variable (`button.click()`) is no longer reported. On mattermost, n8n and immich this took 120 findings to 5; the 5 left were confirmed missing awaits.
- `no-hard-wait` (`page.waitForTimeout()`) is now a `warning` instead of `critical`: it is the most frequent finding on real suites (163 in mattermost) and a fixed pause makes a test slow and flaky, not vacuous. It no longer fails the build by default.
- `no-assertion` and the other helper-aware rules count page-object matchers (`post.toBeVisible()`, `toContainText()`) as assertions; an `expect(...)` chain keeps its normal meaning.
- `playwright-conditional-in-test`: guard clauses (`if (!x) throw …`) and Playwright's conditional skips (`if (c) test.skip()`) are no longer branching test logic.
- `swallowed-error`: an empty `catch {}` followed by a comment on the same line (`// eslint-disable-line no-empty`) and `.catch(() => {})` on a `method: 'DELETE'` request are treated as deliberate cleanup.
- `no-css-selector`: a lone `#id` or a single test-hook attribute (`[data-testid=…]`, `[role=…]`, `[aria-label=…]`) is a stable hook, not a brittle selector. Class and structural selectors are still reported.
- `playwright-hardcoded-timeout` is now off by default (144 findings on mattermost, 23 on n8n, none checked as a defect; long end-to-end flows legitimately need `test.setTimeout`). Enable it with `"playwright-hardcoded-timeout": {}` in `.testpulse/config.json`.

### Karate
- `karate-no-assertion`: critical only when a scenario sends an HTTP request and checks nothing. Scenarios that only call unresolved helpers, only drive the browser, send no request, or sit in setup/helper files (`init`, `util`, `reusable`, `common`, …) are now warnings; mock-server scenarios are skipped. On 1,661 feature files from four public Karate repositories this took the criticals from 1,241 to 5 (the rest became warnings or were skipped).
- `karate-hardcoded-uuid`: reports a fixed ID only when it ends up in a request body (inline or through a constant the same scenario sends). Constants for reference data, `match` values, `param`/`header`, `path`/`url` and function arguments are left alone. On folio-integration-tests: 1,034 → 104 findings.
- `karate-status-only-success`: skips setup/cleanup scenarios (imperative names such as "Create item", "clean test instance") and setup/helper files; "creates a user"-style behaviour names are still checked.
- `karate-duplicate-scenario`: copies spread over several files (usually pasted setup) are `info`; copies in the same file stay `warning`.
- `karate-endpoint-coverage-overlap` is now off by default (several scenarios per endpoint is normal practice; it produced 8,348 findings on one real suite and cost 3 score points each). Enable it with `"karate-endpoint-coverage-overlap": {}` in `.testpulse/config.json`. Rules can now carry `defaultOff` in the registry.

### Security hygiene
- `hardcoded-secret` (critical) skips obvious stand-ins: values that say they are fake or test (`xoxb-fake-token-for-testing`), trivial sequences (`1234567890`), placeholder words (`not-used`, `old-password`, `hash-password`) and one-line PEM stubs (`"-----BEGIN PRIVATE KEY-----\nTEST_KEY\n-----END..."`). On n8n, immich and cal.com: 51 findings to 1.

### Robustness
- Large or crafted files can no longer stall an analysis: Cucumber Java step files and Karate files with thousands of identical scenarios took quadratic time (also in 0.3.0). The new Java parser is linear with bounded patterns; files close to the 2 MB limit analyse in seconds. Karate duplicate and overlap findings list at most 200 sibling scenarios.

## 0.3.0 — 2026-11-21
- Rule descriptions rewritten to match how the narrowed rules actually behave (`no-assertion`, `happy-path-only`, `name-body-mismatch`, …); no change to findings or scores.
- The Action's default `testpulse-version` is now `~0.3.0`.
- Hard-wait rules (Playwright `no-hard-wait`, Karate `karate-explicit-sleep` / `karate-retry-plus-sleep`, Cucumber `cucumber-java-explicit-sleep`) now recognise sleeps behind any common helper namespace (`helpers`, `utils`, `tools`, `fixtures`, `helperFunctions`, `support`, `common`, `lib`) and `sleep` / `pause` / `delay`, not only `helpers.sleep`. Karate `def x = utils.foo` aliases resolve the same way.
- GitHub Action rewritten for the Marketplace: installs the published CLI from npm (no source build), inputs via environment, summary comment that updates in place, optional SARIF upload, `min-score`, `changed-since`; logic unit-tested (`action/`).
- Windows: cross-platform build and test scripts, CI job on `windows-latest`, LF line endings enforced for fixtures.
- Dashboard API: the repo-scan route resolves the CLI engine correctly (it could not run before).

## 0.2.1 — 2026-11-20
- npm manifest: `homepage` points to https://testpulse.app; leftover example comment removed from the build.

## 0.2.0 — 2026-11-20
First npm release (package renamed to `testpulse`).
- 46 rules across Playwright, Karate and Cucumber, now with a category and a one-line suggestion per finding.
- Security hygiene rules for test code (secrets, TLS, production URLs, PII, secrets in output).
- `security-coverage`: endpoint × test-kind matrix against an OpenAPI spec (401 / 403 / BOLA / input validation) for Karate and Playwright API tests.
- `ai-coverage` (OWASP LLM test coverage) and `audit-mcp` (MCP tool descriptions).
- `judge`: optional LLM review of test quality with your own Anthropic key (secrets redacted, cached).
- `--format sarif|json`, `--changed-since <ref>`, `--version`.
- Rules were narrowed after measuring them on 602 files from public repositories; see docs/VALIDATION.md.
- Dashboard: every API route now requires an admin session or a project-scoped token; login sessions with MFA, brute-force lockout and SSRF protections (docs/SECURITY.md).
