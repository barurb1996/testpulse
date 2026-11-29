import { db } from './index.js'
import { runs, issues, runEndpoints, scenarioRuns } from './schema.js'
import { chunked } from './chunks.js'

type Child<T> = Omit<T, 'runId'>

/** Writes a run with everything belonging to it, or nothing: a partial run would skew scores and history. */
export async function storeRun(input: {
  run: typeof runs.$inferInsert
  issues: Array<Child<typeof issues.$inferInsert>>
  endpoints: Array<Child<typeof runEndpoints.$inferInsert>>
  scenarios: Array<Child<typeof scenarioRuns.$inferInsert>>
}) {
  return db.transaction(async tx => {
    const [run] = await tx.insert(runs).values(input.run).returning()
    for (const rows of chunked(input.issues)) await tx.insert(issues).values(rows.map(r => ({ ...r, runId: run.id })))
    for (const rows of chunked(input.endpoints)) await tx.insert(runEndpoints).values(rows.map(r => ({ ...r, runId: run.id })))
    for (const rows of chunked(input.scenarios)) await tx.insert(scenarioRuns).values(rows.map(r => ({ ...r, runId: run.id })))
    return run
  })
}
