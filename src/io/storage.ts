import type { SimState } from '../sim/types'

const key = 'vanquish-arena-proto:records:v1'
export interface Records { bestScore: number; bestClearTime: number | null }

export function loadRecords(): Records {
  try {
    const { bestScore, bestClearTime } = JSON.parse(localStorage.getItem(key) || '{}')
    if (Number.isSafeInteger(bestScore) && bestScore >= 0 &&
      (bestClearTime === null || (Number.isFinite(bestClearTime) && bestClearTime >= 0))) {
      return { bestScore, bestClearTime }
    }
  } catch { /* Storage unavailable or corrupt. */ }
  return { bestScore: 0, bestClearTime: null }
}

export function recordRun(records: Records, s: SimState) {
  if (s.phase !== 'Victory' && s.phase !== 'GameOver') return
  records.bestScore = Math.max(records.bestScore, s.score)
  if (s.phase === 'Victory') records.bestClearTime = Math.min(records.bestClearTime ?? Infinity, s.elapsed)
  try { localStorage.setItem(key, JSON.stringify(records)) } catch { /* Keep session records. */ }
}
