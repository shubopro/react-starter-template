import * as THREE from 'three'

type Dimensions = [number, number, number]
type CoatColor = (x: number, y: number, z: number, noise: number) => number
type CoatMask = (x: number, y: number, z: number) => boolean
type CoatProfile = (x: number, y: number, z: number) => Dimensions
type StrandDetail = 'body' | 'leg' | 'paw' | 'muzzle' | 'crown'

interface CoatShape {
  size: Dimensions
  undercoat: THREE.Color
  length: number
  seed: number
  color: CoatColor
  mask?: CoatMask
  profile?: CoatProfile
  strandDetail?: StrandDetail
}

const tau = Math.PI * 2
const spheres = new Map<number, THREE.SphereGeometry>()
const vertical = new THREE.Vector3(0, 1, 0)
const sideways = new THREE.Vector3(1, 0, 0)

function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function createMinnieCoatMaps(): { map: THREE.CanvasTexture | null; normalMap: THREE.CanvasTexture | null } {
  if (typeof document === 'undefined') return { map: null, normalMap: null }
  const canvas = document.createElement('canvas')
  const size = 512
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')
  const grainCanvas = document.createElement('canvas')
  grainCanvas.width = grainCanvas.height = size
  const grainContext = grainCanvas.getContext('2d')
  if (!context || !grainContext) return { map: null, normalMap: null }
  context.fillStyle = '#808080'
  context.fillRect(0, 0, size, size)
  context.lineCap = 'round'
  const random = seededRandom(421)
  for (let index = 0; index < 6450; index++) {
    const x = random() * size
    const y = random() * size
    const start = random() * tau
    const radius = 1.05 + random() ** 1.39 * 4.6
    const width = radius * (0.59 + random() * 0.50)
    const end = start + Math.PI * (0.72 + random() * 0.82)
    const tilt = random() * tau
    const weight = 0.69 + random() * 1.03
    for (const edge of [-1, 1]) {
      context.strokeStyle = edge > 0 ? '#d9d9d985' : '#26262678'
      context.lineWidth = weight
      context.beginPath()
      context.ellipse(x + edge * 0.65, y - edge * 0.4, radius, width, tilt, start, end)
      context.stroke()
    }
  }
  const raised = context.getImageData(0, 0, size, size).data
  const grain = grainContext.createImageData(size, size)
  const normal = context.createImageData(size, size)
  const height = (x: number, y: number) => raised[4 * ((x + size) % size + ((y + size) % size) * size)]
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cell = 4 * (x + y * size)
      const value = raised[cell]
      const light = THREE.MathUtils.clamp(245 + 0.25 * (value - 128) + 5 * (random() - 0.5), 208, 255)
      grain.data[cell] = grain.data[cell + 1] = grain.data[cell + 2] = light
      grain.data[cell + 3] = 255
      const dx = (height(x - 1, y) - height(x + 1, y)) * 0.0083
      const dy = (height(x, y + 1) - height(x, y - 1)) * 0.0083
      const depth = 127.5 / Math.hypot(dx, dy, 1)
      normal.data[cell] = 127.5 + dx * depth
      normal.data[cell + 1] = 127.5 + dy * depth
      normal.data[cell + 2] = 127.5 + depth
      normal.data[cell + 3] = 255
    }
  }
  grainContext.putImageData(grain, 0, 0)
  context.putImageData(normal, 0, 0)
  const map = new THREE.CanvasTexture(grainCanvas)
  const normalMap = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  normalMap.anisotropy = 4
  return { map, normalMap }
}

function sphereFor(size: THREE.Vector3) {
  const longest = Math.max(size.x, size.y, size.z)
  const width = longest > 0.17 ? 42 : longest > 0.075 ? 34 : longest > 0.041 ? 26 : 22
  let sphere = spheres.get(width)
  if (!sphere) {
    sphere = new THREE.SphereGeometry(1, width, Math.round(width * 0.69))
    spheres.set(width, sphere)
  }
  return sphere.clone()
}

interface CoatBuffers {
  position: number[]
  normal: number[]
  color: number[]
  uv: number[]
  indices: number[]
}

interface Patch {
  a: number
  b: number
  c: number
  cumulativeArea: number
}

