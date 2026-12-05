import * as THREE from 'three'
import { ConvexHull } from 'three/addons/math/ConvexHull.js'
import type { ChinchillaJump, ChinchillaShuffle, ChinchillaTurn } from './chinchillaBehavior'

export type ChinchillaPose = 'ground' | 'sit' | 'stand' | 'crouch' | 'sleep' | 'hop' | 'run' | 'play'
  | 'wipe' | 'stretch' | 'eat' | 'drink' | 'sniff' | 'groom'

interface PawPose {
  offset: THREE.Vector3
  pitch: number
  yaw: number
  follow: number
}

interface PoseFrame {
  pitch: number
  roll: number
  height: number
  forward: number
  lateral: number
  verticalScale: number
  lengthScale: number
  hockFullness: number
  seat: number
  lumbar: number
  thoracic: number
  head: THREE.Vector3
  headOffset: THREE.Vector3
  tail: THREE.Vector3
  ears: [number, number]
  blink: number
  chew: number
  lick: number
  pellet: number
  paws: PawPose[]
}

const tau = Math.PI * 2
const { clamp, lerp, smoothstep } = THREE.MathUtils
const forwards = new THREE.Vector3(0, 0, 1)
const hip = new THREE.Vector3(0, 0.080, -0.151)
const pelvis = new THREE.Vector3(0, 0.140, -0.182)
const waist = new THREE.Vector3(0, 0.133, -0.101)
const ribCage = new THREE.Vector3(0, 0.160, 0.018)
const neck = new THREE.Vector3(0, 0.152, 0.087)
const tailBase = new THREE.Vector3(-0.018, 0.119, -0.230)
const seatedPitch = -0.49
const seatedHeight = -0.025

function frame(): PoseFrame {
  return {
    pitch: 0, roll: 0, height: 0, forward: 0, lateral: 0, verticalScale: 1, lengthScale: 1,
    hockFullness: 1, seat: 0, lumbar: 0, thoracic: 0,
    head: new THREE.Vector3(), headOffset: new THREE.Vector3(), tail: new THREE.Vector3(), ears: [0, 0],
    blink: 0, chew: 0, lick: 0, pellet: 0,
    paws: Array.from({ length: 4 }, () => ({ offset: new THREE.Vector3(), pitch: 0, yaw: 0, follow: 0 })),
  }
}

function interpolate(out: PoseFrame, from: PoseFrame, to: PoseFrame, blend: number) {
  out.pitch = lerp(from.pitch, to.pitch, blend)
  out.roll = lerp(from.roll, to.roll, blend)
  out.height = lerp(from.height, to.height, blend)
  out.forward = lerp(from.forward, to.forward, blend)
  out.lateral = lerp(from.lateral, to.lateral, blend)
  out.verticalScale = lerp(from.verticalScale, to.verticalScale, blend)
  out.lengthScale = lerp(from.lengthScale, to.lengthScale, blend)
  out.hockFullness = lerp(from.hockFullness, to.hockFullness, blend)
  out.seat = lerp(from.seat, to.seat, blend)
  out.lumbar = lerp(from.lumbar, to.lumbar, blend)
  out.thoracic = lerp(from.thoracic, to.thoracic, blend)
  out.head.lerpVectors(from.head, to.head, blend)
  out.headOffset.lerpVectors(from.headOffset, to.headOffset, blend)
  out.tail.lerpVectors(from.tail, to.tail, blend)
  out.blink = lerp(from.blink, to.blink, blend)
  out.chew = lerp(from.chew, to.chew, blend)
  out.lick = lerp(from.lick, to.lick, blend)
  out.pellet = lerp(from.pellet, to.pellet, blend)
  for (let index = 0; index < 2; index++) out.ears[index] = lerp(from.ears[index], to.ears[index], blend)
  for (let index = 0; index < out.paws.length; index++) {
    out.paws[index].offset.lerpVectors(from.paws[index].offset, to.paws[index].offset, blend)
    out.paws[index].pitch = lerp(from.paws[index].pitch, to.paws[index].pitch, blend)
    out.paws[index].yaw = lerp(from.paws[index].yaw, to.paws[index].yaw, blend)
    out.paws[index].follow = lerp(from.paws[index].follow, to.paws[index].follow, blend)
  }
}

function pulse(time: number, center: number, radius: number) {
  return 1 - smoothstep(Math.abs(time - center), 0, radius)
}

interface JumpKey {
  at: number
  body: [pitch: number, directionalPitch: number, height: number, reach: number, heightScale: number, lengthScale: number]
  haunches?: [seat: number, lumbar: number, thoracic: number]
  front: [height: number, reach: number, pitch: number]
  rear: [height: number, reach: number, pitch: number]
  follow: [headTilt: number, tailTilt: number, earTuck: number]
}

const jumpLoadEnd = 0.24
const jumpFlightEnd = 0.81
const jumpRest: Omit<JumpKey, 'at'> = {
  body: [0, 0, 0, 0, 1, 1],
  front: [0, 0, 0], rear: [0, 0, 0], follow: [0, 0, 0],
}
const jumpKeys: readonly JumpKey[] = [
  { at: 0, ...jumpRest },
  { at: 0.068, body: [-0.102, -0.014, -0.021, -0.016, 0.96, 0.98],
    haunches: [0.24, -0.05, -0.03], front: [0, 0, 0], rear: [0, 0, 0], follow: [0.10, 0.18, -0.032] },
  // Fold toward the planted hind paws, then open the knees and lift the chest into takeoff.
  { at: 0.126, body: [-0.392, -0.028, -0.038, -0.031, 0.92, 0.98],
    haunches: [0.79, -0.17, -0.12], front: [0.013, -0.008, 0.18], rear: [0, 0, 0], follow: [0.35, 0.88, -0.035] },
  { at: 0.194, body: [-0.241, -0.060, -0.004, -0.009, 1.015, 1.025],
    haunches: [0.14, -0.068, -0.04], front: [0.026, 0.007, 0.028], rear: [0, 0, 0], follow: [0.09, 0.54, 0.04] },
  { at: jumpLoadEnd, body: [-0.092, -0.105, 0.009, 0.013, 1.03, 1.040],
    front: [0.035, 0.023, -0.11], rear: [0, 0, 0], follow: [-0.022, 0.21, 0.090] },
  // Hind feet finish the push, then all four paws gather under the body.
  { at: 0.318, body: [-0.127, -0.115, 0.025, 0.025, 1.04, 1.055],
    front: [0.060, 0.003, -0.26], rear: [0.035, -0.056, 0.22], follow: [0.019, 0.33, 0.14] },
  { at: 0.481, body: [-0.029, -0.060, 0.015, 0.006, 0.93, 0.99],
    front: [0.079, -0.023, -0.23], rear: [0.085, 0.041, -0.19], follow: [0.046, -0.034, 0.035] },
  { at: 0.678, body: [0.072, -0.030, 0.022, 0.022, 0.98, 1.035],
    front: [0.053, 0.061, 0.11], rear: [0.059, 0.050, -0.23], follow: [-0.060, -0.19, -0.065] },
  // Land forefeet first, then set the hind feet down without moving the planted paws.
  { at: jumpFlightEnd, body: [0.10, -0.028, 0.004, 0.027, 0.99, 1.018],
    front: [0, 0, 0], rear: [0.028, 0, -0.14], follow: [-0.071, 0.11, 0.105] },
  { at: 0.868, body: [0.075, -0.015, -0.025, 0.014, 0.85, 0.977],
    front: [0, 0, 0], rear: [0, 0, 0], follow: [0.032, 0.24, 0.10] },
  { at: 0.935, body: [0.020, 0, -0.006, 0.006, 0.95, 1],
    front: [0, 0, 0], rear: [0, 0, 0], follow: [-0.005, 0.09, 0.010] },
  { at: 1, ...jumpRest },
]

