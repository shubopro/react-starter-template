import * as THREE from 'three'

const tau = Math.PI * 2
const cream = new THREE.Color(0xece7d9)
const cloud = new THREE.Color(0xdad9d2)
const undercoat = new THREE.Color(0xbcb6a8)
const softSilver = new THREE.Color(0x8f9291)
const silver = new THREE.Color(0x525858)
const dorsalSilver = new THREE.Color(0x5b6163)
const bellyMilk = new THREE.Color(0xf2eadd)
const charcoal = new THREE.Color(0x383739)
const noseTint = new THREE.Color(0xab938a)
const tailShade = new THREE.Color(0x5d5b5c)
const tailSmoke = new THREE.Color(0x838180)
const tailCream = new THREE.Color(0xf0e8d8)
const worldUp = new THREE.Vector3(0, 1, 0)
const backDirection = new THREE.Vector3(0, -0.27, -1).normalize()
const flankDirection = new THREE.Vector3(0, -0.82, -0.63).normalize()

// Cross sections run from the rump through the short neck to the round skull and muzzle.
const profile = [
  [-0.275, 0.153, 0, 0],
  [-0.264, 0.154, 0.058, 0.059],
  [-0.239, 0.157, 0.112, 0.100],
  [-0.194, 0.161, 0.149, 0.132],
  [-0.128, 0.163, 0.172, 0.145],
  [-0.058, 0.159, 0.173, 0.149],
  [0.008, 0.151, 0.158, 0.137],
  [0.038, 0.148, 0.139, 0.122],
  [0.062, 0.146, 0.125, 0.108],
  [0.084, 0.145, 0.119, 0.105],
  [0.105, 0.148, 0.126, 0.113],
  [0.129, 0.153, 0.135, 0.126],
  [0.154, 0.149, 0.138, 0.126],
  [0.179, 0.142, 0.131, 0.112],
  [0.204, 0.132, 0.121, 0.101],
  [0.226, 0.123, 0.103, 0.083],
  [0.244, 0.113, 0.075, 0.062],
  [0.256, 0.105, 0.046, 0.039],
  [0.262, 0.101, 0.028, 0.023],
  [0.266, 0.096, 0, 0],
]

function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function pointOnBody(along: number, theta: number) {
  const z = THREE.MathUtils.lerp(profile[0][0], profile[profile.length - 1][0], along)
  const high = Math.max(1, profile.findIndex((entry) => entry[0] >= z - 1e-8))
  const low = high - 1
  const before = Math.max(0, low - 1)
  const after = Math.min(profile.length - 1, high + 1)
  const segment = profile[high][0] - profile[low][0]
  const t = THREE.MathUtils.clamp((z - profile[low][0]) / segment, 0, 1)
  const t2 = t * t
  const t3 = t * t2
  const interpolate = (axis: number) =>
    (2 * t3 - 3 * t2 + 1) * profile[low][axis] + (-2 * t3 + 3 * t2) * profile[high][axis]
    + (t3 - 2 * t2 + t) * segment * (profile[high][axis] - profile[before][axis]) / (profile[high][0] - profile[before][0])
    + (t3 - t2) * segment * (profile[after][axis] - profile[low][axis]) / (profile[after][0] - profile[low][0])
  const side = Math.cos(theta)
  const lift = Math.sin(theta)
  const furShape = 1 + 0.012 * Math.sin(theta * 5 + 20 * z) + 0.008 * Math.cos(theta * 7 - 34 * z)
  const torso = Math.exp(-(((z + 0.089) / 0.166) ** 2)) * (1 - THREE.MathUtils.smoothstep(z, 0.067, 0.145))
  const ruff = Math.exp(-(((z - 0.052) / 0.063) ** 2)) * (1 - THREE.MathUtils.smoothstep(z, 0.092, 0.145))
  const loft = THREE.MathUtils.smoothstep(lift, -0.63, 0.45)
  const clump = torso * (0.011 * Math.sin(62 * z + 8 * theta) * Math.cos(3 * theta - 34 * z)
    + 0.007 * Math.sin(119 * z - 13 * theta + Math.cos(4 * theta)))
  const cheek = 0.038 * Math.exp(-(((z - 0.197) / 0.046) ** 2))
    * THREE.MathUtils.smoothstep(Math.abs(side), 0.46, 1)
    * (1 - THREE.MathUtils.smoothstep(lift, 0.21, 0.55))
  const muzzle = 0.036 * Math.exp(-(((z - 0.246) / 0.016) ** 2))
    * (1 - THREE.MathUtils.smoothstep(lift, 0.18, 0.55))
  const forehead = (0.020 * Math.exp(-(((z - 0.177) / 0.054) ** 2))
    + 0.006 * Math.exp(-(((z - 0.220) / 0.032) ** 2)))
    * THREE.MathUtils.smoothstep(z, 0.102, 0.145) * (1 - THREE.MathUtils.smoothstep(z, 0.237, 0.263))
    * THREE.MathUtils.smoothstep(lift, 0.50, 0.98)
  const bridge = (0.008 * Math.exp(-(((z - 0.191) / 0.040) ** 2))
    + 0.014 * Math.exp(-(((z - 0.231) / 0.022) ** 2))
    + 0.005 * Math.exp(-(((z - 0.247) / 0.015) ** 2)))
    * THREE.MathUtils.smoothstep(z, 0.152, 0.179) * (1 - THREE.MathUtils.smoothstep(z, 0.247, 0.266))
    * THREE.MathUtils.smoothstep(lift, 0.73, 0.99)
  const face = THREE.MathUtils.smoothstep(z, 0.135, 0.180) * (1 - THREE.MathUtils.smoothstep(z, 0.232, 0.263))
  // Keep the skin under the fitted eyes steady while the rest of the face narrows.
  const eyeBand = THREE.MathUtils.smoothstep(lift, 0.26, 0.60) * (1 - THREE.MathUtils.smoothstep(lift, 0.724, 0.94))
    * THREE.MathUtils.smoothstep(z, 0.164, 0.196) * (1 - THREE.MathUtils.smoothstep(z, 0.219, 0.250))
  const faceReduction = face * (1 - eyeBand)
  const width = side * Math.max(0, interpolate(2)) * (1 - 0.17 * faceReduction)
    * (furShape + cheek + muzzle + (0.036 * torso + 0.048 * ruff + clump) * loft)
  const height = interpolate(1) + lift * interpolate(3) * (furShape + clump) * (1 - 0.15 * faceReduction)
  const cushion = Math.max(0, height - 0.025) * (0.052 * torso + 0.027 * ruff) * loft
  return new THREE.Vector3(width, height + cushion + forehead + bridge, z)
}

