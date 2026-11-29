/** Which endpoints one gap-analysis request sends to the LLM. Pure, so the cost limits can be tested without a database. */
export interface PreviousAnalysis { hashes: Set<string>; analysedAt: number }

export interface GapPlan<T> { selected: T[]; cached: number; skippedByLimit: number }

export const DEFAULT_MAX_ENDPOINTS = 100

export function maxEndpointsPerRequest(raw: string | undefined): number {
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_MAX_ENDPOINTS
}

export function planGapAnalysis<T extends { targetId: string; hash: string }>(
  candidates: T[],
  previous: Map<string, PreviousAnalysis>,
  opts: { force: boolean; limit: number }
): GapPlan<T> {
  const due = opts.force ? candidates : candidates.filter(c => !previous.get(c.targetId)?.hashes.has(c.hash))
  // never analysed first, then the longest ago, so repeated requests work through a spec larger than the limit
  const ordered = [...due].sort((a, b) => (previous.get(a.targetId)?.analysedAt ?? 0) - (previous.get(b.targetId)?.analysedAt ?? 0))
  const selected = ordered.slice(0, opts.limit)
  return { selected, cached: candidates.length - due.length, skippedByLimit: due.length - selected.length }
}
