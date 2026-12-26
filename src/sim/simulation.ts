import { AR_SCALE, BOOST_SPEED, DAMAGE, EVADE_SPEED, FIRE_RATE, MAX_EN, PLAYER_RADIUS, SPEED, WEAK_MULT } from './constants'
import { add, clamp, move, obstacle, shoot, unit, view } from './collision'
import { spawnWave, updateEnemies } from './enemies'
import { updateEnergy } from './energy'
import type { EnemyState, InputFrame, SimState, Vec } from './types'

const zero = () => ({ x: 0, y: 0, z: 0 })

export function createInitialSimState(): SimState {
  return {
    phase: 'Title', elapsed: 0, score: 0, events: [], bolts: [], cameraDistance: 4.4,
    wave: 1, totalWaves: 3, timeScale: 1,
    player: {
      hp: 100, maxHp: 100, damageFlashTimer: 0, aiming: false, meleeLunge: 0,
      pos: { x: 0, y: 0, z: 17 }, yaw: 0, pitch: -0.06,
      energy: MAX_EN, condition: 'Normal', recovery: 0, regenDelay: 0,
      boostActive: false, arActive: false, blockBoost: false, blockAim: false,
      shotCooldown: 0, meleeCooldown: 0, evadeCooldown: 0, evadeTime: 0, evadeDir: zero()
    },
    enemies: spawnWave(1)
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
    s.score += { Scout: 100, Trooper: 200, Heavy: 400 }[e.kind]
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
  const shotRemaining = p.shotCooldown > 0 ? p.shotCooldown - dt : 0
  p.shotCooldown = Math.max(0, shotRemaining)
  p.meleeCooldown = Math.max(0, p.meleeCooldown - dt)
  p.evadeCooldown = Math.max(0, p.evadeCooldown - dt)
  p.damageFlashTimer = Math.max(0, p.damageFlashTimer - dt)
  const forward = { x: Math.sin(p.yaw), y: 0, z: -Math.cos(p.yaw) }
  const right = { x: -forward.z, y: 0, z: forward.x }
  const moving = input.forward || input.right
  const dir = moving ? unit(add(add(zero(), forward, input.forward), right, input.right)) : forward
  if (input.evade && !p.evadeCooldown) {
    p.evadeDir = dir
    p.evadeTime = 0.16
    p.evadeCooldown = 0.65
  }
  const melee = updateEnergy(p, input, dt)
  s.timeScale = p.arActive ? AR_SCALE : 1
  const worldDt = dt * s.timeScale
  if (melee) {
    p.meleeLunge = 0.12
    p.meleeCooldown = 0.55
    s.events.push({ type: 'melee', at: { ...p.pos, y: 0.15 } })
  }
  const mag = Math.min(1, Math.hypot(input.forward, input.right))
  const speed = p.boostActive ? BOOST_SPEED : moving ? SPEED * mag : 0
  const burst = Math.min(p.evadeTime, worldDt)
  move(p.pos, add(add(zero(), p.evadeDir, burst * EVADE_SPEED), dir, speed * (worldDt-burst)), PLAYER_RADIUS)
  p.evadeTime -= burst
  if (!p.evadeTime && !p.boostActive) {
    p.arActive = false
    s.timeScale = 1
  }
  const lunge = Math.min(p.meleeLunge, worldDt)
  if (lunge) move(p.pos, add(zero(), forward, 16*lunge), PLAYER_RADIUS)
  p.meleeLunge -= lunge
  const limit = view(p, s.cameraDistance).limit
  s.cameraDistance = Math.min(limit, s.cameraDistance + (limit-s.cameraDistance) * (1-Math.exp(-9*dt)))

  updateEnemies(s, worldDt)
  if (melee) {
    for (const e of [...s.enemies]) {
      const v = add(e.pos, p.pos, -1), dist = Math.hypot(v.x, v.z)
      const at = { ...e.pos, y: 1 }
      if (dist <= 3 && v.x*forward.x + v.z*forward.z >= 0 && obstacle({ ...p.pos, y: 1 }, unit(v)) >= dist) {
        hit(s, e, at, false, 120)
        e.knockback = add(zero(), e.knockback, 8)
      }
    }
  }
  if (input.fire && p.shotCooldown <= 1e-8) {
    p.shotCooldown = 1 / FIRE_RATE + shotRemaining
    const shot = shoot(p, s.cameraDistance, s.enemies)
    if (shot) {
      s.events.push({ type: 'shot', from: shot.muzzle, to: shot.point })
      if (shot.enemy) hit(s, shot.enemy, shot.point, shot.weak, DAMAGE)
    }
  }
  if (p.hp <= 0) s.phase = 'GameOver'
  else if (!s.enemies.length) {
    s.bolts.length = 0
    s.events.push({ type: 'waveClear', wave: s.wave })
    if (s.wave === s.totalWaves) s.phase = 'Victory'
    else s.enemies = spawnWave(++s.wave)
  }
}