function bodyNormal(along: number, theta: number) {
  const lateral = pointOnBody(along, theta + 0.003).sub(pointOnBody(along, theta - 0.003))
  const forward = pointOnBody(Math.min(1, along + 0.0015), theta).sub(pointOnBody(Math.max(0, along - 0.0015), theta))
  return lateral.cross(forward).normalize()
}

const eyeSockets = [
  { z: 0.207, angle: Math.PI - 0.72 },
  { z: 0.209, angle: 0.75 },
].map(({ z, angle }) => {
  const along = (z - profile[0][0]) / (profile[profile.length - 1][0] - profile[0][0])
  return { position: pointOnBody(along, angle), normal: bodyNormal(along, angle) }
})

function bodyShade(point: THREE.Vector3, variation: number) {
  const { x, y, z } = point
  const backBand = Math.exp(-(((x - 0.009 * Math.sin(18 * z)) / 0.114) ** 2))
    * THREE.MathUtils.smoothstep(y, 0.155, 0.275)
    * (0.84 + 0.16 * Math.sin(11 * z + 0.75))
  const forehead = Math.exp(-(((x - 0.009 * Math.sin(29 * z + 0.3)) / 0.066) ** 2 + ((z - 0.190) / 0.092) ** 2))
    * THREE.MathUtils.smoothstep(y, 0.102, 0.178)
  const socket = eyeSockets[x < 0 ? 0 : 1].position
  const aroundEye = Math.exp(-(
    ((x - socket.x) / 0.039) ** 2 + ((y - socket.y) / 0.033) ** 2 + ((z - socket.z) / 0.046) ** 2
  ))
  const noseBridge = Math.exp(-(
    (x / 0.056) ** 2 + ((y - 0.124) / 0.042) ** 2 + ((z - 0.231) / 0.050) ** 2
  ))
  const crownWhite = Math.exp(-(((z - 0.074) / 0.070) ** 2)) * THREE.MathUtils.smoothstep(y, 0.203, 0.268)
  const mottle = 0.52 * Math.sin(84 * x + 29 * y + 46 * z) * Math.cos(65 * z - 28 * y)
    + 0.30 * Math.sin(149 * x - 75 * y) * Math.cos(94 * z + 223 * x)
  const tone = cream.clone().lerp(cloud, THREE.MathUtils.clamp(0.28 + variation * 0.20 - crownWhite * 0.25, 0, 1))
  const torso = 1 - THREE.MathUtils.smoothstep(z, 0.037, 0.14)
  const grain = 0.5 + 0.5 * Math.sin(75 * z + 27 * y + Math.sin(48 * x - 40 * z) * 1.4)
    * Math.cos(61 * x + 37 * y - 39 * z)
  const nape = Math.exp(-(((z - 0.034) / 0.072) ** 2 + ((Math.abs(x) - 0.079) / 0.093) ** 2))
    * THREE.MathUtils.smoothstep(y, 0.17, 0.280)
  const dorsalCenter = 0.015 * Math.sin(21 * z + 0.7) + 0.007 * Math.sin(59 * z + 0.8)
  const dorsalWidth = 0.052 + 0.013 * Math.cos(18 * z + 0.25) + 0.008 * Math.sin(62 * z)
  const dorsalRise = THREE.MathUtils.smoothstep(y, 0.216, 0.296)
    * THREE.MathUtils.smoothstep(z, -0.256, -0.156) * (1 - THREE.MathUtils.smoothstep(z, 0.071, 0.126))
  const dorsal = Math.exp(-(((x - dorsalCenter) / dorsalWidth) ** 2)) * dorsalRise
  const dorsalHalo = Math.exp(-(((x - dorsalCenter) / (dorsalWidth + 0.035)) ** 2)) * dorsalRise
  const belly = (1 - THREE.MathUtils.smoothstep(y, 0.043, 0.117))
    * Math.exp(-(((x + 0.012) / 0.132) ** 2 + ((z + 0.063) / 0.203) ** 2))
  const tailSaddle = Math.exp(-(
    ((x + 0.015) / 0.063) ** 2 + ((y - 0.104) / 0.047) ** 2 + ((z + 0.254) / 0.040) ** 2
  ))
  tone.lerp(undercoat, torso * (0.09 + 0.21 * grain + 0.06 * variation))
  tone.lerp(softSilver, torso * (backBand * (0.19 + 0.15 * grain) + nape * (0.15 + 0.16 * grain)))
  tone.lerp(bellyMilk, belly * (0.66 + 0.16 * grain))
  tone.lerp(tailSmoke, tailSaddle * 0.48)
  tone.lerp(softSilver, dorsalHalo * 0.24)
  tone.lerp(dorsalSilver, dorsal * (0.43 + 0.21 * grain + 0.09 * mottle))
  const silverMark = Math.max(backBand * 0.53 * (1 - crownWhite * 0.48), forehead * 0.86) + noseBridge * 0.48
  tone.lerp(silver, THREE.MathUtils.clamp(silverMark * (0.86 + variation * 0.19 + mottle * 0.24), 0, 1))
  tone.lerp(charcoal, aroundEye * (0.77 + 0.09 * mottle))
  const snout = Math.exp(-((x / 0.025) ** 2 + ((y - 0.098) / 0.015) ** 2 + ((z - 0.267) / 0.012) ** 2))
  tone.lerp(noseTint, snout * 0.59)
  return tone.multiplyScalar(0.93 + variation * 0.13)
}

