import { and, desc, eq, lt } from 'drizzle-orm'
import { db } from './index.js'
import { runs } from './schema.js'
import { intParam } from '../stats.js'

/**
 * Ids of a project's most recent runs, as a subquery. History views are computed from this window: loading every
 * run ever pushed made each push slower and heavier than the one before. HISTORY_RUN_LIMIT changes it.
 */
export function recentRunIds(projectId: string, before?: Date) {
  return db
    .select({ id: runs.id })
    .from(runs)
    .where(before ? and(eq(runs.projectId, projectId), lt(runs.createdAt, before)) : eq(runs.projectId, projectId))
    .orderBy(desc(runs.createdAt))
    .limit(intParam(process.env.HISTORY_RUN_LIMIT, 200, 10, 10_000))
}
