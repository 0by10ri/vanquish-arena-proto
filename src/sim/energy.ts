import { AR_DRAIN, BOOST_DRAIN, COMBINED_DRAIN, MAX_EN, MELEE_COST, RECOVERY, REGEN_DELAY, REGEN_RATE } from './constants'
import type { InputFrame, PlayerState } from './types'

export function updateEnergy(p: PlayerState, input: InputFrame, dt: number) {
  p.aiming = input.aim
  p.energy = Math.max(0, Math.min(MAX_EN, p.energy))
  if (p.condition === 'Overheated') {
    p.boostActive = p.arActive = false
    p.recovery = Math.max(0, p.recovery - dt)
    if (!p.recovery) {
      p.condition = 'Normal'
      p.energy = MAX_EN
      p.blockBoost = input.boost
      p.blockAim = input.aim
    }
    return false
  }
  p.blockBoost &&= input.boost
  p.blockAim &&= input.aim
  p.boostActive = input.boost && !p.blockBoost
  p.arActive = input.aim && !p.blockAim && (p.boostActive || p.evadeTime > 0)
  const melee = input.melee && !p.meleeCooldown && p.energy >= MELEE_COST
  const drain = p.boostActive ? (p.arActive ? COMBINED_DRAIN : BOOST_DRAIN) : p.arActive ? AR_DRAIN : 0
  if (drain || melee) {
    p.energy = Math.max(0, p.energy - drain * dt - (melee ? MELEE_COST : 0))
    p.regenDelay = REGEN_DELAY
  } else if (p.energy > 0) {
    p.energy = Math.min(MAX_EN, p.energy + REGEN_RATE * Math.max(0, dt - p.regenDelay))
    p.regenDelay = Math.max(0, p.regenDelay - dt)
  }
  if (!p.energy) {
    p.condition = 'Overheated'
    p.recovery = RECOVERY
    p.boostActive = p.arActive = false
  }
  return melee
}
