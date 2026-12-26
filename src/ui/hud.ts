import { MAX_EN, RECOVERY } from '../sim/constants'
import type { SimState } from '../sim/types'

import type { InputMode } from '../io/input'
import type { Records } from '../io/storage'
import type { GameAudio } from '../io/audio'

export function createHud(root: HTMLElement, action: (restart: boolean, mode: InputMode) => void, records: Records, audio: GameAudio) {
  root.innerHTML = `
    <div class="shade"></div>
    <div class="damage"></div>
    <header><span>Wave <b></b></span><span>Units <b></b></span><span>Score <b></b></span><time></time>
      <label>HP <progress aria-label="Health"></progress></label><span id="sound"></span></header>
    <div class="sight">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <path id="arc" d="M13 62 A39 39 0 0 0 87 62" pathLength="100"/>
        <use href="#arc" stroke-dasharray="100"/>
        <path class="cross" d="M37 50h8m10 0h8M50 37v8m0 10v8M49 50h2"/>
      </svg><strong></strong>
    </div>
    <div id="touch" hidden>
      <div id="stick"><div id="knob"></div></div>
      <div class="actions">
        <button type="button" data-role="aimBtn">AIM / AR</button>
        <button type="button" data-role="melee">MELEE</button>
        <button type="button" data-role="boost">BOOST</button>
        <button type="button" data-role="fire">SHOOT</button>
        <button type="button" data-role="evade">EVADE</button>
      </div>
      <button type="button" id="pause">PAUSE</button>
    </div>
    <section><article>
      <small>ARS &nbsp; / &nbsp; TRAINING ARENA &nbsp; 01</small>
      <h1></h1><p></p>
      <div class="controls">WASD move · Shift slide · Space evade<br>Mouse fire / aim · Aim + slide or evade for AR · F / E melee<br>P / Esc pause · R restart</div>
      <p id="records"></p>
      <button type="button" id="start"></button>
      <button type="button" id="mute"></button>
    </article></section>`
  const [wave, units, score] = root.querySelectorAll('b')
  const time = root.querySelector('time')!, gauge = root.querySelector('use')!
  const label = root.querySelector('strong')!, title = root.querySelector('h1')!
  const panel = root.querySelector('section')!, message = root.querySelector('p')!
  const button = root.querySelector<HTMLButtonElement>('#start')!
  const mute = root.querySelector<HTMLButtonElement>('#mute')!, sound = root.querySelector('#sound')!
  const hp = root.querySelector('progress')!, best = root.querySelector('#records')!
  const canvas = document.querySelector('canvas')!
  canvas.tabIndex = -1
  let previous = ''
  mute.onclick = () => audio.toggle()
  const controls = root.querySelector('.controls')!, desktopHints = controls.innerHTML
  const touchHints = 'Left stick move · Drag right / buttons to aim · Hold BOOST + AIM/AR for slow-mo · SHOOT / EVADE / MELEE'
  if (matchMedia('(pointer: coarse)').matches) controls.textContent = touchHints
  let currentMode: InputMode = 'desktop'
  let lastPointerType = ''
  button.onpointerdown = e => { lastPointerType = e.pointerType }
  button.onpointercancel = button.onkeydown = () => { lastPointerType = '' }
  button.onclick = () => {
    const mode = lastPointerType === 'touch' ? 'touch' : 'desktop'
    currentMode = mode
    root.classList.toggle('touch', currentMode === 'touch')
    controls.innerHTML = currentMode === 'touch' ? touchHints : desktopHints
    lastPointerType = ''
    action(previous !== 'Paused', mode)
  }
  return (s: SimState, notice = '', unavailable = false) => {
    const p = s.player, hot = p.condition === 'Overheated', active = s.phase === 'Active'
    root.classList.toggle('playing', active)
    root.classList.toggle('ar', active && p.arActive)
    root.classList.toggle('hot', hot)
    root.classList.toggle('low', p.energy < 25)
    wave.textContent = `${s.wave}/${s.totalWaves}`
    hp.max = p.maxHp
    hp.value = p.hp
    root.style.setProperty('--damage', String(p.damageFlashTimer/0.26))
    sound.textContent = audio.muted ? 'M:Off' : 'M:On'
    mute.textContent = audio.muted ? 'Unmute (M)' : 'Mute (M)'
    units.textContent = String(s.enemies.length)
    score.textContent = String(s.score).padStart(5, '0')
    const seconds = Math.floor(s.elapsed)
    time.textContent = `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`
    gauge.style.strokeDashoffset = String(100 * (hot ? p.recovery/RECOVERY : 1-p.energy/MAX_EN))
    label.textContent = hot ? 'OVERHEAT' : `${p.arActive ? 'AR' : 'EN'} ${Math.ceil(p.energy)}`
    panel.inert = active
    const changed = previous !== s.phase
    previous = s.phase
    if (s.phase === 'Active') {
      if (changed) canvas.focus()
      return
    }
    best.textContent = `Best score ${records.bestScore} · Best clear time ${records.bestClearTime === null ? '—' : records.bestClearTime.toFixed(2)+'s'}`
    title.textContent = { Title: 'Vanquish', Paused: 'Paused', Victory: 'Victory', GameOver: 'Game over' }[s.phase]
    message.textContent = notice || (s.phase === 'Victory' || s.phase === 'GameOver' ? `Wave ${wave.textContent} · ${s.score} points · ${s.elapsed.toFixed(2)}s` : 'Eliminate all robots. Target the glowing cores.')
    const restored = button.disabled && !unavailable
    button.disabled = unavailable
    button.textContent = s.phase === 'Title' ? 'Start' : s.phase === 'Paused' ? 'Resume' : 'Restart'
    if (changed || restored) (unavailable ? mute : button).focus({ preventScroll: true })
  }
}