function coatPatches(base: THREE.BufferGeometry, covered: Uint8Array, size: THREE.Vector3) {
  const points = base.attributes.position
  const index = base.index
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const patches: Patch[] = []
  let area = 0
  for (let face = 0; face < index.count; face += 3) {
    const first = index.getX(face)
    const second = index.getX(face + 1)
    const third = index.getX(face + 2)
    // Leave the edges of shaved areas free of protruding strands.
    if (!covered[first] || !covered[second] || !covered[third]) continue
    a.fromBufferAttribute(points, first).multiply(size)
    b.fromBufferAttribute(points, second).multiply(size).sub(a)
    c.fromBufferAttribute(points, third).multiply(size).sub(a)
    const patchArea = b.cross(c).length() * 0.5
    if (patchArea === 0) continue
    area += patchArea
    patches.push({ a: first, b: second, c: third, cumulativeArea: area })
  }
  return { patches, area }
}

function scatterCurls(base: THREE.BufferGeometry, covered: Uint8Array, buffers: CoatBuffers,
  size: THREE.Vector3, length: number, random: () => number, detail?: StrandDetail,
) {
  const { patches, area } = coatPatches(base, covered, size)
  const roundedHead = size.z < 0.145 && length >= 0.019 ? 1.18 : 1
  const fullCoat = detail === 'body' || detail === 'leg' || detail === 'paw'
  const crown = detail === 'crown'
  const density = detail === 'body' ? 8900 : detail === 'leg' ? 7400 : detail === 'paw' ? 7600 : detail === 'muzzle' ? 8900
    : roundedHead * (5900 + 1600 * THREE.MathUtils.smoothstep(length, 0.009, 0.029))
  const count = Math.round(area * density)
  const { position, normal, color, uv } = base.attributes
  const center = new THREE.Vector3()
  const outward = new THREE.Vector3()
  const across = new THREE.Vector3()
  const beside = new THREE.Vector3()
  const axis = new THREE.Vector3()
  const scratch = new THREE.Vector3()
  const direction = new THREE.Vector3(0, detail === 'body' ? -0.48 : -0.16, detail === 'body' ? -0.73 : 1)
  const tint = new THREE.Color()
  const locks: THREE.Vector3[] = []
  const lockTint = new THREE.Color()
  const lockRandom = seededRandom(Math.round(area * 10000000))
  const lockSpacing = length * (detail === 'body' ? 0.79 : 0.97)
  let search = 0

  for (let curl = 0; curl < count; curl++) {
    const target = area * (curl + random()) / count
    while (patches[search].cumulativeArea < target && search < patches.length - 1) search++
    const { a, b, c } = patches[search]
    const root = Math.sqrt(random())
    const split = random()
    const weightA = 1 - root
    const weightB = root * (1 - split)
    const weightC = root * split
    center.fromBufferAttribute(position, a).multiplyScalar(weightA)
      .addScaledVector(scratch.fromBufferAttribute(position, b), weightB)
      .addScaledVector(scratch.fromBufferAttribute(position, c), weightC)
      .multiply(size)
    const muzzleDetail = detail === 'muzzle'
      ? THREE.MathUtils.smoothstep(center.z / size.z, -0.13, 0.37) : 0
    const fineStrands = detail && !crown && (detail !== 'muzzle' || muzzleDetail > 0.05)
    outward.fromBufferAttribute(normal, a).multiplyScalar(weightA)
      .addScaledVector(scratch.fromBufferAttribute(normal, b), weightB)
      .addScaledVector(scratch.fromBufferAttribute(normal, c), weightC)
      .divide(size).normalize()
    tint.setRGB(
      color.getX(a) * weightA + color.getX(b) * weightB + color.getX(c) * weightC,
      color.getY(a) * weightA + color.getY(b) * weightB + color.getY(c) * weightC,
      color.getZ(a) * weightA + color.getZ(b) * weightB + color.getZ(c) * weightC,
    )
    across.crossVectors(outward, Math.abs(outward.y) < 0.82 ? vertical : sideways).normalize()
    beside.crossVectors(outward, across).normalize()
    const spin = random() * tau
    axis.copy(across).multiplyScalar(Math.cos(spin)).addScaledVector(beside, Math.sin(spin))
    if (fineStrands) {
      // Let the coat follow the back and sides with enough variation for individual curls.
      scratch.copy(direction).addScaledVector(outward, -direction.dot(outward)).normalize()
      axis.addScaledVector(scratch, detail === 'body' ? 0.58 : 0.38).normalize()
    }
    const rotation = random() < 0.5 ? 1 : -1
    beside.crossVectors(outward, axis).multiplyScalar(rotation)
    const u = uv.getX(a) * weightA + uv.getX(b) * weightB + uv.getX(c) * weightC
    const v = uv.getY(a) * weightA + uv.getY(b) * weightB + uv.getY(c) * weightC

    if ((fullCoat || crown) && lockRandom() < (detail === 'body' ? 0.125 : 0.15)
      && !locks.some(point => point.distanceToSquared(center) < lockSpacing * lockSpacing)) {
      locks.push(center.clone())
      lockTint.copy(tint).multiplyScalar(0.90 + 0.15 * lockRandom())
      appendFleeceLock(buffers, center, outward, axis, beside, size, lockTint, u, v, length, lockRandom, crown)
    }

    if (fineStrands) {
      const thickCoat = detail === 'body'
      const muzzle = detail === 'muzzle'
      const loose = random() ** 1.8
      const lengthFactor = muzzle ? 0.76 + muzzleDetail * 0.34 : 1
      tint.multiplyScalar(0.69 + 0.65 * random())
      appendWisp(buffers, center, outward, axis, beside, size, tint, u, v,
        length * lengthFactor * ((thickCoat || muzzle ? 0.48 : 0.40) + loose * 0.34),
        length * lengthFactor * ((thickCoat || muzzle ? 0.23 : 0.20) + loose * 0.26),
        length * ((muzzle ? 0.017 : 0.012) + random() * 0.017), 0.41 + 0.48 * random(), rotation, true)
      if (random() < (thickCoat ? 0.38 : muzzle ? 0.45 : 0.33)) {
        appendCurl(buffers, center, outward, axis, beside, size, tint, u, v,
          length * (0.115 + 0.16 * random()), length * (0.15 + 0.23 * loose),
          Math.PI * (1.28 + 1.12 * random()), length * (0.014 + 0.013 * random()), 7, true)
      }
      continue
    }

    tint.multiplyScalar(0.83 + random() * 0.36)
    appendWisp(buffers, center, outward, axis, beside, size, tint, u, v,
      length * (0.28 + random() * 0.35),
      length * (0.13 + random() ** 1.6 * 0.27),
      length * (0.025 + random() * 0.036),
      0.40 + random() * 0.50, rotation)
    if (random() < 0.15) {
      appendCurl(buffers, center, outward, axis, beside, size, tint, u, v,
        length * (0.158 + random() ** 1.4 * 0.21),
        length * (0.095 + random() ** 1.6 * 0.23),
        Math.PI * (1.29 + random() * 0.91),
        length * (0.034 + random() * 0.029), 7)
    }
  }
}

