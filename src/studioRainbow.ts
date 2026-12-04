import { Color, MathUtils } from 'three'

const stops = [
  [0.00, 0x27e8bc], [0.09, 0x02d6f7], [0.24, 0x1262fa], [0.35, 0x5661fa],
  [0.46, 0xcd3df1], [0.55, 0xfa418f], [0.62, 0xff8058], [0.69, 0xf247b7],
  [0.77, 0x884aff], [0.84, 0x3a5cff], [0.95, 0x14c9fc], [1.00, 0x29e3cc], [1.08, 0x27e8bc],
].map(([position, color]) => ({ position, color: new Color(color) }))

const cycle = stops[stops.length - 1].position
export const studioRainbowSpan = 1 / cycle

export function studioRainbowShift(seconds: number) {
  return MathUtils.euclideanModulo(seconds, 15) / 15
}

export function sampleStudioRainbow(phase: number, color: Color) {
  const position = MathUtils.euclideanModulo(phase, 1) * cycle
  const right = stops.findIndex((stop) => stop.position >= position)
  if (right <= 0) return color.copy(stops[0].color)
  const a = stops[right - 1]
  const b = stops[right]
  return color.copy(a.color).lerp(b.color, (position - a.position) / (b.position - a.position))
}