function jumpTangent(previousSlope: number, nextSlope: number) {
  return previousSlope * nextSlope <= 0 ? 0 : 2 * previousSlope * nextSlope / (previousSlope + nextSlope)
}

function jumpValue(
  section: number, time: number, part: Exclude<keyof JumpKey, 'at'>, channel: number,
) {
  const first = jumpKeys[section]
  const second = jumpKeys[section + 1]
  const previous = jumpKeys[section - 1]
  const next = jumpKeys[section + 2]
  const a = first[part]?.[channel] ?? 0
  const b = second[part]?.[channel] ?? 0
  const interval = second.at - first.at
  const slope = (b - a) / interval
  const startTangent = previous
    ? jumpTangent((a - (previous[part]?.[channel] ?? 0)) / (first.at - previous.at), slope) * interval : 0
  const endTangent = next
    ? jumpTangent(slope, ((next[part]?.[channel] ?? 0) - b) / (next.at - second.at)) * interval : 0
  const t = clamp((time - first.at) / interval, 0, 1)
  const t2 = t * t
  const t3 = t2 * t
  return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * startTangent
    + (-2 * t3 + 3 * t2) * b + (t3 - t2) * endTangent
}

function sampleTravelJump(out: PoseFrame, jump: ChinchillaJump, neutral: PoseFrame) {
  const progress = clamp(jump.progress, 0, 1)
  const time = jump.stage === 'load' ? jumpLoadEnd * progress
    : jump.stage === 'flight' ? lerp(jumpLoadEnd, jumpFlightEnd, progress)
      : lerp(jumpFlightEnd, 1, progress)
  const section = Math.max(0, jumpKeys.findIndex(key => key.at >= time) - 1)
  interpolate(out, neutral, neutral, 0)
  out.pitch = jumpValue(section, time, 'body', 0) + jump.direction * jumpValue(section, time, 'body', 1)
  out.height = jumpValue(section, time, 'body', 2)
  out.forward = jumpValue(section, time, 'body', 3)
  out.verticalScale = jumpValue(section, time, 'body', 4)
  out.lengthScale = jumpValue(section, time, 'body', 5)
  out.seat = jumpValue(section, time, 'haunches', 0)
  out.hockFullness = 1 + 0.18 * out.seat
  out.lumbar = jumpValue(section, time, 'haunches', 1)
  out.thoracic = jumpValue(section, time, 'haunches', 2)
  const anticipation = pulse(time, 0.197, 0.143)
  out.head.set(jumpValue(section, time, 'follow', 0) - 0.037 * anticipation * jump.direction, 0, 0)
  out.tail.set(jumpValue(section, time, 'follow', 1), 0.066 * Math.sin(time * tau) ** 2, 0.035 * anticipation)
  const tuck = jumpValue(section, time, 'follow', 2)
  out.ears[0] = tuck
  out.ears[1] = tuck * 0.83
  out.blink = 0.46 * pulse(time, 0.853, 0.062)

  const gather = smoothstep(time, 0.058, 0.125) * (1 - smoothstep(time, 0.176, 0.259))
  const foreLift = Math.max(0, jumpValue(section, time, 'front', 0)) - 0.060 * gather
  const foreReach = jumpValue(section, time, 'front', 1)
  const forePitch = jumpValue(section, time, 'front', 2)
  const rearLift = Math.max(0, jumpValue(section, time, 'rear', 0))
  const rearReach = jumpValue(section, time, 'rear', 1)
  const rearPitch = jumpValue(section, time, 'rear', 2)
  const width = pulse(time, 0.46, 0.32)
  out.paws[0].offset.set(-0.007 * width, foreLift, foreReach)
  out.paws[1].offset.set(0.007 * width, foreLift * 0.91, foreReach * 0.96)
  out.paws[2].offset.set(-0.006 * width, rearLift, rearReach)
  out.paws[3].offset.set(0.006 * width, rearLift * 0.94, rearReach * 1.04)
  out.paws[0].follow = out.paws[1].follow = 0.87 * gather
  out.paws[0].pitch = out.paws[1].pitch = forePitch + 0.47 * gather
  out.paws[2].pitch = out.paws[3].pitch = rearPitch
}

