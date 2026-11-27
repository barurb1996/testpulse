# Configuration, suppression and scoring

## Suppressing false positives

```bash
# print fingerprints
testpulse ./e2e --print-fingerprints
```

```json
// .testpulse/ignores.json
{
  "version": 1,
  "ignores": [
    {
      "fingerprint": "ba3c199b89df",
      "rule": "karate-generic-scenario-name",
      "reason": "intentional demo scenario"
    }
  ]
}
```

Ignores can also be managed from the dashboard UI. Stale ignores (fingerprint no longer matches any issue) are surfaced in the report and dashboard.

### `.testpulse/config.json`

```json
{
  "rules": {
    "karate-endpoint-coverage-overlap": "off",
    "karate-print-in-test": { "severity": "warning" }
  },
  "ignoreFiles": ["**/legacy/**", "**/generated/**"]
}
```

Some rules are **off by default** because they measured as noise on real suites (marked in [RULES.md](RULES.md)); enable one with `"karate-endpoint-coverage-overlap": {}` or `{ "off": false }`.

### Scoring

Since 0.4.0 the score measures density, not an absolute count (formula version 2, reported as `scoreVersion` in JSON):

```
weight  = 10 × critical + 3 × warning + 1 × info
score   = round(100 × max(0, 1 − weight / max(tests, 10) / 3))
```

An average of three weighted points per test is a score of 0. Suites with fewer than 10 tests are scored as if they had 10, so a
handful of tests does not decide the number. The report also shows:

- **grade**, from critical + warning findings per 100 tests: A up to 5, B up to 15, C up to 40, D up to 100, F above. A critical finding
  caps the grade at B.
- **clean files**: the share of analysed files with no finding at all.
- **tests analysed** and **findings per 100 tests**.

A critical issue still makes the CLI exit 1 (unless `--no-exit`), whatever the score. The weights and the divisor are a judgement, not
a calibration against outcomes such as escaped defects. Cucumber step-definition files add findings but no tests, because the tests
are the scenarios in the feature files.

The old formula (version 1) subtracted 10 per critical and 3 per other finding from 100, so suites with more than about 34 findings scored 0.
Scores from the two formulas are not comparable; if you use `min-score` or a dashboard history, expect a one-time jump.
