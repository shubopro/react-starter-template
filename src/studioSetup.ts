import { createStudioComputer, createStudioMouse } from './studioComputer'
import { createStudioKeyboard } from './studioKeyboard'

export function createStudioSetup() {
  const setup = createStudioComputer()
  const keyboard = createStudioKeyboard()
  keyboard.position.set(-0.395, 0, 0.30)
  // Keep the keys readable when the room's X axis is mirrored.
  keyboard.scale.x = -1
  const mouse = createStudioMouse()
  // The mirrored setup puts negative X on the seated user's right.
  mouse.position.set(-0.868, 0, 0.30)
  setup.add(keyboard, mouse)

  const updateComputer = setup.updateLighting
  const updateLighting = (seconds: number) => {
    if (!Number.isFinite(seconds)) return
    updateComputer(Math.max(0, seconds))
    keyboard.updateLighting(Math.max(0, seconds))
  }
  return Object.assign(setup, { updateLighting })
}