function samplePose(out: PoseFrame, pose: ChinchillaPose, seconds: number, neutral: PoseFrame) {
  interpolate(out, neutral, neutral, 0)
  const time = Math.max(0, seconds)
  out.blink = pulse(time % 4.15, 1.66, 0.105)
  const twitch = time % 5.9
  out.ears[0] = 0.14 * pulse(twitch, 2.09, 0.14) - 0.085 * pulse(twitch, 2.30, 0.13)
  out.ears[1] = 0.11 * pulse(twitch, 4.32, 0.17)
  const breathe = 0.5 - 0.5 * Math.cos(time * 3.4)
  const [frontLeft, frontRight, rearLeft, rearRight] = out.paws

  switch (pose) {
    case 'ground':
      break
    case 'sit':
    case 'stretch': {
      const reach = pose === 'stretch' ? smoothstep(time, 0.08, 0.67) * (1 - smoothstep(time, 1.38, 2.08)) : 0
      out.pitch = seatedPitch
      out.height = seatedHeight
      out.forward = -0.011
      out.hockFullness = 1.18
      out.seat = 1
      out.lumbar = -0.295 - 0.137 * reach + 0.015 * breathe
      out.thoracic = -0.244 - 0.109 * reach - 0.007 * breathe
      out.head.set(0.22 - out.lumbar - out.thoracic - 0.16 * reach, 0.036 * Math.sin(time * 2.4), 0.018)
      out.headOffset.set(0, 0.002 * breathe + 0.005 * reach, 0.011 * reach)
      out.tail.set(0.48, 0.085, -0.057)
      frontLeft.follow = frontRight.follow = 1
      frontLeft.offset.set(0.003 - 0.012 * reach, -0.104 + 0.004 * breathe + 0.014 * reach, -0.002 + 0.019 * reach)
      frontRight.offset.set(-0.007 + 0.011 * reach, -0.105 + 0.004 * breathe + 0.011 * reach, 0.004 + 0.013 * reach)
      frontLeft.pitch = 0.84 - 0.11 * reach
      frontRight.pitch = 0.81 - 0.11 * reach
      rearLeft.offset.set(-0.004, 0, -0.033)
      rearRight.offset.set(0.005, 0, -0.029)
      out.blink = Math.max(out.blink, 0.66 * reach)
      break
    }
    case 'stand':
      out.pitch = -0.67 + 0.018 * breathe
      out.lumbar = -0.105
      out.thoracic = -0.095 + 0.002 * breathe
      out.height = 0.024 + 0.004 * breathe
      out.forward = 0.007
      out.head.set(0.42, 0.046 * Math.sin(time * 2.7), 0.015)
      out.tail.set(0.77, 0.096, -0.08)
      frontLeft.follow = frontRight.follow = 1
      frontLeft.offset.set(-0.004, -0.067 + 0.006 * breathe, -0.004)
      frontRight.offset.set(-0.007, -0.074 + 0.004 * breathe, 0.001)
      frontLeft.pitch = 0.64
      frontRight.pitch = 0.60
      rearLeft.offset.z = rearRight.offset.z = -0.052
      rearLeft.offset.x = -0.007
      rearRight.offset.x = 0.007
      break
    case 'crouch':
      out.pitch = 0.077 + 0.020 * breathe
      out.verticalScale = 0.865 + 0.025 * breathe
      out.head.set(0.082, 0.045 * Math.sin(time * 4.4), 0)
      out.tail.set(-0.12, 0.055, 0.008 * breathe)
      frontLeft.offset.set(-0.004, 0, 0.018)
      frontRight.offset.set(0.004, 0, 0.016)
      rearLeft.offset.z = rearRight.offset.z = 0.009
      break
    case 'sleep':
      out.pitch = 0.043
      out.roll = -0.018
      out.height = -0.033
      out.verticalScale = 0.77 + 0.021 * (0.5 - 0.5 * Math.cos(time * 2.05))
      out.head.set(0.095, 0.045, 0.030)
      out.headOffset.set(0.003, -0.017, -0.014)
      out.tail.set(-0.12, -0.24, 0.11)
      out.ears[0] = -0.18 + out.ears[0] * 0.16
      out.ears[1] = -0.24 + out.ears[1] * 0.15
      out.blink = 1
      frontLeft.offset.set(0.005, 0, -0.019)
      frontRight.offset.set(-0.006, 0, -0.013)
      rearLeft.offset.set(0.008, 0, 0.025)
      rearRight.offset.set(-0.007, 0, 0.023)
      break
    case 'hop': {
      const progress = clamp(time / 0.58, 0, 1)
      const lift = Math.sin(progress * Math.PI)
      const stretch = Math.sin(progress * tau)
      out.pitch = -0.25 * stretch + 0.09 * lift
      out.height = 0.012 * lift
      out.verticalScale = 1 - 0.075 * pulse(progress, 0.90, 0.13)
      out.head.set(-0.09 * stretch, 0, 0)
      out.tail.set(0.26 * stretch - 0.13 * lift, 0.09 * lift, -0.06 * stretch)
      out.ears[0] += 0.09 * stretch
      out.ears[1] += 0.071 * stretch
      frontLeft.offset.set(-0.008 * lift, 0.058 * lift, 0.025 * stretch - 0.027 * lift)
      frontRight.offset.set(0.008 * lift, 0.059 * lift, 0.027 * stretch - 0.030 * lift)
      rearLeft.offset.set(-0.009 * lift, 0.066 * lift, -0.032 * stretch + 0.018 * lift)
      rearRight.offset.set(0.009 * lift, 0.061 * lift, -0.033 * stretch + 0.018 * lift)
      for (const paw of out.paws) paw.pitch = -0.28 * lift
      break
    }
    case 'run': {
      const cycle = time / 0.34 * tau
      out.pitch = 0.082 * Math.sin(cycle * 2 + 0.35)
      out.roll = 0.032 * Math.sin(cycle)
      out.height = 0.008 + 0.011 * Math.sin(cycle * 2) ** 2
      out.head.set(0.06 - 0.6 * out.pitch, 0, -0.46 * out.roll)
      out.tail.set(-0.14 - 0.75 * out.pitch, 0.17 * Math.sin(cycle), 0.10 * Math.cos(cycle))
      out.ears[0] += 0.040 * Math.sin(cycle)
      out.ears[1] += 0.041 * Math.sin(cycle + 0.65)
      for (let index = 0; index < out.paws.length; index++) {
        const stride = cycle + (index === 1 || index === 2 ? Math.PI : 0) + (index >= 2 ? 0.30 : 0)
        const swing = Math.max(0, Math.sin(stride))
        out.paws[index].offset.z = Math.cos(stride) * (index < 2 ? 0.052 : 0.063)
        out.paws[index].offset.y = (index < 2 ? 0.036 : 0.048) * swing ** 1.7
        out.paws[index].pitch = -0.28 * swing
      }
      break
    }
    case 'play': {
      const gesture = time / 1.70 * tau
      const reach = 0.5 - 0.5 * Math.cos(gesture)
      out.pitch = -0.18 * reach
      out.roll = 0.055 * Math.sin(gesture)
      out.height = 0.007 * reach
      out.head.set(0.12 * reach, 0.16 * Math.sin(gesture), 0.06 * Math.sin(gesture + 0.8) * reach)
      out.tail.set(0.15 * reach, -0.17 * Math.sin(gesture), 0.050 * Math.cos(gesture))
      out.ears[0] += 0.075 * Math.sin(gesture) * reach
      out.ears[1] -= 0.032 * Math.sin(gesture) * reach
      frontLeft.offset.set(0.014 * reach, 0.073 * reach, 0.033 * reach)
      frontRight.offset.set(-0.008 * reach, 0.026 * pulse(time % 1.70, 1.02, 0.39), 0.016 * reach)
      frontLeft.pitch = -0.31 * reach
      break
    }
    case 'wipe': {
      const arc = time % 1.56
      const swipe = pulse(arc, 0.43, 0.30) + 0.87 * pulse(arc, 1.01, 0.32)
      out.pitch = -0.15 - 0.22 * swipe
      out.height = 0.025 + 0.019 * swipe
      out.head.set(0.075 * swipe, 0.08 * Math.sin(arc * 7) * swipe, -0.04 * swipe)
      out.tail.set(0.23 * swipe, 0.10 * swipe, 0)
      frontLeft.follow = frontRight.follow = 0.96
      frontLeft.offset.set(0.037 * swipe, 0.041 + 0.075 * swipe, 0.019 + 0.037 * swipe)
      frontRight.offset.set(-0.005, 0.032 + 0.012 * swipe, 0.019)
      frontLeft.pitch = -0.42 * swipe
      out.blink = Math.max(out.blink, 0.53 * swipe)
      break
    }
    case 'eat': {
      const nibble = 0.5 - 0.5 * Math.cos(time * tau * 4.75)
      out.pitch = -0.55
      out.height = 0.065
      out.forward = 0.009
      out.head.set(0.19 + 0.045 * nibble, 0.018 * Math.sin(time * 2.7), 0)
      out.tail.set(0.51, 0.09, -0.09)
      out.chew = nibble
      out.pellet = 1
      frontLeft.follow = frontRight.follow = 1
      frontLeft.offset.set(0.023, 0.074 + 0.003 * nibble, 0.043)
      frontRight.offset.set(-0.031, 0.086 + 0.003 * nibble, 0.061)
      frontLeft.pitch = -0.21
      frontRight.pitch = -0.20
      rearLeft.offset.z = rearRight.offset.z = -0.039
      break
    }
    case 'drink': {
      const lap = 0.5 - 0.5 * Math.cos(time * tau * 4.3)
      out.pitch = -0.66
      out.height = 0.080
      out.forward = 0.068
      out.headOffset.set(0, 0.006, 0.025)
      out.head.set(0.07 + 0.021 * lap, 0, 0)
      out.tail.set(0.65, 0.08, -0.11)
      out.chew = 0.42 * lap
      out.lick = lap
      frontLeft.follow = frontRight.follow = 1
      frontLeft.offset.set(0.025, 0.141, 0.078)
      frontRight.offset.set(-0.018, 0.085, 0.067)
      frontLeft.pitch = -0.46
      frontRight.pitch = -0.45
      rearLeft.offset.z = rearRight.offset.z = -0.050
      break
    }
    case 'sniff': {
      const survey = Math.sin(time * 4.2)
      const whisk = 0.5 - 0.5 * Math.cos(time * tau * 3.8)
      out.pitch = -0.08
      out.head.set(-0.12 + 0.045 * whisk, 0.13 * survey, -0.038 * survey)
      out.headOffset.set(0, 0.008 + 0.006 * whisk, 0.008 + 0.006 * whisk)
      out.ears[0] += 0.09 * survey
      out.ears[1] -= 0.11 * survey
      break
    }
    case 'groom': {
      const timeThrough = time / 1.36 * tau
      const motion = Math.sin(timeThrough)
      const left = Math.max(0, motion)
      const right = Math.max(0, -motion)
      out.pitch = -0.37 - 0.14 * motion ** 2
      out.height = 0.041
      out.head.set(0.11, 0.15 * motion, -0.10 * motion)
      out.tail.set(0.48, 0.14 * motion, -0.12)
      out.blink = Math.max(out.blink, 0.65 * Math.abs(motion))
      frontLeft.follow = frontRight.follow = 0.93
      frontLeft.offset.set(0.014 * left, 0.034 + 0.101 * left, 0.019 + 0.024 * left)
      frontRight.offset.set(-0.018 * right, 0.037 + 0.112 * right, 0.019 + 0.039 * right)
      frontLeft.pitch = -0.49 * left
      frontRight.pitch = -0.49 * right
      rearLeft.offset.z = rearRight.offset.z = -0.020
      break
    }
  }
}

