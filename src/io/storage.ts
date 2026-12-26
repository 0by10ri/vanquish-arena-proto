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
  const persisted = loadRecords()
  records.bestScore = Math.max(persisted.bestScore, records.bestScore, s.score)
  const times = [persisted.bestClearTime, records.bestClearTime, s.phase === 'Victory' ? s.elapsed : null]
    .filter((time): time is number => time !== null && Number.isFinite(time) && time >= 0)
  records.bestClearTime = times.length ? Math.min(...times) : null
  try { localStorage.setItem(key, JSON.stringify(records)) } catch { /* Keep session records. */ }
}
