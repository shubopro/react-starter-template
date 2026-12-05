import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createMinnieCoatGeometry, createMinnieCoatMaps } from './minnieCoat'
import { minnieGaits, sampleMinnieGait, sampleMinnieGallop, solveMinnieLeg } from './minnieGait'

export type MinnieMotion = 'idle' | 'walk' | 'run' | 'sit' | 'scratch' | 'yawn' | 'pet' | 'pant' | 'snack' | 'eat' | 'drink' | 'sleep' | 'wake'
export const minnieScaleFactor = 1.20
export const minnieSitDuration = 3100
export const minnieSitTransition = 440

type Dimensions = [x: number, y: number, z: number]
type FleeceColor = (x: number, y: number, z: number, noise: number) => number
type FleeceProfile = (x: number, y: number, z: number) => Dimensions

const cycle = Math.PI * 2
const smooth = THREE.MathUtils.smoothstep
const referenceScale = 0.97
export const minnieBowlDistance = 0.538
const fleeceTones = [0x25292c, 0x343a3d, 0x484f53, 0x626a6f, 0x858d91, 0xa5aaac, 0xcec9bb]
const foodContactHeight = [0.084, 0.084, 0.094, 0.109, 0.128, 0.142, 0.157, 0.178, 0.200]
const waterContactHeight = [0.074, 0.074, 0.090, 0.109, 0.127, 0.147, 0.166, 0.183, 0.199]

function timer(seconds: number, length: number, rampIn: number, rampOut: number) {
  return smooth(seconds, 0, rampIn) * (1 - smooth(seconds, length - rampOut, length))
}

function pivot(parent: THREE.Object3D, x = 0, y = 0, z = 0) {
  const item = new THREE.Group()
  item.position.set(x, y, z)
  parent.add(item)
  return item
}

function legJoint(parent: THREE.Object3D, name: string, x: number, y: number, z: number) {
  const joint = new THREE.Bone()
  joint.name = name
  joint.position.set(x, y, z)
  parent.add(joint)
  return joint
}

function fleeceTone(strength: number, noise: number) {
  const tint = THREE.MathUtils.clamp((strength + (noise - 0.5) * 0.42) * 6.45, 0, 6)
  const index = Math.min(5, Math.floor(tint))
  const low = fleeceTones[index]
  const high = fleeceTones[index + 1]
  const fraction = tint - index
  const blend = (shift: number) => Math.round(THREE.MathUtils.lerp((low >> shift) & 255, (high >> shift) & 255, fraction))
  return (blend(16) << 16) | (blend(8) << 8) | blend(0)
}

function fleckBand(value: number, center: number, width: number) {
  const distance = (value - center) / width
  return Math.exp(-distance * distance)
}

function trunkContour(x: number, y: number, z: number): Dimensions {
  const ribs = fleckBand(z, 0.36, 0.53)
  const shoulder = fleckBand(z, 0.60 - 0.24 * y, 0.28)
  const withers = fleckBand(z, 0.44, 0.26)
  const sternum = fleckBand(z, 0.69, 0.25)
  const forechest = smooth(z, 0.02, 0.37) * (1 - smooth(z, 0.74, 1))
  const loin = fleckBand(z, -0.31, 0.35)
  const haunch = fleckBand(z, -0.70, 0.28)
  const glute = haunch * smooth(y, -0.81, -0.28) * (1 - smooth(y, 0.12, 0.60))
  const width = 0.89 + 0.24 * ribs + 0.14 * shoulder + 0.24 * haunch + 0.085 * glute - 0.16 * loin
    - 0.13 * forechest * (1 - 0.40 * smooth(y, 0.20, 0.76))
  const back = 0.94 + 0.14 * withers + 0.087 * haunch - 0.028 * loin
  const underbody = 0.94 + 0.14 * ribs + 0.07 * haunch - 0.30 * loin - 0.104 * forechest
  const center = 0.073 * loin + 0.043 * haunch + 0.011 * sternum
  return [x * width, y * THREE.MathUtils.lerp(underbody, back, smooth(y, -0.32, 0.30)) + center,
    z - 0.031 * sternum * smooth(-y, 0.10, 0.72)]
}

function pawCleft(x: number) {
  return Math.max(fleckBand(x, 0, 0.100), 0.88 * fleckBand(Math.abs(x), 0.48, 0.105))
}