function neckWeight(z: number) {
  return smoothstep(z, 0.049, 0.132)
}

function spineWeights(z: number, weights: THREE.Vector3) {
  const neck = neckWeight(z)
  const lumbar = (1 - neck) * smoothstep(z, -0.071, 0.011)
  const thoracic = smoothstep(z, -0.035, 0.047)
  return weights.set(lumbar * (1 - thoracic), lumbar * thoracic, neck)
}

function seatMorph(mesh: THREE.Mesh, stop: number, contactHeight: number) {
  const positions = mesh.geometry.getAttribute('position')
  const delta = new Float32Array(positions.count * 3)
  const sine = Math.sin(seatedPitch)
  const cosine = Math.cos(seatedPitch)
  const transition = 0.029
  for (let index = 0; index < stop; index++) {
    const z = positions.getZ(index)
    const underRump = 1 - smoothstep(z, -0.114, -0.074)
    if (underRump === 0) continue
    const height = hip.y + seatedHeight + (positions.getY(index) - hip.y) * cosine - (z - hip.z) * sine
    const fromContact = height - contactHeight
    if (fromContact >= transition) continue
    // Compress the rump and its coat against the seat with a smooth join into the flank.
    const t = fromContact / transition
    const pressed = fromContact < 0 ? 0.0011 * Math.expm1(fromContact / 0.009) : transition * t * t * (2 - t)
    const shift = underRump * (pressed - fromContact)
    delta[index * 3 + 1] = cosine * shift
    delta[index * 3 + 2] = -sine * shift
  }
  const morph = new THREE.BufferAttribute(delta, 3)
  morph.name = 'Weight on seated rump'
  mesh.geometry.morphAttributes.position = [morph]
  mesh.geometry.morphTargetsRelative = true
}

function skin(mesh: THREE.Mesh, parent: THREE.Group, isTailVertex: (index: number) => boolean) {
  const points = mesh.geometry.getAttribute('position')
  const joints = new Uint16Array(points.count * 4)
  const weights = new Float32Array(points.count * 4)
  const spine = new THREE.Vector3()
  for (let index = 0; index < points.count; index++) {
    const start = index * 4
    if (isTailVertex(index)) {
      joints[start] = 2
      weights[start] = 1
    } else {
      spineWeights(points.getZ(index), spine)
      joints[start + 1] = 1
      joints[start + 2] = 3
      joints[start + 3] = 4
      weights[start] = 1 - spine.x - spine.y - spine.z
      weights[start + 1] = spine.z
      weights[start + 2] = spine.x
      weights[start + 3] = spine.y
    }
  }
  mesh.geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4))
  mesh.geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4))
  const result = new THREE.SkinnedMesh(mesh.geometry, mesh.material)
  result.position.copy(mesh.position)
  result.quaternion.copy(mesh.quaternion)
  result.scale.copy(mesh.scale)
  result.name = mesh.name
  result.userData = mesh.userData
  result.castShadow = mesh.castShadow
  result.receiveShadow = mesh.receiveShadow
  result.frustumCulled = false
  mesh.removeFromParent()
  parent.add(result)
  return result
}

function attachAt(part: THREE.Object3D, parent: THREE.Object3D, origin: THREE.Vector3) {
  part.position.sub(origin)
  parent.add(part)
}

function bone(parent: THREE.Object3D, name: string, center: THREE.Vector3) {
  const part = new THREE.Bone()
  part.name = name
  part.position.copy(center)
  parent.add(part)
  return part
}

interface Leg {
  group: THREE.Group
  origin: THREE.Vector3
  limbs: THREE.Object3D[]
  arm?: {
    mesh: THREE.Mesh
    hind: boolean
    rotation: THREE.Quaternion
    scale: THREE.Vector3
    axis: THREE.Vector3
    upper: THREE.Vector3
    lower: THREE.Vector3
    length: number
  }
}

const rightTurnOrder = [1, 2, 0, 3]
const leftTurnOrder = [0, 3, 1, 2]
const rightBackStepOrder = [3, 0, 2, 1]
const leftBackStepOrder = [2, 1, 3, 0]

