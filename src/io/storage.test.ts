import { afterEach, expect, it, vi } from 'vitest'
import { createInitialSimState } from '../sim/simulation'
import { loadRecords, recordRun } from './storage'

afterEach(() => { vi.unstubAllGlobals() })

it('preserves a newer victory when a stale tab records a lower-scoring GameOver', () => {
  const data = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  })
  const tab1 = loadRecords(), tab2 = loadRecords()
  const s = createInitialSimState()
  recordRun(tab1, { ...s, phase: 'Victory', score: 900, elapsed: 75 })
  recordRun(tab2, { ...s, phase: 'GameOver', score: 200, elapsed: 30 })

  const expected = { bestScore: 900, bestClearTime: 75 }
  expect(tab2).toEqual(expected)
  expect(loadRecords()).toEqual(expected)
})
