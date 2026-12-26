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

function mergeRecords(a: Records, b: Records): Records {
  const times = [a.bestClearTime, b.bestClearTime]
    .filter((time): time is number => time !== null && Number.isFinite(time) && time >= 0)
  return {
    bestScore: Math.max(a.bestScore, b.bestScore),
    bestClearTime: times.length ? Math.min(...times) : null,
  }
}

export function recordRun(records: Records, s: SimState) {
  if (s.phase !== 'Victory' && s.phase !== 'GameOver') return
  Object.assign(records, mergeRecords(records, {
    bestScore: s.score,
    bestClearTime: s.phase === 'Victory' ? s.elapsed : null,
  }))

  function persist() {
    const persisted = loadRecords()
    const merged = mergeRecords(persisted, records)
    Object.assign(records, merged)
    if (merged.bestScore !== persisted.bestScore || merged.bestClearTime !== persisted.bestClearTime) {
      try { localStorage.setItem(key, JSON.stringify(merged)) } catch { /* Keep session records. */ }
    }
  }

  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    navigator.locks.request(key, () => persist()).catch(() => persist())
  } else {
    persist()
  }
}
