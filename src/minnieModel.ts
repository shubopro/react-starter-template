import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { minnieGaits, sampleMinnieGait, sampleMinnieGallop, solveMinnieLeg } from './minnieGait'

export type MinnieMotion = 'idle' | 'walk' | 'run' | 'scratch' | 'yawn' | 'pet' | 'pant' | 'snack' | 'eat' | 'drink' | 'sleep' | 'wake'

type Dimensions = [x: number, y: number, z: number]
type FleeceColor = (x: number, y: number, z: number, noise: number) => number
type FleeceProfile = (x: number, y: number, z: number) => Dimensions

const cycle = Math.PI * 2
const smooth = THREE.MathUtils.smoothstep
const fleeceTones = [0x25292c, 0x343a3d, 0x484f53, 0x626a6f, 0x858d91, 0xa5aaac, 0xcec9bb]
const bowlFillRise = {
  eat: [-0.008, -0.008, 0, 0.015, 0.035, 0.050, 0.065, 0.087, 0.109],
  drink: [-0.016, -0.016, 0, 0.019, 0.037, 0.057, 0.076, 0.093, 0.109],
}

function timer(seconds: number, length: number, rampIn: number, rampOut: number) {
  return smooth(seconds, 0, rampIn) * (1 - smooth(seconds, length - rampOut, length))
}

function randomSequence(seed: number) {
  let value = seed
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0
    return value / 4294967296
  }
}

