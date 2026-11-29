/** Nearest-rank percentile of an ascending, non-empty list. */
export function percentile(sorted: number[], p: number): number {
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)]
}

/** A numeric query parameter: the default when absent or not a number, otherwise clamped to the range. */
export function intParam(raw: unknown, fallback: number, min: number, max: number): number {
  const n = raw === undefined || raw === '' ? NaN : Number(raw)
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback
}