function appendFleeceLock(
  buffers: CoatBuffers, root: THREE.Vector3, normal: THREE.Vector3, first: THREE.Vector3, second: THREE.Vector3,
  size: THREE.Vector3, color: THREE.Color, u: number, v: number, length: number, random: () => number, crown: boolean,
) {
  const start = buffers.position.length / 3
  const turn = 4.55 + random() * 1.30
  const radius = length * (0.43 + random() * 0.29) * (crown ? 0.86 : 1)
  const ellipse = 0.70 + random() * 0.34
  const weight = radius * (0.29 + random() * 0.20)
  const loft = length * (0.19 + random() * 0.15) * (crown ? 0.73 : 1)
  const twist = (random() - 0.5) * 0.34
  const segments = 9
  const center = new THREE.Vector3()
  const tangent = new THREE.Vector3()
  const cross = new THREE.Vector3()
  const point = new THREE.Vector3()
  const shade = new THREE.Vector3()

  // Each lock rolls back into the coat on a tapered, bevelled path.
  for (let ring = 0; ring <= segments; ring++) {
    const t = ring / segments
    const angle = t * turn
    const spread = radius * (1 - 0.60 * t)
    const lift = Math.sin(Math.PI * t) ** 0.78
    const bevel = loft * lift
    center.copy(root)
      .addScaledVector(first, spread * Math.cos(angle))
      .addScaledVector(second, spread * (ellipse * Math.sin(angle) + twist * t))
    tangent.copy(first).multiplyScalar(-0.60 * radius * Math.cos(angle) - turn * spread * Math.sin(angle))
      .addScaledVector(second, -0.60 * radius * (ellipse * Math.sin(angle) + twist * t)
        + spread * (ellipse * turn * Math.cos(angle) + twist))
      .normalize()
    cross.crossVectors(tangent, normal).normalize()
    for (let lane = -1; lane <= 1; lane++) {
      const ridge = 1 - 0.50 * Math.abs(lane)
      point.copy(center).addScaledVector(cross, lane * weight * (0.30 + 0.70 * lift))
        .addScaledVector(normal, bevel * ridge - 0.002).divide(size)
      shade.copy(normal).addScaledVector(cross, lane * 0.71 * lift)
        .addScaledVector(tangent, -0.28 * Math.cos(Math.PI * t)).multiply(size).normalize()
      const light = 0.88 + (lane === 0 ? 0.42 : lane === 1 ? 0.09 : -0.08) * lift
      buffers.position.push(point.x, point.y, point.z)
      buffers.normal.push(shade.x, shade.y, shade.z)
      buffers.color.push(color.r * light, color.g * light, color.b * light)
      buffers.uv.push(u + lane * 0.008, v + t * 0.026)
    }
    if (ring === segments) break
    for (let lane = 0; lane < 2; lane++) {
      const a = start + ring * 3 + lane
      buffers.indices.push(a, a + 1, a + 3, a + 1, a + 4, a + 3)
    }
  }
}

