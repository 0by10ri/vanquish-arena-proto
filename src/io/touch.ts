import type { InputFrame } from '../sim/types'

export type TouchRole = 'stick' | 'aim' | 'fire' | 'aimBtn' | 'boost' | 'melee' | 'evade'
type Point = { x: number; y: number }
type Contact = Point & { role: TouchRole }
const TOUCH_SENS = 1.7
export const STICK_RADIUS = 52
const canLook = (role: TouchRole) => role === 'aim' || role === 'fire' || role === 'aimBtn' || role === 'boost'

export class TouchController {
  private contacts = new Map<number, Contact>()
  private taps = new Set<Contact>()
  private center?: Point
  private lookId: number | null = null
  private engaged = false
  private dx = 0
  private dy = 0
  knobX = 0
  knobY = 0

  down(id: number, role: TouchRole, x: number, y: number, stickCenter?: Point) {
    if (this.contacts.has(id) || (role === 'stick' && this.center)) return
    const contact = { role, x, y }
    this.contacts.set(id, contact)
    if (role === 'stick') {
      this.center = stickCenter ?? { x, y }
      this.stick(x, y)
    }
    if (canLook(role) && this.lookId === null) this.lookId = id
    if (role === 'fire' || role === 'melee' || role === 'evade') this.taps.add(contact)
  }

  private stick(x: number, y: number) {
    const dx = x - this.center!.x, dy = y - this.center!.y
    const distance = Math.hypot(dx, dy)
    const norm = distance / STICK_RADIUS
    const scale = norm <= 0.15 ? 0 : Math.min(1, (norm - 0.15) / 0.85) / distance
    this.knobX = dx * scale || 0
    this.knobY = dy * scale || 0
  }

  move(id: number, x: number, y: number) {
    const contact = this.contacts.get(id)
    if (!contact) return
    if (contact.role === 'stick') this.stick(x, y)
    if (id === this.lookId) {
      const dx = x - contact.x, dy = y - contact.y
      if (!this.engaged && Math.hypot(dx, dy) < 2) return
      this.engaged = true
      this.dx += dx * TOUCH_SENS
      this.dy += dy * TOUCH_SENS
    }
    contact.x = x
    contact.y = y
  }

  cancel(id: number) {
    const contact = this.contacts.get(id)
    if (!contact) return
    this.taps.delete(contact)
    this.up(id)
  }

  up(id: number) {
    const contact = this.contacts.get(id)
    if (!contact) return
    this.contacts.delete(id)
    if (contact.role === 'stick') {
      this.center = undefined
      this.knobX = this.knobY = 0
    }
    if (id === this.lookId) {
      this.lookId = null
      this.engaged = false
      for (const [next, pointer] of this.contacts) {
        if (canLook(pointer.role)) { this.lookId = next; break }
      }
    }
  }

  sample(): InputFrame {
    const frame = {
      forward: -this.knobY || 0, right: this.knobX, dx: this.dx, dy: this.dy,
      boost: false, aim: false, fire: false, melee: false, evade: false
    }
    for (const { role } of this.contacts.values()) {
      if (role === 'aimBtn') frame.aim = true
      if (role === 'boost' || role === 'fire') frame[role] = true
    }
    for (const { role } of this.taps) {
      if (role === 'fire' || role === 'melee' || role === 'evade') frame[role] = true
    }
    this.taps.clear()
    this.dx = this.dy = 0
    return frame
  }

  reset() {
    this.contacts.clear()
    this.taps.clear()
    this.center = undefined
    this.lookId = null
    this.engaged = false
    this.knobX = this.knobY = this.dx = this.dy = 0
  }
}
