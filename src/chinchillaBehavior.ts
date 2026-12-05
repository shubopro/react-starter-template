import { chinchillaWheel } from './chinchillaCage'
import type { ChinchillaPose } from './chinchillaPose'

export interface ChinchillaShelf {
  x: number
  y: number
  z: number
  width: number
  depth: number
}

export type ChinchillaBoard = 'floor' | 'lower' | 'middle' | 'upper'

export interface ChinchillaJump {
  stage: 'load' | 'flight' | 'land'
  progress: number
  direction: -1 | 0 | 1
}

export interface ChinchillaTurn {
  progress: number
  angle: number
}

export interface ChinchillaShuffle {
  progress: number
  x: number
  z: number
}

export interface ChinchillaBehaviorFrame {
  pose: ChinchillaPose
  previousPose: ChinchillaPose
  phase: number
  blend: number
  x: number
  y: number
  z: number
  yaw: number
  wheelSpeed: number
  onWheel: boolean
  jump?: ChinchillaJump
  turn?: ChinchillaTurn
  shuffle?: ChinchillaShuffle
}

type Location = ChinchillaBoard | 'wheel'
type Cue = ChinchillaPose | 'wheel' | 'look'
type Position = Pick<ChinchillaBehaviorFrame, 'x' | 'y' | 'z' | 'yaw'>
type Request = { kind: 'cue'; cue: Cue }
  | { kind: 'approach'; board: ChinchillaBoard; yaw?: number }
  | { kind: 'avoid'; board?: ChinchillaBoard }
  | { kind: 'descend' }

interface Step {
  pose: ChinchillaPose
  duration: number
  to?: Position
  landOn?: Location
  spin?: boolean
  path?: (progress: number) => Position
  interruptible?: boolean
  jump?: Omit<ChinchillaJump, 'progress'>
  turn?: number
  shuffle?: boolean
}

const boardingOrder: readonly Location[] = ['wheel', 'floor', 'lower', 'middle', 'upper']
const boardBelow: Record<Location, ChinchillaBoard> = {
  wheel: 'floor', floor: 'floor', lower: 'floor', middle: 'lower', upper: 'middle',
}
const wheel = { x: chinchillaWheel.x, y: chinchillaWheel.footY, z: chinchillaWheel.strideZ, yaw: -Math.PI / 2 }
// At the bottom of the wheel, the tread moves against the animal's heading.
const wheelTreadSpeed = -Math.sign(Math.sin(wheel.yaw)) * 2.85
const defaultFloor: ChinchillaShelf = { x: 0, y: 0.4125, z: 0, width: 1.25, depth: 0.805 }
const ambientCues: readonly Cue[] = [
  'sit', 'look', 'stretch', 'stand', 'sniff', 'play', 'hop', 'eat', 'drink', 'wheel', 'look', 'groom', 'run', 'sleep',
]
const middleBoardCues: readonly ChinchillaPose[] = ['sit', 'stand', 'stretch', 'sleep', 'groom', 'wipe']

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (t: number) => t * t * (3 - 2 * t)

function easeFlightEdges(progress: number) {
  const edge = 0.07
  const distance = Math.min(progress, 1 - progress)
  if (distance >= edge) return progress
  const u = distance / edge
  // Match the grounded endpoints with zero speed and acceleration, leaving midflight timing intact.
  const eased = edge * u ** 3 * (6 - 8 * u + 3 * u ** 2)
  return progress < 0.5 ? eased : 1 - eased
}