function pawStep(progress: number, cycles: number, order: number) {
  const interval = 0.92 / (4 * cycles)
  const period = interval * 4
  const first = 0.04 + interval * order
  const cycle = Math.floor((progress - first) / period)
  const start = first + period * cycle
  const swing = clamp((progress - start) / (0.92 * interval), 0, 1)
  const landing = (index: number) => {
    if (index < 0) return 0
    if (index >= cycles - 1) return 1
    // Paired paws replant at the same point in the cycle so they stay apart.
    return smoothstep(0.04 + (index + 1) * period, 0, 1)
  }
  return {
    placement: lerp(landing(cycle - 1), landing(cycle), smoothstep(swing, 0, 1)),
    lift: cycle >= 0 && cycle < cycles && swing > 0 && swing < 1 ? Math.sin(Math.PI * swing) ** 2 : 0,
    swing,
  }
}

function stepAround(out: PoseFrame, turn: ChinchillaTurn, legs: readonly Leg[]) {
  const progress = clamp(turn.progress, 0, 1)
  const yawProgress = smoothstep(progress, 0, 1)
  const direction = Math.sign(turn.angle)
  const cycles = Math.max(1, Math.ceil(Math.abs(turn.angle) / 1.12))
  const order = direction > 0 ? rightTurnOrder : leftTurnOrder
  const weight = Math.sin(Math.PI * progress) ** 2
  const sway = direction * Math.sin(tau * progress) * weight
  const look = direction * Math.min(1, Math.abs(turn.angle) / 0.65)
    * smoothstep(progress, 0, 0.24) * (1 - smoothstep(progress, 0.60, 1))
  out.head.y += 0.105 * look
  out.tail.y -= 0.080 * look
  out.ears[0] -= 0.026 * look
  out.ears[1] += 0.026 * look
  out.lateral += 0.006 * sway
  out.roll += 0.022 * sway
  out.height -= 0.002 * weight
  out.pitch += 0.011 * weight

  for (let step = 0; step < order.length; step++) {
    const index = order[step]
    const front = index < 2
    const paw = out.paws[index]
    const origin = legs[index].origin
    const { placement, lift, swing } = pawStep(progress, cycles, step)
    const angle = turn.angle * (placement - yawProgress)
    const sine = Math.sin(angle)
    const cosine = Math.cos(angle)

    // Inverse-rotate the planted anchor so the cage-space foot stays still as the root turns.
    paw.offset.set(origin.x * (cosine - 1) + origin.z * sine, (front ? 0.016 : 0.019) * lift,
      origin.z * (cosine - 1) - origin.x * sine)
    paw.follow = 0
    paw.pitch = 0.18 * lift * (1 - 2 * swing)
    paw.yaw = angle
  }
}

function stepAlong(out: PoseFrame, shuffle: ChinchillaShuffle) {
  const progress = clamp(shuffle.progress, 0, 1)
  const travel = smoothstep(progress, 0, 1)
  const distance = Math.hypot(shuffle.x, shuffle.z)
  const stride = lerp(0.086, 0.105, Math.abs(shuffle.z) / distance)
  const cycles = Math.max(1, Math.ceil(distance / stride))
  const strength = lerp(0.5, 1, clamp(distance / 0.145, 0, 1))
  const backward = shuffle.z < -Math.abs(shuffle.x) * 0.55
  const right = shuffle.x >= 0
  const order = backward ? (right ? rightBackStepOrder : leftBackStepOrder)
    : right ? rightTurnOrder : leftTurnOrder
  const weight = strength * Math.sin(Math.PI * progress) ** 2
  out.lateral += 0.005 * weight * shuffle.x / distance
  out.pitch += 0.014 * weight * shuffle.z / distance
  out.roll -= 0.018 * weight * shuffle.x / distance
  out.height -= 0.002 * weight

  for (let step = 0; step < order.length; step++) {
    const index = order[step]
    const front = index < 2
    const paw = out.paws[index]
    const { placement, lift, swing } = pawStep(progress, cycles, step)
    const load = strength * lift
    // The planted paw cancels the root's translation until its next step.
    const movement = placement - travel
    paw.offset.set(shuffle.x * movement, (front ? 0.017 : 0.019) * load, shuffle.z * movement)
    paw.follow = 0
    paw.pitch = (backward ? -0.18 : 0.18) * load * (1 - 2 * swing)
    paw.yaw = 0
  }
}

function buildLegs(model: THREE.Group, parts: THREE.Mesh[]) {
  const result: Leg[] = []
  const armTemplate = parts.find(part => part.name === 'Short furred forearm')
  for (const front of [true, false]) {
    for (const side of [-1, 1]) {
      const paw = parts.find(part => part.name === (front ? 'Tucked front paw' : 'Tucked back paw') && part.position.x * side > 0)
      if (!paw) throw new Error('Chinchilla model is missing a paw')
      const digits = parts.filter(part => part.parent === model
        && part.name === (front ? 'Tiny fore toes' : 'Hind toe tip') && part.position.x * side > 0)
      const origin = new THREE.Vector3(paw.position.x, 0, paw.position.z)
      const group = new THREE.Group()
      group.name = (side < 0 ? 'Left ' : 'Right ') + (front ? 'front wrist' : 'back ankle')
      group.position.copy(origin)
      model.add(group)
      const limbs = [paw, ...digits]
      for (const part of limbs) attachAt(part, group, origin)
      const arm = front ? parts.find(part => part.name === 'Short furred forearm' && part.position.x * side > 0)
        : armTemplate?.clone()
      if (!arm) {
        result.push({ group, origin, limbs })
        continue
      }
      if (!front) {
        arm.name = 'Furred hind hock'
        arm.visible = false
        arm.position.copy(origin).add(new THREE.Vector3(-side * 0.004, 0.044, -0.011))
        arm.quaternion.setFromUnitVectors(forwards, new THREE.Vector3(-side * 0.19, 0.93, -0.24).normalize())
        arm.scale.set(0.0145, 0.0135, 0.030)
        model.add(arm)
      }
      const axis = forwards.clone().applyQuaternion(arm.quaternion)
      const upper = arm.position.clone().addScaledVector(axis, arm.scale.z)
      const lower = arm.position.clone().addScaledVector(axis, -arm.scale.z)
      result.push({
        group, origin, limbs,
        arm: { mesh: arm, hind: !front, rotation: arm.quaternion.clone(), scale: arm.scale.clone(), axis, upper, lower, length: arm.scale.z * 2 },
      })
    }
  }
  return result
}

