import { describe, expect, it } from 'vitest'
import { shoot, view } from './collision'
import { BOOST_DRAIN, BOOST_SPEED, MAX_EN, MELEE_COST, PLAYER_RADIUS, SPEED } from './constants'
import { createInitialSimState, resetSimState, stepSimulation } from './simulation'
import type { InputFrame } from './types'

const idle: InputFrame = { forward: 0, right: 0, dx: 0, dy: 0, boost: false, aim: false, evade: false, melee: false, fire: false }
function run() {
  const s = createInitialSimState()
  resetSimState(s)
  return s
}

describe('movement speed', () => {
  it.each([
    [0.5, 0, false, SPEED / 2],
    [1, 0, false, SPEED],
    [1, 1, false, SPEED],
    [0.5, 0, true, BOOST_SPEED]
  ] as const)('forward %s, right %s, boost %s', (forward, right, boost, speed) => {
    const s = run(), { x, z } = s.player.pos
    stepSimulation(s, { ...idle, forward, right, boost }, 0.04)
    expect(Math.hypot(s.player.pos.x - x, s.player.pos.z - z)).toBeCloseTo(speed * 0.04)
  })
})

describe('time and energy', () => {
  it.each([NaN, -1, Infinity, 5])('bounds dt %s', dt => {
    const s = run()
    stepSimulation(s, { ...idle, boost: true }, dt)
    expect(s.player.pos.z).toBeCloseTo(17 - (dt === 5 ? BOOST_SPEED*0.05 : 0))
    expect(JSON.stringify(s)).not.toContain('null')
  })

  it.each([30, 60, 144])('integrates movement, drain and cooldowns at %i FPS', fps => {
    const s = run(), p = s.player
    p.evadeCooldown = p.shotCooldown = p.meleeCooldown = 0.8
    for (let i = 0; i < fps/2; i++) stepSimulation(s, { ...idle, boost: true }, 1/fps)
    expect(p.pos.z).toBeCloseTo(17 - BOOST_SPEED/2)
    expect(p.energy).toBeCloseTo(MAX_EN - BOOST_DRAIN/2)
    for (const cooldown of [p.evadeCooldown, p.shotCooldown, p.meleeCooldown]) expect(cooldown).toBeCloseTo(0.3)
    p.shotCooldown = 0
    let shots = 0
    for (let i = 0; i < fps; i++) {
      stepSimulation(s, { ...idle, fire: true }, 1/fps)
      if (s.events.some(event => event.type === 'shot')) shots++
    }
    expect(shots).toBe(10)
  })

  it('separates ADS from boost and evade AR', () => {
    const s = run(), aim = { ...idle, aim: true }
    stepSimulation(s, aim, 0.04)
    expect(s.player.aiming).toBe(true)
    expect(s.timeScale).toBe(1)
    expect(s.player.energy).toBe(MAX_EN)
    stepSimulation(s, { ...aim, evade: true }, 0.04)
    expect(s.timeScale).toBe(0.25)
    expect(s.player.arActive).toBe(true)
    for (let i = 0; i < 17; i++) stepSimulation(s, aim, 0.04)
    expect(s.player.arActive).toBe(false)
    expect(s.timeScale).toBe(1)
  })

  it('depletes combined AR immediately and preserves overheat across pause', () => {
    const s = run(), p = s.player, held = { ...idle, boost: true, aim: true }
    p.energy = 2
    stepSimulation(s, held, 0.04)
    expect(s.timeScale).toBe(0.25)
    stepSimulation(s, held, 0.04)
    expect(s.timeScale).toBe(1)
    expect(p.condition).toBe('Overheated')
    stepSimulation(s, held, 0.05)
    const remaining = p.recovery
    s.phase = 'Paused'
    stepSimulation(s, idle, 0.05)
    expect(p.recovery).toBe(remaining)
    s.phase = 'Active'
    stepSimulation(s, held, 0.05)
    expect(p.recovery).toBeCloseTo(remaining-0.05)
    expect(p.boostActive || p.arActive).toBe(false)
    for (let i = 0; i < 62; i++) stepSimulation(s, held, 0.05)
    expect(p.condition).toBe('Normal')
    expect(p.boostActive || p.arActive).toBe(false)
    stepSimulation(s, idle, 0.01)
    stepSimulation(s, held, 0.01)
    expect(p.arActive).toBe(true)
  })

  it('rejects underfunded melee and executes exact-cost once before lockout', () => {
    const s = run(), p = s.player, melee = { ...idle, melee: true }
    p.energy = MELEE_COST-1
    stepSimulation(s, melee, 0.02)
    expect(p.meleeCooldown).toBe(0)
    expect(s.events).toEqual([])
    p.energy = MELEE_COST
    s.enemies[0].pos.z = 15
    stepSimulation(s, melee, 0.02)
    expect(s.events.filter(e => e.type === 'melee')).toHaveLength(1)
    expect(s.score).toBe(100)
    expect(p.meleeLunge).toBeGreaterThan(0)
    expect(p.energy).toBe(0)
    expect(p.condition).toBe('Overheated')
    stepSimulation(s, melee, 0.02)
    expect(s.events).toEqual([])
  })
})

