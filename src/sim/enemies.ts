import { add, clamp, cylinder, move, obstacle, unit } from './collision'
import { PLAYER_RADIUS, ROBOT } from './constants'
import type { EnemyState, SimState } from './types'

const zero = { x: 0, y: 0, z: 0 }

export function spawnWave(wave: number) {
  const enemies: EnemyState[] = []
  function robot(kind: EnemyState['kind'], x: number, z: number) {
    enemies.push({ kind, pos: { x, y: 0, z }, hp: { Scout: 60, Trooper: 120, Heavy: 240 }[kind],
      patrol: x > 0 ? -1 : 1, knockback: { x: 0, y: 0, z: 0 }, hitFlashTimer: 0,
      fireCooldown: 0.7 + enemies.length * 0.33, telegraphTimer: 0 })
  }
  robot('Scout', 0, 1)
  robot('Scout', -9, -2)
  if (wave < 3) robot('Scout', 10, 2)
  robot('Trooper', 7, -9)
  robot('Trooper', -5, -11)
  if (wave >= 2) {
    robot('Trooper', 15, -3)
    robot('Heavy', -15, -2)
  }
  if (wave === 3) robot('Heavy', 2, -7)
  return enemies
}

export function updateEnemies(s: SimState, dt: number) {
  const p = s.player
  for (let i = s.bolts.length - 1; i >= 0; i--) {
    const bolt = s.bolts[i], { pos, velocity } = bolt
    const d = unit(velocity), travel = Math.hypot(velocity.x, velocity.y, velocity.z)*dt
    const wall = obstacle(pos, d), contact = cylinder(pos, d, p.pos, PLAYER_RADIUS, 1.9)
    if (travel < Math.min(wall, contact)) {
      bolt.pos = add(pos, velocity, dt)
      continue
    }
    s.bolts.splice(i, 1)
    if (contact < wall) {
      p.hp = Math.max(0, p.hp - 8)
      p.damageFlashTimer = 0.26
    }
  }
  for (const e of s.enemies) {
    e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt)
    const v = add(p.pos, e.pos, -1), toward = unit(v), distance = Math.hypot(v.x, v.z)
    const heavy = e.kind === 'Heavy', speed = heavy ? 1.2 : e.kind === 'Scout' ? 3 : 1.8
    const blocked = obstacle({ ...e.pos, y: 1 }, toward) < distance
    const side = { x: -toward.z, y: 0, z: toward.x }
    const advance = blocked ? 0.25 : clamp((distance-9)/3, -1, 1)
    const dir = add(zero, toward, advance)
    const delta = add(dir, side, e.patrol * (blocked ? 1 : 0.6))
    const before = { ...e.pos }
    move(e.pos, add(add(zero, delta, speed*dt), e.knockback, 5*dt), ROBOT[e.kind].radius)
    e.knockback = add(zero, e.knockback, Math.exp(-14*dt))
    if (dt && Math.hypot(e.pos.x-before.x, e.pos.z-before.z) < speed*dt*0.2) e.patrol *= -1
    if (!e.telegraphTimer) {
      e.fireCooldown -= dt
      if (!blocked && e.fireCooldown <= 0) e.telegraphTimer = 0.48
      continue
    }
    e.telegraphTimer = Math.max(0, e.telegraphTimer - dt)
    if (e.telegraphTimer) continue
    e.fireCooldown = heavy ? 3 : 2.4
    const pos = { ...e.pos, y: ROBOT[e.kind].height * 0.72 }
    const aim = unit(add({ ...p.pos, y: 1 }, pos, -1))
    for (const offset of heavy ? [-0.15, 0, 0.15] : [0]) {
      const velocity = unit(add(aim, side, offset))
      s.bolts.push({ pos, velocity: add(zero, velocity, heavy ? 8 : 10) })
    }
  }
}
