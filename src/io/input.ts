import type { InputFrame } from '../sim/types'

import { STICK_RADIUS, TouchController, type TouchRole } from './touch'

export type InputMode = 'desktop' | 'touch'

export class Input {
  private currentMode: InputMode = matchMedia('(pointer: coarse)').matches ? 'touch' : 'desktop'
  get mode(): InputMode { return this.currentMode }
  private touch = new TouchController()
  private surface = document.querySelector<HTMLElement>('#touch')!
  private knob = document.querySelector<HTMLElement>('#knob')!
  private captured = new Map<number, HTMLButtonElement | null>()
  private keys = new Set<string>()
  private dx = 0
  private dy = 0
  private fire = false
  private aim = false
  private tap = false
  private evade = false
  private melee = false
  private listeners = new AbortController()

  constructor(canvas: HTMLCanvasElement, pause: () => void, restart: (mode: InputMode) => void,
    locked: () => void, failed: () => void) {
    const opts = { signal: this.listeners.signal }
    const active = () => this.mode === 'desktop' && document.pointerLockElement === canvas
    const interrupt = () => { this.clear(); pause() }
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === canvas) locked()
      else if (this.mode === 'desktop') interrupt()
    }, opts)
    document.addEventListener('pointerlockerror', failed, opts)
    window.addEventListener('blur', interrupt, opts)
    window.addEventListener('orientationchange', interrupt, opts)
    document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt() }, opts)

    const surface = this.surface, stick = surface.querySelector<HTMLElement>('#stick')!
    const touching = (e: PointerEvent) => this.mode === 'touch' && !surface.hidden && e.pointerType === 'touch'
    surface.addEventListener('contextmenu', e => e.preventDefault(), opts)
    surface.querySelector('#pause')!.addEventListener('click', () => { if (!surface.hidden) interrupt() }, opts)
    surface.addEventListener('pointerdown', e => {
      if (!touching(e) || this.captured.has(e.pointerId)) return
      const target = e.target as Element
      const button = target.closest<HTMLButtonElement>('[data-role]')
      if (!button && target.closest('#pause')) return interrupt()
      const { pointerId, clientX: x, clientY: y } = e
      try { surface.setPointerCapture(pointerId) } catch {}
      this.captured.set(pointerId, button)
      if (button) {
        this.touch.down(pointerId, button.dataset.role as TouchRole, x, y)
        button.classList.add('active')
      } else if (x < surface.clientWidth * 0.45) {
        const rect = stick.getBoundingClientRect()
        this.touch.down(pointerId, 'stick', x, y, { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 })
      } else this.touch.down(pointerId, 'aim', x, y)
      this.drawStick()
    }, opts)
    surface.addEventListener('pointermove', e => {
      if (!touching(e)) return
      this.touch.move(e.pointerId, e.clientX, e.clientY)
      this.drawStick()
    }, opts)
    const release = (e: PointerEvent) => {
      const button = this.captured.get(e.pointerId)
      if (!this.captured.delete(e.pointerId)) return
      if (button && ![...this.captured.values()].includes(button)) button.classList.remove('active')
      if (e.type === 'pointerup') this.touch.up(e.pointerId)
      else this.touch.cancel(e.pointerId)
      this.drawStick()
    }
    surface.addEventListener('pointerup', release, opts)
    surface.addEventListener('pointercancel', release, opts)
    surface.addEventListener('lostpointercapture', release, opts)

    window.addEventListener('keydown', e => {
      if (e.repeat) return
      if (e.code === 'KeyR') return restart(this.mode)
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
      if (!active()) return
      if (e.button === 0) this.fire = false
      if (e.button === 2) this.aim = false
    }, opts)
  }

  private drawStick() {
    this.knob.style.transform = `translate(${this.touch.knobX * STICK_RADIUS}px, ${this.touch.knobY * STICK_RADIUS}px)`
  }

  setMode(mode: InputMode) {
    this.clear()
    this.currentMode = mode
    this.surface.hidden = mode !== 'touch'
  }

  sample(): InputFrame {
    if (this.mode === 'touch') return this.touch.sample()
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
    this.dx = this.dy = 0
    this.tap = this.evade = this.melee = false
    for (const [id, button] of this.captured) {
      button?.classList.remove('active')
      try { this.surface.releasePointerCapture(id) } catch {}
    }
    this.captured.clear()
    this.touch.reset()
    this.drawStick()
    this.surface.hidden = true
  }

  dispose() { this.clear(); this.listeners.abort() }
}