describe('collision', () => {
  it('stops the muzzle ray even when the camera sees around cover', () => {
    const s = run(), p = s.player, e = s.enemies[0]
    p.pos = { x: 6.7, y: 0, z: 9 }
    p.pitch = -0.08
    e.pos = { x: view(p, 4.4).camera.x, y: 0, z: 0 }
    expect(e.pos.x).toBeGreaterThan(7.5)
    const shot = shoot(p, 4.4, [e])!
    expect(shot.enemy).toBeUndefined()
    expect(shot.point.z).toBeCloseTo(7)
  })

  it('prioritizes a visible core overlapping the body', () => {
    const s = run(), p = s.player, e = s.enemies[0]
    p.pitch = -0.069
    e.pos.x = view(p, 4.4).camera.x
    const shot = shoot(p, 4.4, [e])!
    expect(shot.enemy).toBe(e)
    expect(shot.weak).toBe(true)
  })

  it('cannot boost through thin cover at maximum dt', () => {
    const s = run()
    s.player.pos.x = 6
    for (let i = 0; i < 25; i++) stepSimulation(s, { ...idle, boost: true }, 0.05)
    expect(s.player.pos.z).toBeCloseTo(7+PLAYER_RADIUS)
  })

  it('sweeps bolts against cover before player and slows them during AR', () => {
    const s = run()
    s.player.pos.x = 6
    s.bolts.push({ pos: { x: 6, y: 1, z: 1 }, velocity: { x: 0, y: 0, z: 400 } })
    stepSimulation(s, idle, 0.05)
    expect(s.player.hp).toBe(100)
    expect(s.bolts).toHaveLength(0)
    s.bolts.push({ pos: { x: 6, y: 1, z: 10 }, velocity: { x: 0, y: 0, z: 400 } })
    stepSimulation(s, { ...idle, boost: true, aim: true }, 0.04)
    expect(s.bolts[0].pos.z).toBeCloseTo(14)
    stepSimulation(s, idle, 0.04)
    expect(s.player.hp).toBeLessThan(100)
  })
})

describe('run lifecycle', () => {
  it('clears three escalating waves, retiring projectiles each time', () => {
    const s = run()
    for (const counts of [[3, 2, 0], [3, 3, 1], [2, 3, 2]]) {
      expect(['Scout', 'Trooper', 'Heavy'].map(kind => s.enemies.filter(e => e.kind === kind).length)).toEqual(counts)
      const wave = s.wave
      s.enemies.length = 0
      s.bolts.push({ pos: { x: 0, y: 1, z: 1 }, velocity: { x: 1, y: 0, z: 0 } })
      stepSimulation(s, idle, 0.01)
      expect(s.events).toContainEqual({ type: 'waveClear', wave })
      expect(s.bolts).toHaveLength(0)
    }
    expect(s.phase).toBe('Victory')
  })

  it('ends at zero HP', () => {
    const s = run()
    s.player.hp = 0
    stepSimulation(s, idle, 0.01)
    expect(s.phase).toBe('GameOver')
  })

  it('gives simultaneous death precedence and resets the entire run', () => {
    const s = run()
    s.wave = 3
    s.enemies.length = 1
    s.enemies[0].pos.z = 15
    s.player.hp = 1
    s.bolts.push({ pos: { x: 0, y: 1, z: 16 }, velocity: { x: 0, y: 0, z: 12 } },
      { pos: { x: 2, y: 1, z: 1 }, velocity: { x: 1, y: 0, z: 0 } })
    stepSimulation(s, { ...idle, melee: true }, 0.05)
    expect(s.enemies).toHaveLength(0)
    expect(s.phase).toBe('GameOver')
    resetSimState(s)
    expect(s).toEqual({ ...createInitialSimState(), phase: 'Active' })
  })
})