// Cage-space outlines of the crouching trunk, the turning tail, and the planted soles.
const groundOutline = [
  [-0.147, 0.255], [0.115, 0.255], [0.160, 0.206], [0.165, -0.029],
  [0.113, -0.194], [-0.150, -0.352], [-0.177, -0.356], [-0.223, -0.337], [-0.239, -0.298],
] as const
const turnOutline = [
  [-0.121, 0.281], [0.122, 0.277], [0.183, 0.230], [0.178, -0.039], [0.125, -0.203],
  [-0.095, -0.367], [-0.139, -0.385], [-0.202, -0.380], [-0.255, -0.322], [-0.268, -0.261], [-0.182, 0.234],
] as const
const soleOutline = [
  [-0.026, 0.140], [0.046, 0.120], [0.084, -0.060], [0.082, -0.087],
  [0.065, -0.110], [-0.065, -0.110], [-0.082, -0.087], [-0.084, -0.060], [-0.036, 0.136],
] as const
const wheelClearancePoints = [
  [-0.002, 0.068, 0.208], [0.044, 0.073, 0.197], [-0.045, 0.074, 0.197],
  [-0.013, 0.124, 0.195], [0.074, 0.122, 0.175], [-0.073, 0.122, 0.175],
  [-0.023, 0.164, 0.177], [0.061, 0.165, 0.162], [-0.060, 0.164, 0.162],
  [-0.008, 0.039, 0.193], [0.020, 0.040, 0.188], [-0.021, 0.040, 0.188],
  [-0.136, 0.104, -0.369], [-0.180, 0.109, -0.378], [-0.197, 0.118, -0.373],
  [-0.133, 0.079, -0.358], [-0.171, 0.080, -0.342], [-0.176, 0.078, -0.328],
  [-0.093, 0.123, -0.338], [-0.121, 0.122, -0.360], [-0.205, 0.135, -0.369],
  [-0.220, 0.144, -0.354], [-0.132, 0.163, -0.349], [-0.172, 0.162, -0.362],
] as const

interface HopProfile {
  low: readonly [x: number, z: number]
  high: readonly [x: number, z: number]
  crossing: number
  direct: number
  crest: number
  lift: number
  rise: number
}

const boardHops: Record<'floor' | 'lower' | 'middle', { up: HopProfile; down: HopProfile }> = {
  floor: {
    up: { low: [-0.0183, 0.2425], high: [-0.3307, -0.1201], crossing: 0.975, direct: 0.50, crest: 0.546, lift: 0.0694, rise: 2.556 },
    down: { low: [0.0263, 0.1917], high: [-0.2776, -0.1635], crossing: 1.306, direct: 0.078, crest: 0.500, lift: 0.0348, rise: 2.701 },
  },
  lower: {
    up: { low: [-0.3034, -0.1218], high: [0.3399, -0.1443], crossing: 0.884, direct: 0.793, crest: 0.572, lift: 0.0807, rise: 2.036 },
    down: { low: [-0.3770, -0.1600], high: [0.2556, -0.1581], crossing: 1.265, direct: 0.716, crest: 0.544, lift: 0.0846, rise: 2.210 },
  },
  middle: {
    up: { low: [0.3277, -0.1148], high: [-0.1948, -0.0534], crossing: 0.874, direct: 0.251, crest: 0.585, lift: 0.0395, rise: 2.226 },
    down: { low: [0.3376, -0.0687], high: [-0.1928, -0.0572], crossing: 1.520, direct: 0.296, crest: 0.598, lift: 0.0399, rise: 2.814 },
  },
}

