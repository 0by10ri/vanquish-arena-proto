import * as T from 'three'
import { ROBOT } from '../sim/constants'
import type { EnemyState, SimState } from '../sim/types'

export class Entities {
  private cube = new T.BoxGeometry()
  private ball = new T.SphereGeometry(1, 16, 12)
  private materials = new Map<string, T.MeshStandardMaterial>()
  private player = new T.Group()
  private jets = new T.Group()
  private robots: { root: T.Group; kind: EnemyState['kind']; armor: T.Mesh[] }[] = []
  private effects: { mesh: T.Mesh; velocity: T.Vector3; life: number }[] = []
  private cursor = 0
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
    for (let i = 0; i < 64; i++) {
      const mesh = this.box(scene, '#ffad38', 0, 0, 0, 1, 1, 1, true)
      mesh.visible = false
      this.effects.push({ mesh, velocity: new T.Vector3(), life: 0 })
    }
  }

  private robot(kind: EnemyState['kind']) {
    const root = new T.Group(), { radius: r, height: h, core } = ROBOT[kind]
    const heavy = kind === 'Trooper'
    const armor = [this.box(root, '#a64a36', 0, h*0.64, 0, r*1.5, h*0.65, r*1.35)]
    for (const side of [-1, 1]) {
      this.box(root, '#293447', side*r*0.45, h*0.22, 0, r*0.49, h*0.44, r)
      armor.push(this.box(root, '#a64a36', side*r*0.92, h*0.72, 0, r*0.52, heavy ? 0.97 : 0.23, r))
      this.box(root, '#ff6620', side*r*0.92, h*0.73, r*0.51, 0.1, 0.18, 0.05, true)
    }
    const eye = new T.Mesh(this.ball, this.paint('#ff5a10', true))
    eye.position.y = h
    eye.scale.setScalar(core)
    root.add(eye)
    this.scene.add(root)
    const model = { root, kind, armor }
    this.robots.push(model)
    return model
  }

  update(s: SimState, dt: number) {
    const p = s.player
    this.player.position.copy(p.pos)
    this.player.rotation.set(p.boostActive ? -0.65 : 0, -p.yaw, 0, 'YXZ')
    this.player.scale.y = p.boostActive ? 0.65 : 1
    this.jets.visible = p.boostActive
    for (const model of this.robots) model.root.visible = false
    for (const e of s.enemies) {
      const model = this.robots.find(m => !m.root.visible && m.kind === e.kind) ?? this.robot(e.kind)
      model.root.visible = true
      model.root.position.copy(e.pos)
      model.root.lookAt(p.pos.x, 0, p.pos.z)
      for (const part of model.armor) part.material = e.hitFlashTimer ? this.flash : this.paint('#a64a36')
    }
    for (const fx of this.effects) {
      if (!fx.mesh.visible) continue
      fx.mesh.position.addScaledVector(fx.velocity, dt)
      fx.mesh.visible = (fx.life -= dt) > 0
    }
    for (const event of s.events) {
      const count = event.type === 'shot' ? 1 : event.type === 'destroy' ? 20 : 6
      for (let i = 0; i < count; i++) {
        const fx = this.effects[this.cursor++ % this.effects.length], mesh = fx.mesh
        mesh.visible = true
        if (event.type === 'shot') {
          fx.life = 0.055
          fx.velocity.setScalar(0)
          mesh.position.copy(event.from).lerp(event.to, 0.5)
          mesh.scale.set(0.024, 0.024, mesh.position.distanceTo(event.to)*2)
          mesh.lookAt(event.to.x, event.to.y, event.to.z)
        } else {
          fx.life = 0.22
          mesh.position.copy(event.at)
          mesh.scale.setScalar(0.08)
          fx.velocity.randomDirection().multiplyScalar(6)
        }
      }
    }
  }

  reset() {
    this.cursor = 0
    for (const fx of this.effects) fx.mesh.visible = false
    for (const model of this.robots) model.root.visible = false
  }

  dispose() {
    this.cube.dispose()
    this.ball.dispose()
    for (const material of this.materials.values()) material.dispose()
  }
}
