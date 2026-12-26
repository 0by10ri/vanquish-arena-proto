import * as T from 'three'
import type { SimState } from '../sim/types'

export class Effects {
  private material = new T.MeshBasicMaterial({ side: T.DoubleSide })
  private sparks = new T.InstancedMesh(new T.BoxGeometry(), this.material, 192)
  private matrix = new T.Matrix4()
  private bolts = new T.InstancedMesh(new T.SphereGeometry(0.14, 10, 8), new T.MeshBasicMaterial({ color: 0xffcc68 }), 64)
  private glow = new T.InstancedMesh(new T.SphereGeometry(0.26, 10, 8), new T.MeshBasicMaterial({
    color: 0xff3412, transparent: true, opacity: 0.62, blending: T.AdditiveBlending, depthWrite: false
  }), 64)
  private rings = new T.InstancedMesh(new T.RingGeometry(0.94, 1, 48), new T.MeshBasicMaterial({
    color: 0x38e8ff, side: T.DoubleSide, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false
  }), 1)
  private particles = Array.from({ length: 192 }, () => ({
    pose: new T.Object3D(), velocity: new T.Vector3(), life: 0, color: new T.Color()
  }))
  private ring = new T.Object3D()
  private ringLife = 0
  private cursor = 0
  private trail = 0

  constructor(scene: T.Scene) {
    this.ring.rotation.x = -Math.PI/2
    this.glow.instanceMatrix = this.bolts.instanceMatrix
    for (const mesh of [this.sparks, this.bolts, this.glow, this.rings]) {
      mesh.frustumCulled = false
      scene.add(mesh)
    }
  }

  private particle(color: number, life: number) {
    const fx = this.particles[this.cursor++ % this.particles.length]
    fx.life = life
    fx.color.setHex(color)
    fx.pose.rotation.set(0, 0, 0)
    fx.pose.scale.setScalar(0.08)
    return fx
  }

  update(s: SimState, dt: number) {
    const p = s.player
    this.glow.count = this.bolts.count = Math.min(this.bolts.instanceMatrix.count, s.bolts.length)
    for (let i = 0; i < this.bolts.count; i++) {
      const { x, y, z } = s.bolts[i].pos
      this.bolts.setMatrixAt(i, this.matrix.makeTranslation(x, y, z))
    }
    this.bolts.instanceMatrix.needsUpdate = true
    if (p.boostActive && dt && (this.trail -= dt) <= 0) {
      this.trail = 0.025
      for (const side of [-1, 1]) {
        const fx = this.particle(Math.random() < 0.7 ? 0x29faff : 0xff931b, 0.21)
        const x = -Math.sin(p.yaw), z = Math.cos(p.yaw)
        fx.pose.position.set(p.pos.x+x+side*z*0.25, 0.45, p.pos.z+z-side*x*0.25)
        fx.velocity.randomDirection().multiplyScalar(2)
        fx.velocity.x += x*6
        fx.velocity.z += z*6
      }
    }
    for (const event of s.events) {
      if (event.type === 'waveClear') continue
      if (event.type === 'melee') {
        this.ring.position.copy(event.at)
        this.ringLife = 0.32
      } else if (event.type === 'shot') {
        const fx = this.particle(0xffbf48, 0.055)
        fx.velocity.setScalar(0)
        fx.pose.position.copy(event.from).lerp(event.to, 0.5)
        fx.pose.scale.set(0.024, 0.024, fx.pose.position.distanceTo(event.to)*2)
        fx.pose.lookAt(event.to.x, event.to.y, event.to.z)
      } else {
        const count = event.type === 'destroy' ? 24 : event.weak ? 12 : 5
        for (let i = 0; i < count; i++) {
          const fx = this.particle(event.weak ? (i%2 ? 0xff3020 : 0xffdf35) : 0xff8822, count === 24 ? 0.36 : 0.2)
          fx.pose.position.copy(event.at)
          fx.velocity.randomDirection().multiplyScalar(3 + Math.random()*6)
        }
      }
    }
    this.rings.count = this.ringLife > 0 ? 1 : 0
    if (this.ringLife > 0) {
      this.rings.material.opacity = 0.85 * (this.ringLife / 0.32)
      this.ring.scale.setScalar(0.3 + (0.32-this.ringLife)*10)
      this.ring.updateMatrix()
      this.rings.setMatrixAt(0, this.ring.matrix)
      this.rings.instanceMatrix.needsUpdate = true
      this.ringLife -= dt
    }
    this.sparks.count = 0
    for (const fx of this.particles) {
      if (fx.life <= 0) continue
      fx.pose.updateMatrix()
      this.sparks.setMatrixAt(this.sparks.count, fx.pose.matrix)
      this.sparks.setColorAt(this.sparks.count++, fx.color)
      fx.pose.position.addScaledVector(fx.velocity, dt)
      fx.life -= dt
    }
    this.sparks.instanceMatrix.needsUpdate = true
    if (this.sparks.instanceColor) this.sparks.instanceColor.needsUpdate = true
  }

  reset() {
    this.cursor = this.trail = this.ringLife = 0
    for (const fx of this.particles) fx.life = 0
    this.sparks.count = this.rings.count = this.glow.count = this.bolts.count = 0
  }

  dispose() {
    for (const mesh of [this.sparks, this.bolts, this.glow, this.rings]) {
      mesh.geometry.dispose()
      mesh.dispose()
    }
    this.material.dispose()
    this.bolts.material.dispose()
    this.glow.material.dispose()
    this.rings.material.dispose()
  }
}
