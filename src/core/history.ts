import type { Mark } from './geometry.ts'

export type History = { past: Mark[][]; present: Mark[]; future: Mark[][] }
export type Edit = 'reset' | 'undo' | 'redo' | Mark[]
export const initialHistory: History = { past: [], present: [], future: [] }

export function editHistory(state: History, edit: Edit): History {
  const { past, present, future } = state
  if (edit === 'reset') return initialHistory
  if (edit === 'undo') {
    if (!past.length) return state
    return { past: past.slice(0, -1), present: past[past.length - 1], future: [present, ...future] }
  }
  if (edit === 'redo') {
    if (!future.length) return state
    return { past: [...past, present], present: future[0], future: future.slice(1) }
  }
  return { past: [...past.slice(-99), present], present: edit, future: [] }
}