function pivot(parent: THREE.Group, x = 0, y = 0, z = 0) {
  const item = new THREE.Group()
  item.position.set(x, y, z)
  parent.add(item)
  return item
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

function faceFleece(x: number, y: number, z: number, noise: number) {
  const forehead = smooth(y, 0.09, 0.66) * smooth(z, -0.40, 0.76)
    * (0.22 + 0.43 * fleckBand(x, 0.26, 0.47))
  const cheek = smooth(z, 0.04, 0.87) * smooth(Math.abs(x), 0.31, 0.77)
    * fleckBand(y, -0.34, 0.43) * (x > 0 ? 0.64 : 0.48)
  return fleeceTone(0.15 + Math.max(forehead, cheek) + 0.08 * Math.sin(12 * x - 6 * z + 8 * y), noise)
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

function muzzleFleece(x: number, y: number, z: number, noise: number) {
  // The cream strands follow the sides of the muzzle; the nose bridge and lower center stay black.
  const cheek = smooth(Math.abs(x), 0.30, 0.79) * (1 - smooth(z, 0.40, 0.94))
  const streak = fleckBand(y, -0.06 + 0.36 * Math.sin(x * 4.6 + z * 2.8), 0.52)
  return fleeceTone(0.07 + cheek * (0.45 + streak * (x > 0 ? 0.60 : 0.47)), noise)
}

function fleeceBump() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  const size = 384
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, size, size)
  ctx.lineCap = 'round'
  const random = randomSequence(421)
  for (let index = 0; index < 1570; index++) {
    const x = random() * size
    const y = random() * size
    const turn = random() * cycle
    const curlRadius = 1.5 + random() * 4.6
    ctx.strokeStyle = index % 2 === 0 ? '#cecece74' : '#37373759'
    ctx.lineWidth = 1.1 + random() * 1.4
    ctx.beginPath()
    ctx.arc(x, y, curlRadius, turn, turn + Math.PI * 1.34)
    ctx.stroke()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.anisotropy = 4
  return map
}

export function createMinnieModel(): {
  root: THREE.Group
  pose: (motion: MinnieMotion, seconds: number, bowlLevel?: number) => void
} {
  const root = new THREE.Group()
  root.name = 'Minnie'
  root.scale.setScalar(0.97)
  const body = pivot(root)
  const smoothGeometry = new THREE.SphereGeometry(1, 20, 14)
  const woolGeometry = new THREE.SphereGeometry(1, 52, 36)
  const pawGeometry = new RoundedBoxGeometry(0.071, 0.041, 0.079, 2, 0.017)

  const material = (color: number, roughness = 0.86) => new THREE.MeshStandardMaterial({ color, roughness })
  const coat = material(0x303438)
  const bumpMap = fleeceBump()
  const paintedFleece = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 1, specularIntensity: 0.32, bumpMap, bumpScale: 0.0088,
  })
  const dark = material(0x22262a)
  const muzzle = material(0x2c3032)
  const muzzleTip = material(0x24282b)
  const nose = material(0x13171a, 0.37)
  const noseShine = material(0x626c72, 0.41)
  const mouth = material(0x231d1d)
  const tongueMaterial = material(0xd0898e, 0.66)
  const eyeRim = material(0x2c2a2a)
  const eyeIris = material(0x322622, 0.38)
  const eyePupil = material(0x15151a, 0.25)
  const eyeShine = material(0xffece0, 0.32)

  function volume(parent: THREE.Group, place: Dimensions, size: Dimensions, paint: THREE.Material) {
    const item = new THREE.Mesh(smoothGeometry, paint)
    item.position.set(...place)
    item.scale.set(...size)
    item.castShadow = true
    item.receiveShadow = true
    parent.add(item)
    return item
  }

  function volumeWithFleece(
    parent: THREE.Group, position: Dimensions, size: Dimensions, paint: THREE.MeshStandardMaterial,
    woolLength: number, seed: number, color: FleeceColor,
    mask?: (x: number, y: number, z: number) => boolean, profile?: FleeceProfile,
  ) {
    const hull = pivot(parent, ...position)
    const base = woolGeometry.clone()
    const vertices = base.attributes.position
    const colors = new Float32Array(vertices.count * 3)
    const tint = new THREE.Color()
    const normal = new THREE.Vector3()
    const phase = randomSequence(seed)() * cycle
    const curlDepth = Math.max(1, size[2] / 0.145)
    for (let index = 0; index < vertices.count; index++) {
      const px = vertices.getX(index)
      const py = vertices.getY(index)
      const pz = vertices.getZ(index)
      const [x, y, z] = profile ? profile(px, py, pz) : [px, py, pz]
      const covered = !mask || mask(x, y, z)
      const grain = 0.48 + 0.16 * Math.sin(14 * x + 12 * y + 17 * z + phase)
        * Math.cos(15 * z - 9 * x - 6 * y)
        + 0.12 * Math.sin(29 * x + 22 * y - 24 * z)
      const shade = covered ? color(x, y, z, grain) : paint.color.getHex()
      tint.setHex(shade).lerp(paint.color, 0.22).toArray(colors, index * 3)
      if (covered) {
        // Overlapping waves give the wool short, rounded curls on a single continuous surface.
        const depth = z * curlDepth
        const curls = 0.46 + 0.26 * Math.sin(9.5 * x + 8.5 * y + 3.1 * depth + phase)
          * Math.cos(11.6 * depth - 7.2 * y + phase)
          + 0.17 * Math.sin(18.3 * y + 8.7 * depth - 11.2 * x + phase)
          + 0.10 * Math.sin(24.8 * x + 27.8 * y + 29.9 * depth)
        const offset = woolLength * (0.08 + 0.55 * curls)
        normal.set(px / size[0], py / size[1], pz / size[2]).normalize().multiplyScalar(offset)
        vertices.setXYZ(index, x + normal.x / size[0], y + normal.y / size[1], z + normal.z / size[2])
      }
    }
    base.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    base.computeVertexNormals()
    const wool = new THREE.Mesh(base, paintedFleece)
    wool.scale.set(...size)
    wool.castShadow = wool.receiveShadow = true
    hull.add(wool)
    return hull
  }

  const trunkPosition: Dimensions = [0, 0.351, -0.018]
  const trunkSize: Dimensions = [0.122, 0.122, 0.242]
  const trunkProfile: FleeceProfile = (x, y, z) => {
    const shoulder = fleckBand(z, 0.60, 0.33)
    const rump = fleckBand(z, -0.70, 0.32)
    return [x * (1 + 0.26 * shoulder + 0.22 * rump),
      y * (1 + 0.09 * shoulder + 0.02 * rump), z]
  }
  const trunk = volumeWithFleece(body, trunkPosition, trunkSize, coat, 0.029, 313,
    bodyFleece(trunkPosition, trunkSize), undefined, trunkProfile)
  const trunkFleece = trunk.children[0] as THREE.Mesh<THREE.BufferGeometry>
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

  const headRest = 0.456
  const headForward = 0.132
  const head = pivot(body, 0, headRest, headForward)
  const neck = volumeWithFleece(head, [0, 0.010, 0.032], [0.069, 0.110, 0.063], coat, 0.021, 198,
    (x, y, z, noise) => fleeceTone(0.12 + 0.61 * smooth(z, 0.42, 0.88) * fleckBand(x, -0.29, 0.59)
      * (1 - smooth(y, 0.06, 0.70)), noise))
  neck.rotation.x = 0.16
  volumeWithFleece(head, [0, 0.123, 0.074], [0.094, 0.086, 0.089], coat, 0.020, 51,
    faceFleece, (x, y, z) => z < 0.60 || y > 0.43 || Math.abs(x) > 0.82)
  volumeWithFleece(head, [0.004, 0.180, 0.077], [0.094, 0.069, 0.090], coat, 0.020, 822, crownFleece)

  const collar = pivot(head, 0, -0.041, 0.022)
  collar.rotation.x = 0.11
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
    const ear = pivot(head, side * (side > 0 ? 0.083 : 0.079), 0.142, 0.057)
    ear.rotation.z = side * 0.09
    volumeWithFleece(ear, [side * 0.026, -0.062, -0.012], [0.035, 0.081, 0.046], dark,
      0.015, 71 + index * 71, earColor)
    volumeWithFleece(ear, [side * 0.022, -0.116, -0.005], [0.030, 0.043, 0.038], dark,
      0.012, 577 + index * 19, earColor)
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

  volumeWithFleece(head, [0, 0.102, 0.178], [0.057, 0.041, 0.067], muzzle, 0.012, 723,
    muzzleFleece,
    (x, y, z) => y < 0.78 || z > 0.53 || Math.abs(x) < 0.46)
  const snout = volumeWithFleece(head, [0, 0.099, 0.220], [0.044, 0.031, 0.049], muzzleTip, 0.009, 427,
    (x, y, z, noise) => fleeceTone(0.05 + 0.38 * smooth(Math.abs(x), 0.44, 0.80) * (1 - smooth(z, 0.28, 0.79))
      * smooth(y, -0.61, 0.35), noise))
  snout.rotation.x = 0.08
  volume(head, [0, 0.111, 0.263], [0.034, 0.020, 0.018], nose)
  volume(head, [0, 0.104, 0.272], [0.025, 0.014, 0.0125], nose)
  for (const side of [-1, 1]) {
    volume(head, [side * 0.016, 0.112, 0.276], [0.011, 0.006, 0.0048], eyePupil)
    for (let dot = 0; dot < 3; dot++) {
      volume(head, [side * (0.026 + dot * 0.005), 0.089 + (dot % 2) * 0.006, 0.260 - dot * 0.007],
        [0.0025, 0.0023, 0.0028], dark)
    }
  }
  volume(head, [-0.010, 0.124, 0.274], [0.0065, 0.0026, 0.0020], noseShine)

  const jaw = pivot(head, 0, 0.079, 0.146)
  volume(jaw, [0, 0.001, 0.062], [0.043, 0.011, 0.064], mouth)
  volumeWithFleece(jaw, [0, -0.011, 0.063], [0.039, 0.017, 0.062], muzzle, 0.009, 933,
    (x, y, z, noise) => fleeceTone(0.05 + 0.43 * smooth(Math.abs(x), 0.39, 0.82) * smooth(y, -0.75, 0.53)
      * (1 - smooth(z, 0.21, 0.92)), noise))
  const tongueRest = 0.104
  const tongue = volume(jaw, [0, 0.009, tongueRest], [0.021, 0.006, 0.034], tongueMaterial)
  tongue.visible = false

  const pawRest = 0.024
  const hipHeight = 0.315
  const legLengthScale = 0.90
  const bodyLowering = (hipHeight - pawRest) * (1 - legLengthScale)
  const legs = [false, true].flatMap((rear, row) => [-1, 1].map((side, index) => {
    const upperLength = (rear ? 0.126 : 0.127) * legLengthScale
    const middleLength = (rear ? 0.128 : 0.130) * legLengthScale
    const distalLength = (rear ? 0.062 : 0.042) * legLengthScale
    const homeZ = rear ? -0.165 : 0.133
    const hip = pivot(body, side * (rear ? 0.084 : 0.081), hipHeight, homeZ)
    const knee = pivot(hip, 0, -upperLength, 0)
    const ankle = pivot(knee, 0, -middleLength, 0)
    const foot = pivot(ankle, 0, -distalLength, 0)
    const upperSilver = rear ? (side > 0 ? 0.47 : 0.33) : side < 0 ? 0.71 : 0.12
    const lowerSilver = rear ? (side > 0 ? 0.62 : 0.46) : side > 0 ? 0.78 : 0.24
    const upperColor: FleeceColor = (x, y, z, noise) => fleeceTone(0.10
      + upperSilver * smooth(z, -0.27, 0.91) * fleckBand(x + y * 0.34, -0.20, 0.71)
      + 0.09 * Math.sin(y * 7.3 + x * 6.8), noise)
    const legColor: FleeceColor = (x, y, z, noise) => fleeceTone(0.11
      + lowerSilver * fleckBand(y + x * 0.28 + z * 0.17, -0.14, 0.64) * smooth(z, -0.72, 0.57)
      + 0.11 * Math.sin(z * 9 + x * 7 + y * 6), noise)
    const pawColor: FleeceColor = (x, y, z, noise) => fleeceTone(0.18
      + (0.28 + lowerSilver * 0.43) * smooth(y, -0.28, 0.72) * fleckBand(x + z * 0.23, 0.10 * side, 0.66)
      + 0.09 * Math.sin(x * 13 - z * 6), noise)

    volumeWithFleece(hip, [0, -0.052 * legLengthScale, rear ? -0.005 : 0.002],
      [rear ? 0.047 : 0.039, 0.083 * legLengthScale, rear ? 0.049 : 0.044],
      coat, 0.018, 39 + row * 2 + index, upperColor)
    volumeWithFleece(knee, [0, -0.043 * legLengthScale, 0],
      [rear ? 0.036 : 0.035, 0.073 * legLengthScale, rear ? 0.034 : 0.036],
      coat, 0.016, 94 + row * 3 + index, upperColor)
    volumeWithFleece(knee, [0, -0.102 * legLengthScale, 0.001], [0.031, 0.046 * legLengthScale, 0.033],
      coat, 0.015, 147 + row * 3 + index, legColor)
    volumeWithFleece(ankle, [0, -distalLength * 0.49, 0.003], [0.030, distalLength * 0.71, 0.032],
      coat, 0.015, 383 + row * 3 + index, legColor)

    const toes = new THREE.Mesh(pawGeometry, dark)
    toes.position.set(0, -0.003, 0.012)
    toes.castShadow = true
    toes.receiveShadow = true
    foot.add(toes)
    volumeWithFleece(foot, [0, 0.009, 0.013], [0.034, 0.016, 0.036], dark,
      0.009, 301 + row * 3 + index, pawColor, (_x, y) => y > -0.26)
    return { hip, knee, ankle, foot, homeZ, upperLength, middleLength, distalLength, rear, side }
  }))

  const target = new THREE.Vector3()
  const bodyInverse = new THREE.Quaternion()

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
    trunkWeights[0] = Math.max(0, flex)
    trunkWeights[1] = Math.max(0, -flex)
    head.position.y -= 0.010 * flex
    head.position.z -= 0.016 * flex
    tail.position.y = 0.427 - 0.014 * flex
    tail.position.z = -0.223 + 0.022 * flex
  }

  function restOnMat(resting: number, eyesClosed: number, breath: number) {
    const headDown = smooth(resting, 0.28, 1)
    const breathRise = 0.0032 * breath * resting
    body.position.y = -bodyLowering - 0.181 * resting + breathRise
    body.rotation.set(0.035 * resting, 0, 0.041 * resting)
    flexTrunk(0.22 * resting)
    head.position.y -= 0.192 * headDown + breathRise * 0.85
    head.position.z -= 0.015 * headDown
    head.rotation.set(0.24 * headDown, -0.12 * headDown, 0.12 * headDown)
    neck.position.set(0, 0.010 + 0.041 * headDown, 0.032 - 0.028 * headDown)
    neck.rotation.x = 0.16 + 1.05 * headDown
    collar.position.y = -0.041 + 0.030 * headDown
    collar.rotation.x = 0.11 - 0.51 * headDown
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
    body.position.y = -bodyLowering + 0.002 * breathing
    body.rotation.set(0, 0, 0)
    head.position.y = headRest
    head.position.z = headForward
    neck.position.set(0, 0.010, 0.032)
    neck.rotation.x = 0.16
    collar.position.y = -0.041
    collar.rotation.x = 0.11
    flexTrunk(0)
    head.rotation.set(0.024 * Math.sin(seconds * 2.1), 0.050 * Math.sin(seconds * 0.8), 0)
    jaw.rotation.x = 0
    tongue.visible = false
    tongue.position.z = tongueRest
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
        body.position.y += -0.033 - 0.005 * rise + 0.025 * extended + 0.023 * gathered
        flightLift = 0.032 * extended + 0.018 * gathered
        body.rotation.x = (0.043 + 0.089 * rise) * Math.cos((phase - 0.56) * cycle)
        body.rotation.z = 0.019 * Math.sin(tempo - 0.42)
        head.rotation.x -= 0.11 + 0.44 * body.rotation.x
        tail.rotation.x -= 0.16 - flex * 0.16
        tail.rotation.y = 0.25 * Math.sin(tempo - 1.0)
        for (const [index, ear] of ears.entries()) ear.rotation.x -= 0.15 + 0.11 * Math.cos(tempo - index * 0.52)
      } else {
        const settle = 0.55 + 0.45 * smooth(seconds, 0, 0.13)
        body.position.y += settle * (-0.027 + 0.0035 * Math.cos(tempo * 2))
        body.rotation.x = 0.011 * Math.cos(tempo * 2 - 0.6)
        body.rotation.z = 0.018 * Math.cos(tempo)
        head.rotation.x += 0.014 * Math.sin(tempo * 2 - 0.5)
        tail.rotation.y = 0.24 * Math.sin(tempo)
        for (const [index, ear] of ears.entries()) ear.rotation.x += 0.041 * Math.sin(tempo - index * 0.45)
      }

      bodyInverse.copy(body.quaternion).invert()
      for (const leg of legs) {
        const step = sampleMinnieGait(motion, seconds, leg.rear, leg.side, root.scale.x)
        const toePitch = motion === 'run' && !step.stance ? 0.48 * smooth(step.lift, 0, 0.092) : 0
        placePaw(leg, step.forward, step.lift + flightLift, flex, toePitch)
      }
      return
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
      const reach = smooth(seconds, 0, 0.27) * active
      const beat = 0.5 + 0.5 * Math.sin(seconds * (drinking ? 28 : 22))
      const feeding = smooth(active, 0.75, 1)
      const fill = THREE.MathUtils.clamp(Math.round(bowlLevel), 0, 8)
      const fillHeight = bowlFillRise[motion][fill] ?? 0
      body.position.y -= 0.023 * active
      body.rotation.x = 0.079 * active
      head.position.y += ((drinking ? -0.008 : -0.082) + fillHeight) * active
        + (drinking ? -0.012 : 0.014) * beat * feeding
      head.position.z += (drinking || fill > 1 ? 0.110 : 0.144) * reach
      head.rotation.x = 1.049 * active + (drinking ? 0.018 : 0.034) * beat * feeding
      head.rotation.y *= 1 - active
      jaw.rotation.x = (drinking ? 0.066 + 0.091 * beat : 0.05 + 0.19 * beat) * feeding
      tongue.visible = drinking && feeding > 0.7 && beat > 0.46
      tongue.position.z += 0.048 * beat * feeding
      foreReach = 0.028 * reach
    }

    bodyInverse.copy(body.quaternion).invert()
    for (const leg of legs) placePaw(leg, leg.rear ? 0 : foreReach)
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
