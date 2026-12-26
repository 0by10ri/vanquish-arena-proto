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
    if (!window.AudioContext) return
    if (!this.ctx) {
      const ctx = this.ctx = new AudioContext()
      this.filter = ctx.createBiquadFilter()
      this.master = ctx.createGain()
      this.master.gain.value = this.muted ? 0 : 0.28
      this.filter.connect(this.master).connect(ctx.destination)
      this.hum = ctx.createOscillator()
      this.hum.type = 'sawtooth'
      this.thrust = ctx.createGain()
      this.thrust.gain.value = 0
      this.hum.connect(this.thrust).connect(this.filter)
      this.hum.start()
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
  }

  toggle() {
    this.muted = !this.muted
    this.unlock()
    if (this.ctx) this.master.gain.value = this.muted ? 0 : 0.28
  }

  private tone(from: number, to: number, seconds: number, type: OscillatorType = 'sine') {
    const ctx = this.ctx!
    if (this.muted || this.voices.size >= 12) return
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
    if (!this.ctx) return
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
    if (this.ctx) this.thrust.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02)
  }

  dispose() {
    if (!this.ctx) return
    for (const voice of this.voices) { voice.stop(); voice.disconnect() }
    this.voices.clear()
    this.hum.stop()
    this.hum.disconnect()
    this.thrust.disconnect()
    this.filter.disconnect()
    this.master.disconnect()
    void this.ctx.close()
    this.ctx = undefined
  }
}
