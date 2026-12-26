import { expect, it } from 'vitest'
import { GameAudio } from './audio'

it('toggles mute on the title screen before audio is unlocked', () => {
  const audio = new GameAudio()
  expect(audio.muted).toBe(false)
  audio.toggle()
  expect(audio.muted).toBe(true)
  audio.toggle()
  expect(audio.muted).toBe(false)
})