export function createChinchillaBehavior(
  shelves: { lower: ChinchillaShelf; middle: ChinchillaShelf; upper: ChinchillaShelf; floor?: ChinchillaShelf },
  options: { reducedMotion?: boolean; random?: () => number } = {},
) {
  const random = options.random ?? Math.random
  const floor = shelves.floor ?? defaultFloor
  const perches: Record<ChinchillaBoard, Position> = {
    floor: { x: floor.x - 0.27, y: floor.y, z: floor.z + 0.16, yaw: 0.32 },
    lower: { x: shelves.lower.x + 0.045, y: shelves.lower.y, z: shelves.lower.z + 0.08, yaw: 0.36 },
    middle: { x: shelves.middle.x - 0.03, y: shelves.middle.y, z: shelves.middle.z + 0.065, yaw: 0.53 },
    upper: { x: shelves.upper.x + 0.047, y: shelves.upper.y, z: shelves.upper.z + 0.05, yaw: 0.32 },
  }
  const foodPerch = { x: floor.x + 0.137, y: floor.y, z: floor.z + 0.195, yaw: Math.PI / 2 }
  const drinkPerch = { x: floor.x - 0.30, y: floor.y, z: floor.z + 0.282, yaw: -Math.PI / 2 + 0.115 }
  const frame: ChinchillaBehaviorFrame = {
    ...perches.middle, pose: 'ground', previousPose: 'ground', phase: 0, blend: 1, wheelSpeed: 0, onWheel: false,
  }
  let reducedMotion = options.reducedMotion ?? false
  let location: Location = 'middle'
  let nextRequest: Request | undefined
  let request: Request | undefined
  let ambientIndex = 0
  let steps: Step[] = []
  let active: { step: Step; from: Position; elapsed: number } | undefined

  function hold(pose: ChinchillaPose, duration: number, spin = false) {
    steps.push({ pose, duration, spin, interruptible: true })
  }

  function move(to: Position, pose: ChinchillaPose, duration: number, landOn?: Location) {
    steps.push({ pose, duration, to, landOn })
  }

  function jump(path: (progress: number) => Position, direction: ChinchillaJump['direction'], duration: number, landOn?: Location) {
    steps.push(
      { pose: 'hop', duration: 0.40, jump: { stage: 'load', direction } },
      { pose: 'hop', duration, path, landOn, jump: { stage: 'flight', direction } },
      { pose: 'hop', duration: 0.32, jump: { stage: 'land', direction } },
    )
  }

  function boardJump(low: Position, high: Position, landOn: ChinchillaBoard, up: boolean, profile: HopProfile, lowBoard: ChinchillaBoard) {
    const { crossing, direct, crest, lift, rise } = profile
    const apex = high.y + lift
    jump((progress) => {
      const t = up ? progress : 1 - progress
      // The forward component starts at takeoff. The small ease bias leaves room at the board edges.
      const cross = lerp(ease(t ** crossing), t, direct)
      const fall = Math.max(0, (t - crest) / (1 - crest))
      const y = t <= crest
        ? apex - (apex - low.y) * (1 - t / crest) ** rise
        : apex - lift * fall ** 2
      return {
        x: lerp(low.x, high.x, cross),
        y,
        z: lerp(low.z, high.z, cross),
        yaw: low.yaw,
      }
    }, up ? 1 : -1, lowBoard === 'floor' ? 0.73 : 0.62, landOn)
  }

  function stage(to: Position, pose: ChinchillaPose = 'crouch', duration = 0.36) {
    move(to, pose, duration)
  }

  function fitsOnDeck(place: Position, board: ChinchillaBoard, yaw: number, turning = false) {
    const shelf = board === 'floor' ? floor : shelves[board]
    const sin = Math.sin(yaw)
    const cos = Math.cos(yaw)
    for (const [x, z] of turning ? turnOutline : groundOutline) {
      const side = place.x + x * cos + z * sin
      const depth = place.z - x * sin + z * cos
      if (Math.abs(side) > (Math.abs(depth) > 0.42 ? 0.648 : 0.667) || depth < -0.446 || depth > 0.470) return false
    }
    return soleOutline.every(([x, z]) =>
      Math.abs(place.x + x * cos + z * sin - shelf.x) <= shelf.width / 2 - 0.002
      && Math.abs(place.z - x * sin + z * cos - shelf.z) <= shelf.depth / 2 - 0.002,
    )
  }

  function wheelOverlap(place: Position, board: ChinchillaBoard, yaw: number) {
    if (board !== 'floor' && board !== 'lower') return 0
    const sin = Math.sin(yaw)
    const cos = Math.cos(yaw)
    let overlap = 0
    for (const [x, y, z] of wheelClearancePoints) {
      const side = place.x + x * cos + z * sin
      const depth = place.z - x * sin + z * cos
      if (depth <= -0.406 || depth >= -0.050) continue
      const radius = Math.hypot(side - wheel.x, place.y + y - 0.790)
      overlap = Math.max(overlap, Math.min(radius - 0.315, 0.345 - radius, -0.050 - depth))
    }
    return overlap
  }

  function pivotAngle(place: Position, board: ChinchillaBoard, from: number, to: number) {
    const shortest = wrap(to - from)
    if (Math.abs(shortest) < 0.008) return { angle: 0, risk: 0 }
    let best: { angle: number; risk: number } | undefined
    for (const angle of [shortest, shortest - Math.sign(shortest) * Math.PI * 2]) {
      const segments = Math.ceil(Math.abs(angle) / 0.10)
      let clear = true
      let risk = 0
      for (let part = 1; part < segments; part++) {
        const yaw = from + angle * part / segments
        if (!fitsOnDeck(place, board, yaw, true)) {
          clear = false
          break
        }
        risk = Math.max(risk, wheelOverlap(place, board, yaw))
      }
      if (clear && (!best || Math.abs(angle) * 0.18 + risk * 80 < Math.abs(best.angle) * 0.18 + best.risk * 80)) {
        best = { angle, risk }
      }
    }
    return best
  }

  function groundPlan(board: ChinchillaBoard, to: Position) {
    const from = { x: frame.x, y: frame.y, z: frame.z, yaw: frame.yaw }
    const shelf = board === 'floor' ? floor : shelves[board]
    const distance = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.z - b.z)
    const candidates = [from, to]
    // Small grounded adjustments make room for the sweep of the tail and keep the feet over wood.
    const centerX = board === 'floor' ? -0.24 : shelf.x > 0 ? 0.25 : -0.26
    for (const dx of [0, -0.035, 0.035, -0.075, 0.075, -0.115, 0.115, -0.155, 0.155]) {
      const zs = board === 'floor' ? [0.18, 0.23, 0.14, 0.075, 0.02, -0.035] : [-0.075, -0.11, -0.045, -0.14, -0.015, 0.015]
      for (const z of zs) candidates.push({ x: centerX + dx, y: shelf.y, z, yaw: from.yaw })
    }
    candidates.sort((a, b) => distance(from, a) + distance(a, to) - distance(from, b) - distance(b, to))
    const check = (place: Position, yaw: number) => fitsOnDeck(place, board, yaw)
    const shuffleRisk = (a: Position, b: Position, yaw: number) => {
      if (board !== 'floor' && board !== 'lower') return 0
      let risk = 0
      for (let i = 1; i < 8; i++) {
        const place = { x: lerp(a.x, b.x, i / 8), z: lerp(a.z, b.z, i / 8), y: a.y, yaw }
        risk = Math.max(risk, wheelOverlap(place, board, yaw))
      }
      return risk
    }
    const starts = candidates.filter((place) => check(place, from.yaw))
      .map((place) => ({ place, risk: shuffleRisk(from, place, from.yaw) }))
    const ends = candidates.filter((place) => check(place, to.yaw))
      .map((place) => ({ place, risk: shuffleRisk(place, to, to.yaw) }))
    if (!check(to, to.yaw)) return undefined
    let best: { place: Position; yaw: number; angle: number }[] | undefined
    let bestCost = Infinity
    let bestRisk = Infinity
    for (const start of starts) {
      const { place } = start
      const end = ends.find((entry) => entry.place === place)
      if (!end) continue
      const pivot = pivotAngle(place, board, from.yaw, to.yaw)
      if (!pivot) continue
      const risk = Math.max(start.risk, pivot.risk, end.risk)
      const cost = 1.7 * (distance(from, place) + distance(place, to)) + 0.18 * Math.abs(pivot.angle) + risk * 80
      if (cost < bestCost) {
        best = [{ place, yaw: to.yaw, angle: pivot.angle }]
        bestCost = cost
        bestRisk = risk
      }
    }
    if (best && bestRisk < 0.002) return best
    for (const yaw of [0.36, Math.PI / 2, -Math.PI / 2, Math.PI, 0.78, -0.78, 2.35, -2.35]) {
      const finish = ends.filter(({ place }) => check(place, yaw))
        .map(({ place, risk }) => ({ place, risk, pivot: pivotAngle(place, board, yaw, to.yaw) }))
      for (const { place: first, risk: startRisk } of starts) {
        if (!check(first, yaw)) continue
        const initial = pivotAngle(first, board, from.yaw, yaw)
        if (!initial) continue
        const startCost = 1.7 * distance(from, first) + 0.18 * Math.abs(initial.angle)
        for (const { place: second, risk: endRisk, pivot } of finish) {
          if (!pivot) continue
          const cost = startCost + 1.7 * (distance(first, second) + distance(second, to)) + 0.18 * Math.abs(pivot.angle)
          const fixedRisk = Math.max(startRisk, initial.risk, pivot.risk, endRisk)
          if (cost + fixedRisk * 80 >= bestCost) continue
          const risk = Math.max(fixedRisk, shuffleRisk(first, second, yaw))
          if (cost + risk * 80 >= bestCost) continue
          best = [{ place: first, yaw, angle: initial.angle }, { place: second, yaw: to.yaw, angle: pivot.angle }]
          bestCost = cost + risk * 80
        }
      }
    }
    return best
  }

  function approachOnWood(board: ChinchillaBoard, target: Position) {
    const pivots = groundPlan(board, target)
    if (!pivots) return false
    let current = { x: frame.x, y: frame.y, z: frame.z, yaw: frame.yaw }
    const shuffle = (place: Position) => {
      const gap = Math.hypot(place.x - current.x, place.z - current.z)
      if (gap > 0.0001) {
        steps.push({ pose: 'ground', duration: Math.min(0.64, 0.19 + gap * 1.2), to: { ...place, yaw: current.yaw }, shuffle: true })
      }
      current = { ...place, yaw: current.yaw }
    }
    for (const { place, yaw, angle } of pivots) {
      shuffle(place)
      if (angle) {
        if ((steps.at(-1)?.pose ?? frame.pose) !== 'ground') steps.push({ pose: 'ground', duration: 0.16 })
        steps.push({ pose: 'ground', duration: 0.31 + Math.abs(angle) * 0.25, turn: angle })
      }
      current.yaw = yaw
    }
    shuffle(target)
    return true
  }

  function travel(destination: Location) {
    const start = boardingOrder.indexOf(location)
    const end = boardingOrder.indexOf(destination)
    const next = boardingOrder[start + Math.sign(end - start)]
    if (!next) return

    if (location === 'wheel' || next === 'wheel') {
      const boarding = next === 'wheel'
      const door = { x: floor.x + 0.025, y: floor.y, z: floor.z + 0.164, yaw: -wheel.yaw }
      const rise = { ...door, y: wheel.y + 0.032, z: floor.z + 0.106 }
      const entry = { ...rise, x: wheel.x }
      const justInside = { ...wheel, y: entry.y }
      const passage: Step = {
        pose: 'hop', duration: 0.45,
        path: (progress) => {
          const t = boarding ? progress : 1 - progress
          // Face the opening during the turn so the tail clears the front of the cage.
          const turn = ease(Math.max(0, Math.min(1, (t - 0.15) / 0.60)))
          return { ...entry, z: lerp(entry.z, justInside.z, ease(t)), yaw: lerp(entry.yaw, wheel.yaw, turn) }
        },
      }
      if (boarding) {
        stage(door, 'run', 0.39)
        stage(rise, 'hop', 0.20)
        stage(entry, 'hop', 0.31)
        steps.push(passage)
        move(wheel, 'crouch', 0.16, 'wheel')
      } else {
        stage(justInside, 'crouch', 0.16)
        steps.push(passage)
        stage(rise, 'hop', 0.31)
        move(door, 'hop', 0.24, 'floor')
      }
      return
    }

    const up = end > start
    const lowBoard = up ? location : next
    const highBoard = up ? next : location
    if (lowBoard === 'upper' || highBoard === 'floor') return
    const profile = boardHops[lowBoard][up ? 'up' : 'down']
    const direction = up ? 1 : -1
    const heading = Math.atan2(direction * (profile.high[0] - profile.low[0]), direction * (profile.high[1] - profile.low[1]))
    const low = { x: profile.low[0], y: perches[lowBoard].y, z: profile.low[1], yaw: heading }
    const high = { x: profile.high[0], y: perches[highBoard].y, z: profile.high[1], yaw: heading }
    const takeoff = up ? low : high
    if (!approachOnWood(location, takeoff)) {
      console.warn(`No clear chinchilla takeoff from ${location} to ${next}.`)
      request = undefined
      hold('ground', 2)
      return
    }
    boardJump(low, high, next, up, profile, lowBoard)
  }

  function runOnFloor() {
    const tilt = -0.37
    const cos = Math.cos(tilt)
    const sin = Math.sin(tilt)
    function lap(progress: number): Position {
      const angle = Math.PI * (1.5 + 2 * progress)
      const dx = 0.085 * Math.cos(angle)
      const dz = 0.145 * Math.sin(angle)
      return {
        x: floor.x - 0.29 + dx * cos + dz * sin,
        y: floor.y,
        z: floor.z + 0.06 - dx * sin + dz * cos,
        yaw: Math.atan2(-0.085 * Math.sin(angle), 0.145 * Math.cos(angle)) + tilt,
      }
    }
    const start = lap(0)
    stage({ ...start, z: floor.z + 0.114, yaw: 0 }, 'crouch', 0.31)
    stage({ ...start, z: floor.z + 0.064 }, 'crouch', 0.26)
    stage(start, 'crouch', 0.32)
    steps.push({ pose: 'run', duration: 2.20, path: lap })
    stage({ ...start, z: floor.z + 0.056 }, 'crouch', 0.30)
  }

  function eatFromBowl() {
    const lane = { ...foodPerch, x: floor.x - 0.12, z: floor.z + 0.155 }
    stage({ ...perches.floor, x: floor.x - 0.308, z: floor.z + 0.183, yaw: frame.yaw }, 'crouch', 0.22)
    stage(lane, 'crouch', 0.31)
    stage(foodPerch, 'crouch', 0.33)
    hold('sniff', 0.65)
    hold('eat', 3.6 + random() * 0.5)
    hold('wipe', 1.7)
    stage(lane, 'crouch', 0.35)
    stage(perches.floor, 'crouch', 0.35)
  }

  function drinkFromBottle() {
    const lane = { ...drinkPerch, x: floor.x - 0.322, z: floor.z + 0.176 }
    stage({ ...lane, yaw: perches.floor.yaw }, 'crouch', 0.29)
    stage(lane, 'crouch', 0.32)
    stage(drinkPerch, 'drink', 0.38)
    hold('drink', 2.55 + random() * 0.55)
    stage(lane, 'crouch', 0.40)
    stage(perches.floor, 'crouch', 0.34)
  }

  function chooseNext() {
    if (nextRequest) {
      request = nextRequest
      nextRequest = undefined
    }
    if (!request) {
      if (reducedMotion) return
      request = { kind: 'cue', cue: ambientCues[ambientIndex++ % ambientCues.length] }
    }
    if (request.kind === 'descend') {
      if (location === 'floor') {
        request = undefined
        hold('ground', 5)
        return
      }
      const board = boardBelow[location]
      request = { kind: 'approach', board }
    }
    if (request.kind === 'avoid') {
      const avoid = request.board
      const alternatives = (['lower', 'middle', 'upper', 'floor'] as const)
        .filter((board) => board !== location && board !== avoid)
      const adjacent = alternatives.filter((board) => Math.abs(boardingOrder.indexOf(board) - boardingOrder.indexOf(location)) <= 1)
      const refuge = adjacent.length ? adjacent : alternatives
      const next = refuge[Math.min(refuge.length - 1, Math.floor(random() * refuge.length))]
      request = { kind: 'approach', board: next }
    }

    if (request.kind === 'approach') {
      if (location !== request.board) {
        travel(request.board)
        return
      }
      if (request.yaw !== undefined) {
        const perch = perches[request.board]
        for (const offset of [0, 0.25, -0.25, 0.52, -0.52, 0.85, -0.85, 1.18, -1.18]) {
          if (approachOnWood(request.board, { ...perch, yaw: request.yaw + offset })) break
        }
      }
      hold('ground', 5 + random() * 3.5)
      request = undefined
      return
    }

    const pose = request.cue
    const required = pose === 'wheel' ? 'wheel' : pose === 'run' || pose === 'eat' || pose === 'drink' ? 'floor'
      : pose !== 'look' && middleBoardCues.includes(pose) ? 'middle'
        : location === 'wheel' ? 'floor' : location
    if (location !== required) {
      travel(required)
      return
    }
    request = undefined

    if (pose === 'look' && location !== 'wheel') {
      const sign = random() < 0.5 ? -1 : 1
      const turn = 0.55 + random() * 1.0
      if (!approachOnWood(location, { ...frame, yaw: frame.yaw + sign * turn })) {
        approachOnWood(location, { ...frame, yaw: frame.yaw - sign * turn })
      }
    } else if (pose === 'run') runOnFloor()
    else if (pose === 'eat') eatFromBowl()
    else if (pose === 'drink') drinkFromBottle()
    else if (pose === 'wheel') {
      hold('run', 2.8 + random() * 2.2, true)
      hold('crouch', 0.42)
      request = { kind: 'approach', board: 'floor' }
    } else if (pose === 'hop') {
      const rise = location === 'upper' ? 0.013 : 0.070
      const place = { x: frame.x, y: frame.y, z: frame.z, yaw: frame.yaw }
      jump((t) => ({ ...place, y: place.y + 4 * rise * t * (1 - t) }), 0, 0.44)
    } else if (pose === 'stretch') {
      if (frame.pose !== 'sit') hold('sit', 0.34)
      hold('stretch', 2.4)
      hold('sit', 0.32)
    } else if (pose !== 'look') {
      const duration = pose === 'sleep' ? 12 + random() * 7 : pose === 'sit' || pose === 'ground' ? 5
        : pose === 'groom' ? 2.9 : pose === 'crouch' || pose === 'stand' ? 2.4 : 1.65
      hold(pose, duration)
    }
    if (pose !== 'sleep' && pose !== 'sit' && pose !== 'ground' && pose !== 'wheel') hold('ground', 2.6 + random() * 2.5)
  }

  function begin(step: Step) {
    active = { step, from: { x: frame.x, y: frame.y, z: frame.z, yaw: frame.yaw }, elapsed: 0 }
    if (frame.pose !== step.pose || step.jump?.stage === 'load') {
      frame.previousPose = frame.pose
      frame.pose = step.pose
      frame.phase = 0
      frame.blend = 0
    }
  }

  function update(delta: number): ChinchillaBehaviorFrame {
    let remaining = Number.isFinite(delta) ? Math.max(0, Math.min(delta, 0.12)) : 0
    if (nextRequest && active?.step.interruptible) {
      active = undefined
      steps = []
    }
    for (let count = 0; count < 12; count++) {
      if (!active) {
        if (!steps.length) chooseNext()
        const step = steps.shift()
        if (!step) {
          frame.wheelSpeed = 0
          frame.jump = undefined
          frame.turn = undefined
          frame.shuffle = undefined
          break
        }
        begin(step)
      }
      if (!active) break
      const { step, from } = active
      const elapsed = Math.min(remaining, step.duration - active.elapsed)
      remaining -= elapsed
      active.elapsed += elapsed
      frame.phase += elapsed
      frame.blend = ease(Math.min(frame.phase / 0.16, 1))
      const progress = Math.min(1, active.elapsed / step.duration)
      const motionProgress = step.jump?.stage === 'flight' ? easeFlightEdges(progress) : progress
      frame.jump = step.jump ? { ...step.jump, progress: motionProgress } : undefined
      frame.turn = step.turn === undefined ? undefined : { progress, angle: step.turn }
      frame.shuffle = undefined
      if (step.turn !== undefined) {
        frame.yaw = from.yaw + step.turn * ease(progress)
      } else if (step.path) {
        const point = step.path(motionProgress)
        frame.x = point.x
        frame.y = point.y
        frame.z = point.z
        frame.yaw += wrap(point.yaw - frame.yaw)
      } else if (step.to) {
        const mix = ease(progress)
        if (step.shuffle) {
          const dx = step.to.x - from.x
          const dz = step.to.z - from.z
          const cos = Math.cos(from.yaw)
          const sin = Math.sin(from.yaw)
          frame.shuffle = { progress, x: dx * cos - dz * sin, z: dx * sin + dz * cos }
        }
        frame.x = lerp(from.x, step.to.x, mix)
        frame.z = lerp(from.z, step.to.z, mix)
        frame.y = lerp(from.y, step.to.y, mix)
        frame.yaw = from.yaw + wrap(step.to.yaw - from.yaw) * mix
      }
      frame.wheelSpeed = step.spin ? wheelTreadSpeed * Math.min(1, active.elapsed / 0.22, (step.duration - active.elapsed) / 0.22) : 0
      if (progress < 1) break
      if (step.landOn) location = step.landOn
      active = undefined
      if (remaining <= 1e-8) break
    }
    frame.onWheel = Math.abs(frame.x - wheel.x) < 0.038 && frame.z < floor.z + 0.107
      && frame.y >= wheel.y - 0.004 && frame.y < wheel.y + 0.055
    return { ...frame }
  }

  if (!reducedMotion) hold('ground', 5)

  return {
    update,
    hasMovement() {
      return Boolean(nextRequest || request || steps.some((step) => !step.interruptible)
        || (active && (!active.step.interruptible || frame.blend < 1)))
    },
    cue(cue: Cue) { nextRequest = { kind: 'cue', cue } },
    descend() { nextRequest = { kind: 'descend' } },
    approach(board: ChinchillaBoard, facingYaw: number) {
      nextRequest = { kind: 'approach', board, yaw: Number.isFinite(facingYaw) ? facingYaw : perches[board].yaw }
    },
    avoid(board?: ChinchillaBoard) { nextRequest = { kind: 'avoid', board } },
    setReducedMotion(reduced: boolean) { reducedMotion = reduced },
  }
}