function vertexMesh(positions: number[], colors: number[], indices: number[], material: THREE.Material) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return new THREE.Mesh(geometry, material)
}

function pushVertex(store: number[], hues: number[], position: THREE.Vector3, color: THREE.Color) {
  store.push(position.x, position.y, position.z)
  hues.push(color.r, color.g, color.b)
}

function loft(tangentSections: number, radialSections: number, vertex: (row: number, theta: number) => {
  position: THREE.Vector3; shade: THREE.Color
}, material: THREE.Material, flip = false) {
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  for (let row = 0; row <= tangentSections; row++) {
    for (let side = 0; side < radialSections; side++) {
      const { position, shade } = vertex(row / tangentSections, side / radialSections * tau)
      pushVertex(positions, colors, position, shade)
      if (row === tangentSections) continue
      const a = row * radialSections + side
      const b = row * radialSections + (side + 1) % radialSections
      const c = a + radialSections
      const d = b + radialSections
      indices.push(...(flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c]))
    }
  }
  return vertexMesh(positions, colors, indices, material)
}

function staticPart(root: THREE.Group, mesh: THREE.Mesh, name: string, shadow = true) {
  mesh.name = name
  mesh.castShadow = shadow
  mesh.receiveShadow = shadow
  root.add(mesh)
}

function ovoid(
  root: THREE.Group, name: string, material: THREE.Material, position: [number, number, number],
  size: [number, number, number], direction?: THREE.Vector3, shadow = true,
) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), material)
  mesh.position.set(...position)
  mesh.scale.set(...size)
  if (direction) mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction)
  staticPart(root, mesh, name, shadow)
  return mesh
}

function furPatch(
  positions: number[], colors: number[], indices: number[], foot: THREE.Vector3,
  normal: THREE.Vector3, sweep: THREE.Vector3, shade: THREE.Color,
  length: number, rise: number, width: number,
) {
  const across = new THREE.Vector3().crossVectors(normal, sweep).normalize()
  if (across.lengthSq() < 0.01) return
  const root = foot.clone().addScaledVector(normal, 0.0003)
  const tip = root.clone().addScaledVector(sweep, length).addScaledVector(normal, rise)
  const middle = root.clone().lerp(tip, 0.43).addScaledVector(normal, 0.0008)
  const first = positions.length / 3
  pushVertex(positions, colors, root.clone().addScaledVector(across, -width), shade)
  pushVertex(positions, colors, root.clone().addScaledVector(across, width), shade)
  pushVertex(positions, colors, middle, shade.clone().multiplyScalar(1.017))
  pushVertex(positions, colors, tip, shade.clone().lerp(cream, 0.08))
  indices.push(first, first + 1, first + 2, first, first + 2, first + 3, first + 1, first + 3, first + 2)
}

