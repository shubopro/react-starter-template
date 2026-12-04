import type { ChinchillaPose } from './chinchillaPose'

export interface ChinchillaShelf {
  x: number
  y: number
  z: number
  width: number
  depth: number
}

export type ChinchillaBoard = 'floor' | 'lower' | 'middle' | 'upper'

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
}

type Location = ChinchillaBoard | 'wheel'
type Cue = ChinchillaPose | 'wheel'
type Position = Pick<ChinchillaBehaviorFrame, 'x' | 'y' | 'z' | 'yaw'>
type Request = { kind: 'cue'; cue: Cue }
  | { kind: 'approach'; board: ChinchillaBoard; yaw: number }
  | { kind: 'avoid'; board?: ChinchillaBoard }

interface Step {
  pose: ChinchillaPose
  duration: number
  to?: Position
  landOn?: Location
  lift?: number
  spin?: boolean
  path?: (progress: number) => Position
  interruptible?: boolean
}

const boardingOrder: readonly Location[] = ['wheel', 'floor', 'lower', 'middle', 'upper']
const wheel = { x: 0.286, y: 0.476, z: -0.196, yaw: Math.PI / 2 }
const defaultFloor: ChinchillaShelf = { x: 0, y: 0.4125, z: 0, width: 1.25, depth: 0.805 }
const ambientCues: readonly Cue[] = [
  'sniff', 'play', 'stand', 'hop', 'eat', 'drink', 'wheel', 'groom', 'side', 'run', 'sleep', 'stretch', 'sit',
]

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (t: number) => t * t * (3 - 2 * t)

// The animal's outline in cage units, including its long, left-swept tail.
const turningOutline = [
  [0, 0.264], [-0.158, 0.20], [0.157, 0.20], [-0.156, -0.10], [0.156, -0.10],
  [-0.244, -0.278], [-0.155, -0.365], [0, -0.205],
] as const

