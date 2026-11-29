/**
 * Path globs supplied by API clients: `**` matches anything, `*` anything but `/`, `?` one character but `/`.
 * Matched by tracking the set of reachable pattern positions, so the cost is bounded by pattern length times
 * path length. No regular expression is built from client input (backtracking there blocked the event loop).
 */
export const MAX_GLOBS = 50
export const MAX_GLOB_LENGTH = 200
/** All globs together: with the path limit this bounds the work per endpoint. */
export const MAX_TOTAL_GLOB_LENGTH = 1000
/** Longer paths are treated as matching: the globs block data from leaving the server, so give up on the safe side. */
export const MAX_PATH_LENGTH = 500

type Token = { kind: 'literal'; char: string } | { kind: 'one' } | { kind: 'star' } | { kind: 'globstar' }

function tokenize(glob: string): Token[] {
  const out: Token[] = []
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]
    if (c === '*' && glob[i + 1] === '*') { out.push({ kind: 'globstar' }); i++ }
    else if (c === '*') out.push({ kind: 'star' })
    else if (c === '?') out.push({ kind: 'one' })
    else out.push({ kind: 'literal', char: c })
  }
  return out
}

function matches(tokens: Token[], path: string): boolean {
  let current = new Uint8Array(tokens.length + 1)
  // A wildcard may match nothing, so reaching it also reaches the position after it.
  const reach = (set: Uint8Array, i: number) => {
    while (!set[i]) {
      set[i] = 1
      const t = tokens[i]
      if (!t || (t.kind !== 'star' && t.kind !== 'globstar')) return
      i++
    }
  }
  reach(current, 0)
  for (const c of path) {
    const next = new Uint8Array(tokens.length + 1)
    for (let i = 0; i < tokens.length; i++) {
      if (!current[i]) continue
      const t = tokens[i]
      if (t.kind === 'globstar' || (t.kind === 'star' && c !== '/')) reach(next, i)
      else if ((t.kind === 'one' && c !== '/') || (t.kind === 'literal' && t.char === c)) reach(next, i + 1)
    }
    current = next
  }
  return current[tokens.length] === 1
}

export function compileGlobs(globs: string[]): (path: string) => boolean {
  const compiled = globs.map(tokenize)
  return path => compiled.length > 0 && (path.length > MAX_PATH_LENGTH || compiled.some(t => matches(t, path)))
}
