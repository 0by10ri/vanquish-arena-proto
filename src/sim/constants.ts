import type { CoverBox } from './types'

export const BOUND = 26, PLAYER_RADIUS = 0.6
export const SPEED = 7.5, BOOST_SPEED = 18.5, EVADE_SPEED = 22, AR_SCALE = 0.25
export const MAX_EN = 100, BOOST_DRAIN = 24, AR_DRAIN = 18, COMBINED_DRAIN = 38
export const MELEE_COST = 40, REGEN_DELAY = 0.65, REGEN_RATE = 30, RECOVERY = 3
export const FIRE_RATE = 10, DAMAGE = 20, WEAK_MULT = 2.2
export const ARENA_COVERS: CoverBox[] = [-1, 1].flatMap(side => [
  { x: side * 6, z: 6, width: 3, depth: 2, height: 2.8 },
  { x: side * 12, z: -6, width: 3, depth: 4, height: 4 },
  { x: side * 4, z: -15, width: 4, depth: 2, height: 2 },
  { x: side * 18, z: 13, width: 2, depth: 3, height: 4 }
])
export const ROBOT = {
  Scout: { radius: 0.54, height: 1.45, core: 0.3 },
  Heavy: { radius: 1.12, height: 2.35, core: 0.48 },
  Trooper: { radius: 0.78, height: 1.95, core: 0.36 }
}