function loftedFiber(
  positions: number[], colors: number[], indices: number[], foot: THREE.Vector3, normal: THREE.Vector3,
  sweep: THREE.Vector3, tint: THREE.Color, length: number, lift: number, width: number, curl: number,
) {
  const across = new THREE.Vector3().crossVectors(normal, sweep).normalize()
  const center = foot.clone()
  const edge = foot.clone()
  const shade = tint.clone()
  const first = positions.length / 3
  for (let section = 0; section < 3; section++) {
    const t = section / 3
    center.copy(foot).addScaledVector(sweep, length * t * (0.45 + 0.55 * t))
      .addScaledVector(normal, lift * Math.sin(t * 1.64)).addScaledVector(across, curl * t * t)
    center.y = Math.max(0.016, center.y)
    shade.copy(tint).multiplyScalar(0.91 + 0.13 * Math.sqrt(t))
    const spread = width * (1 - 0.68 * t * t)
    pushVertex(positions, colors, edge.copy(center).addScaledVector(across, -spread), shade)
    pushVertex(positions, colors, edge.copy(center).addScaledVector(across, spread), shade)
    if (section > 0) {
      const preceding = first + 2 * (section - 1)
      indices.push(preceding, preceding + 1, preceding + 2, preceding + 1, preceding + 3, preceding + 2)
    }
  }
  center.copy(foot).addScaledVector(sweep, length).addScaledVector(normal, lift * 0.97).addScaledVector(across, curl)
  center.y = Math.max(0.016, center.y)
  pushVertex(positions, colors, center, shade.copy(tint).lerp(cream, 0.17))
  indices.push(first + 4, first + 5, first + 6)
}

function sweepOverCoat(normal: THREE.Vector3, foot: THREE.Vector3, twist: number) {
  const side = THREE.MathUtils.smoothstep(Math.abs(foot.x), 0.038, 0.143)
  const sweep = backDirection.clone().lerp(flankDirection, side)
  sweep.addScaledVector(normal, -normal.dot(sweep)).normalize()
  return sweep.addScaledVector(new THREE.Vector3().crossVectors(normal, sweep), twist).normalize()
}

const tail = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-0.018, 0.119, -0.230),
  new THREE.Vector3(-0.037, 0.102, -0.282),
  new THREE.Vector3(-0.084, 0.105, -0.331),
  new THREE.Vector3(-0.149, 0.130, -0.379),
  new THREE.Vector3(-0.204, 0.165, -0.402),
  new THREE.Vector3(-0.252, 0.212, -0.393),
  new THREE.Vector3(-0.286, 0.260, -0.356),
])

function tailRadius(t: number) {
  const plume = Math.exp(-(((t - 0.74) / 0.235) ** 2))
  return (0.020 + 0.038 * plume) * (1 - THREE.MathUtils.smoothstep(t, 0.85, 1))
}

function tailSurface(t: number, theta: number) {
  const axis = tail.getTangent(t).normalize()
  const across = new THREE.Vector3().crossVectors(axis, worldUp).normalize()
  const depth = new THREE.Vector3().crossVectors(axis, across).normalize()
  const plume = THREE.MathUtils.smoothstep(t, 0.37, 0.69)
  const offset = across.multiplyScalar(Math.cos(theta) * (1 + 0.12 * plume))
    .addScaledVector(depth, Math.sin(theta) * (1 - 0.13 * plume))
  const normal = offset.clone().normalize()
  const wave = 1 + 0.052 * Math.sin(theta * 5 + t * 17) + 0.035 * Math.sin(theta * 9 - t * 26)
  const position = tail.getPoint(t).addScaledVector(offset, tailRadius(t) * wave)
  const transition = t + 0.044 * Math.sin(theta * 3 + t * 10) + 0.023 * Math.cos(theta * 7 - t * 23)
  const shade = tailShade.clone().lerp(tailSmoke, THREE.MathUtils.smoothstep(t, 0.025, 0.34))
    .lerp(tailCream, THREE.MathUtils.smoothstep(transition, 0.34, 0.64))
  shade.multiplyScalar(0.91 + 0.14 * Math.sin(theta * 12 + t * 92) ** 2)
  return { position, normal, axis, shade }
}

