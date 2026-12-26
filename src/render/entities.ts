import * as T from 'three'
import { Effects } from './effects'
import { ROBOT } from '../sim/constants'
import type { EnemyState, SimState } from '../sim/types'

export class Entities {
  private cube = new T.BoxGeometry()
  private ball = new T.SphereGeometry(1, 16, 12)
  private materials = new Map<string, T.MeshStandardMaterial>()
  private player = new T.Group()
  private jets = new T.Group()
  private robots: { root: T.Group; kind: EnemyState['kind']; armor: T.Mesh[]; eye: T.Mesh; color: string }[] = []
  private effects: Effects
  private flash = this.paint('#ffffff', true)

  private paint(color: string, lit = false) {
    const key = color + lit
    let material = this.materials.get(key)
    if (!material) {
      material = new T.MeshStandardMaterial({ color, roughness: 0.48, metalness: 0.32,
        emissive: lit ? color : 0, emissiveIntensity: 1.5 })
      this.materials.set(key, material)
    }
    return material
  }

  box(parent: T.Object3D, color: string, x: number, y: number, z: number,
    w: number, h: number, d: number, lit = false) {
    const mesh = new T.Mesh(this.cube, this.paint(color, lit))
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    parent.add(mesh)
    return mesh
  }

  constructor(private scene: T.Scene) {
    const p = this.player, white = '#d7efff', dark = '#1d3043', cyan = '#18eaff'
    scene.add(p)
    p.add(this.jets)
    this.box(p, dark, 0, 1.07, 0, 0.58, 0.72, 0.38)
    this.box(p, white, 0, 1.33, 0, 0.73, 0.32, 0.48)
    this.box(p, white, 0, 1.71, 0, 0.4, 0.44, 0.43)
    this.box(p, cyan, 0, 1.69, 0.22, 0.26, 0.05, 0.04, true)
    this.box(p, dark, 0.43, 1.35, -0.53, 0.19, 0.25, 1.25)
    for (const side of [-1, 1]) {
      this.box(p, white, side*0.2, 0.44, 0, 0.29, 0.86, 0.34).rotation.x = side*0.16
      this.box(p, white, side*0.46, 1.33, -0.09, 0.26, 0.35, 0.48)
      this.box(p, dark, side*0.24, 1.24, 0.29, 0.24, 0.64, 0.24)
      this.box(p, cyan, side*0.24, 1.24, 0.42, 0.09, 0.4, 0.03, true)
      this.box(this.jets, cyan, side*0.24, 1.12, 0.92, 0.12, 0.12, 1.1, true)
    }
    this.effects = new Effects(scene)
    for (const kind of ['Scout', 'Trooper', 'Heavy'] as const) {
      for (let i = 0; i < (kind === 'Heavy' ? 2 : 3); i++) this.robot(kind)
    }
  }

  private robot(kind: EnemyState['kind']) {
    const root = new T.Group(), { radius: r, height: h, core } = ROBOT[kind]
    const heavy = kind === 'Heavy', color = heavy ? '#69355c' : '#a64a36'
    const armor = [this.box(root, color, 0, h*0.64, 0, r*(heavy ? 1.9 : 1.5), h*0.65, r*1.35)]
    for (const side of [-1, 1]) {
      this.box(root, '#293447', side*r*0.45, h*0.22, 0, r*0.49, h*0.44, r)
      armor.push(this.box(root, color, side*r*0.92, h*0.72, 0, r*0.52, kind === 'Scout' ? 0.23 : 0.97, r))
      if (heavy) {
        this.box(root, '#293447', side*r, h*0.88, 0, 0.82, 0.5, 1.5)
        armor.push(this.box(root, color, side*0.82, h, 0, 0.58, 0.86, 1.14))
      }
      this.box(root, '#ff6620', side*r*0.92, h*0.73, r*0.51, 0.1, 0.18, 0.05, true)
    }
    const eye = new T.Mesh(this.ball, this.paint(heavy ? '#ff1588' : '#ff5a10', true))
    eye.position.y = h
    eye.scale.setScalar(core)
    root.add(eye)
    this.scene.add(root)
    this.robots.push({ root, kind, armor, eye, color })
  }

  update(s: SimState, dt: number, reduced = false) {
    const p = s.player
    this.player.position.copy(p.pos)
    this.player.position.y = p.boostActive ? -0.18 : 0
    this.player.rotation.set(p.boostActive ? -0.58 : 0, -p.yaw, 0, 'YXZ')
    this.jets.visible = p.boostActive
    this.jets.scale.z = p.boostActive && !reduced ? 1.05 + 0.2*Math.sin(s.elapsed*72) : 1
    for (const model of this.robots) model.root.visible = false
    for (const e of s.enemies) {
      const model = this.robots.find(m => !m.root.visible && m.kind === e.kind)!
      model.root.visible = true
      model.root.position.copy(e.pos)
      model.root.lookAt(p.pos.x, 0, p.pos.z)
      model.eye.material = e.telegraphTimer ? this.flash : this.paint(e.kind === 'Heavy' ? '#ff1588' : '#ff5a10', true)
      model.eye.scale.setScalar(ROBOT[e.kind].core * (e.telegraphTimer ? 1.4 : 1))
      for (const part of model.armor) part.material = e.hitFlashTimer ? this.flash : this.paint(model.color)
    }
    this.effects.update(s, dt)
  }

  reset() {
    this.effects.reset()
    for (const model of this.robots) model.root.visible = false
  }

  dispose() {
    this.effects.dispose()
    this.cube.dispose()
    this.ball.dispose()
    for (const material of this.materials.values()) material.dispose()
  }
}
