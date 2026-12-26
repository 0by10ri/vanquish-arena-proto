export type AppPhase = 'Title' | 'Active' | 'Paused' | 'Victory' | 'GameOver'
export type CombatCondition = 'Normal' | 'Overheated'
export type Vec = { x: number; y: number; z: number }
export type CoverBox = { x: number; z: number; width: number; depth: number; height: number }

export interface InputFrame {
  forward: number; right: number; dx: number; dy: number
  boost: boolean; aim: boolean; evade: boolean; melee: boolean; fire: boolean
}

export interface PlayerState {
  pos: Vec; yaw: number; pitch: number
  energy: number; condition: CombatCondition; recovery: number; regenDelay: number
  boostActive: boolean; arActive: boolean; blockBoost: boolean; blockAim: boolean
  shotCooldown: number; meleeCooldown: number; evadeCooldown: number; evadeTime: number
  evadeDir: Vec
}

export interface EnemyState {
  kind: 'Scout' | 'Trooper'; pos: Vec; hp: number; patrol: number
  knockback: Vec; hitFlashTimer: number
}
export interface EnemyBolt { pos: Vec; velocity: Vec }
export type SimEvent =
  | { type: 'shot'; from: Vec; to: Vec }
  | { type: 'hit' | 'destroy'; at: Vec; weak: boolean }

export interface SimState {
  phase: AppPhase; player: PlayerState; enemies: EnemyState[]; bolts: EnemyBolt[]
  elapsed: number; score: number; events: SimEvent[]; cameraDistance: number
}