function facingOnBoard(place: Position, yaw: number, from: number) {
  function fits(angle: number) {
    const sin = Math.sin(angle)
    const cos = Math.cos(angle)
    return turningOutline.every(([x, z]) => {
      const side = place.x + x * cos + z * sin
      const depth = place.z - x * sin + z * cos
      return Math.abs(side) < 0.642 && depth > -0.421 && depth < 0.463
    })
  }

  function reachable(angle: number) {
    const turn = wrap(angle - from)
    const slices = Math.max(1, Math.ceil(Math.abs(turn) / 0.13))
    for (let part = 1; part <= slices; part++) {
      if (!fits(from + turn * part / slices)) return false
    }
    return true
  }

  for (let offset = 0; offset <= Math.PI; offset += 0.10) {
    if (reachable(yaw + offset)) return yaw + offset
    if (offset && reachable(yaw - offset)) return yaw - offset
  }
  return from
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
    ...perches.middle, pose: 'sit', previousPose: 'sit', phase: 0, blend: 1, wheelSpeed: 0, onWheel: false,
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

  function move(to: Position, pose: ChinchillaPose, duration: number, landOn?: Location, lift = 0) {
    steps.push({ pose, duration, to, landOn, lift })
  }

  // Each transfer lifts clear of the starting board before crossing and plants its feet before retargeting.
  function bridge(from: Position, to: Position, landOn: Location, lift: number, duration: number) {
    const top = Math.max(from.y, to.y) + lift
    move({ ...from, y: top }, 'hop', duration * 0.28)
    move({ ...to, y: top }, 'hop', duration * 0.42, undefined, 0.002)
    move(to, 'hop', duration * 0.30, landOn)
  }

  function stage(to: Position, pose: ChinchillaPose = 'crouch', duration = 0.36) {
    move(to, pose, duration)
  }

  function travel(destination: Location) {
    const start = boardingOrder.indexOf(location)
    const end = boardingOrder.indexOf(destination)
    const next = boardingOrder[start + Math.sign(end - start)]
    if (!next) return

    if (location === 'wheel' || next === 'wheel') {
      const door = { x: floor.x + 0.025, y: floor.y, z: floor.z + 0.164, yaw: wheel.yaw }
      const rise = { ...door, y: wheel.y + 0.032, z: floor.z + 0.106 }
      const entry = { ...rise, x: wheel.x }
      const justInside = { ...wheel, y: entry.y }
      if (next === 'wheel') {
        stage(door, 'run', 0.39)
        stage(rise, 'hop', 0.20)
        stage(entry, 'hop', 0.31)
        stage(justInside, 'hop', 0.33)
        move(wheel, 'crouch', 0.16, 'wheel')
      } else {
        stage(justInside, 'crouch', 0.16)
        stage(entry, 'hop', 0.33)
        stage(rise, 'hop', 0.31)
        move(door, 'hop', 0.24, 'floor')
      }
      return
    }

    if (location === 'floor' || next === 'floor') {
      const passage = { x: floor.x - 0.277, y: floor.y, z: floor.z + 0.231, yaw: -Math.PI / 2 }
      const floorTurn = { ...passage, x: floor.x - 0.308, z: floor.z + 0.183, yaw: 0 }
      const lowerSide = { ...perches.lower, yaw: 0.32 }
      const height = lowerSide.y + 0.034
      const passageTop = { ...passage, y: height }
      const turn = { x: lowerSide.x, y: height, z: floor.z + 0.130, yaw: lowerSide.yaw }
      const overBoard = { ...lowerSide, y: height }
      if (next === 'lower') {
        stage(floorTurn, 'crouch', 0.34)
        stage({ ...floorTurn, yaw: passage.yaw }, 'crouch', 0.28)
        stage(passage, 'run', 0.15)
        stage(passageTop, 'hop', 0.27)
        stage(turn, 'hop', 0.29)
        stage(overBoard, 'hop', 0.25)
        move(lowerSide, 'hop', 0.20, 'lower')
      } else {
        stage(lowerSide, 'crouch', 0.29)
        stage(overBoard, 'hop', 0.19)
        stage(turn, 'hop', 0.25)
        stage(passageTop, 'hop', 0.29)
        move(passage, 'hop', 0.30, 'floor')
      }
      return
    }

    const high = location === 'upper' || next === 'upper'
    const other = high ? 'upper' : 'lower'
    const middleEdge = { ...perches.middle, x: shelves.middle.x + (high ? 0.042 : -0.03), yaw: 0.32 }
    const otherEdge = { ...perches[other], yaw: middleEdge.yaw }
    const from = location === 'middle' ? middleEdge : otherEdge
    const to = next === 'middle' ? middleEdge : otherEdge
    stage(from, 'crouch', 0.38)
    bridge(from, to, next, high ? 0.013 : 0.030, high ? 0.91 : 0.83)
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
    if (request.kind === 'avoid') {
      const avoid = request.board
      const alternatives = (['lower', 'middle', 'upper', 'floor'] as const)
        .filter((board) => board !== location && board !== avoid)
      const adjacent = alternatives.filter((board) => Math.abs(boardingOrder.indexOf(board) - boardingOrder.indexOf(location)) <= 1)
      const refuge = adjacent.length ? adjacent : alternatives
      const next = refuge[Math.min(refuge.length - 1, Math.floor(random() * refuge.length))]
      request = { kind: 'approach', board: next, yaw: perches[next].yaw }
    }

    if (request.kind === 'approach') {
      if (location !== request.board) {
        travel(request.board)
        return
      }
      const place = perches[request.board]
      const facing = facingOnBoard(place, request.yaw, frame.yaw)
      stage({ ...place, yaw: facing }, 'crouch', 0.42)
      hold('sit', 5 + random() * 3.5)
      request = undefined
      return
    }

    const pose = request.cue
    const required = pose === 'wheel' ? 'wheel' : pose === 'run' || pose === 'eat' || pose === 'drink' ? 'floor'
      : pose === 'stand' || pose === 'side' || pose === 'sleep' || pose === 'stretch' || pose === 'groom' || pose === 'wipe' ? 'middle'
        : location === 'wheel' ? 'floor' : location
    if (location !== required) {
      travel(required)
      return
    }
    request = undefined

    if (pose === 'run') runOnFloor()
    else if (pose === 'eat') eatFromBowl()
    else if (pose === 'drink') drinkFromBottle()
    else if (pose === 'wheel') {
      hold('run', 2.8 + random() * 2.2, true)
      hold('crouch', 0.42)
      if (!reducedMotion) request = { kind: 'approach', board: 'floor', yaw: perches.floor.yaw }
    } else if (pose === 'hop') {
      const rise = location === 'upper' ? 0.013 : 0.070
      move({ x: frame.x, y: frame.y, z: frame.z, yaw: frame.yaw }, 'hop', 0.58, undefined, rise)
    } else {
      if (pose === 'stand' && (frame.pose === 'side' || frame.pose === 'sleep')) hold('crouch', 0.25)
      const duration = pose === 'sleep' ? 12 + random() * 7 : pose === 'side' ? 3.2 + random() * 1.5
        : pose === 'sit' ? 5 : pose === 'groom' ? 2.9 : pose === 'crouch' || pose === 'stretch' ? 2.4 : 1.65
      hold(pose, duration)
    }
    if (pose !== 'sleep' && pose !== 'side' && pose !== 'sit') hold('sit', 2.6 + random() * 2.5)
  }

  function begin(step: Step) {
    active = { step, from: { x: frame.x, y: frame.y, z: frame.z, yaw: frame.yaw }, elapsed: 0 }
    if (frame.pose !== step.pose) {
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
      if (step.path) {
        const point = step.path(progress)
        frame.x = point.x
        frame.y = point.y
        frame.z = point.z
        frame.yaw = point.yaw
      } else if (step.to) {
        const mix = ease(progress)
        frame.x = lerp(from.x, step.to.x, mix)
        frame.z = lerp(from.z, step.to.z, mix)
        frame.y = lerp(from.y, step.to.y, mix) + (step.lift ?? 0) * Math.sin(Math.PI * progress)
        frame.yaw = from.yaw + wrap(step.to.yaw - from.yaw) * mix
      }
      frame.wheelSpeed = step.spin ? -2.85 * Math.min(1, active.elapsed / 0.22, (step.duration - active.elapsed) / 0.22) : 0
      if (progress < 1) break
      if (step.landOn) location = step.landOn
      active = undefined
      if (remaining <= 1e-8) break
    }
    frame.onWheel = Math.abs(frame.x - wheel.x) < 0.038 && frame.z < floor.z + 0.107
      && frame.y >= wheel.y - 0.004 && frame.y < wheel.y + 0.055
    return { ...frame }
  }

  if (!reducedMotion) hold('sit', 5)

  return {
    update,
    cue(cue: Cue) { nextRequest = { kind: 'cue', cue } },
    approach(board: ChinchillaBoard, facingYaw: number) {
      nextRequest = { kind: 'approach', board, yaw: Number.isFinite(facingYaw) ? facingYaw : perches[board].yaw }
    },
    avoid(board?: ChinchillaBoard) { nextRequest = { kind: 'avoid', board } },
    setReducedMotion(reduced: boolean) { reducedMotion = reduced },
  }
}