function appendWisp(
  buffers: CoatBuffers, root: THREE.Vector3, normal: THREE.Vector3, first: THREE.Vector3, second: THREE.Vector3,
  size: THREE.Vector3, color: THREE.Color, u: number, v: number,
  length: number, rise: number, width: number, bend: number, rotation: number, fine = true,
) {
  const start = buffers.position.length / 3
  const lean = new THREE.Vector3().copy(second).multiplyScalar(rotation).normalize()
  const shade = normal.clone().addScaledVector(first, -0.09).multiply(size).normalize()
  const base = root.clone().addScaledVector(normal, -0.00055)
  const arch = root.clone().addScaledVector(first, length * 0.51).addScaledVector(lean, length * 0.19)
    .addScaledVector(normal, rise * 0.68)
  const tip = root.clone().addScaledVector(first, length * (1.04 - bend * 0.53))
    .addScaledVector(lean, length * bend * 0.62).addScaledVector(normal, rise)
  const points = [
    base.clone().addScaledVector(lean, width), base.addScaledVector(lean, -width),
    arch.clone().addScaledVector(lean, width * 0.69), arch.addScaledVector(lean, -width * 0.69),
    tip,
  ]
  for (let index = 0; index < points.length; index++) {
    const point = points[index].divide(size)
    const light = index < 2 ? 0.77 : index < 4 ? 0.96 : 1.12
    buffers.position.push(point.x, point.y, point.z)
    buffers.normal.push(shade.x, shade.y, shade.z)
    buffers.color.push(color.r * light, color.g * light, color.b * light)
    if (fine) {
      const across = index < 4 ? (index % 2 ? -0.0017 : 0.0017) : 0
      buffers.uv.push(u + across, v + (index < 2 ? 0 : index < 4 ? 0.005 : 0.009))
    } else buffers.uv.push(u, v)
  }
  if (fine) buffers.indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2, start + 2, start + 3, start + 4)
  else buffers.indices.push(start, start + 2, start + 1, start + 1, start + 2, start + 3, start + 2, start + 4, start + 3)
}