function createFur() {
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const random = randomSource(826152)
  for (let patch = 0; patch < 5600; patch++) {
    const along = 0.009 + random() * 0.976
    const theta = random() * tau
    const foot = pointOnBody(along, theta)
    if (foot.y < 0.018) continue
    const normal = bodyNormal(along, theta)
    const sweep = sweepOverCoat(normal, foot, (random() - 0.5) * 1.12)
    const shade = bodyShade(foot, random()).lerp(cloud, random() * 0.06)
    const shortFace = THREE.MathUtils.smoothstep(along, 0.68, 0.99)
    const length = (0.006 + random() * 0.009) * (1 - shortFace * 0.61)
    const rise = (0.0009 + random() ** 2.5 * 0.0049) * (1 - shortFace * 0.55)
    furPatch(positions, colors, indices, foot, normal, sweep, shade, length, rise, 0.00057 + random() * 0.0006)
  }

  const coatRandom = randomSource(284173)
  // Related fibers form irregular locks with a dense base and a few raised tips.
  // The neck and face are shorter so their profile remains readable under the coat.
  for (let tuft = 0; tuft < 1680; tuft++) {
    const along = 0.018 + coatRandom() * 0.811
    const theta = coatRandom() * tau
    const center = pointOnBody(along, theta)
    if (center.y < 0.032) continue
    const neck = Math.exp(-(((center.z - 0.085) / 0.024) ** 2))
    const face = THREE.MathUtils.smoothstep(center.z, 0.092, 0.170)
    const flank = THREE.MathUtils.smoothstep(Math.abs(center.x), 0.041, 0.149)
    const shoulder = Math.exp(-(((center.z - 0.002) / 0.070) ** 2))
    const wave = Math.sin(16 * theta + 56 * along + Math.sin(14 * along))
    const fullness = (0.85 + 0.18 * shoulder + 0.16 * flank + 0.14 * wave)
      * (1 - 0.27 * neck) * (1 - 0.58 * face)
    const lean = 0.37 * Math.sin(5 * theta - 34 * along) + 0.29 * wave + (coatRandom() - 0.5) * 0.50
    const crest = 0.74 + coatRandom() * 0.45
    const tint = bodyShade(center, coatRandom()).lerp(cloud, 0.22)
    for (let fiber = 0; fiber < 7; fiber++) {
      const t = along + (coatRandom() - 0.5) * 0.037
      const angle = theta + (coatRandom() - 0.5) * 0.095
      const foot = pointOnBody(Math.max(0.001, t), angle)
      const normal = bodyNormal(Math.max(0.001, t), angle)
      const sweep = sweepOverCoat(normal, foot, lean + (coatRandom() - 0.5) * 0.62)
      const guard = fiber < 2
      const length = (0.010 + coatRandom() * 0.022 + (guard ? 0.014 : 0)) * fullness
      const lift = (0.008 + coatRandom() * 0.012 + (guard ? 0.009 : 0)) * fullness * crest
      const width = (guard ? 0.00043 : 0.00097) * (0.75 + coatRandom() * 0.50)
      loftedFiber(positions, colors, indices, foot, normal, sweep,
        tint.clone().multiplyScalar(0.91 + coatRandom() * 0.16), length, lift, width, (coatRandom() - 0.5) * length * 0.32)
    }
  }

  const faceRandom = randomSource(78041)
  for (let lock = 0; lock < 760; lock++) {
    const along = 0.758 + faceRandom() * 0.227
    const theta = faceRandom() * tau
    const center = pointOnBody(along, theta)
    if (center.y < 0.050) continue
    const tint = bodyShade(center, faceRandom()).lerp(cloud, 0.27)
    const lay = 0.62 + faceRandom() * 0.48
    for (let fiber = 0; fiber < 5; fiber++) {
      const t = Math.min(0.992, along + (faceRandom() - 0.5) * 0.045)
      const angle = theta + (faceRandom() - 0.5) * 0.14
      const foot = pointOnBody(t, angle)
      const eye = eyeSockets[foot.x < 0 ? 0 : 1].position
      const distance = foot.distanceTo(eye)
      const clearance = THREE.MathUtils.smoothstep(distance, 0.032, 0.068)
      if (clearance === 0) continue
      const tip = THREE.MathUtils.smoothstep(foot.z, 0.223, 0.266)
      const chin = THREE.MathUtils.smoothstep(foot.y, 0.054, 0.121)
      const volume = lay * (1 - 0.67 * tip) * (0.3 + 0.7 * clearance) * (0.64 + 0.36 * chin)
      const normal = bodyNormal(t, angle)
      const sweep = new THREE.Vector3(0.50 * Math.cos(angle), 0.23 * Math.sin(angle) - 0.10, -1)
      sweep.lerp(foot.clone().sub(eye).normalize(), (1 - clearance) * 0.82)
      sweep.addScaledVector(normal, -normal.dot(sweep)).normalize()
      loftedFiber(positions, colors, indices, foot, normal, sweep,
        tint.clone().multiplyScalar(0.92 + faceRandom() * 0.15),
        (0.008 + faceRandom() * 0.024) * volume, (0.007 + faceRandom() * 0.014) * volume,
        (0.00049 + faceRandom() * 0.00056) * (1 - 0.3 * tip), (faceRandom() - 0.5) * 0.009 * volume)
    }
  }

  const tailFiberStart = positions.length / 3
  for (let patch = 0; patch < 1220; patch++) {
    const along = 0.15 + random() * 0.835
    const theta = random() * tau
    const { position, normal, axis, shade } = tailSurface(along, theta)
    const full = THREE.MathUtils.smoothstep(along, 0.38, 0.67)
    const direction = axis.clone().addScaledVector(new THREE.Vector3().crossVectors(axis, normal),
      (0.12 * Math.sin(theta * 4 + along * 16) + (random() - 0.5) * 0.42) * full).normalize()
    furPatch(positions, colors, indices, position, normal, direction, shade,
      (0.006 + random() * 0.020) * (0.46 + full * 0.54),
      (0.0015 + random() ** 2 * 0.010) * (0.38 + full * 0.62),
      0.00056 + random() * 0.00068)
  }

  const material = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.94, side: THREE.DoubleSide,
    sheen: 0.23, sheenColor: new THREE.Color(0xdbd1c4), sheenRoughness: 0.76,
  })
  const coat = vertexMesh(positions, colors, indices, material)
  coat.userData.tailFiberStart = tailFiberStart
  return coat
}

