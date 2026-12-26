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

it('serializes overlapping tab saves and skips a lower-score write under the same lock', async () => {
  const data = new Map<string, string>()
  const setItem = vi.fn((key: string, value: string) => data.set(key, value))
  vi.stubGlobal('localStorage', { getItem: (key: string) => data.get(key) ?? null, setItem })
  let queue = Promise.resolve()
  const request = vi.fn((_key: string, save: () => void) => {
    queue = queue.then(save)
    return queue
  })
  vi.stubGlobal('navigator', { locks: { request } })

  const tab1 = loadRecords(), tab2 = loadRecords()
  const s = createInitialSimState()
  recordRun(tab1, { ...s, phase: 'Victory', score: 900, elapsed: 75 })
  recordRun(tab2, { ...s, phase: 'GameOver', score: 200 })

  expect(tab2).toEqual({ bestScore: 200, bestClearTime: null })
  expect(setItem).not.toHaveBeenCalled()
  await queue
  expect(setItem).toHaveBeenCalledTimes(1)
  const key = setItem.mock.calls[0][0]
  expect(request.mock.calls.map(([name]) => name)).toEqual([key, key])
  expect(tab2).toEqual({ bestScore: 900, bestClearTime: 75 })
  expect(loadRecords()).toEqual(tab2)
})
