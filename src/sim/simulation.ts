import { AR_SCALE, BOOST_SPEED, DAMAGE, EVADE_SPEED, FIRE_RATE, MAX_EN, PLAYER_RADIUS, ROBOT, SPEED, WEAK_MULT } from './constants'
import { add, clamp, move, obstacle, shoot, unit, view } from './collision'
import { updateEnergy } from './energy'
import type { EnemyState, InputFrame, SimState, Vec } from './types'

const zero = () => ({ x: 0, y: 0, z: 0 })
function robot(kind: EnemyState['kind'], x: number, z: number): EnemyState {
  return { kind, pos: { x, y: 0, z }, hp: kind === 'Scout' ? 60 : 120,
    patrol: x > 0 ? -1 : 1, knockback: zero(), hitFlashTimer: 0 }
}

export function createInitialSimState(): SimState {
  return {
    phase: 'Title', elapsed: 0, score: 0, events: [], bolts: [], cameraDistance: 4.4,
    player: {
      pos: { x: 0, y: 0, z: 17 }, yaw: 0, pitch: -0.06,
      energy: MAX_EN, condition: 'Normal', recovery: 0, regenDelay: 0,
      boostActive: false, arActive: false, blockBoost: false, blockAim: false,
      shotCooldown: 0, meleeCooldown: 0, evadeCooldown: 0, evadeTime: 0, evadeDir: zero()
    },
    enemies: [robot('Scout', 0, 1), robot('Scout', -9, -2), robot('Trooper', 7, -9), robot('Trooper', -5, -11)]
  }
}

export function resetSimState(state: SimState) {
  Object.assign(state, createInitialSimState())
  state.phase = 'Active'
}

function hit(s: SimState, e: EnemyState, at: Vec, weak: boolean, damage: number) {
  e.hp -= damage * (weak ? WEAK_MULT : 1)
  e.hitFlashTimer = 0.08
  e.knockback = unit(add(e.pos, s.player.pos, -1))
  s.events.push({ type: 'hit', at, weak })
  if (e.hp <= 0) {
    s.score += e.kind === 'Scout' ? 100 : 200
    s.enemies.splice(s.enemies.indexOf(e), 1)
    s.events.push({ type: 'destroy', at, weak })
  }
}

export function stepSimulation(s: SimState, input: InputFrame, rawDt: number) {
  s.events.length = 0
  if (s.phase !== 'Active' || !Number.isFinite(rawDt) || rawDt < 0) return
  const dt = Math.min(rawDt, 0.05), p = s.player
  s.elapsed += dt
  p.yaw += input.dx * 0.002
  p.pitch = clamp(p.pitch - input.dy * 0.002, -1.2, 1.1)
  p.shotCooldown = Math.max(0, p.shotCooldown - dt)
  p.meleeCooldown = Math.max(0, p.meleeCooldown - dt)
  p.evadeCooldown = Math.max(0, p.evadeCooldown - dt)
  const melee = updateEnergy(p, input, dt)
  const worldDt = dt * (p.arActive ? AR_SCALE : 1)
  const forward = { x: Math.sin(p.yaw), y: 0, z: -Math.cos(p.yaw) }
  const right = { x: -forward.z, y: 0, z: forward.x }
  const moving = input.forward || input.right
  const dir = moving ? unit(add(add(zero(), forward, input.forward), right, input.right)) : forward
  if (input.evade && !p.evadeCooldown) {
    p.evadeDir = dir
    p.evadeTime = 0.16
    p.evadeCooldown = 0.65
  }
  const speed = p.boostActive ? BOOST_SPEED : moving ? SPEED : 0
  const burst = Math.min(p.evadeTime, worldDt)
  move(p.pos, add(add(zero(), p.evadeDir, burst * EVADE_SPEED), dir, speed * (worldDt-burst)), PLAYER_RADIUS)
  p.evadeTime -= burst
  const limit = view(p, s.cameraDistance).limit
  s.cameraDistance = Math.min(limit, s.cameraDistance + (limit-s.cameraDistance) * (1-Math.exp(-9*dt)))

  for (const bolt of s.bolts) bolt.pos = add(bolt.pos, bolt.velocity, worldDt)
  for (const e of s.enemies) {
    e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt)
    const before = e.pos.x
    const patrol = e.patrol * (e.kind === 'Scout' ? 2.4 : 1.3)
    move(e.pos, add({ x: patrol*worldDt, y: 0, z: 0 }, e.knockback, 5*worldDt), ROBOT[e.kind].radius)
    e.knockback = add(zero(), e.knockback, Math.exp(-14*worldDt))
    if (worldDt && (before === e.pos.x || e.pos.x * e.patrol > 16)) e.patrol *= -1
  }
  if (melee) {
    p.meleeCooldown = 0.55
    for (const e of [...s.enemies]) {
      const v = add(e.pos, p.pos, -1), dist = Math.hypot(v.x, v.z)
      const at = { ...e.pos, y: 1 }
      if (dist <= 3 && v.x*forward.x + v.z*forward.z >= 0 && obstacle({ ...p.pos, y: 1 }, unit(v)) >= dist) {
        hit(s, e, at, false, 80)
      }
    }
  }
  if (input.fire && p.shotCooldown <= 1e-8) {
    p.shotCooldown = 1 / FIRE_RATE
    const shot = shoot(p, s.cameraDistance, s.enemies)
    if (shot) {
      s.events.push({ type: 'shot', from: shot.muzzle, to: shot.point })
      if (shot.enemy) hit(s, shot.enemy, shot.point, shot.weak, DAMAGE)
    }
  }
  if (!s.enemies.length) s.phase = 'Victory'
}