const earOutline = new THREE.SplineCurve([
  new THREE.Vector2(-0.012, 0.004), new THREE.Vector2(-0.028, 0.038), new THREE.Vector2(-0.040, 0.077),
  new THREE.Vector2(-0.046, 0.115), new THREE.Vector2(-0.043, 0.149), new THREE.Vector2(-0.029, 0.174),
  new THREE.Vector2(-0.008, 0.186), new THREE.Vector2(0.017, 0.184), new THREE.Vector2(0.034, 0.173),
  new THREE.Vector2(0.046, 0.148), new THREE.Vector2(0.050, 0.115), new THREE.Vector2(0.045, 0.084),
  new THREE.Vector2(0.036, 0.050), new THREE.Vector2(0.020, 0.023), new THREE.Vector2(0.006, 0.004),
  new THREE.Vector2(-0.012, 0.004),
])
const earEdge = earOutline.getPoints(64)
const earRim = new THREE.Color(0x534a50)
const earRear = new THREE.Color(0x41383d)
const earCavity = new THREE.Color(0x242327)
const earWarmth = new THREE.Color(0x473940)
const rimFuzz = new THREE.Color(0xb0a293)

function makeEar(root: THREE.Group, side: number) {
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const segments = earEdge.length - 1
  const rows = 16
  const earFrame = new THREE.Euler(side < 0 ? -0.27 : -0.29, side * 0.37, -side * (side < 0 ? 0.64 : 0.57))
  const origin = new THREE.Vector3(side * 0.073, side < 0 ? 0.229 : 0.235, side < 0 ? 0.142 : 0.122)
  const widthScale = side < 0 ? 1.21 : 1.17
  const lengthScale = 0.898

  for (let surface = 0; surface < 2; surface++) {
    const rear = surface === 1
    const surfaceStart = positions.length / 3
    for (let row = 0; row <= rows; row++) {
      const r = row / rows
      for (let index = 0; index < segments; index++) {
        const edge = earEdge[index]
        const t = index / segments * tau
        const x = edge.x * r
        const y = THREE.MathUtils.lerp(0.092, edge.y, r)
        const fold = (0.007 * Math.sin(t * 2 - 0.8) + 0.003 * Math.cos(t * 3 + 1.1)) * r
        const cavity = rear ? -0.021 + 0.025 * r ** 2 : -0.015 + 0.022 * r ** 1.67
        const turnedRim = rear ? 0.0011 : 0.0054 * Math.sin(Math.PI * THREE.MathUtils.smoothstep(r, 0.78, 1))
        const point = new THREE.Vector3(x * widthScale, y * lengthScale, cavity + fold + turnedRim)
        point.applyEuler(earFrame).add(origin)

        const grit = 0.5 + 0.5 * Math.sin(t * 19 + r * 12) * Math.cos(t * 7 - r * 43)
        const tint = THREE.MathUtils.smoothstep(y, 0.060, 0.133)
        const edgeLight = THREE.MathUtils.smoothstep(r, 0.74, 1)
        const shade = rear ? earRear.clone().lerp(earRim, edgeLight * 0.63)
          : earCavity.clone().lerp(earWarmth, 0.24 + 0.18 * tint + 0.27 * r + grit * 0.14).lerp(earRim, edgeLight * 0.70)
        pushVertex(positions, colors, point, shade.multiplyScalar(0.97 + grit * 0.06))
        if (row === rows) continue
        const a = surfaceStart + row * segments + index
        const b = surfaceStart + row * segments + (index + 1) % segments
        const c = a + segments
        const d = b + segments
        indices.push(...(rear ? [a, c, b, b, c, d] : [a, b, c, b, d, c]))
      }
    }
  }

  const firstEdge = rows * segments
  const rearEdge = (2 * rows + 1) * segments
  for (let index = 0; index < segments; index++) {
    const next = (index + 1) % segments
    indices.push(firstEdge + index, rearEdge + index, firstEdge + next, firstEdge + next, rearEdge + index, rearEdge + next)
  }
  const fuzzRandom = randomSource(side < 0 ? 8119 : 9152)
  const earCenter = new THREE.Vector3(0, 0.092 * lengthScale, 0).applyEuler(earFrame).add(origin)
  const facing = new THREE.Vector3(0, 0, 1).applyEuler(earFrame)
  for (let hair = 0; hair < 273; hair++) {
    const index = Math.floor(fuzzRandom() * segments)
    if (earEdge[index].y < 0.036) continue
    const next = (index + 1) % segments
    const edge = new THREE.Vector3().fromArray(positions, (firstEdge + index) * 3)
      .lerp(new THREE.Vector3().fromArray(positions, (firstEdge + next) * 3), fuzzRandom())
    const sweep = edge.clone().sub(earCenter).addScaledVector(facing, (fuzzRandom() - 0.5) * 0.031).normalize()
    const shade = earRim.clone().lerp(rimFuzz, 0.20 + fuzzRandom() ** 1.4 * 0.60)
    furPatch(positions, colors, indices, edge, facing, sweep, shade,
      0.0011 + fuzzRandom() * 0.004, 0.0004 + fuzzRandom() * 0.0014, 0.00021 + fuzzRandom() * 0.00017)
  }
  const rearFacing = facing.clone().negate()
  for (let hair = 0; hair < 180; hair++) {
    const sector = Math.floor(fuzzRandom() * segments)
    const band = Math.floor(3 + fuzzRandom() * (rows - 4))
    const sample = (rows + 1 + band) * segments + sector
    const start = new THREE.Vector3().fromArray(positions, sample * 3)
    const sweep = start.clone().sub(earCenter)
    sweep.addScaledVector(rearFacing, -rearFacing.dot(sweep)).normalize()
    const shade = earRear.clone().lerp(rimFuzz, 0.09 + fuzzRandom() ** 2.6 * 0.26)
    furPatch(positions, colors, indices, start, rearFacing, sweep, shade,
      0.0010 + fuzzRandom() * 0.0045, 0.00035 + fuzzRandom() * 0.00115, 0.00016 + fuzzRandom() * 0.00020)
  }
  const ear = vertexMesh(positions, colors, indices, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.83, side: THREE.DoubleSide,
  }))
  ear.userData.posePivot = origin.toArray()
  staticPart(root, ear, side < 0 ? 'Dusky rounded left ear' : 'Dusky rounded right ear', false)
}

