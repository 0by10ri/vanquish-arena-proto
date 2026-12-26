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
  evadeDir: Vec; aiming: boolean; meleeLunge: number
  hp: number; maxHp: number; damageFlashTimer: number
}

export interface EnemyState {
  kind: 'Scout' | 'Trooper' | 'Heavy'; pos: Vec; hp: number; patrol: number
  telegraphTimer: number; fireCooldown: number
  knockback: Vec; hitFlashTimer: number
}
export interface EnemyBolt { pos: Vec; velocity: Vec }
export type SimEvent =
  | { type: 'waveClear'; wave: number }
  | { type: 'melee'; at: Vec }
  | { type: 'shot'; from: Vec; to: Vec }
  | { type: 'hit' | 'destroy'; at: Vec; weak: boolean }

export interface SimState {
  phase: AppPhase; player: PlayerState; enemies: EnemyState[]; bolts: EnemyBolt[]
  wave: number; totalWaves: 3; timeScale: number
  elapsed: number; score: number; events: SimEvent[]; cameraDistance: number
}