function appendCurl(
  buffers: CoatBuffers, root: THREE.Vector3, normal: THREE.Vector3, first: THREE.Vector3, second: THREE.Vector3,
  size: THREE.Vector3, color: THREE.Color, u: number, v: number, radius: number, rise: number,
  winding: number, thickness: number, segments: number, fine = true,
) {
  const start = buffers.position.length / 3
  const strandCenter = new THREE.Vector3()
  const derivative = new THREE.Vector3()
  const ellipseA = new THREE.Vector3()
  const ellipseB = new THREE.Vector3()
  const surface = new THREE.Vector3()
  const out = new THREE.Vector3()
  const sides = 3
  for (let ring = 0; ring <= segments; ring++) {
    const t = ring / segments
    const curl = winding * t
    const bend = Math.sin(curl)
    const arch = Math.cos(curl)
    strandCenter.copy(root).addScaledVector(first, radius * (0.66 * t + bend))
      .addScaledVector(second, radius * (0.42 * t + 0.38 * (1 - arch)))
      .addScaledVector(normal, -0.0014 + rise * t + 0.50 * radius * (1 - arch))
    derivative.copy(first).multiplyScalar(radius * (0.66 + winding * arch))
      .addScaledVector(second, radius * (0.42 + 0.38 * winding * bend))
      .addScaledVector(normal, rise + radius * 0.50 * winding * bend).normalize()
    ellipseA.crossVectors(derivative, normal).normalize()
    ellipseB.crossVectors(derivative, ellipseA).normalize()
    const stem = thickness * (1 - 0.94 * t ** 1.33)
    const light = THREE.MathUtils.lerp(0.78, 1.13, Math.sin(Math.PI * t * 0.72))
    for (let side = 0; side < sides; side++) {
      const angle = side / sides * tau
      out.copy(ellipseA).multiplyScalar(Math.cos(angle)).addScaledVector(ellipseB, Math.sin(angle))
      surface.copy(strandCenter).addScaledVector(out, stem).divide(size)
      buffers.position.push(surface.x, surface.y, surface.z)
      out.multiply(size).normalize()
      buffers.normal.push(out.x, out.y, out.z)
      buffers.color.push(color.r * light, color.g * light, color.b * light)
      if (fine) buffers.uv.push(u + (side - 1) * 0.002, v + t * 0.010)
      else buffers.uv.push(u, v)
      if (ring === segments) continue
      const a = start + ring * sides + side
      const b = start + ring * sides + (side + 1) % sides
      const c = a + sides
      const d = b + sides
      buffers.indices.push(a, b, c, b, d, c)
    }
  }
}

export function createMinnieCoatGeometry({ size: dimensions, undercoat, length, seed, color, mask, profile, strandDetail }: CoatShape) {
  const size = new THREE.Vector3(...dimensions)
  const base = sphereFor(size)
  const vertices = base.attributes.position
  const covered = new Uint8Array(vertices.count)
  const colors = new Float32Array(vertices.count * 3)
  const tint = new THREE.Color()
  const outward = new THREE.Vector3()
  const random = seededRandom(seed)
  const phase = random() * tau
  const curlDepth = Math.max(1, size.z / 0.145)
  const fullness = strandDetail === 'body' ? 1.14 : strandDetail === 'paw' ? 1.08 : 1

  for (let index = 0; index < vertices.count; index++) {
    const px = vertices.getX(index)
    const py = vertices.getY(index)
    const pz = vertices.getZ(index)
    const [x, y, z] = profile ? profile(px, py, pz) : [px, py, pz]
    const grows = !mask || mask(x, y, z)
    const grain = 0.48 + 0.16 * Math.sin(14 * x + 12 * y + 17 * z + phase)
      * Math.cos(15 * z - 9 * x - 6 * y) + 0.12 * Math.sin(29 * x + 22 * y - 24 * z)
    tint.setHex(grows ? color(x, y, z, grain) : undercoat.getHex()).lerp(undercoat, 0.22).toArray(colors, index * 3)
    if (!grows) continue
    covered[index] = 1
    const depth = z * curlDepth
    const loft = 0.34 + 0.089 * Math.sin(9.5 * x + 8.5 * y + 3.1 * depth + phase)
      * Math.cos(11.6 * depth - 7.2 * y + phase) + 0.046 * Math.sin(18.3 * y + 8.7 * depth - 11.2 * x + phase)
      + 0.034 * Math.sin(24.8 * x + 27.8 * y + 29.9 * depth)
    outward.set(px / size.x, py / size.y, pz / size.z).normalize().multiplyScalar(length * loft * fullness).divide(size)
    vertices.setXYZ(index, x + outward.x, y + outward.y, z + outward.z)
  }
  base.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  base.computeVertexNormals()

  const buffers: CoatBuffers = {
    position: Array.from(vertices.array),
    normal: Array.from(base.attributes.normal.array),
    color: Array.from(colors),
    uv: Array.from(base.attributes.uv.array),
    indices: Array.from(base.index.array),
  }
  scatterCurls(base, covered, buffers, size, length, random, strandDetail)
  base.setAttribute('position', new THREE.Float32BufferAttribute(buffers.position, 3))
  base.setAttribute('normal', new THREE.Float32BufferAttribute(buffers.normal, 3))
  base.setAttribute('color', new THREE.Float32BufferAttribute(buffers.color, 3))
  base.setAttribute('uv', new THREE.Float32BufferAttribute(buffers.uv, 2))
  base.setIndex(buffers.indices)
  return base
}