function groundSamples(body: THREE.Mesh, tail: THREE.Mesh, coat: THREE.Mesh, tailFiberStart: number) {
  const data: number[] = []
  const trunk: THREE.Vector3[] = []
  const seatedTrunk: THREE.Vector3[] = []
  const rump: number[] = []
  const skull: THREE.Vector3[] = []
  const plume: THREE.Vector3[] = []
  const curved: number[] = []
  const lumbarPoints: THREE.Vector3[] = []
  const thoracicPoints: THREE.Vector3[] = []
  const pelvisPoints: THREE.Vector3[] = []
  const weights = new THREE.Vector3()
  for (const mesh of [body, tail, coat]) {
    const point = mesh.geometry.getAttribute('position')
    const seat = mesh.geometry.morphAttributes.position?.[0]
    for (let index = 0; index < point.count; index++) {
      const z = point.getZ(index)
      const tailVertex = mesh === tail || (mesh === coat && index >= tailFiberStart)
      const weight = tailVertex ? -1 : neckWeight(z)
      const position = new THREE.Vector3().fromBufferAttribute(point, index)
      const dy = seat?.getY(index) ?? 0
      if (!tailVertex && weight !== 1 && dy === 0) {
        const { x: lumbar, y: thoracic } = spineWeights(z, weights)
        if (lumbar === 1) lumbarPoints.push(position)
        else if (thoracic === 1) thoracicPoints.push(position)
        else if (lumbar === 0 && thoracic === 0 && weight === 0) pelvisPoints.push(position)
        else curved.push(position.x, position.y, position.z, lumbar, thoracic, weight)
      }
      if (weight > 0 && weight < 1) {
        data.push(position.x, position.y, z, weight)
        continue
      }
      if (weight === 0) {
        trunk.push(position)
        if (seat && dy !== 0) rump.push(position.x, position.y, position.z, dy, seat.getZ(index))
        else seatedTrunk.push(position)
      } else {
        (weight < 0 ? plume : skull).push(position)
      }
    }
  }
  // Rigid skin regions need only their outside vertices to calculate the lowest point
  // at any tilt. The neck seam and the compressed rump require individual samples.
  const rest: number[] = []
  const seated: number[] = []
  for (const [points, weight, destination] of [
    [trunk, 0, rest], [seatedTrunk, 0, seated], [skull, 1, data], [plume, -1, data],
  ] as const) addHullSamples(destination, points, weight)
  for (const [points, lumbar, thoracic, skullWeight] of [
    [pelvisPoints, 0, 0, 0], [lumbarPoints, 1, 0, 0], [thoracicPoints, 0, 1, 0], [skull, 0, 0, 1], [plume, 0, 0, -1],
  ] as const) {
    for (const point of hullCorners(points)) curved.push(point.x, point.y, point.z, lumbar, thoracic, skullWeight)
  }
  return {
    rest: new Float32Array([...data, ...rest]),
    seated: new Float32Array([...data, ...seated]),
    rump: new Float32Array(rump),
    curved: new Float32Array(curved),
  }
}

function addHullSamples(data: number[], points: THREE.Vector3[], weight: number) {
  for (const point of hullCorners(points)) data.push(point.x, point.y, point.z, weight)
}

function hullCorners(points: THREE.Vector3[]) {
  if (points.length < 4) return points
  const corners = new Set<THREE.Vector3>()
  const hull = new ConvexHull().setFromPoints(points)
  for (const face of hull.faces) {
    const edge = face.edge
    corners.add(edge.head().point)
    corners.add(edge.next.head().point)
    corners.add(edge.prev.head().point)
  }
  return corners
}

function treadRise(forward: number, radius: number) {
  const along = Math.min(Math.abs(forward), radius * 0.92)
  return radius - Math.sqrt(radius * radius - along * along)
}

function minimumY(samples: Float32Array, body: THREE.Matrix4, head: THREE.Matrix4, tail: THREE.Matrix4, wheelRadius?: number) {
  const b = body.elements
  const h = head.elements
  const t = tail.elements
  let min = Infinity
  for (let index = 0; index < samples.length; index += 4) {
    const x = samples[index]
    const y = samples[index + 1]
    const z = samples[index + 2]
    const influence = samples[index + 3]
    const hipsY = b[1] * x + b[5] * y + b[9] * z + b[13]
    const skullY = h[1] * x + h[5] * y + h[9] * z + h[13]
    let height = influence < 0 ? t[1] * x + t[5] * y + t[9] * z + t[13] : lerp(hipsY, skullY, influence)
    if (wheelRadius && height < wheelRadius * 0.5) {
      const hipsZ = b[2] * x + b[6] * y + b[10] * z + b[14]
      const skullZ = h[2] * x + h[6] * y + h[10] * z + h[14]
      const forward = influence < 0 ? t[2] * x + t[6] * y + t[10] * z + t[14] : lerp(hipsZ, skullZ, influence)
      height -= treadRise(forward, wheelRadius)
    }
    min = Math.min(min, height)
  }
  return min
}

function rumpMinimumY(samples: Float32Array, body: THREE.Matrix4, seat: number) {
  const b = body.elements
  let min = Infinity
  for (let index = 0; index < samples.length; index += 5) {
    min = Math.min(min, b[1] * samples[index] + b[5] * (samples[index + 1] + seat * samples[index + 3])
      + b[9] * (samples[index + 2] + seat * samples[index + 4]) + b[13])
  }
  return min
}

function curvedMinimumY(samples: Float32Array, body: THREE.Matrix4, lumbar: THREE.Matrix4,
  chest: THREE.Matrix4, head: THREE.Matrix4, tail: THREE.Matrix4) {
  const b = body.elements
  const l = lumbar.elements
  const c = chest.elements
  const h = head.elements
  const t = tail.elements
  let min = Infinity
  for (let index = 0; index < samples.length; index += 6) {
    const x = samples[index]
    const y = samples[index + 1]
    const z = samples[index + 2]
    const skull = samples[index + 5]
    const base = b[1] * x + b[5] * y + b[9] * z + b[13]
    const height = skull < 0 ? t[1] * x + t[5] * y + t[9] * z + t[13] : base
      + samples[index + 3] * (l[1] * x + l[5] * y + l[9] * z + l[13] - base)
      + samples[index + 4] * (c[1] * x + c[5] * y + c[9] * z + c[13] - base)
      + skull * (h[1] * x + h[5] * y + h[9] * z + h[13] - base)
    min = Math.min(min, height)
  }
  return min
}