function hairTube(
  positions: number[], colors: number[], indices: number[], path: THREE.CatmullRomCurve3,
  tint: THREE.Color, radius: number,
) {
  const first = positions.length / 3
  const rings = 14
  const sides = 5
  for (let i = 0; i <= rings; i++) {
    const t = i / rings
    const point = path.getPoint(t)
    const direction = path.getTangent(t)
    const side = new THREE.Vector3().crossVectors(direction, worldUp).normalize()
    const up = new THREE.Vector3().crossVectors(direction, side).normalize()
    const thickness = radius * (1 - t * 0.91)
    for (let j = 0; j < sides; j++) {
      const theta = j / sides * tau
      pushVertex(positions, colors, point.clone().addScaledVector(side, thickness * Math.cos(theta))
        .addScaledVector(up, thickness * Math.sin(theta)), tint)
      if (i === rings) continue
      const a = first + i * sides + j
      const b = first + i * sides + (j + 1) % sides
      const c = a + sides
      const d = b + sides
      indices.push(a, b, c, b, d, c)
    }
  }
}

function addFace(root: THREE.Group) {
  const eyeMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x181316, roughness: 0.38, clearcoat: 0.20, clearcoatRoughness: 0.36,
  })
  const glint = new THREE.MeshBasicMaterial({ color: 0xbdb6aa })
  for (const { position, normal } of eyeSockets) {
    const facing = normal.clone().lerp(new THREE.Vector3(0, 0.22, 1).normalize(), 0.20).normalize()
    const center = position.clone().addScaledVector(normal, -0.0066)
    const eye = ovoid(root, 'Rounded dark eye', eyeMaterial, center.toArray(),
      [0.0227, 0.0192, 0.0118], facing, false)
    const highlight = new THREE.Vector3(-0.0049, 0.0068, 0.0109).applyQuaternion(eye.quaternion).add(center)
    ovoid(root, 'Soft catchlight', glint, highlight.toArray(), [0.0019, 0.00155, 0.00065], facing, false)
  }

  const noseMaterial = new THREE.MeshStandardMaterial({ color: 0x9c7870, roughness: 0.89 })
  const noseCrease = new THREE.MeshStandardMaterial({ color: 0x5a4140, roughness: 0.94 })
  ovoid(root, 'Diffuse dusty rose nose', noseMaterial, [0.0004, 0.0980, 0.2656], [0.0124, 0.0068, 0.0046], undefined, false)
  for (const side of [-1, 1]) {
    const nostril = ovoid(root, 'Shaded nostril', noseCrease, [side * 0.0046, 0.0965, 0.2697],
      [0.0032, 0.00145, 0.0009], undefined, false)
    nostril.rotateZ(side * -0.35)
    const lip = ovoid(root, 'Soft mouth crease', noseMaterial, [side * 0.0040, 0.0803, 0.2614],
      [0.0053, 0.00125, 0.00175], undefined, false)
    lip.rotateZ(side * 0.10)
  }
  ovoid(root, 'Soft midline below nose', noseMaterial, [0, 0.0880, 0.2622], [0.0017, 0.0086, 0.0025], undefined, false)

  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const random = randomSource(89198)
  const ivoryWhisker = new THREE.Color(0xf3eee4)
  const whiteWhisker = new THREE.Color(0xfffcf4)
  const whiskersPerSide = 9
  for (const side of [-1, 1]) {
    for (let hair = 0; hair < whiskersPerSide; hair++) {
      const rank = hair / (whiskersPerSide - 1)
      const start = new THREE.Vector3(side * (0.026 + random() * 0.027), 0.074 + rank * 0.046, 0.234 + random() * 0.013)
      const reach = 0.107 + random() * 0.056
      const finish = start.clone().add(new THREE.Vector3(side * reach, -0.055 + rank * 0.103, 0.039 + random() * 0.061))
      const middle = start.clone().lerp(finish, 0.48).add(new THREE.Vector3(0, 0.003 + 0.013 * rank, 0.015))
      const color = hair % 3 ? ivoryWhisker.clone().lerp(whiteWhisker, random()) : whiteWhisker
      hairTube(positions, colors, indices, new THREE.CatmullRomCurve3([start, middle, finish]), color, 0.00041 + random() * 0.00022)
    }
  }
  const whiskers = vertexMesh(positions, colors, indices, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }))
  staticPart(root, whiskers, 'Fine white whiskers', false)
}

