import type { Project } from './db/schema.js'

/**
 * A project as clients may see it. Stored secrets are write-only: the response says whether they are set, never
 * what is stored. Fields are listed one by one, so a column added later is not exposed by default.
 */
export function publicProject(p: Project) {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    slackWebhookUrl: p.slackWebhookUrl ? '<configured>' : null,
    createdAt: p.createdAt
  }
}