export function createChinchillaRig(model: THREE.Group): {
  apply(pose: ChinchillaPose, phase: number, previousPose?: ChinchillaPose, blend?: number,
    wheelRadius?: number, jump?: ChinchillaJump, turn?: ChinchillaTurn, shuffle?: ChinchillaShuffle): void
} {
  const parts = model.children.filter((part): part is THREE.Mesh => part instanceof THREE.Mesh)
  const shell = parts.find(part => part.name.startsWith('Cream plush coat'))
  const fur = parts.find(part => part.name.startsWith('Layered wisps'))
  const tail = parts.find(part => part.name.startsWith('Swept tail'))
  if (!shell || !fur || !tail) throw new Error('Chinchilla model is missing its coat or tail')

  const tailFiberStart = Number(fur.userData.tailFiberStart)
  seatMorph(shell, shell.geometry.getAttribute('position').count, 0.0020)
  seatMorph(fur, tailFiberStart, 0.0014)
  const samples = groundSamples(shell, tail, fur, tailFiberStart)
  const torso = new THREE.Group()
  torso.name = 'Chinchilla posture'
  model.add(torso)
  const spine = bone(torso, 'Torso bone', pelvis)
  const lumbar = bone(spine, 'Lumbar spine', waist.clone().sub(pelvis))
  const chest = bone(lumbar, 'Thoracic spine', ribCage.clone().sub(waist))
  const neckRest = neck.clone().sub(ribCage)
  const head = bone(chest, 'Neck bone', neckRest)
  const tailPivot = bone(spine, 'Tail bone', tailBase.clone().sub(pelvis))
  const jawOrigin = new THREE.Vector3(0, 0.090, 0.243)
  const jaw = new THREE.Group()
  jaw.name = 'Short jaw hinge'
  jaw.position.copy(jawOrigin).sub(neck)
  head.add(jaw)
  const mouthDetail = new THREE.SphereGeometry(1, 16, 10)
  const mouth = new THREE.Mesh(mouthDetail, new THREE.MeshStandardMaterial({ color: 0x664744, roughness: 0.86 }))
  mouth.name = 'Open mouth during chewing'
  mouth.position.set(0, 0.081, 0.263).sub(jawOrigin)
  mouth.scale.set(0.0059, 0.0029, 0.0023)
  mouth.visible = false
  jaw.add(mouth)
  const tongue = new THREE.Mesh(mouthDetail, new THREE.MeshStandardMaterial({ color: 0xc88881, roughness: 0.73 }))
  tongue.name = 'Brief drinking tongue'
  tongue.position.set(0, 0.086, 0.271).sub(jawOrigin)
  tongue.scale.set(0.0037, 0.0013, 0.0041)
  tongue.visible = false
  jaw.add(tongue)
  const pellet = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.0066, 0.016, 9),
    new THREE.MeshStandardMaterial({ color: 0x887051, roughness: 0.94 }))
  pellet.name = 'Held feed pellet'
  pellet.position.set(0.001, 0.075, 0.278).sub(neck)
  pellet.rotation.set(0.23, 0.03, -0.71)
  pellet.visible = false
  head.add(pellet)
  const shellSkin = skin(shell, torso, () => false)
  const furSkin = skin(fur, torso, index => index >= tailFiberStart)
  attachAt(tail, tailPivot, tailBase)
  const legs = buildLegs(model, parts)

  const ears = parts.filter(part => part.name.startsWith('Dusky rounded'))
  const whiskers = parts.find(part => part.name === 'Fine white whiskers')
  const whiskerBuffer = whiskers?.geometry.getAttribute('position')
  const whiskerRest = whiskerBuffer?.array.slice()
  if (whiskers) whiskers.frustumCulled = false
  let flexedWhiskers = false
  const eyes: { mesh: THREE.Mesh; height: number }[] = []
  const catchlights: THREE.Mesh[] = []
  const earPivots = ears.map(ear => {
    const origin = new THREE.Vector3().fromArray(ear.userData.posePivot)
    const pivot = new THREE.Group()
    pivot.name = 'Ear hinge'
    pivot.position.copy(origin).sub(neck)
    head.add(pivot)
    attachAt(ear, pivot, origin)
    return pivot
  })
  for (const part of parts) {
    if (part.parent !== model || part.name === 'Short furred forearm') continue
    if (part.name === 'Soft mouth crease' || part.name === 'Soft midline below nose') {
      attachAt(part, jaw, jawOrigin)
      continue
    }
    if (part.name === 'Rounded dark eye') eyes.push({ mesh: part, height: part.scale.y })
    if (part.name === 'Soft catchlight') catchlights.push(part)
    attachAt(part, head, neck)
  }

  model.updateWorldMatrix(true, true)
  const skeleton = new THREE.Skeleton([spine, head, tailPivot, lumbar, chest])
  shellSkin.bind(skeleton, shellSkin.matrixWorld)
  furSkin.bind(skeleton, furSkin.matrixWorld)
  const disposeSkin = () => {
    skeleton.dispose()
    shellSkin.geometry.removeEventListener('dispose', disposeSkin)
  }
  shellSkin.geometry.addEventListener('dispose', disposeSkin)

  const neutral = frame()
  const target = frame()
  const start = frame()
  const current = frame()
  const pelvisMatrix = new THREE.Matrix4()
  const lumbarMatrix = new THREE.Matrix4()
  const chestMatrix = new THREE.Matrix4()
  const headMatrix = new THREE.Matrix4()
  const tailMatrix = new THREE.Matrix4()
  const inverseWaist = new THREE.Matrix4().makeTranslation(-waist.x, -waist.y, -waist.z)
  const inverseChest = new THREE.Matrix4().makeTranslation(-ribCage.x, -ribCage.y, -ribCage.z)
  const inverseNeck = new THREE.Matrix4().makeTranslation(-neck.x, -neck.y, -neck.z)
  const inverseTail = new THREE.Matrix4().makeTranslation(-tailBase.x, -tailBase.y, -tailBase.z)
  const chestRotation = new THREE.Quaternion()
  const footShapes = new THREE.Matrix4()
  const footOrigin = new THREE.Vector3()
  const armRoot = new THREE.Vector3()
  const armWrist = new THREE.Vector3()
  const armDirection = new THREE.Vector3()
  const inverseHeadMatrix = new THREE.Matrix4()
  let activePose: ChinchillaPose | undefined
  let startingPose: ChinchillaPose | undefined

  function updateLeg(leg: Leg, wanted: PawPose, posture: THREE.Matrix4, orientation: THREE.Quaternion, wheelRadius?: number) {
    const group = leg.group
    footOrigin.copy(leg.origin).applyMatrix4(posture)
    group.position.copy(leg.origin).lerp(footOrigin, wanted.follow).add(wanted.offset)
    group.quaternion.identity().slerp(orientation, wanted.follow)
    if (wanted.yaw !== 0) group.rotateY(wanted.yaw)
    const onWheel = wheelRadius !== undefined && wheelRadius > 0
    const slope = onWheel ? Math.asin(clamp(group.position.z / wheelRadius, -0.78, 0.78)) : 0
    group.rotateX(wanted.pitch - slope)
    group.updateMatrix()

    let lowerEdge = Infinity
    for (const limb of leg.limbs) {
      limb.updateMatrix()
      const elements = footShapes.multiplyMatrices(group.matrix, limb.matrix).elements
      // An ellipsoid's vertical support is the length of its transformed Y row.
      lowerEdge = Math.min(lowerEdge, elements[13] - Math.hypot(elements[1], elements[5], elements[9]))
    }
    const tread = onWheel ? wheelRadius * (1 - Math.cos(slope)) : 0
    if (lowerEdge < -1e-7 || tread !== 0) {
      group.position.y += Math.max(0, -lowerEdge) + tread
      group.updateMatrix()
    }

    const arm = leg.arm
    if (!arm) return
    const stretchSupport = 0.64 * smoothstep(current.forward, 0, 0.019) * smoothstep(current.pitch, 0.035, 0.095)
    const hindSupport = arm.hind ? Math.max(smoothstep(-current.pitch, 0.18, 0.38), stretchSupport) : 1
    if (arm.hind) {
      arm.mesh.visible = hindSupport > 0
      if (!arm.mesh.visible) return
    }
    armRoot.copy(arm.upper).applyMatrix4(posture)
    armWrist.copy(arm.lower).sub(leg.origin).applyMatrix4(group.matrix)
    armDirection.subVectors(armRoot, armWrist)
    const length = Math.max(0.001, armDirection.length())
    arm.mesh.position.copy(armRoot).lerp(armWrist, 0.5)
    arm.mesh.quaternion.setFromUnitVectors(arm.axis, armDirection.multiplyScalar(1 / length)).multiply(arm.rotation)
    arm.mesh.scale.copy(arm.scale)
    const fullness = hindSupport * (arm.hind ? current.hockFullness : 1)
    arm.mesh.scale.x *= fullness
    arm.mesh.scale.y *= fullness
    arm.mesh.scale.z *= length / arm.length
  }

  function settleWhiskers(skull: THREE.Matrix4, wheelRadius?: number) {
    if (!whiskerBuffer || !whiskerRest) return
    const heads = skull.elements
    const inverse = inverseHeadMatrix.copy(skull).invert().elements
    let flexed = false
    for (let index = 0; index < whiskerRest.length; index += 3) {
      const x = whiskerRest[index]
      const y = whiskerRest[index + 1]
      const z = whiskerRest[index + 2]
      const height = heads[1] * x + heads[5] * y + heads[9] * z + heads[13]
      let ground = 0.003
      if (wheelRadius) {
        const fore = heads[2] * x + heads[6] * y + heads[10] * z + heads[14]
        ground += treadRise(fore, wheelRadius)
      }
      if (height < ground) {
        const delta = ground + 0.002 * Math.tanh((height - ground) / 0.002) - height
        whiskerBuffer.setXYZ(index / 3, x + inverse[4] * delta, y + inverse[5] * delta, z + inverse[6] * delta)
        flexed = true
      } else if (flexedWhiskers) {
        whiskerBuffer.setXYZ(index / 3, x, y, z)
      }
    }
    if (flexed || flexedWhiskers) whiskerBuffer.needsUpdate = true
    flexedWhiskers = flexed
  }

  function apply(pose: ChinchillaPose, phase: number, previousPose?: ChinchillaPose,
    blend = 1, wheelRadius?: number, jump?: ChinchillaJump, turn?: ChinchillaTurn, shuffle?: ChinchillaShuffle) {
    if (pose !== activePose || previousPose !== startingPose) {
      if (activePose && activePose === previousPose) interpolate(start, current, current, 0)
      else samplePose(start, previousPose ?? pose, 0, neutral)
      activePose = pose
      startingPose = previousPose
    }
    const onWheel = wheelRadius !== undefined && wheelRadius > 0
    if (jump && pose === 'hop' && !onWheel) {
      sampleTravelJump(target, jump, neutral)
      const entry = jump.stage === 'load' ? Math.max(clamp(blend, 0, 1), smoothstep(jump.progress, 0.12, 0.86)) : 1
      interpolate(current, start, target, entry)
    } else {
      samplePose(target, pose, phase, neutral)
      interpolate(current, start, target, clamp(blend, 0, 1))
      if (turn && !onWheel && Math.abs(turn.angle) > 0.01) stepAround(current, turn, legs)
      else if (shuffle && !onWheel && Math.hypot(shuffle.x, shuffle.z) > 0.004) stepAlong(current, shuffle)
    }

    torso.rotation.set(current.pitch, 0, current.roll)
    torso.scale.set(1, current.verticalScale, onWheel ? 0.94 : current.lengthScale)
    torso.position.copy(hip).multiply(torso.scale).applyQuaternion(torso.quaternion).negate().add(hip)
    torso.position.x += current.lateral
    torso.position.y += current.height + (onWheel ? 0.018 : 0)
    torso.position.z += current.forward
    lumbar.rotation.x = onWheel ? 0 : current.lumbar
    chest.rotation.x = onWheel ? 0 : current.thoracic
    const articulated = lumbar.rotation.x !== 0 || chest.rotation.x !== 0
    head.position.copy(neckRest).add(current.headOffset)
    if (onWheel) {
      head.position.y += 0.006
      head.position.z -= 0.018
    }
    head.rotation.set(current.head.x - (onWheel ? 0.092 : 0), current.head.y, current.head.z)
    tailPivot.rotation.set(current.tail.x + (onWheel ? 0.42 : 0),
      current.tail.y + (onWheel ? 0.58 : 0), current.tail.z - (onWheel ? 0.20 : 0))
    torso.updateMatrix()
    lumbar.updateMatrix()
    chest.updateMatrix()
    head.updateMatrix()
    tailPivot.updateMatrix()

    pelvisMatrix.multiplyMatrices(torso.matrix, spine.matrix)
    lumbarMatrix.multiplyMatrices(pelvisMatrix, lumbar.matrix)
    chestMatrix.multiplyMatrices(lumbarMatrix, chest.matrix)
    headMatrix.multiplyMatrices(chestMatrix, head.matrix).multiply(inverseNeck)
    tailMatrix.multiplyMatrices(pelvisMatrix, tailPivot.matrix).multiply(inverseTail)
    lumbarMatrix.multiply(inverseWaist)
    chestMatrix.multiply(inverseChest)
    const seat = onWheel ? 0 : current.seat
    shellSkin.morphTargetInfluences![0] = seat
    furSkin.morphTargetInfluences![0] = seat
    let bottom = articulated
      ? curvedMinimumY(samples.curved, torso.matrix, lumbarMatrix, chestMatrix, headMatrix, tailMatrix)
      : minimumY(seat > 0 ? samples.seated : samples.rest, torso.matrix, headMatrix, tailMatrix,
        onWheel ? wheelRadius : undefined)
    if (seat > 0 || articulated) bottom = Math.min(bottom, rumpMinimumY(samples.rump, torso.matrix, seat))
    const correction = Math.max(0, lerp(0.006, 0.0008, seat) - bottom)
    if (correction !== 0) {
      torso.position.y += correction
      torso.updateMatrix()
      chestMatrix.elements[13] += correction
      headMatrix.elements[13] += correction
    }

    chestRotation.copy(torso.quaternion).multiply(lumbar.quaternion).multiply(chest.quaternion)
    for (let index = 0; index < legs.length; index++) {
      const front = index < 2 && articulated
      updateLeg(legs[index], current.paws[index], front ? chestMatrix : torso.matrix,
        front ? chestRotation : torso.quaternion, wheelRadius)
    }
    settleWhiskers(headMatrix, onWheel ? wheelRadius : undefined)
    for (let index = 0; index < earPivots.length; index++) {
      const side = index === 0 ? -1 : 1
      const flex = current.ears[index]
      earPivots[index].rotation.set(-0.42 * flex, side * 0.42 * flex, -side * flex)
    }
    const opening = 1 - 0.93 * current.blink
    for (const eye of eyes) eye.mesh.scale.y = eye.height * opening
    for (const glint of catchlights) glint.visible = opening > 0.67
    jaw.rotation.x = 0.21 * current.chew
    mouth.visible = current.chew > 0.27
    mouth.scale.set(0.0059, 0.0029 * current.chew, 0.0023)
    tongue.visible = current.lick > 0.32
    tongue.scale.set(0.0037, 0.0013, 0.0041 * current.lick)
    tongue.position.z = 0.027 + 0.005 * current.lick
    pellet.visible = current.pellet > 0.46
    pellet.rotation.z = -0.71 + 0.07 * current.chew
  }

  return { apply }
}
