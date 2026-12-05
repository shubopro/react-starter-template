import type { ChinchillaTarget } from './chinchillaHabitat'

type TapPointer = Pick<PointerEvent, 'pointerType' | 'clientX' | 'clientY'>

export function createChinchillaTaps(select: (target: ChinchillaTarget, double: boolean) => void) {
  let pending: { target: ChinchillaTarget; type: string; x: number; y: number; at: number } | undefined
  let timer: number | undefined

  function cancel() {
    window.clearTimeout(timer)
    pending = undefined
    timer = undefined
  }

  function tap(target: ChinchillaTarget, { pointerType: type, clientX: x, clientY: y }: TapPointer) {
    const now = performance.now()
    const touch = type === 'touch'
    const wait = touch ? 470 : 420
    const previous = pending
    if (previous) {
      const distance = Math.hypot(x - previous.x, y - previous.y)
      // The animal may cross in front of the same spot between taps.
      const sameTarget = previous.target === target || (distance <= (touch ? 10 : 6)
        && (previous.target === 'chinchilla' || target === 'chinchilla'))
      cancel()
      if (previous.type === type && sameTarget && now - previous.at <= wait && distance <= (touch ? 25 : 16)) {
        select(target === 'wheel' ? target : previous.target, true)
        return
      }
      select(previous.target, false)
    }

    if (type !== 'mouse' && !touch) {
      select(target, false)
      return
    }
    pending = { target, type, x, y, at: now }
    timer = window.setTimeout(() => {
      cancel()
      select(target, false)
    }, wait)
  }

  return { tap, cancel }
}
