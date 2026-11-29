/** Postgres accepts at most 65 535 bind parameters per statement, so bulk inserts go in slices. */
export const INSERT_CHUNK_ROWS = 1000

export function chunked<T>(rows: T[], size = INSERT_CHUNK_ROWS): T[][] {
  const out: T[][] = []
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size))
  return out
}