function sculptPaw(rear: boolean, side: number, wristSilver: number) {
  const geometry = new THREE.SphereGeometry(1, 48, 26)
  const points = geometry.getAttribute('position')
  const colors = new Float32Array(points.count * 3)
  const tint = new THREE.Color()
  const width = rear ? 0.0315 : 0.033
  for (let vertex = 0; vertex < points.count; vertex++) {
    const x = points.getX(vertex)
    const y = points.getY(vertex)
    const z = points.getZ(vertex)
    const toe = smooth(z, 0.15, 0.80)
    const heel = smooth(-z, 0.19, 0.88)
    const cleft = pawCleft(x)
    const wrist = smooth(y, -0.16, 0.83) * (1 - 0.90 * smooth(z, 0.17, 0.85))
    // Each toe rises from the same paw, with the two middle toes leading the curve.
    const across = width * x * (1 - 0.24 * heel - 0.16 * wrist + 0.14 * toe)
    const top = y * (0.92 - 0.18 * toe) + 0.18 * toe * (1 - 1.9 * cleft) * smooth(y, -0.45, 0.50)
    const pad = y * (1.16 - 0.10 * toe)
    const high = Math.max(-0.0235, 0.004 + 0.0275 * THREE.MathUtils.lerp(pad, top, smooth(y, -0.68, -0.23)))
    const forward = 0.010 + 0.038 * (z + 0.115 * toe * (1 - Math.abs(x)) - 0.29 * toe * cleft)
    points.setXYZ(vertex, across, high, forward)
    const glow = toe * smooth(y, -0.68, 0.14) * (1 - 0.93 * cleft)
    const silver = wrist * (0.24 + wristSilver * 0.44) * fleckBand(x + z * 0.22, 0.10 * side, 0.73)
    const grain = 0.49 + 0.13 * Math.sin(21 * x + 12 * y) * Math.sin(19 * z + 7 * x)
    tint.setHex(fleeceTone(0.075 + silver + 0.38 * glow, grain)).toArray(colors, vertex * 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

function bodyFleece(position: Dimensions, size: Dimensions): FleeceColor {
  return (localX, localY, localZ, noise) => {
    const x = position[0] + localX * size[0]
    const y = position[1] + localY * size[1]
    const z = position[2] + localZ * size[2]
    const wave = Math.sin(28 * x + 15 * y) * 0.023 + x * 0.32
    // The photos show ragged silver bands across the dark back rather than a uniform grey coat.
    const back = smooth(y, 0.325, 0.445)
    const bands = back * Math.max(
      0.68 * fleckBand(z, -0.153 + wave, 0.031 + Math.abs(x) * 0.14),
      0.76 * fleckBand(z, -0.062 - wave, 0.034),
      0.60 * fleckBand(z, 0.042 + wave, 0.028),
    )
    const bib = smooth(z, 0.139, 0.225) * fleckBand(x, -0.027, 0.083)
      * (0.31 + 0.38 * fleckBand(y, 0.356, 0.069))
    const sidePatch = 0.46 * fleckBand(z, -0.103 + x * 0.26, 0.037)
      * fleckBand(y, 0.346, 0.068) * smooth(x, 0.017, 0.105)
    const mottling = 0.08 * Math.sin(112 * z + 28 * y) * Math.cos(65 * x - 41 * y)
      + 0.055 * Math.sin(237 * z - 108 * x) * Math.cos(165 * y + 101 * x)
    return fleeceTone(0.12 + 0.94 * Math.max(bands, bib, sidePatch) + mottling, noise)
  }
}

const faceCenter: Dimensions = [0, 0.123, 0.1275]
const faceSize: Dimensions = [0.094, 0.086, 0.1435]
const muzzleStart = 0.158
const muzzleScale = 2 / 3

function muzzleForward(z: number) {
  return z - (1 - muzzleScale) * (z - muzzleStart) * smooth(z, muzzleStart, 0.186)
}

const faceSections = [
  [-0.016, 0, 0.129, 0.129], [0.003, 0.054, 0.086, 0.182], [0.036, 0.089, 0.055, 0.205],
  [0.075, 0.095, 0.045, 0.208], [0.112, 0.084, 0.051, 0.197], [0.137, 0.069, 0.055, 0.179],
  [0.159, 0.057, 0.065, 0.152], [0.183, 0.047, 0.073, 0.136], [0.211, 0.038, 0.076, 0.126],
  [0.237, 0.034, 0.081, 0.124], [0.256, 0.029, 0.084, 0.122], [0.271, 0, 0.106, 0.106],
] as const // Forward, width, underside, bridge.

function faceRadius(next: number, channel: 1 | 2 | 3, mix: number) {
  const near = faceSections[next - 1]
  const far = faceSections[next]
  const previous = faceSections[next - 2] ?? near
  const following = faceSections[next + 1] ?? far
  const span = far[0] - near[0]
  const change = (far[channel] - near[channel]) / span
  const tangent = (a: number, b: number) => a * b > 0 ? 2 * a * b / (a + b) : 0
  const start = tangent(change, (near[channel] - previous[channel]) / Math.max(1e-6, near[0] - previous[0])) * span
  const end = tangent(change, (following[channel] - far[channel]) / Math.max(1e-6, following[0] - far[0])) * span
  const blend = mix * mix * (3 - 2 * mix)
  return THREE.MathUtils.lerp(near[channel], far[channel], blend)
    + mix * (1 - mix) * (start * (1 - mix) - end * mix)
}

function faceContour(x: number, y: number, z: number): Dimensions {
  const forward = faceCenter[2] + faceSize[2] * z
  const next = Math.max(1, faceSections.findIndex(section => section[0] >= forward - 1e-6))
  const before = faceSections[next - 1]
  const after = faceSections[next]
  const mix = THREE.MathUtils.clamp((forward - before[0]) / (after[0] - before[0]), 0, 1)
  const width = faceRadius(next, 1, mix)
  const low = faceRadius(next, 2, mix)
  const high = faceRadius(next, 3, mix)
  const across = Math.sqrt(Math.max(1e-8, 1 - z * z))
  // The same section carries the cheeks, brow and tapered muzzle all the way to the nose.
  const height = 0.5 * (low + high) + 0.5 * (high - low) * y / across
  const eyeSocket = 1 + 0.075 * fleckBand(forward, 0.147, 0.023) * fleckBand(height, 0.144, 0.026)
  return [x * width * eyeSocket / (faceSize[0] * across), (height - faceCenter[1]) / faceSize[1],
    (muzzleForward(forward) - faceCenter[2]) / faceSize[2]]
}

function faceFleece(x: number, y: number, z: number, noise: number) {
  const forward = faceCenter[2] + faceSize[2] * z
  const skull = (forward - 0.074) / 0.089
  const forehead = smooth(y, 0.09, 0.66) * smooth(skull, -0.40, 0.76)
    * (0.22 + 0.43 * fleckBand(x, 0.26, 0.47))
  const cheek = smooth(skull, 0.04, 0.87) * smooth(Math.abs(x), 0.31, 0.77)
    * fleckBand(y, -0.34, 0.43) * (x > 0 ? 0.64 : 0.48)
  const bridge = smooth(forward, 0.134, muzzleForward(0.208))
  const cream = smooth(Math.abs(x), 0.085, 0.25) * fleckBand(y, -0.26 + 0.12 * Math.sin(x * 7 + z * 4), 0.55)
    * (1 - smooth(forward, muzzleForward(0.250), muzzleForward(0.270))) * (x > 0 ? 0.81 : 0.69)
  return fleeceTone(THREE.MathUtils.lerp(0.15 + Math.max(forehead, cheek), 0.085 + cream, bridge)
    + 0.075 * Math.sin(12 * x - 6 * skull + 8 * y), noise)
}

function crownFleece(x: number, y: number, z: number, noise: number) {
  const forelock = smooth(z, -0.35, 0.77) * fleckBand(x, 0.19 + y * 0.18, 0.49)
  const brokenStreak = fleckBand(x, -0.54 + z * 0.16, 0.19) * smooth(y, -0.31, 0.56)
  const texture = 0.09 * Math.sin(x * 11 + z * 9) * Math.sin(y * 8 - z * 7)
  return fleeceTone(0.29 + forelock * 0.59 + brokenStreak * 0.28 + texture, noise)
}

function earColor(x: number, y: number, z: number, noise: number) {
  const edge = smooth(z, 0.08, 0.85) * fleckBand(x, -0.20 + y * 0.25, 0.27)
  const wave = x + 0.12 * Math.sin(y * 4.1 + z * 2.4)
  const streak = smooth(z, 0.34, 0.83) * fleckBand(wave, 0.37, 0.11) * fleckBand(y, -0.34, 0.48)
  return fleeceTone(0.08 + edge * 0.38 + streak * 0.36, noise * 0.84)
}

function hangingEar(side: number): FleeceProfile {
  return (x, y, z) => {
    const down = (1 - y) / 2
    const width = 0.54 + 0.59 * smooth(down, 0.16, 0.73)
    const sweep = 0.19 * smooth(down, 0.24, 0.85) - 0.22 * (1 - smooth(down, 0, 0.45))
    const forward = 0.11 * smooth(down, 0.36, 0.92) - 0.07 * Math.sin(Math.PI * down)
    return [x * width + side * sweep, y, z * (0.74 + 0.27 * smooth(down, 0.17, 0.68)) + forward]
  }
}

export function createMinnieModel(): {
  root: THREE.Group
  pose: (motion: MinnieMotion, seconds: number, bowlLevel?: number) => void
} {
  const root = new THREE.Group()
  root.name = 'Minnie'
  root.scale.setScalar(referenceScale * minnieScaleFactor)
  const body = pivot(root)
  const smoothGeometry = new THREE.SphereGeometry(1, 20, 14)

  const material = (color: number, roughness = 0.86) => new THREE.MeshStandardMaterial({ color, roughness })
  const coat = material(0x303438)
  const { map, normalMap } = createMinnieCoatMaps()
  const paintedFleece = new THREE.MeshPhysicalMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: 1, specularIntensity: 0.19,
    map, normalMap, normalScale: new THREE.Vector2(0.85, 0.85),
    sheen: 0.045, sheenColor: new THREE.Color(0xa6a29d), sheenRoughness: 0.83,
  })
  const detailedFleece = paintedFleece.clone()
  detailedFleece.specularIntensity = 0.09
  detailedFleece.sheen = 0.081
  detailedFleece.normalScale.setScalar(1.10)
  const dark = material(0x22262a)
  const muzzle = material(0x2c3032)
  const nose = material(0x13171a, 0.37)
  const noseShine = material(0x626c72, 0.41)
  const mouth = material(0x231d1d)
  const tongueMaterial = material(0xd0898e, 0.66)
  const eyeRim = material(0x2c2a2a)
  const eyeIris = material(0x322622, 0.38)
  const eyePupil = material(0x15151a, 0.25)
  const eyeShine = material(0xffece0, 0.32)

  function volume(parent: THREE.Object3D, place: Dimensions, size: Dimensions, paint: THREE.Material) {
    const item = new THREE.Mesh(smoothGeometry, paint)
    item.position.set(...place)
    item.scale.set(...size)
    item.castShadow = true
    item.receiveShadow = true
    parent.add(item)
    return item
  }

  function volumeWithFleece(
    parent: THREE.Object3D, position: Dimensions, size: Dimensions, paint: THREE.MeshStandardMaterial,
    woolLength: number, seed: number, color: FleeceColor,
    mask?: (x: number, y: number, z: number) => boolean, profile?: FleeceProfile, strandDetail?: 'body' | 'paw' | 'muzzle' | 'leg' | 'crown',
  ) {
    const hull = pivot(parent, ...position)
    const geometry = createMinnieCoatGeometry({
      size, undercoat: paint.color, length: woolLength, seed, color, mask, profile, strandDetail,
    })
    const wool = new THREE.Mesh(geometry, strandDetail && strandDetail !== 'crown' ? detailedFleece : paintedFleece)
    wool.scale.set(...size)
    wool.castShadow = wool.receiveShadow = true
    hull.add(wool)
    return hull
  }

  const trunkPosition: Dimensions = [0, 0.351, -0.018]
  const trunkSize: Dimensions = [0.122, 0.122, 0.242]
  const trunk = volumeWithFleece(body, trunkPosition, trunkSize, coat, 0.029, 313,
    bodyFleece(trunkPosition, trunkSize), undefined, trunkContour, 'body')
  const unboundTrunk = trunk.children[0] as THREE.Mesh<THREE.BufferGeometry>
  const trunkFleece = new THREE.SkinnedMesh(unboundTrunk.geometry, detailedFleece)
  trunkFleece.name = 'Coat over pelvis, lumbar spine and rib cage'
  trunkFleece.scale.copy(unboundTrunk.scale)
  trunkFleece.castShadow = trunkFleece.receiveShadow = true
  trunkFleece.frustumCulled = false
  unboundTrunk.removeFromParent()
  trunk.add(trunkFleece)

  const pelvisOrigin = new THREE.Vector3(0, 0.350, -0.174)
  const lumbarOrigin = new THREE.Vector3(0, 0.366, -0.076)
  const thoraxOrigin = new THREE.Vector3(0, 0.376, 0.072)
  const cervicalOrigin = new THREE.Vector3(0, 0.394, 0.141)
  const pelvis = new THREE.Bone()
  pelvis.name = 'Minnie pelvis'
  pelvis.position.copy(pelvisOrigin)
  const lumbar = legJoint(pelvis, 'Lumbar spine', 0, lumbarOrigin.y - pelvisOrigin.y, lumbarOrigin.z - pelvisOrigin.z)
  const thorax = legJoint(lumbar, 'Thoracic spine and rib cage', 0, thoraxOrigin.y - lumbarOrigin.y, thoraxOrigin.z - lumbarOrigin.z)
  const cervical = legJoint(thorax, 'Lower cervical joint', 0, cervicalOrigin.y - thoraxOrigin.y, cervicalOrigin.z - thoraxOrigin.z)
  const trunkVertices = trunkFleece.geometry.getAttribute('position')
  const trunkJoints = new Uint16Array(trunkVertices.count * 4)
  const trunkSkin = new Float32Array(trunkVertices.count * 4)
  for (let vertex = 0; vertex < trunkVertices.count; vertex++) {
    const z = trunkPosition[2] + trunkVertices.getZ(vertex) * trunkSize[2]
    const mid = smooth(z, -0.179, -0.067)
    const ribs = smooth(z, -0.091, 0.087)
    const neck = smooth(z, 0.106, 0.192)
    const at = vertex * 4
    trunkJoints.set([0, 1, 2, 3], at)
    trunkSkin.set([1 - mid, mid * (1 - ribs), mid * ribs * (1 - neck), mid * ribs * neck], at)
  }
  trunkFleece.geometry.setAttribute('skinIndex', new THREE.BufferAttribute(trunkJoints, 4))
  trunkFleece.geometry.setAttribute('skinWeight', new THREE.BufferAttribute(trunkSkin, 4))
  const trunkPoses = [1, -1].map((flex) => {
    const shape = trunkFleece.geometry.clone()
    const vertices = shape.attributes.position
    for (let index = 0; index < vertices.count; index++) {
      const x = vertices.getX(index)
      const y = vertices.getY(index)
      const z = vertices.getZ(index)
      // Gathering draws the shoulders and hips together while the back rounds upward.
      const arch = 0.23 * (1 - z * z) - 0.075
      vertices.setXYZ(index, x * (1 + 0.025 * flex), y + arch * flex, z * (1 - 0.11 * flex))
    }
    shape.computeVertexNormals()
    return shape
  })
  trunkFleece.geometry.morphAttributes.position = trunkPoses.map(shape => shape.attributes.position)
  trunkFleece.geometry.morphAttributes.normal = trunkPoses.map(shape => shape.attributes.normal)
  trunkFleece.updateMorphTargets()
  const trunkWeights = trunkFleece.morphTargetInfluences!

  const tail = pivot(body, 0, 0.427, -0.223)
  const tailTip = volumeWithFleece(tail, [0, 0.024, -0.022], [0.024, 0.033, 0.024], dark, 0.014, 221,
    (_x, y, _z, noise) => fleeceTone(0.08 + 0.12 * smooth(y, 0.24, 0.8), noise))
  tailTip.rotation.x = -0.57

  const headLowering = 0.021
  const headRest = 0.438 - headLowering
  const headForward = 0.132
  const neckRestY = 0.006
  const collarRest = -0.033
  const collarForward = 0.028
  const head = pivot(body, 0, headRest, headForward)
  const neckRadius = 0.083
  const neck = volumeWithFleece(head, [0, neckRestY, 0.032], [0.069, neckRadius, 0.064], coat, 0.020, 198,
    (x, y, z, noise) => fleeceTone(0.12 + 0.61 * smooth(z, 0.42, 0.88) * fleckBand(x, -0.29, 0.59)
      * (1 - smooth(y, 0.06, 0.70)), noise), undefined, (x, y, z) => [
      x * (1 + 0.12 * (1 - smooth(y, -0.76, 0.12))), y, z + 0.14 * y,
    ])
  neck.rotation.x = 0.16
  neck.name = 'Neck coat connecting chest and skull'
  const face = volumeWithFleece(head, faceCenter, faceSize, coat, 0.011, 51, faceFleece, undefined, faceContour, 'muzzle')
  face.name = 'Continuous cheek and muzzle coat'
  volumeWithFleece(head, [0.004, 0.180, 0.077], [0.094, 0.069, 0.090], coat, 0.020, 822,
    crownFleece, undefined, undefined, 'crown')

  const collar = pivot(head, 0, collarRest, collarForward)
  collar.rotation.x = 0.11
  collar.scale.set(1.036, 1, 1.047)
  const leather = material(0x794725, 0.67)
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.071, 0.074, 0.015, 32, 1, true), leather)
  band.scale.z = 0.98
  band.castShadow = true
  band.receiveShadow = true
  collar.add(band)
  const brass = new THREE.MeshStandardMaterial({ color: 0xc39c53, roughness: 0.42, metalness: 0.32 })
  const buckle = pivot(collar, -0.031, 0, 0.066)
  buckle.rotation.y = -0.44
  const barGeometry = new RoundedBoxGeometry(0.024, 0.0035, 0.0036, 1, 0.001)
  for (const side of [-1, 1]) {
    const bar = new THREE.Mesh(barGeometry, brass)
    bar.position.set(0, side * 0.009, 0.006)
    buckle.add(bar)
    const edge = new THREE.Mesh(barGeometry, brass)
    edge.position.set(side * 0.011, 0, 0.006)
    edge.rotation.z = Math.PI / 2
    buckle.add(edge)
  }
  const fitting = new THREE.Mesh(new THREE.TorusGeometry(0.009, 0.0021, 5, 13), brass)
  fitting.position.set(0.019, -0.012, 0.006)
  buckle.add(fitting)

  const ears = [-1, 1].map((side, index) => {
    const ear = pivot(head, side * (side > 0 ? 0.075 : 0.071), 0.142, 0.057)
    ear.name = side < 0 ? 'Left hanging ear' : 'Right hanging ear'
    ear.rotation.z = side * 0.09
    volumeWithFleece(ear, [side * 0.021, -0.078, -0.009], [0.041, 0.090, 0.046], dark,
      0.014, 71 + index * 71, earColor, undefined, hangingEar(side))
    return ear
  })

  const eyes = [-1, 1].map((side) => {
    const eye = pivot(head, side * 0.054, 0.143, 0.151)
    eye.rotation.set(-0.13, side * 0.47, side * 0.03)
    volume(eye, [0, 0, 0.001], [0.020, 0.018, 0.009], eyeRim)
    volume(eye, [0, 0, 0.006], [0.0150, 0.0140, 0.0075], eyeIris)
    volume(eye, [0, -0.0006, 0.011], [0.0105, 0.0115, 0.0047], eyePupil)
    volume(eye, [-0.003, 0.0047, 0.015], [0.0028, 0.0031, 0.0016], eyeShine)
    volume(eye, [0.004, -0.0027, 0.016], [0.0013, 0.0015, 0.0008], eyeShine)
    return eye
  })
  const lidGeometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.015, 0.002, 0.001),
    new THREE.Vector3(0, -0.002, 0.008),
    new THREE.Vector3(0.015, 0.002, 0.001),
  ]), 10, 0.0023, 5)
  const sleepingLids = eyes.map((eye) => {
    const lid = new THREE.Mesh(lidGeometry, eyeRim)
    lid.position.copy(eye.position)
    lid.position.x *= 0.92
    lid.position.z -= 0.006
    lid.quaternion.copy(eye.quaternion)
    head.add(lid)
    return lid
  })

  const noseGeometry = smoothGeometry.clone()
  const noseVertices = noseGeometry.getAttribute('position')
  for (let index = 0; index < noseVertices.count; index++) {
    const x = noseVertices.getX(index)
    const y = noseVertices.getY(index)
    const z = noseVertices.getZ(index)
    noseVertices.setXYZ(index, x * (0.85 + 0.18 * smooth(y, -0.82, 0.40)), y, z + 0.11 * y)
  }
  noseGeometry.computeVertexNormals()
  const nosePad = new THREE.Mesh(noseGeometry, nose)
  nosePad.name = 'Tapered nose pad'
  nosePad.position.set(0, 0.110, muzzleForward(0.264))
  nosePad.scale.set(0.030, 0.018, 0.020 * muzzleScale)
  nosePad.castShadow = nosePad.receiveShadow = true
  head.add(nosePad)
  for (const side of [-1, 1]) {
    const nostril = volume(head, [side * 0.014, 0.110, muzzleForward(0.281)], [0.007, 0.004, 0.0018 * muzzleScale], eyePupil)
    nostril.rotation.y = side * 0.29
  }
  volume(head, [-0.010, 0.122, muzzleForward(0.277)], [0.0054, 0.0016, 0.0015 * muzzleScale], noseShine)

  const jawHingeZ = 0.146
  const jaw = pivot(head, 0, 0.079, jawHingeZ)
  jaw.name = 'Hinged lower jaw'
  const mouthBack = muzzleForward(jawHingeZ + 0.001) - jawHingeZ
  const mouthFront = muzzleForward(jawHingeZ + 0.117) - jawHingeZ
  volume(jaw, [0, 0.002, (mouthBack + mouthFront) / 2], [0.031, 0.0055, (mouthFront - mouthBack) / 2], mouth)
  const jawCenter = 0.061
  const jawDepth = 0.059
  const jawShortCenter = muzzleForward(jawHingeZ + jawCenter) - jawHingeZ
  volumeWithFleece(jaw, [0, -0.0055, jawShortCenter], [0.0325, 0.0120, jawDepth], muzzle, 0.007, 933,
    (x, y, z, noise) => fleeceTone(0.07 + 0.43 * smooth(Math.abs(x), 0.28, 0.82) * smooth(y, -0.75, 0.49)
      * (1 - smooth(z, 0.21, 0.92)), noise), undefined, (x, y, z) => [x * (1 - 0.19 * smooth(z, 0.12, 0.82)),
      y + 0.24 * (1 - smooth(z, -0.66, 0.25)) + 0.15 * smooth(z, 0.14, 0.86),
      (muzzleForward(jawHingeZ + jawCenter + z * jawDepth) - jawHingeZ - jawShortCenter) / jawDepth], 'muzzle')
  const tongueFullRest = 0.104
  const tongueRest = muzzleForward(jawHingeZ + tongueFullRest) - jawHingeZ
  const tongueDepth = 0.034
  const tongue = volume(jaw, [0, 0.009, tongueRest], [0.021, 0.006, tongueDepth * muzzleScale], tongueMaterial)
  tongue.visible = false

  const pawRest = 0.024
  const hipHeight = 0.315
  const legLengthScale = 0.75
  const bodyLowering = (hipHeight - pawRest) * (1 - legLengthScale)
  const legs = [false, true].flatMap((rear, row) => [-1, 1].map((side, index) => {
    const upperLength = (rear ? 0.126 : 0.127) * legLengthScale
    const middleLength = (rear ? 0.128 : 0.130) * legLengthScale
    const distalLength = (rear ? 0.062 : 0.042) * legLengthScale
    const homeZ = rear ? -0.165 : 0.133
    const sideName = side < 0 ? 'Left' : 'Right'
    const legName = `${sideName} ${rear ? 'rear' : 'front'}`
    const hip = legJoint(body, `${legName} leg`, side * (rear ? 0.084 : 0.081), hipHeight, homeZ)
    const knee = legJoint(hip, `${legName} knee`, 0, -upperLength, 0)
    const ankle = legJoint(knee, `${legName} ankle`, 0, -middleLength, 0)
    const foot = legJoint(ankle, `${legName} paw`, 0, -distalLength, 0)
    const upperSilver = rear ? (side > 0 ? 0.47 : 0.33) : side < 0 ? 0.71 : 0.12
    const lowerSilver = rear ? (side > 0 ? 0.62 : 0.46) : side > 0 ? 0.78 : 0.24
    const upperColor: FleeceColor = (x, y, z, noise) => fleeceTone(0.10
      + upperSilver * smooth(z, -0.27, 0.91) * fleckBand(x + y * 0.34, -0.20, 0.71)
      + 0.09 * Math.sin(y * 7.3 + x * 6.8), noise)
    const legColor: FleeceColor = (x, y, z, noise) => fleeceTone(0.11
      + lowerSilver * fleckBand(y + x * 0.28 + z * 0.17, -0.14, 0.64) * smooth(z, -0.72, 0.57)
      + 0.11 * Math.sin(z * 9 + x * 7 + y * 6), noise)

    const ankleDistance = upperLength + middleLength
    const soleDistance = ankleDistance + distalLength
    const top = 0.057
    const bottom = soleDistance - 0.011
    const center = (top - bottom) / 2
    const dimensions: Dimensions = [rear ? 0.044 : 0.039, (top + bottom) / 2, rear ? 0.046 : 0.040]
    const legProfile: FleeceProfile = (x, y, z) => {
      const distance = -center - y * dimensions[1]
      const upper = 1 - smooth(distance, 0.026, upperLength + 0.036)
      const cuff = fleckBand(distance, ankleDistance + 0.009, 0.027)
      const cap = Math.sqrt(smooth(distance, -top, -top + 0.079) * (1 - smooth(distance, bottom - 0.029, bottom)))
      const radial = cap / Math.sqrt(Math.max(1e-8, 1 - y * y))
      const underBody = 1 - smooth(distance, -0.043, 0.048)
      const width = 0.030 + (rear ? 0.014 : 0.009) * upper + 0.002 * cuff
      const depth = 0.031 + (rear ? 0.013 : 0.009) * upper + 0.001 * cuff
      return [(x * width * radial - side * 0.032 * underBody) / dimensions[0], y,
        (z * depth * radial - 0.005 * upper + 0.004 * cuff) / dimensions[2]]
    }
    const upperTint = new THREE.Color()
    const lowerTint = new THREE.Color()
    const surface = createMinnieCoatGeometry({
      size: dimensions, undercoat: coat.color, length: 0.015, seed: 39 + row * 2 + index,
      profile: legProfile, strandDetail: 'leg', color: (x, y, z, noise) => {
        const distance = -center - y * dimensions[1]
        const blend = smooth(distance, upperLength - 0.013, upperLength + 0.060)
        upperTint.setHex(upperColor(x, 1 - distance / upperLength, z, noise))
        lowerTint.setHex(legColor(x, (ankleDistance - distance) / 0.064, z, noise))
        return upperTint.lerp(lowerTint, blend).getHex()
      },
    })
    const positions = surface.getAttribute('position')
    const joints = new Uint16Array(positions.count * 4)
    const weights = new Float32Array(positions.count * 4)
    for (let vertex = 0; vertex < positions.count; vertex++) {
      const distance = -center - positions.getY(vertex) * dimensions[1]
      const start = vertex * 4
      const trunk = 1 - smooth(distance, -0.043, 0.030)
      if (trunk > 0) {
        joints.set([0, 1, 0, 0], start)
        weights.set([trunk, 1 - trunk, 0, 0], start)
      } else {
        const flex = smooth(distance, upperLength - 0.041, upperLength + 0.040)
        const hock = smooth(distance, ankleDistance - 0.031, ankleDistance + 0.022)
        const toe = smooth(distance, soleDistance - 0.032, soleDistance - 0.010)
        joints.set([1, 2, 3, 4], start)
        weights.set([1 - flex, flex * (1 - hock), flex * hock * (1 - toe), flex * hock * toe], start)
      }
    }
    surface.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4))
    surface.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4))
    const coatSkin = new THREE.SkinnedMesh(surface, detailedFleece)
    coatSkin.name = `${legName} continuous leg coat`
    coatSkin.position.y = center
    coatSkin.scale.set(...dimensions)
    coatSkin.castShadow = coatSkin.receiveShadow = true
    coatSkin.frustumCulled = false
    hip.add(coatSkin)

    const paw = new THREE.Mesh(sculptPaw(rear, side, lowerSilver), detailedFleece)
    paw.name = `${legName} sculpted paw`
    paw.castShadow = paw.receiveShadow = true
    foot.add(paw)
    return { hip, knee, ankle, foot, coatSkin, homeZ, upperLength, middleLength, distalLength, rear, side }
  }))
  body.add(pelvis)
  root.updateMatrixWorld(true)
  function bindCoat(coatMesh: THREE.SkinnedMesh, bones: THREE.Bone[]) {
    const skeleton = new THREE.Skeleton(bones)
    coatMesh.bind(skeleton)
    const dispose = () => {
      skeleton.dispose()
      coatMesh.geometry.removeEventListener('dispose', dispose)
    }
    coatMesh.geometry.addEventListener('dispose', dispose)
  }
  bindCoat(trunkFleece, [pelvis, lumbar, thorax, cervical])
  for (const { hip, knee, ankle, foot, coatSkin, rear } of legs) {
    bindCoat(coatSkin, [rear ? pelvis : thorax, hip, knee, ankle, foot])
  }

  const target = new THREE.Vector3()
  const bodyInverse = new THREE.Quaternion()
  const chestAnchor = new THREE.Vector3(0, 0.369, 0.115)
  const skullAnchor = new THREE.Vector3(0, 0.077, 0.046)
  const neckUp = new THREE.Vector3(0, 1, 0)
  const lowerNeck = new THREE.Vector3()
  const neckAxis = new THREE.Vector3()
  const neckTarget = new THREE.Vector3()
  const neckFrame = new THREE.Quaternion()
  const headInverse = new THREE.Quaternion()
  const pelvisFrame = new THREE.Matrix4()
  const lumbarFrame = new THREE.Matrix4()
  const thoraxFrame = new THREE.Matrix4()
  const cervicalFrame = new THREE.Matrix4()
  const pelvisRest = new THREE.Matrix4().makeTranslation(-pelvisOrigin.x, -pelvisOrigin.y, -pelvisOrigin.z)
  const thoraxRest = new THREE.Matrix4().makeTranslation(-thoraxOrigin.x, -thoraxOrigin.y, -thoraxOrigin.z)
  const cervicalRest = new THREE.Matrix4().makeTranslation(-cervicalOrigin.x, -cervicalOrigin.y, -cervicalOrigin.z)
  const skullPitch = new THREE.Quaternion()
  const pitchAxis = new THREE.Vector3(1, 0, 0)
  const neckLink = new THREE.Vector3(0, headRest, headForward).add(skullAnchor).sub(cervicalOrigin)
  const neckLength = neckLink.length()
  const neckRestAngle = Math.atan2(neckLink.z, neckLink.y)
  const feedingBase = new THREE.Vector3()
  const feedingSocket = new THREE.Vector3()
  const feedingTarget = new THREE.Vector3()
  const feedingMouth = new THREE.Vector3()
  const feedingFrame = new THREE.Quaternion()
  const jawFrame = new THREE.Quaternion()

  function frameSpine(hips: number, lowBack: number, ribs: number, nape: number, sink = 0) {
    pelvis.position.y = pelvisOrigin.y - sink
    pelvis.rotation.x = hips
    lumbar.rotation.x = lowBack
    thorax.rotation.x = ribs
    cervical.rotation.x = nape
    pelvis.updateMatrix()
    lumbar.updateMatrix()
    thorax.updateMatrix()
    cervical.updateMatrix()
    lumbarFrame.multiplyMatrices(pelvis.matrix, lumbar.matrix)
    thoraxFrame.multiplyMatrices(lumbarFrame, thorax.matrix)
    cervicalFrame.multiplyMatrices(thoraxFrame, cervical.matrix).multiply(cervicalRest)
    thoraxFrame.multiply(thoraxRest)
    pelvisFrame.multiplyMatrices(pelvis.matrix, pelvisRest)
    skullPitch.setFromAxisAngle(pitchAxis, hips + lowBack + ribs + nape)
  }

  function followSpine() {
    head.position.applyMatrix4(cervicalFrame)
    head.quaternion.premultiply(skullPitch)
    tail.position.applyMatrix4(pelvisFrame)
  }

  function connectNeck(weight: number) {
    if (weight <= 0) return
    lowerNeck.copy(chestAnchor).applyMatrix4(thoraxFrame).sub(head.position)
      .applyQuaternion(headInverse.copy(head.quaternion).invert())
    neckAxis.subVectors(skullAnchor, lowerNeck)
    const span = neckAxis.length()
    neckFrame.setFromUnitVectors(neckUp, neckAxis.multiplyScalar(1 / Math.max(span, 0.001)))
    neck.position.lerp(neckTarget.lerpVectors(lowerNeck, skullAnchor, 0.5), weight)
    neck.quaternion.slerp(neckFrame, weight)
    neck.scale.y = THREE.MathUtils.lerp(1, span / (2 * neckRadius), weight)
    collar.position.lerp(neckTarget.lerpVectors(lowerNeck, skullAnchor, 0.41), weight)
    collar.quaternion.slerp(neckFrame, weight)
  }

  function lowerForMeal(drinking: boolean, active: number, feeding: number, fill: number, beat: number) {
    const lean = 0.099
    const lowBack = 0.034
    const ribs = 0.074
    // Shorter legs already lower the shoulder before Minnie bends toward the bowl.
    let bowlDrop = THREE.MathUtils.lerp(drinking ? 0.027 : 0.039, 0.009, smooth(fill, 1, 8))
    const chew = drinking ? 0.066 + 0.091 * beat : 0.05 + 0.19 * beat
    jaw.rotation.x = chew * feeding
    jawFrame.setFromAxisAngle(pitchAxis, chew)
    if (drinking) {
      const naturalTongue = 0.284 - muzzleForward(0.284)
      const tongueY = 0.009 - naturalTongue * Math.sin(chew)
      const tongueZ = tongueFullRest - naturalTongue * Math.cos(chew) + 0.048 * beat
      tongue.position.y = THREE.MathUtils.lerp(0.009, tongueY, feeding)
      tongue.position.z = THREE.MathUtils.lerp(tongueRest, tongueZ, feeding)
      tongue.scale.z = THREE.MathUtils.lerp(tongueDepth * muzzleScale, tongueDepth, feeding)
      tongue.visible = feeding > 0.7 && beat > 0.46
      feedingMouth.set(0, tongueY, tongueZ + tongueDepth)
    } else {
      feedingMouth.set(0, 0.001, muzzleForward(jawHingeZ + jawCenter + jawDepth) - jawHingeZ)
    }
    feedingMouth.applyQuaternion(jawFrame).add(jaw.position).sub(skullAnchor)

    // Solve two rigid links at full reach, then ease into their joint angles.
    frameSpine(0, lowBack, ribs, 0)
    feedingBase.copy(cervicalOrigin).applyMatrix4(cervicalFrame)
    const height = drinking ? waterContactHeight[fill] + 0.020 * (1 - beat) - 0.006 * beat
      : foodContactHeight[fill] + 0.004 * (beat - 0.5)
    const inset = drinking ? 0.061 - fill * 0.0012 : fill <= 2 ? 0.050 : 0.083 - fill * 0.0012
    const mouthLength = feedingMouth.length()
    const forward = (minnieBowlDistance - inset) / root.scale.x
    const vertical = height / root.scale.x
    feedingFrame.setFromAxisAngle(pitchAxis, lean)
    feedingSocket.copy(feedingBase).applyQuaternion(feedingFrame)
    const lowerY = feedingSocket.y + body.position.y - bowlDrop
    const remaining = Math.abs(forward - feedingSocket.z)
    const maximum = neckLength + mouthLength - 0.005
    const allowedDrop = Math.sqrt(Math.max(0, maximum * maximum - remaining * remaining))
    bowlDrop += THREE.MathUtils.clamp(lowerY - vertical - allowedDrop, 0, 0.041)
    feedingFrame.setFromAxisAngle(pitchAxis, -lean)
    feedingTarget.set(0, vertical - (body.position.y - bowlDrop), forward)
      .applyQuaternion(feedingFrame).sub(feedingBase)
    const distance = THREE.MathUtils.clamp(feedingTarget.length(), Math.abs(neckLength - mouthLength) + 0.001,
      neckLength + mouthLength - 0.001)
    feedingTarget.normalize()
    const along = (neckLength * neckLength + distance * distance - mouthLength * mouthLength) / (2 * distance)
    const rise = Math.sqrt(Math.max(0, neckLength * neckLength - along * along))
    feedingSocket.set(0, feedingTarget.y * along + feedingTarget.z * rise, feedingTarget.z * along - feedingTarget.y * rise)
    const neckPitch = Math.atan2(feedingSocket.z, feedingSocket.y) - neckRestAngle
    const headPitch = Math.atan2(feedingTarget.z * distance - feedingSocket.z, feedingTarget.y * distance - feedingSocket.y)
      - Math.atan2(feedingMouth.z, feedingMouth.y)

    const leanIn = smooth(active, 0.20, 1)
    body.position.y -= bowlDrop * leanIn
    body.rotation.x = lean * leanIn
    frameSpine(0, lowBack * leanIn, ribs * leanIn, neckPitch * active - (lowBack + ribs) * leanIn)
    feedingBase.copy(cervicalOrigin).applyMatrix4(cervicalFrame)
    feedingFrame.setFromAxisAngle(pitchAxis, neckPitch * active)
    neckAxis.copy(neckLink).applyQuaternion(feedingFrame).add(feedingBase)
    head.rotation.set(THREE.MathUtils.lerp(head.rotation.x, headPitch, active), head.rotation.y * (1 - active), 0)
    head.position.copy(neckAxis).sub(feedingSocket.copy(skullAnchor).applyQuaternion(head.quaternion))

    // The neck coat and collar rotate around the same lower cervical joint as the skull.
    headInverse.copy(head.quaternion).invert()
    const alignToNeck = (part: THREE.Group, y: number, z: number, restPitch: number) => {
      part.position.set(0, headRest + y - cervicalOrigin.y, headForward + z - cervicalOrigin.z)
        .applyQuaternion(feedingFrame).add(feedingBase).sub(head.position).applyQuaternion(headInverse)
      neckFrame.setFromAxisAngle(pitchAxis, neckPitch * active + restPitch)
      part.quaternion.multiplyQuaternions(headInverse, neckFrame)
    }
    const deepDip = active * (1 - smooth(fill, 2, 5))
    alignToNeck(neck, neckRestY - 0.017 * deepDip, 0.032 - 0.028 * deepDip, 0.16)
    alignToNeck(collar, collarRest - 0.022 * active - 0.011 * deepDip, collarForward - 0.021 * deepDip, 0.11)
    for (const ear of ears) ear.rotation.x += 0.62 * active
  }

  function levelFoot(leg: typeof legs[number]) {
    leg.foot.quaternion.copy(body.quaternion).multiply(leg.hip.quaternion)
      .multiply(leg.knee.quaternion).multiply(leg.ankle.quaternion).invert()
  }

  function placePaw(leg: typeof legs[number], stride = 0, lift = 0, flex = 0, toePitch = 0, resting = 0) {
    const { hip, knee, ankle, homeZ, upperLength, middleLength, distalLength, rear } = leg
    target.set(hip.position.x, pawRest + lift, homeZ + (rear ? -0.027 : 0.004) + stride)
      .sub(body.position).applyQuaternion(bodyInverse)
    const foldedForeleg = rear ? 0 : resting
    hip.position.y = hipHeight - flex * 0.011 + 0.044 * foldedForeleg
    hip.position.z = homeZ * (1 - flex * 0.11) + stride * (rear ? 0.35 : 0.38)
    hip.position.applyMatrix4(rear ? pelvisFrame : thoraxFrame)
    const angles = solveMinnieLeg({
      anchorY: hip.position.y, anchorZ: hip.position.z, pawY: target.y, pawZ: target.z,
      upperLength, middleLength, distalLength, rear,
      distalLean: rear ? 0.10 : 0.055 + 1.05 * foldedForeleg,
    })
    hip.rotation.set(angles.upperPitch, 0, 0)
    knee.rotation.x = angles.middlePitch
    ankle.rotation.x = angles.distalPitch
    levelFoot(leg)
    leg.foot.rotateX(toePitch)
  }

  function flexTrunk(flex: number) {
    trunkWeights[0] = Math.max(0, flex) * 0.70
    trunkWeights[1] = Math.max(0, -flex) * 0.70
    head.position.y -= 0.010 * flex
    head.position.z -= 0.016 * flex
    tail.position.y = 0.427 - 0.014 * flex
    tail.position.z = -0.223 + 0.022 * flex
  }

  function restOnMat(resting: number, eyesClosed: number, breath: number) {
    const headDown = smooth(resting, 0.28, 1)
    const breathRise = 0.0032 * breath * resting
    // The final lying position is set by the mat, independently of standing height.
    body.position.y = THREE.MathUtils.lerp(-bodyLowering, -0.210, resting) + breathRise
    body.rotation.set(0.035 * resting, 0, 0.041 * resting)
    flexTrunk(0.22 * resting)
    frameSpine(-0.05 * resting, 0.074 * resting, -0.03 * resting, 0.01 * resting)
    head.position.y -= (headRest - 0.264) * headDown + breathRise * 0.85
    head.position.z -= 0.015 * headDown
    head.rotation.set(0.24 * headDown, -0.12 * headDown, 0.12 * headDown)
    neck.position.set(0, THREE.MathUtils.lerp(neckRestY, 0.051, headDown), 0.032 - 0.028 * headDown)
    neck.rotation.x = 0.16 + 1.05 * headDown
    collar.position.y = THREE.MathUtils.lerp(collarRest, -0.011, headDown)
    collar.position.z = THREE.MathUtils.lerp(collarForward, 0.022, headDown)
    collar.rotation.x = 0.11 - 0.51 * headDown
    connectNeck(smooth(resting, 0.25, 0.65))
    tail.rotation.set(0.58 * resting, 0.31 * resting, 0)
    for (const [index, ear] of ears.entries()) {
      const side = index === 0 ? -1 : 1
      ear.rotation.set(-0.08 * resting, 0, side * (0.09 + 0.23 * headDown))
    }
    for (const [index, eye] of eyes.entries()) {
      eye.scale.y = 1 - 0.95 * eyesClosed
      eye.visible = eyesClosed < 0.96
      sleepingLids[index].visible = !eye.visible
    }

    bodyInverse.copy(body.quaternion).invert()
    for (const leg of legs) {
      const tuck = smooth(resting, leg.rear ? 0.29 : 0.12, leg.rear ? 0.93 : 0.78)
      const reach = leg.rear ? (leg.side > 0 ? 0.064 : 0.094) : (leg.side > 0 ? 0.129 : 0.110)
      const lift = 0.023 * Math.sin(Math.PI * tuck) ** 2
      placePaw(leg, reach * tuck, lift, 0.22 * resting, 0, resting)
    }
  }

  function pose(motion: MinnieMotion, seconds: number, bowlLevel = 2) {
    const breathing = Math.sin(seconds * 2.46)
    frameSpine(0, 0, 0, 0)
    body.position.y = -bodyLowering + 0.002 * breathing
    body.rotation.set(0, 0, 0)
    head.position.set(0, headRest, headForward)
    neck.position.set(0, neckRestY, 0.032)
    neck.rotation.set(0.16, 0, 0)
    neck.scale.y = 1
    collar.position.set(0, collarRest, collarForward)
    collar.rotation.set(0.11, 0, 0)
    flexTrunk(0)
    head.rotation.set(0.024 * Math.sin(seconds * 2.1), 0.050 * Math.sin(seconds * 0.8), 0)
    jaw.rotation.x = 0
    tongue.visible = false
    tongue.position.set(0, 0.009, tongueRest)
    tongue.scale.z = tongueDepth * muzzleScale
    tail.rotation.set(0.036 * Math.sin(seconds * 5.1), 0.19 * Math.sin(seconds * 5.7), 0)
    for (const [index, ear] of ears.entries()) {
      const side = index === 0 ? -1 : 1
      ear.rotation.set(.029 * Math.sin(seconds * 2.7 + index), 0, side * (0.09 + 0.019 * Math.sin(seconds * 2.4)))
    }
    const blink = Math.max(0, 1 - Math.abs(seconds % 4.3 - 2.8) / 0.095)
    for (const [index, eye] of eyes.entries()) {
      eye.scale.y = 1 - blink * .89
      eye.visible = true
      sleepingLids[index].visible = false
    }
    let scratchReach = 0
    let scratchBeat = 0
    let foreReach = 0
    let sit = 0

    if (motion === 'sleep' || motion === 'wake') {
      const sleeping = motion === 'sleep'
      const resting = sleeping ? smooth(seconds, 0, 0.72) : 1 - smooth(seconds, 0.03, 0.55)
      const eyesClosed = sleeping ? smooth(seconds, 0.38, 0.69) : 1 - smooth(seconds, 0.07, 0.31)
      const breath = sleeping ? Math.sin((seconds - 0.72) * 2.22) * smooth(seconds, 0.72, 1.05) : 0
      restOnMat(resting, eyesClosed, breath)
      return
    } else if (motion === 'walk' || motion === 'run') {
      const tempo = seconds * minnieGaits[motion].cadence * cycle
      let flex = 0
      let flightLift = 0
      if (motion === 'run') {
        const { phase, extended, gathered } = sampleMinnieGallop(seconds)
        const rise = smooth(seconds, 0, 0.09)
        flex = rise * Math.cos((phase - 0.92) * cycle)
        flexTrunk(flex)
        frameSpine(-0.105 * flex, 0.235 * flex, -0.108 * flex, -0.022 * flex)
        body.position.y += -0.033 - 0.005 * rise + 0.025 * extended + 0.023 * gathered
        flightLift = 0.032 * extended + 0.018 * gathered
        body.rotation.x = (0.043 + 0.089 * rise) * Math.cos((phase - 0.56) * cycle)
        body.rotation.z = 0.019 * Math.sin(tempo - 0.42)
        head.rotation.x -= 0.11 + 0.44 * body.rotation.x
        tail.rotation.x -= 0.16 - flex * 0.16
        tail.rotation.y = 0.25 * Math.sin(tempo - 1.0)
        for (const [index, ear] of ears.entries()) ear.rotation.x -= 0.15 + 0.11 * Math.cos(tempo - index * 0.52)
      } else {
        const settle = 0.74 + 0.26 * smooth(seconds, 0, 0.13)
        body.position.y += settle * (-0.027 + 0.0035 * Math.cos(tempo * 2))
        body.rotation.x = 0.011 * Math.cos(tempo * 2 - 0.6)
        body.rotation.z = 0.018 * Math.cos(tempo)
        frameSpine(0, 0.017 * Math.cos(tempo * 2), -0.012 * Math.cos(tempo * 2), 0)
        head.rotation.x += 0.014 * Math.sin(tempo * 2 - 0.5)
        tail.rotation.y = 0.24 * Math.sin(tempo)
        for (const [index, ear] of ears.entries()) ear.rotation.x += 0.041 * Math.sin(tempo - index * 0.45)
      }

      followSpine()
      bodyInverse.copy(body.quaternion).invert()
      for (const leg of legs) {
        const step = sampleMinnieGait(motion, seconds, leg.rear, leg.side, root.scale.x)
        const toePitch = motion === 'run' && !step.stance ? 0.48 * smooth(step.lift, 0, 0.092) : 0
        placePaw(leg, step.forward, step.lift + flightLift, flex, toePitch)
      }
      return
    } else if (motion === 'sit') {
      sit = timer(seconds, minnieSitDuration / 1000, minnieSitTransition / 1000, minnieSitTransition / 1000)
      body.position.y -= 0.048 * sit
      frameSpine(-0.68 * sit, 0.03 * sit, 0.42 * sit, 0.23 * sit, 0.117 * sit)
      followSpine()
      tail.rotation.x += 0.25 * sit
      connectNeck(0.56 * sit)
      foreReach = -0.030 * sit
    } else if (motion === 'scratch') {
      scratchReach = timer(seconds, 1.80, 0.29, 0.30)
      scratchBeat = Math.sin(seconds * 39)
      body.position.y += scratchReach * 0.002
      body.rotation.z = scratchReach * (0.065 + scratchBeat * .013)
      head.position.y -= scratchReach * 0.035
      head.position.z -= scratchReach * 0.017
      head.rotation.z = scratchReach * -0.17
      head.rotation.y = scratchReach * 0.15
      ears[0].rotation.x += scratchReach * scratchBeat * 0.15
      for (const eye of eyes) eye.scale.y *= 1 - scratchReach * .29
    } else if (motion === 'yawn') {
      const active = timer(seconds, 1.53, 0.43, 0.44)
      head.rotation.x -= 0.30 * active
      head.position.y += 0.020 * active
      jaw.rotation.x = 0.62 * active
      tongue.visible = active > 0.35
      tongue.position.z += 0.010 * active
      for (const eye of eyes) eye.scale.y *= 1 - active * 0.80
    } else if (motion === 'pet') {
      const active = timer(seconds, 1.44, 0.30, 0.40)
      head.rotation.z = 0.22 * active
      head.rotation.x -= 0.14 * active
      tail.rotation.y = (0.19 + 0.42 * active) * Math.sin(seconds * 14)
      ears[1].rotation.z += 0.13 * active
      for (const eye of eyes) eye.scale.y *= 1 - active * 0.63
    } else if (motion === 'pant') {
      const active = timer(seconds, 1.10, 0.18, 0.25)
      const breath = Math.sin(seconds * 27)
      head.rotation.x -= (0.070 + 0.016 * breath) * active
      jaw.rotation.x = (0.23 + 0.045 * breath) * active
      tongue.position.z += 0.028 * active
      tongue.visible = active > 0.40
      tail.rotation.y = 0.37 * Math.sin(seconds * 15) * active
    } else if (motion === 'snack') {
      const active = timer(seconds, 1.80, 0.22, 0.38)
      head.rotation.x = (0.22 + 0.050 * Math.cos(seconds * 11)) * active
      head.position.y -= 0.018 * active
      jaw.rotation.x = (0.14 + 0.13 * Math.sin(seconds * 23)) * active
      tongue.visible = active > 0.8 && Math.sin(seconds * 23) > 0.75
      tail.rotation.y = (0.19 + 0.25 * active) * Math.sin(seconds * 11)
    } else if (motion === 'eat' || motion === 'drink') {
      const drinking = motion === 'drink'
      const active = timer(seconds, drinking ? 2.10 : 2.24, 0.39, 0.41)
      const beat = 0.5 + 0.5 * Math.sin(seconds * (drinking ? 28 : 22))
      const feeding = smooth(active, 0.75, 1)
      const fill = THREE.MathUtils.clamp(Math.round(bowlLevel), 0, 8)
      lowerForMeal(drinking, active, feeding, fill, beat)
    }

    bodyInverse.copy(body.quaternion).invert()
    for (const leg of legs) placePaw(leg, leg.rear ? 0.064 * sit : foreReach)
    if (scratchReach > 0) {
      const leg = legs[2]
      leg.hip.rotation.x = THREE.MathUtils.lerp(leg.hip.rotation.x, -1.53 + scratchBeat * 0.14, scratchReach)
      leg.hip.rotation.z = -0.31 * scratchReach
      leg.knee.rotation.x = THREE.MathUtils.lerp(leg.knee.rotation.x, 0.57 + scratchBeat * 0.15, scratchReach)
      leg.ankle.rotation.x = THREE.MathUtils.lerp(leg.ankle.rotation.x, -0.34, scratchReach)
      levelFoot(leg)
      leg.foot.rotateX(0.41 * scratchReach)
    }
  }

  pose('idle', 0)
  return { root, pose }
}
