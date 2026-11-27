import { parseFeature, isIgnored } from './parsers/karate.js'
import { parseJava, stripComments } from './parsers/java-model.js'

const JS_TEST = /(?:^|[^\w.$])(?:test|it)(?:\.(?:only|skip|fixme|fail|slow))?\s*\(\s*['"`]/g
const JAVA_TESTS = new Set(['Test', 'ParameterizedTest', 'RepeatedTest', 'TestFactory'])
const JAVA_SKIPPED = /@(?:Disabled|Ignore)\b|enabled\s*=\s*false/

/** Number of test cases in a file; used as the denominator of the density score. Cucumber step definitions are not tests. */
export function countTests(framework: string | null, source: string): number {
  try {
    if (framework === 'playwright' || framework === 'cucumber-ts') {
      return [...stripComments(source).matchAll(JS_TEST)].length
    }
    if (framework === 'karate') {
      const feature = parseFeature(source)
      return feature.scenarios.filter(s => !isIgnored(s, feature)).length
    }
    if (framework === 'selenium-java') {
      return parseJava(source).methods.filter(m => m.annotations.some(a => JAVA_TESTS.has(a)) && !JAVA_SKIPPED.test(m.annotationText)).length
    }
  } catch { /* an unparsable file simply contributes no tests */ }
  return 0
}
