import * as T from 'three'
import { ARENA_COVERS, BOUND } from '../sim/constants'
import { view } from '../sim/collision'
import type { SimState } from '../sim/types'
import { Entities } from './entities'

export class ArenaScene {
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(68, 1, 0.08, 125)
  private entities = new Entities(this.scene)
  private reduced = matchMedia('(prefers-reduced-motion: reduce)')
  private grid = new T.GridHelper(52, 26, 0x38bade, 0x345675)
  private listeners = new AbortController()

  constructor(canvas: HTMLCanvasElement, context: (lost: boolean) => void) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true })
    const opts = { signal: this.listeners.signal }
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); context(true) }, opts)
    canvas.addEventListener('webglcontextrestored', () => context(false), opts)
    const scene = this.scene, box = this.entities.box.bind(this.entities)
    scene.background = new T.Color('#0c1524')
    scene.fog = new T.Fog(scene.background, 22, 68)
    const sun = new T.DirectionalLight(0xffedde, 2.5)
    sun.position.set(10, 18, 6)
    const rim = new T.DirectionalLight(0x44c8ff, 0.9)
    rim.position.set(-10, 12, -8)
    scene.add(new T.HemisphereLight(0xdaf6ff, 0x7794bb, 1.8), sun, rim, this.grid)
    box(scene, '#16263a', 0, -0.11, 0, 52, 0.2, 52)
    for (const side of [-1, 1]) {
      const edge = side * (BOUND+0.25)
      box(scene, '#273951', edge, 3, 0, 0.5, 6, 53)
      box(scene, '#273951', 0, 3, edge, 52, 6, 0.5)
      box(scene, '#22cfff', edge, 4, 0, 0.54, 0.08, 52, true)
      box(scene, '#22cfff', 0, 4, edge, 52, 0.08, 0.54, true)
    }
    for (const { x, z, width, height, depth } of ARENA_COVERS) {
      box(scene, '#435770', x, height/2, z, width, height, depth)
      box(scene, '#1c293b', x, height-0.23, z, width+0.04, 0.4, depth+0.04)
      box(scene, x > 0 ? '#ff971a' : '#18deff', x, height-0.25, z, width+0.06, 0.08, depth+0.06, true)
    }
    this.resize()
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.renderer.domElement
    if (!w || !h) return
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w/h
    this.camera.updateProjectionMatrix()
  }

  render(s: SimState, dt: number) {
    const p = s.player, c = this.camera
    const { camera, direction } = view(p, s.cameraDistance)
    c.position.copy(camera)
    c.lookAt(camera.x+direction.x, camera.y+direction.y, camera.z+direction.z)
    c.fov += ((p.aiming ? 54 : p.boostActive && !this.reduced.matches ? 86 : 68)-c.fov) * (1-Math.exp(-10*dt))
    c.updateProjectionMatrix()
    this.entities.update(s, dt, this.reduced.matches)
    this.renderer.render(this.scene, c)
  }

  reset() { this.camera.fov = 68; this.entities.reset() }

  dispose() {
    this.listeners.abort()
    this.grid.dispose()
    this.entities.dispose()
    this.renderer.dispose()
  }
}
