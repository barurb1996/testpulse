import type { Issue } from '../types.js'

// Bounded repetitions and a single pass for line numbers and method ends: crafted files must not take quadratic time.
const STEP_ANNOTATION = /@(Given|When|Then|And|But)\s{0,50}\(\s{0,200}["']([^"'\n]{1,1000})["']\s{0,200}\)/g
const STEP_METHOD_HEADER = /\bvoid\s{1,200}(\w{1,200})\s{0,200}\([^()]{0,2000}\)\s{0,200}(?:throws\s{1,200}[\w.,\s]{1,500})?\{/g
const METHOD_END = /\n[ \t\r]{0,500}\}/g
const MAX_BODY_CHARS = 200_000

export function looksLikeCucumberJavaStepFile(filePath: string, source: string): boolean {
  if (!filePath.endsWith('.java')) return false
  return /io\.cucumber\.java|cucumber\.api\.java/.test(source) || /@(Given|When|Then)\s*\(/.test(source)
}

/** Offset -> 1-based line number, from an index built once. */
function lineIndex(source: string): (offset: number) => number {
  const starts = [0]
  for (let i = source.indexOf('\n'); i !== -1; i = source.indexOf('\n', i + 1)) starts.push(i + 1)
  return offset => countUpTo(starts, offset)
}

/** Number of entries in a sorted array that are <= value. */
function countUpTo(sorted: number[], value: number): number {
  let lo = 0, hi = sorted.length
  while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] <= value) lo = mid + 1; else hi = mid }
  return lo
}

export function parseCucumberJava(source: string, _filePath: string): Issue[] {
  const issues: Issue[] = []
  const lineAt = lineIndex(source)

  const annotationLines: Array<{ keyword: string; text: string; line: number; endIdx: number }> = []
  let am: RegExpExecArray | null
  STEP_ANNOTATION.lastIndex = 0
  while ((am = STEP_ANNOTATION.exec(source)) !== null) {
    annotationLines.push({ keyword: am[1], text: am[2], line: lineAt(am.index), endIdx: STEP_ANNOTATION.lastIndex })
  }
  const annotationEnds = annotationLines.map(a => a.endIdx)
  const methodEnds = [...source.matchAll(METHOD_END)].map(m => m.index ?? 0)

  let mm: RegExpExecArray | null
  STEP_METHOD_HEADER.lastIndex = 0
  while ((mm = STEP_METHOD_HEADER.exec(source)) !== null) {
    const methodStart = mm.index
    const bodyStart = STEP_METHOD_HEADER.lastIndex
    const owningAnnotation = annotationLines[countUpTo(annotationEnds, methodStart) - 1]
    if (!owningAnnotation || methodStart - owningAnnotation.endIdx >= 200) continue
    const end = methodEnds[countUpTo(methodEnds, bodyStart - 1)]
    if (end === undefined || end - bodyStart > MAX_BODY_CHARS) continue
    const body = source.slice(bodyStart, end)
    STEP_METHOD_HEADER.lastIndex = end // this body is consumed: headers inside it must not report the same lines again
    const bodyLine = lineAt(bodyStart)

    if (body.trim() === '') {
      issues.push({
        rule: 'cucumber-java-empty-step-body',
        severity: 'critical',
        message: `Step "${owningAnnotation.text}" has an empty method body — it silently passes`,
        line: owningAnnotation.line
      })
    }

    const sleepMatch = /\b(Thread\.sleep|TimeUnit\.\w+\.sleep|(?:helpers?|helperFunctions?|utils?|utilities|tools?|fixtures?|support|common|lib)\.(?:sleep|pause|delay))\s*\(\s*(\d+)\s*\)/i.exec(body)
    if (sleepMatch) {
      issues.push({
        rule: 'cucumber-java-explicit-sleep',
        severity: 'warning',
        message: `Step "${owningAnnotation.text}" uses ${sleepMatch[1]}(${sleepMatch[2]}) — use explicit waits / retry instead`,
        line: bodyLine + body.slice(0, sleepMatch.index).split('\n').length - 1
      })
    }

    const printMatch = /\bSystem\.(out|err)\.(print|println)\s*\(/.exec(body)
    if (printMatch) {
      issues.push({
        rule: 'cucumber-java-print-in-step',
        severity: 'info',
        message: `Step "${owningAnnotation.text}" contains System.${printMatch[1]}.${printMatch[2]}(...) — remove debug prints before merging`,
        line: bodyLine + body.slice(0, printMatch.index).split('\n').length - 1
      })
    }
  }

  return issues
}
