import { ARENA_COVERS, BOUND, ROBOT } from './constants'
import type { EnemyState, PlayerState, Vec } from './types'

export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
export const add = (a: Vec, b: Vec, t = 1): Vec => ({ x: a.x + b.x*t, y: a.y + b.y*t, z: a.z + b.z*t })
const dot = (a: Vec, b: Vec) => a.x*b.x + a.y*b.y + a.z*b.z
export const unit = (v: Vec) => {
  const length = Math.hypot(v.x, v.y, v.z) || 1
  return { x: v.x/length, y: v.y/length, z: v.z/length }
}

export function move(pos: Vec, delta: Vec, radius: number) {
  const steps = clamp(Math.ceil(Math.hypot(delta.x, delta.z) / radius), 1, 4)
  for (let i = 0; i < steps; i++) {
    pos.x += delta.x / steps
    pos.z += delta.z / steps
    for (const b of ARENA_COVERS) {
      const x = pos.x - b.x, z = pos.z - b.z, w = b.width/2, d = b.depth/2
      const dx = x - clamp(x, -w, w), dz = z - clamp(z, -d, d)
      const dist = Math.hypot(dx, dz)
      if (dist >= radius) continue
      if (dist) {
        pos.x += dx * (radius/dist - 1)
        pos.z += dz * (radius/dist - 1)
      } else if (w - Math.abs(x) < d - Math.abs(z)) {
        pos.x = b.x + Math.sign(x || 1) * (w + radius)
      } else pos.z = b.z + Math.sign(z || 1) * (d + radius)
    }
    pos.x = clamp(pos.x, radius - BOUND, BOUND - radius)
    pos.z = clamp(pos.z, radius - BOUND, BOUND - radius)
  }
}

function slab(offset: number, dir: number, half: number) {
  if (!dir) return Math.abs(offset) <= half ? [-Infinity, Infinity] : [Infinity, -Infinity]
  const center = -offset / dir, span = half / Math.abs(dir)
  return [center - span, center + span]
}

export function obstacle(o: Vec, d: Vec, pad = 0) {
  let t = Math.min(100, slab(o.x, d.x, BOUND-pad)[1], slab(o.z, d.z, BOUND-pad)[1],
    d.y < 0 ? (pad-o.y)/d.y : Infinity)
  for (const b of ARENA_COVERS) {
    const x = slab(o.x-b.x, d.x, b.width/2+pad)
    const z = slab(o.z-b.z, d.z, b.depth/2+pad)
    const y = slab(o.y-b.height/2, d.y, b.height/2+pad)
    const enter = Math.max(0, x[0], y[0], z[0])
    if (enter <= Math.min(x[1], y[1], z[1])) t = Math.min(t, enter)
  }
  return t
}

export function cylinder(o: Vec, d: Vec, pos: Vec, radius: number, height: number) {
  const v = add(pos, o, -1)
  const a = d.x*d.x + d.z*d.z, b = v.x*d.x + v.z*d.z
  const c = v.x*v.x + v.z*v.z - radius*radius
  const root = Math.sqrt(b*b - a*c)
  const [low, high] = slab(o.y-pos.y-height/2, d.y, height/2)
  const entry = Math.max(0, low, a ? (b-root)/a : c <= 0 ? 0 : Infinity)
  const exit = Math.min(high, a ? (b+root)/a : Infinity)
  return entry <= exit ? entry : Infinity
}

function trace(o: Vec, d: Vec, enemies: EnemyState[]) {
  const wall = obstacle(o, d)
  let t = wall, enemy: EnemyState | undefined, weak = false
  for (const e of enemies) {
    const { radius, height, core } = ROBOT[e.kind]
    const v = add(e.pos, o, -1)
    v.y += height
    const along = dot(v, d), disc = along*along - dot(v, v) + core*core
    const sphere = disc >= 0 && along + Math.sqrt(disc) >= 0 ? Math.max(0, along - Math.sqrt(disc)) : Infinity
    const body = cylinder(o, d, e.pos, radius, height)
    const near = Math.min(body, sphere)
    if (near < t) {
      t = near
      enemy = e
      weak = sphere < wall
    }
  }
  return { point: add(o, d, t), enemy, weak }
}

export function view(p: PlayerState, distance: number) {
  const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw), flat = Math.cos(p.pitch)
  const direction = { x: sin*flat, y: Math.sin(p.pitch), z: -cos*flat }
  const pivot = { ...p.pos, y: 1.7 }
  const boom = unit({ x: cos*0.28-direction.x, y: 0.18-direction.y, z: sin*0.28-direction.z })
  const limit = Math.min(4.4, obstacle(pivot, boom, 0.22))
  const camera = add(pivot, boom, Math.min(distance, limit))
  const muzzle = add({ ...p.pos, y: p.boostActive ? 0.9 : 1.36 }, { x: cos, y: 0, z: sin }, 0.42)
  return { camera, direction, muzzle, limit }
}

export function shoot(p: PlayerState, distance: number, enemies: EnemyState[]) {
  const { camera, direction, muzzle } = view(p, distance)
  const target = trace(camera, direction, enemies).point
  const ray = add(target, muzzle, -1)
  if (dot(ray, direction) <= 1e-5) return
  return { muzzle, ...trace(muzzle, unit(ray), enemies) }
}
