import type { TSESTree } from '@typescript-eslint/typescript-estree'
import type { Issue } from '../types.js'

const ROOTS = new Set(['test', 'describe', 'it'])
const MODIFIERS = new Set(['describe', 'serial', 'parallel'])

/** `test.describe.serial` as ['test', 'describe', 'serial'], or null when the chain has anything but plain names. */
function chain(node: TSESTree.Node): string[] | null {
  if (node.type === 'Identifier') return [node.name]
  if (node.type !== 'MemberExpression' || node.computed || node.property.type !== 'Identifier') return null
  const head = chain(node.object)
  return head ? [...head, node.property.name] : null
}

export function playwrightTestOnly(node: TSESTree.Node): Issue[] {
  if (node.type !== 'CallExpression') return []
  const names = chain(node.callee)
  if (!names || names.length < 2 || names[names.length - 1] !== 'only') return []
  const [root, ...modifiers] = names.slice(0, -1)
  if (!ROOTS.has(root) || !modifiers.every(m => MODIFIERS.has(m))) return []
  return [{
    rule: 'playwright-test-only',
    severity: 'critical',
    message: `${names.join('.')} left in code — all other tests in the file will be skipped in CI`,
    line: node.loc?.start.line ?? 0
  }]
}
