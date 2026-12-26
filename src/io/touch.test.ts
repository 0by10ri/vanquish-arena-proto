import { describe, expect, it } from 'vitest'
import { STICK_RADIUS, TouchController } from './touch'

describe('virtual stick', () => {
  it('remaps radial tilt continuously outside the deadzone', () => {
    const t = new TouchController()
    t.down(1, 'stick', 0, 0)
    for (const radius of [0, 0.14, 0.15]) {
      t.move(1, radius * STICK_RADIUS, 0)
      expect(t.sample()).toMatchObject({ right: 0, forward: 0 })
    }
    for (const tilt of [0.001, 0.25, 0.5, 0.75, 1]) {
      const distance = (0.15 + tilt * 0.85) * STICK_RADIUS
      t.move(1, distance * 0.6, -distance * 0.8)
      const frame = t.sample()
      expect(frame.right).toBeCloseTo(tilt * 0.6, 8)
      expect(frame.forward).toBeCloseTo(tilt * 0.8, 8)
    }
  })

  it('clamps diagonals to the unit circle around the supplied center', () => {
    const t = new TouchController()
    t.down(1, 'stick', 110, -80, { x: 10, y: 20 })
    const { right, forward } = t.sample()
    expect(right).toBeCloseTo(Math.SQRT1_2)
    expect(forward).toBeCloseTo(Math.SQRT1_2)
  })
})

describe('touch ownership', () => {
  it('isolates five simultaneous contacts through out-of-order releases', () => {
    const t = new TouchController()
    t.down(1, 'stick', 0, 0)
    t.move(1, 0, -STICK_RADIUS)
    t.down(2, 'aim', 0, 0)
    t.down(3, 'boost', 0, 0)
    t.down(4, 'fire', 0, 0)
    t.down(5, 'evade', 0, 0)
    t.move(2, 10, 0)
    expect(t.sample()).toMatchObject({ forward: 1, dx: 17, boost: true, fire: true, evade: true })
    t.up(3)
    expect(t.sample()).toMatchObject({ forward: 1, boost: false, fire: true, evade: false })
    t.up(1)
    t.up(5)
    t.move(2, 20, 0)
    expect(t.sample()).toMatchObject({ forward: 0, fire: true, dx: 17 })
    t.up(4)
    t.up(2)
    expect(t.sample()).toEqual(new TouchController().sample())
  })

  it('holds boost until the last pointer releases', () => {
    const t = new TouchController()
    t.down(1, 'boost', 0, 0)
    t.down(2, 'boost', 0, 0)
    t.up(1)
    expect(t.sample().boost).toBe(true)
    t.up(2)
    expect(t.sample().boost).toBe(false)
  })

  it('ignores duplicate IDs, unknown events and a competing stick', () => {
    const t = new TouchController()
    t.down(1, 'stick', 0, 0)
    t.down(1, 'fire', 0, 0)
    t.down(2, 'stick', 100, 100)
    t.move(1, STICK_RADIUS, 0)
    t.move(2, 0, 100)
    t.move(3, 10, 10)
    t.up(3)
    t.cancel(4)
    expect(t.sample()).toMatchObject({ right: 1, forward: 0, fire: false, dx: 0, dy: 0 })
  })

  it('uses one look owner and rebases to the latest secondary coordinates', () => {
    const t = new TouchController()
    t.down(1, 'aim', 0, 0)
    t.down(2, 'fire', 100, 100)
    t.move(1, 10, -10)
    t.move(2, 150, 200)
    expect(t.sample()).toMatchObject({ dx: 17, dy: -17 })
    t.up(1)
    expect(t.sample()).toMatchObject({ dx: 0, dy: 0 })
    t.move(2, 151, 201)
    expect(t.sample()).toMatchObject({ dx: 0, dy: 0 })
    t.move(2, 152, 200)
    expect(t.sample()).toMatchObject({ dx: 3.4, dy: 0 })
  })

  it.each(['aimBtn', 'boost'] as const)('allows dragging while holding %s', role => {
    const t = new TouchController()
    t.down(1, role, 0, 0)
    t.move(1, 0, 10)
    const key = role === 'aimBtn' ? 'aim' : 'boost'
    expect(t.sample()).toMatchObject({ [key]: true, dy: 17 })
    t.up(1)
    expect(t.sample()[key]).toBe(false)
  })
})

describe('tap latches', () => {
  it.each(['fire', 'melee', 'evade'] as const)('delivers a quick %s once unless cancelled', role => {
    const t = new TouchController()
    t.down(1, role, 0, 0)
    t.up(1)
    expect(t.sample()[role]).toBe(true)
    expect(t.sample()[role]).toBe(false)
    t.down(1, role, 0, 0)
    t.cancel(1)
    expect(t.sample()[role]).toBe(false)
  })

  it('resets holds, stick, look deltas and pending taps', () => {
    const t = new TouchController()
    t.down(1, 'stick', 50, 50, { x: 0, y: 0 })
    t.down(2, 'aimBtn', 0, 0)
    t.move(2, 10, 10)
    t.down(3, 'boost', 0, 0)
    t.down(4, 'fire', 0, 0)
    t.down(5, 'melee', 0, 0)
    t.up(5)
    t.reset()
    expect(t.sample()).toEqual(new TouchController().sample())
    t.down(1, 'aim', 0, 0)
    t.move(1, 10, 0)
    expect(t.sample().dx).toBe(17)
  })
})
