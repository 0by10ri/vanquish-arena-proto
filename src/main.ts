import './style.css'
import { GameAudio } from './io/audio'
import { loadRecords, recordRun } from './io/storage'
import { Input, type InputMode } from './io/input'
import { ArenaScene } from './render/scene'
import { createInitialSimState, resetSimState, stepSimulation } from './sim/simulation'
import { createHud } from './ui/hud'

class GameApp {
  private canvas = document.querySelector('canvas')!
  private state = createInitialSimState()
  private audio = new GameAudio()
  private records = loadRecords()
  private hud = createHud(document.querySelector('main')!, (restart, mode) => this.start(restart, mode), this.records, this.audio)
  private scene?: ArenaScene
  private input?: Input
  private lastTimestamp?: number
  private raf = 0
  private generation = 0
  private pending?: { restart: boolean; generation: number }
  private lost = false
  private destroyed = false
  private notice = ''

  constructor() {
    try {
      this.scene = new ArenaScene(this.canvas, lost => {
        this.lost = lost
        if (lost) this.pause()
        else this.resize()
      })
    } catch {
      this.hud(this.state, 'WebGL 2 unavailable. Enable hardware acceleration and reload.', true, matchMedia('(pointer: coarse)').matches ? 'touch' : 'desktop')
      return
    }
    this.input = new Input(this.canvas, this.pause, mode => this.start(true, mode), this.locked, this.failed)
    window.addEventListener('resize', this.resize)
    window.addEventListener('keydown', this.mute)
    this.raf = requestAnimationFrame(this.frame)
  }

  private mute = (e: KeyboardEvent) => {
    if (!e.repeat && e.code === 'KeyM') this.audio.toggle()
  }

  private resize = () => this.scene?.resize()

  private start(restart: boolean, mode: InputMode) {
    if (this.destroyed || this.lost || !this.scene || (this.pending && mode === 'desktop')) return
    this.audio.unlock()
    this.input?.clear()
    this.notice = ''
    const generation = ++this.generation
    if (mode === 'touch') {
      this.pending = undefined
      if (document.pointerLockElement) document.exitPointerLock()
      return this.activate(restart, mode)
    }
    this.pending = { restart, generation }
    if (document.pointerLockElement === this.canvas) return this.locked()
    try {
      Promise.resolve(this.canvas.requestPointerLock()).catch(() => {
        if (generation === this.generation) this.failed()
      })
    } catch { this.failed() }
  }

  private failed = () => {
    if (!this.pending) return
    this.pending = undefined
    this.notice = 'Mouse capture failed. Click the button to try again.'
  }

  private locked = () => {
    if (!this.pending || this.pending.generation !== this.generation) {
      document.exitPointerLock()
      return
    }
    const { restart } = this.pending
    this.pending = undefined
    this.activate(restart, 'desktop')
  }

  private activate(restart: boolean, mode: InputMode) {
    if (restart) {
      resetSimState(this.state)
      this.scene?.reset()
    }
    this.state.phase = 'Active'
    this.lastTimestamp = undefined
    this.input?.setMode(mode)
  }

  private pause = () => {
    if (this.state.phase === 'Active') this.state.phase = 'Paused'
    this.endActiveSession()
  }

  private endActiveSession() {
    this.audio.silence()
    this.generation++
    this.pending = undefined
    this.input?.clear()
    if (document.pointerLockElement === this.canvas) document.exitPointerLock()
  }

  private frame = (timestamp: number) => {
    if (this.destroyed) return
    const s = this.state
    const dt = s.phase === 'Active' ? Math.min(0.05, (timestamp-(this.lastTimestamp ?? timestamp))/1000) : 0
    this.lastTimestamp = timestamp
    if (s.phase === 'Active') {
      stepSimulation(s, this.input!.sample(), dt)
      this.audio.update(s)
      if (this.state.phase !== 'Active') {
        recordRun(this.records, s)
        this.endActiveSession()
      }
    }
    if (!this.lost) this.scene!.render(s, dt)
    s.events.length = 0
    this.hud(s, this.lost ? 'Graphics context lost. Waiting for restoration…' : this.notice, this.lost || !!this.pending, this.input!.mode)
    this.raf = requestAnimationFrame(this.frame)
  }

  destroy() {
    if (this.destroyed) return
    this.destroyed = true
    this.pause()
    cancelAnimationFrame(this.raf)
    window.removeEventListener('resize', this.resize)
    window.removeEventListener('keydown', this.mute)
    this.audio.dispose()
    this.input?.dispose()
    this.scene?.dispose()
    document.querySelector('main')!.replaceChildren()
  }
}

const app = new GameApp()
import.meta.hot?.dispose(() => app.destroy())