function addPaws(root: THREE.Group) {
  const forelegFur = new THREE.MeshStandardMaterial({ color: 0xe7dece, roughness: 0.95 })
  const pawFur = new THREE.MeshStandardMaterial({ color: 0xdcd0bf, roughness: 0.93 })
  const toes = new THREE.MeshStandardMaterial({ color: 0xc69b8e, roughness: 0.86 })
  const rearToes = new THREE.MeshStandardMaterial({ color: 0xc8a99d, roughness: 0.89 })
  const foreToePositions = [-1.42, -0.53, 0.43, 1.29]
  const rearToePositions = [-1, 0.04, 1.03]
  for (const side of [-1, 1]) {
    const x = side * (side < 0 ? 0.034 : 0.050)
    const z = side < 0 ? 0.152 : 0.129
    const forearm = new THREE.Vector3(side * 0.12, 0.89, -0.44).normalize()
    ovoid(root, 'Short furred forearm', forelegFur, [x + side * 0.004, 0.040, z - 0.013],
      [0.0135, 0.015, 0.030], forearm)
    const frontPaw = ovoid(root, 'Tucked front paw', pawFur, [x, 0.013, z + 0.002], [0.015, 0.013, 0.0285])
    frontPaw.rotateY(side * 0.10)
    for (const toe of foreToePositions) {
      const digit = ovoid(root, 'Tiny fore toes', toes,
        [x + side * 0.002 + toe * 0.0057, 0.0068, z + 0.0275 - Math.abs(toe) * 0.0032],
        [0.0032, 0.0042, 0.0085 - Math.abs(toe) * 0.0012], undefined, false)
      digit.rotateY(side * 0.10 + toe * 0.13)
    }
    const heel = side * 0.090
    const back = -0.100
    const hindPaw = ovoid(root, 'Tucked back paw', pawFur, [heel, 0.014, back], [0.021, 0.014, 0.047])
    hindPaw.rotateY(side * 0.17)
    for (const toe of rearToePositions) {
      const digit = ovoid(root, 'Hind toe tip', rearToes,
        [heel + side * 0.006 + toe * 0.0072, 0.0071, back + 0.045 - Math.abs(toe) * 0.0024],
        [0.0039, 0.0048, 0.0091 - Math.abs(toe) * 0.0015], undefined, false)
      digit.rotateY(side * 0.17 + toe * 0.11)
    }
  }
}

export function createChinchillaModel(): THREE.Group {
  const root = new THREE.Group()
  root.name = 'Chinchilla'
  const bodyMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93 })
  const body = loft(63, 68, (t, theta) => {
    const position = pointOnBody(t, theta)
    const variance = 0.5 + 0.5 * Math.sin(position.z * 165 + theta * 17) * Math.sin(theta * 11 - position.z * 83)
    return { position, shade: bodyShade(position, variance) }
  }, bodyMaterial)
  staticPart(root, body, 'Cream plush coat with silver crown and charcoal cheek patches')
  staticPart(root, loft(47, 38, tailSurface, bodyMaterial), 'Swept tail with dark root and white plume')
  staticPart(root, createFur(), 'Layered wisps of body and tail fur', false)
  addPaws(root)
  makeEar(root, -1)
  makeEar(root, 1)
  addFace(root)
  return root
}
