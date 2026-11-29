import { useState } from 'react'

/**
 * Paths this viewer keeps away from the LLM, remembered per project. Held only in component state they were lost on
 * switching tabs, and the next analysis sent the "blocked" endpoints.
 */
export function useBlockedPaths(project: string): [string[], (paths: string[]) => void] {
  const key = `tp-blocked-paths:${project}`
  const [paths, setPaths] = useState<string[]>(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
      return Array.isArray(stored) ? stored.filter((p): p is string => typeof p === 'string') : []
    } catch {
      return []
    }
  })
  return [paths, next => {
    setPaths(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* storage unavailable: kept for this visit only */ }
  }]
}
