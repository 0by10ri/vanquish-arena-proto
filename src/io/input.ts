import type { InputFrame } from '../sim/types'

export class Input {
  private keys = new Set<string>()
  private dx = 0
  private dy = 0
  private fire = false
  private aim = false
  private tap = false
  private evade = false
  private melee = false
  private listeners = new AbortController()

  constructor(canvas: HTMLCanvasElement, pause: () => void, restart: () => void,
    locked: () => void, failed: () => void) {
    const opts = { signal: this.listeners.signal }
    const active = () => document.pointerLockElement === canvas
    const interrupt = () => { this.clear(); pause() }
    document.addEventListener('pointerlockchange', () => {
      if (active()) locked()
      else interrupt()
    }, opts)
    document.addEventListener('pointerlockerror', failed, opts)
    window.addEventListener('blur', interrupt, opts)
    document.addEventListener('visibilitychange', interrupt, opts)
    window.addEventListener('keydown', e => {
      if (e.repeat) return
      if (e.code === 'KeyR') return restart()
      if (e.code === 'Escape' || e.code === 'KeyP') return interrupt()
      if (!active()) return
      this.keys.add(e.code)
      if (e.code === 'Space') this.evade = true
      if (e.code === 'KeyF' || e.code === 'KeyE') this.melee = true
    }, opts)
    window.addEventListener('keyup', e => this.keys.delete(e.code), opts)
    document.addEventListener('mousemove', e => {
      if (active()) { this.dx += e.movementX; this.dy += e.movementY }
    }, opts)
    canvas.addEventListener('contextmenu', e => e.preventDefault(), opts)
    canvas.addEventListener('mousedown', e => {
      if (!active()) return
      if (e.button === 0) this.fire = this.tap = true
      if (e.button === 2) this.aim = true
    }, opts)
    window.addEventListener('mouseup', e => {
      if (e.button === 0) this.fire = false
      if (e.button === 2) this.aim = false
    }, opts)
  }

  sample(): InputFrame {
    const key = (code: string) => this.keys.has(code)
    const frame = {
      forward: +key('KeyW') - +key('KeyS'), right: +key('KeyD') - +key('KeyA'),
      boost: key('ShiftLeft') || key('ShiftRight'), dx: this.dx, dy: this.dy,
      fire: this.fire || this.tap, aim: this.aim, evade: this.evade, melee: this.melee
    }
    this.dx = this.dy = 0
    this.tap = this.evade = this.melee = false
    return frame
  }

  clear() {
    this.keys.clear()
    this.fire = this.aim = false
    this.sample()
  }

  dispose() { this.listeners.abort() }
}
