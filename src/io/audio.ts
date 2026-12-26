import type { SimState } from '../sim/types'

export class GameAudio {
  muted = false
  private ctx?: AudioContext
  private filter!: BiquadFilterNode
  private master!: GainNode
  private hum!: OscillatorNode
  private thrust!: GainNode
  private voices = new Set<OscillatorNode>()
  private hot = false

  unlock() {
    let ctx = this.ctx
    try {
      if (!ctx) {
        if (!window.AudioContext) return
        ctx = new AudioContext()
        const filter = ctx.createBiquadFilter(), master = ctx.createGain()
        master.gain.value = this.muted ? 0 : 0.28
        filter.connect(master).connect(ctx.destination)
        const hum = ctx.createOscillator(), thrust = ctx.createGain()
        hum.type = 'sawtooth'
        thrust.gain.value = 0
        hum.connect(thrust).connect(filter)
        hum.start()
        this.filter = filter
        this.master = master
        this.hum = hum
        this.thrust = thrust
        this.ctx = ctx
      }
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    } catch {
      this.ctx = undefined
      try { void ctx?.close().catch(() => {}) } catch { /* Audio unavailable. */ }
    }
  }

  toggle() {
    if (!this.ctx || this.ctx.state === 'closed') return
    this.unlock()
    if (!this.ctx) return
    this.muted = !this.muted
    this.master.gain.value = this.muted ? 0 : 0.28
  }

  private tone(from: number, to: number, seconds: number, type: OscillatorType = 'sine') {
    const ctx = this.ctx
    if (!ctx || ctx.state === 'closed' || this.muted || this.voices.size >= 12) return
    const osc = ctx.createOscillator(), gain = ctx.createGain(), now = ctx.currentTime
    osc.type = type
    osc.frequency.setValueAtTime(from, now).exponentialRampToValueAtTime(to, now+seconds)
    gain.gain.setValueAtTime(0.42, now).exponentialRampToValueAtTime(0.001, now+seconds)
    osc.connect(gain).connect(this.filter)
    this.voices.add(osc)
    osc.onended = () => { this.voices.delete(osc); osc.disconnect(); gain.disconnect() }
    osc.start()
    osc.stop(now+seconds)
  }

  update(s: SimState) {
    if (!this.ctx || this.ctx.state === 'closed') return
    const p = s.player, now = this.ctx.currentTime, hot = p.condition === 'Overheated'
    this.filter.frequency.setTargetAtTime(p.arActive ? 950 : 16000, now, 0.04)
    this.hum.frequency.setTargetAtTime(p.arActive ? 48 : 92, now, 0.05)
    this.thrust.gain.setTargetAtTime(s.phase === 'Active' && p.boostActive ? 0.12 : 0, now, 0.03)
    if (hot && !this.hot) this.tone(740, 240, 0.6, 'square')
    this.hot = hot
    for (const e of s.events) {
      if (e.type === 'shot') this.tone(560, 65, 0.1, 'sawtooth')
      if (e.type === 'hit' && e.weak) this.tone(1800, 2300, 0.16)
      if (e.type === 'melee') this.tone(300, 32, 0.28, 'triangle')
      if (e.type === 'destroy') this.tone(145, 22, 0.42, 'sawtooth')
      if (e.type === 'waveClear') this.tone(660, 1320, 0.7)
    }
  }

  silence() {
    if (this.ctx && this.ctx.state !== 'closed') this.thrust.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02)
  }

  dispose() {
    if (!this.ctx || this.ctx.state === 'closed') return
    for (const voice of this.voices) { voice.stop(); voice.disconnect() }
    this.voices.clear()
    this.hum.stop()
    this.hum.disconnect()
    this.thrust.disconnect()
    this.filter.disconnect()
    this.master.disconnect()
    void this.ctx.close().catch(() => {})
    this.ctx = undefined
  }
}
