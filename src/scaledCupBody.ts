import * as THREE from 'three'

type ProfilePoint = [height: number, radius: number]
type GlazeStop = [level: number, color: string]

const tau = Math.PI * 2
const outerLipY = 1.269
const innerLipY = 1.270
const outside: ProfilePoint[] = [
  [0.010, 0.434], [0.032, 0.449], [0.075, 0.453], [0.103, 0.444],
  [0.150, 0.391], [0.202, 0.355], [0.235, 0.352], [0.270, 0.394],
  [0.300, 0.440], [0.360, 0.526], [0.440, 0.594], [0.530, 0.647],
  [0.680, 0.708], [0.830, 0.744], [0.980, 0.760], [1.100, 0.774],
  [1.220, 0.780], [outerLipY, 0.783],
]
const inside: ProfilePoint[] = [
  [0.347, 0], [0.348, 0.102], [0.351, 0.196], [0.358, 0.288], [0.379, 0.376],
  [0.411, 0.444], [0.465, 0.502], [0.550, 0.568], [0.690, 0.629],
  [0.823, 0.663], [0.960, 0.687], [1.096, 0.704], [1.200, 0.712], [innerLipY, 0.719],
]

function profileRadius(profile: ProfilePoint[], y: number) {
  const index = profile.findIndex(([height]) => height >= y)
  if (index === -1) return profile[profile.length - 1][1]
  if (index === 0) return profile[0][1]

  const [y0, r0] = profile[index - 1]
  const [y1, r1] = profile[index]
  const [yl, rl] = profile[Math.max(0, index - 2)]
  const [yr, rr] = profile[Math.min(index + 1, profile.length - 1)]
  const dy = y1 - y0
  const t = (y - y0) / dy
  const t2 = t * t
  const t3 = t2 * t
  return (2 * t3 - 3 * t2 + 1) * r0 + (t3 - 2 * t2 + t) * dy * (r1 - rl) / (y1 - yl)
    + (-2 * t3 + 3 * t2) * r1 + (t3 - t2) * dy * (rr - r0) / (yr - y0)
}

function thrownPoint(theta: number, y: number, radius: number, offset = 0) {
  const ripple = radius * (
    0.0092 * Math.sin(2 * theta + 1.3 * y + 0.6)
    + 0.0059 * Math.cos(3 * theta - 2.30 * y)
    + 0.0023 * Math.sin(5 * theta + 3.38 * y)
  )
  const footprint = Math.min(1, radius * 3.5)
  const flex = THREE.MathUtils.smoothstep(y, 0.80, outerLipY)
  const x = 0.008 * Math.sin(2.9 * y + 0.18) * footprint
  const z = 0.006 * Math.sin(3.2 * y + 0.61) * footprint
  const lipWave = flex * (0.0045 * Math.sin(2 * theta - 0.4) + 0.0038 * Math.cos(3 * theta + 0.75))
  const radial = radius + ripple + 0.0009 * Math.sin(89 * y + 0.9 * Math.cos(theta)) * footprint + offset
  return new THREE.Vector3(x + radial * Math.cos(theta), y + lipWave, z + radial * Math.sin(theta))
}

export function scaledCupSurface(theta: number, y: number, offset = 0): THREE.Vector3 {
  return thrownPoint(theta, y, profileRadius(outside, y), offset)
}

type PointForRow = (row: number, angle: number) => THREE.Vector3
type UvForRow = (row: number, fraction: number, point: THREE.Vector3) => [number, number]

function surfaceGeometry(rows: number, segments: number, pointFor: PointForRow, uvFor: UvForRow, insideFace = false) {
  const stride = segments + 1
  const positions: number[] = []
  const coords: number[] = []
  const indices: number[] = []
  for (let row = 0; row < rows; row++) {
    for (let ring = 0; ring <= segments; ring++) {
      const fraction = ring / segments
      const point = pointFor(row, fraction * tau)
      positions.push(point.x, point.y, point.z)
      coords.push(...uvFor(row, fraction, point))
      if (row === rows - 1 || ring === segments) continue
      const a = row * stride + ring
      const b = a + 1
      const c = a + stride
      const d = c + 1
      indices.push(...(insideFace ? [a, b, c, b, d, c] : [a, c, b, b, c, d]))
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(coords, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()

  const normals = geometry.getAttribute('normal')
  const firstNormal = new THREE.Vector3()
  const lastNormal = new THREE.Vector3()
  for (let row = 0; row < rows; row++) {
    const first = row * stride
    const last = first + segments
    firstNormal.fromBufferAttribute(normals, first).add(lastNormal.fromBufferAttribute(normals, last)).normalize()
    normals.setXYZ(first, firstNormal.x, firstNormal.y, firstNormal.z)
    normals.setXYZ(last, firstNormal.x, firstNormal.y, firstNormal.z)
  }
  return geometry
}

function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

function colorMap(canvas: HTMLCanvasElement) {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function wash(ctx: CanvasRenderingContext2D, random: () => number, strength: number) {
  const { width, height } = ctx.canvas
  for (let index = 0; index < 86; index++) {
    const x = random() * width
    const y = random() * height
    const radius = 14 + random() * 80
    const glaze = ctx.createRadialGradient(x, y, 0, x, y, radius)
    const color = index % 3 ? '112,80,50' : '255,240,205'
    glaze.addColorStop(0, `rgba(${color},${strength * (0.20 + random() * 0.80)})`)
    glaze.addColorStop(1, `rgba(${color},0)`)
    ctx.fillStyle = glaze
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }
}

function flecks(ctx: CanvasRenderingContext2D, random: () => number, amount: number, strength: number) {
  const { width, height } = ctx.canvas
  for (let index = 0; index < amount; index++) {
    const x = random() * width
    const y = random() * height
    const radius = 0.28 + (random() ** 2.85) * 1.30
    ctx.fillStyle = index % 4 ? `rgba(89,59,39,${strength * (0.12 + random() * 0.88)})`
      : `rgba(245,230,208,${strength * (0.25 + random() * 0.47)})`
    ctx.beginPath()
    ctx.ellipse(x, y, radius * (0.66 + random() * 0.43), radius * 0.66, random() * tau, 0, tau)
    ctx.fill()
  }
}

function glazeTexture(stops: GlazeStop[], seed: number, strength: number, smoothWell = false) {
  const canvas = makeCanvas(896, 448)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const random = seededRandom(seed)
  const { width, height } = canvas
  const gradient = ctx.createLinearGradient(0, height, 0, 0)
  for (const [at, color] of stops) gradient.addColorStop(at, color)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)
  wash(ctx, random, 0.063)
  for (let row = 0; row < 28; row++) {
    const startY = random() * height
    ctx.strokeStyle = row % 3 ? `rgba(124,94,65,${0.008 + random() * 0.040})`
      : `rgba(255,245,214,${0.017 + random() * 0.055})`
    ctx.lineWidth = 0.48 + random() * 1.37
    ctx.beginPath()
    ctx.moveTo(-1, startY)
    ctx.bezierCurveTo(width * 0.27, startY + 2, width * 0.77, startY - 2.2, width + 1, startY)
    ctx.stroke()
  }
  flecks(ctx, random, 6800, strength)
  if (smoothWell) {
    const floor = ctx.createLinearGradient(0, height * 0.94, 0, height)
    floor.addColorStop(0, 'rgba(171,134,93,0)')
    floor.addColorStop(0.75, 'rgba(171,134,93,0.96)')
    floor.addColorStop(1, stops[0][1])
    ctx.fillStyle = floor
    ctx.fillRect(0, height * 0.94, width, height * 0.06)
  }
  return colorMap(canvas)
}

function undersideTexture() {
  const canvas = makeCanvas(512, 512)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const center = canvas.width / 2
  const random = seededRandom(51942)
  const clay = ctx.createRadialGradient(center, center, 45, center, center, center * 1.04)
  clay.addColorStop(0, '#bfa17a')
  clay.addColorStop(0.66, '#b3946e')
  clay.addColorStop(1, '#cbab84')
  ctx.fillStyle = clay
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  wash(ctx, random, 0.08)

  const colors = ['#817268', '#756a60', '#8b7868', '#8f8071', '#776b5f', '#846f62']
  for (let petal = 0; petal < 12; petal++) {
    const angle = petal / 12 * tau + (random() - 0.5) * 0.25
    const radius = center * (0.58 + random() * 0.14)
    const x = center + Math.cos(angle) * radius
    const y = center + Math.sin(angle) * radius
    const length = 50 + random() * 17
    const halfWidth = 35 + random() * 15
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle + (random() - 0.5) * 0.67)
    const glaze = ctx.createLinearGradient(-length, 0, length, 0)
    glaze.addColorStop(0, colors[(petal + 2) % colors.length])
    glaze.addColorStop(1, colors[petal % colors.length])
    ctx.fillStyle = glaze
    ctx.globalAlpha = 0.88
    ctx.beginPath()
    const pull = 0.65 + random() * 0.35
    ctx.moveTo(-length, halfWidth * 0.22)
    ctx.bezierCurveTo(-length * 1.08, -halfWidth * 0.59, length * 0.23, -halfWidth * 1.15, length * 0.72, -halfWidth * pull)
    ctx.bezierCurveTo(length * 1.24, -halfWidth * 0.38, length * 1.02, halfWidth * 0.65, length * 0.53, halfWidth * 0.84)
    ctx.bezierCurveTo(-length * 0.19, halfWidth * 0.94, -length * 0.87, halfWidth * 0.81, -length, halfWidth * 0.22)
    ctx.fill()
    ctx.strokeStyle = 'rgba(73,55,47,0.24)'
    ctx.lineWidth = 1.6
    ctx.stroke()
    ctx.restore()
  }
  flecks(ctx, random, 6300, 0.26)
  return colorMap(canvas)
}

function glaze(rgb: number, roughness: number, clearcoat: number, texture: THREE.Texture | null = null) {
  return new THREE.MeshPhysicalMaterial({
    color: texture ? 0xffffff : rgb,
    map: texture,
    roughness,
    clearcoat,
    clearcoatRoughness: 0.255,
  })
}

function makeGlazes() {
  const maps = typeof document === 'undefined' ? null : {
    outer: glazeTexture([
      [0, '#c49c71'], [0.28, '#ceaf88'], [0.65, '#c4a780'], [1, '#c6ab85'],
    ], 90829, 0.25),
    inner: glazeTexture([
      [0, '#ab865d'], [0.25, '#af8a63'], [0.57, '#b09973'], [0.86, '#bca077'], [1, '#c6ab85'],
    ], 40329, 0.34, true),
    handle: glazeTexture([
      [0, '#c9aa81'], [0.52, '#cfb08b'], [1, '#c9ac87'],
    ], 394021, 0.19),
    clay: glazeTexture([
      [0, '#bf9e75'], [0.42, '#c8a67c'], [1, '#c5a074'],
    ], 276031, 0.35),
    bottom: undersideTexture(),
  }
  return {
    outer: glaze(0xc7a57e, 0.38, 0.45, maps?.outer),
    inner: glaze(0xb4946b, 0.30, 0.62, maps?.inner),
    handle: glaze(0xcaae87, 0.35, 0.52, maps?.handle),
    clay: glaze(0xbda17c, 0.83, 0, maps?.clay),
    bottom: glaze(0xbe9d78, 0.76, 0, maps?.bottom),
  }
}

function handleGeometry() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.727, 1.140, -0.021),
    new THREE.Vector3(0.851, 1.169, -0.015),
    new THREE.Vector3(0.989, 1.169, 0.004),
    new THREE.Vector3(1.115, 1.093, 0.018),
    new THREE.Vector3(1.171, 0.956, 0.025),
    new THREE.Vector3(1.159, 0.788, 0.032),
    new THREE.Vector3(1.096, 0.620, 0.028),
    new THREE.Vector3(0.986, 0.492, 0.014),
    new THREE.Vector3(0.854, 0.420, 0.003),
    new THREE.Vector3(0.724, 0.414, -0.008),
    new THREE.Vector3(0.577, 0.466, -0.018),
  ])
  const rows = 66
  const centers = curve.getSpacedPoints(rows - 1)
  return surfaceGeometry(rows, 30, (row, angle) => {
    const t = row / (rows - 1)
    const tangent = curve.getTangentAt(t)
    const center = centers[row]
    const across = new THREE.Vector3(-tangent.y, tangent.x, 0).normalize()
    const depth = tangent.clone().cross(across).normalize()
    const shoulder = THREE.MathUtils.smoothstep(t, 0, 0.19) * (1 - THREE.MathUtils.smoothstep(t, 0.81, 1))
    const wall = 0.079 + 0.019 * shoulder + 0.006 * Math.sin(t * tau + 0.7)
    const ear = 0.102 + 0.016 * shoulder + 0.009 * Math.cos(t * tau * 0.83)
    const angleCos = Math.cos(angle)
    const curvePull = 1 + 0.045 * Math.sin(angle * 3 + t * 5)
    return center.clone()
      .addScaledVector(across, wall * angleCos * curvePull)
      .addScaledVector(depth, ear * Math.sin(angle) * curvePull)
  }, (row, u) => [u, row / (rows - 1)], true)
}

const linkCount = 14
const linkSegments = 36
const tubeSegments = 12

function createFootChain() {
  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []
  const colors: number[] = []
  const random = seededRandom(14929)
  const steelBlue = new THREE.Color(0x204971)
  const softBlue = new THREE.Color(0x3e6289)
  const tint = new THREE.Color()

  for (let link = 0; link < linkCount; link++) {
    const angle = link / linkCount * tau + 0.11 + (random() - 0.5) * 0.023
    const radial = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle))
    const tangent = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle))
    const roll = link % 2 === 0 ? (random() - 0.42) * 0.35 : 1.59 + (random() - 0.47) * 0.33
    const minor = radial.clone().multiplyScalar(Math.cos(roll)).setY(Math.sin(roll))
    const normal = tangent.clone().cross(minor)
    const center = radial.clone().multiplyScalar(0.487 + random() * 0.009)
    center.y = 0.194 + (random() - 0.5) * 0.018
    const majorRadius = 0.128 + random() * 0.012
    const minorRadius = link % 2 === 0 ? 0.056 + random() * 0.010 : 0.068 + random() * 0.011
    const tubeRadius = 0.0227 + random() * 0.0038
    const materialVariation = random() * 0.33
    const firstVertex = positions.length / 3

    for (let segment = 0; segment <= linkSegments; segment++) {
      const t = segment / linkSegments * tau
      const c = Math.cos(t)
      const s = Math.sin(t)
      const uneven = 1 + 0.035 * Math.sin(t * 3 + angle * 4) + 0.027 * Math.cos(t * 2 - angle * 7)
      const spine = center.clone().addScaledVector(tangent, c * majorRadius * uneven)
        .addScaledVector(minor, s * minorRadius * uneven)
      const outward = tangent.clone().multiplyScalar(c * minorRadius).addScaledVector(minor, s * majorRadius).normalize()
      for (let ring = 0; ring <= tubeSegments; ring++) {
        const braid = ring / tubeSegments * tau
        const direction = outward.clone().multiplyScalar(Math.cos(braid)).addScaledVector(normal, Math.sin(braid))
        const radius = tubeRadius * (1 + 0.06 * Math.sin(t * 4 + angle) + 0.025 * Math.cos(t * 7))
        const point = spine.clone().addScaledVector(direction, radius)
        positions.push(point.x, point.y, point.z)
        normals.push(direction.x, direction.y, direction.z)
        tint.copy(steelBlue).lerp(softBlue, materialVariation + 0.065 * (1 + Math.sin(t * 5 + braid * 3 + angle)))
        colors.push(tint.r, tint.g, tint.b)
        if (segment === linkSegments || ring === tubeSegments) continue
        const a = firstVertex + segment * (tubeSegments + 1) + ring
        const b = a + 1
        const c = a + tubeSegments + 1
        const d = c + 1
        indices.push(a, c, b, b, c, d)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  return new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.95, specularIntensity: 0.24,
  }))
}

function addToCup(cup: THREE.Group, mesh: THREE.Mesh, name: string) {
  mesh.name = name
  mesh.castShadow = true
  mesh.receiveShadow = true
  cup.add(mesh)
}

export function createScaledCupBody(): THREE.Group {
  const cup = new THREE.Group()
  cup.name = 'Thrown earthenware cup with denim foot chain'
  const materials = makeGlazes()
  const wallRows = 88
  const segments = 112
  const glazedBase = 0.101
  const wall = surfaceGeometry(wallRows, segments, (row, theta) => {
    const y = THREE.MathUtils.lerp(glazedBase, outerLipY, row / (wallRows - 1))
    return scaledCupSurface(theta, y)
  }, (row, u) => [u, row / (wallRows - 1)])
  addToCup(cup, new THREE.Mesh(wall, materials.outer), 'Warm clear-glazed thrown wall')

  const innerProfile = new THREE.CatmullRomCurve3(inside.map(([y, radius]) => new THREE.Vector3(radius, y, 0)))
    .getSpacedPoints(80)
  const well = surfaceGeometry(innerProfile.length, segments, (row, theta) => {
    const node = innerProfile[row]
    return thrownPoint(theta, node.y, Math.max(0, node.x))
  }, (row, u) => [u, THREE.MathUtils.clamp((innerProfile[row].y - 0.347) / (innerLipY - 0.347), 0, 1)], true)
  const wellNormals = well.getAttribute('normal')
  for (let index = 0; index <= segments; index++) wellNormals.setXYZ(index, 0, 1, 0)
  addToCup(cup, new THREE.Mesh(well, materials.inner), 'Speckled warm tan glazed well')

  const lip = surfaceGeometry(17, segments, (row, theta) => {
    const t = row / 16
    const crossAngle = t * Math.PI
    const radius = 0.751 + Math.cos(crossAngle) * 0.032
    const y = THREE.MathUtils.lerp(outerLipY, innerLipY, t) + Math.sin(crossAngle) * 0.026
    return thrownPoint(theta, y, radius)
  }, (row, u) => [u, 1 - 0.005 * row / 16])
  addToCup(cup, new THREE.Mesh(lip, materials.outer), 'Rounded cream lip')
  addToCup(cup, new THREE.Mesh(handleGeometry(), materials.handle), 'Hand-pulled cream D handle')

  const footProfile = new THREE.CatmullRomCurve3([
    new THREE.Vector3(profileRadius(outside, glazedBase), glazedBase, 0),
    new THREE.Vector3(0.452, 0.078, 0), new THREE.Vector3(0.451, 0.043, 0),
    new THREE.Vector3(0.444, 0.015, 0), new THREE.Vector3(0.426, 0, 0),
    new THREE.Vector3(0.402, 0.001, 0), new THREE.Vector3(0.390, 0.011, 0),
    new THREE.Vector3(0.385, 0.025, 0),
  ]).getSpacedPoints(28)
  const foot = surfaceGeometry(footProfile.length, segments, (row, theta) => {
    const node = footProfile[row]
    return thrownPoint(theta, Math.max(0, node.y), node.x)
  }, (row, u) => [u, 1 - row / (footProfile.length - 1)], true)
  addToCup(cup, new THREE.Mesh(foot, materials.clay), 'Rough stoneware foot slab')

  const under = surfaceGeometry(17, segments, (row, theta) => {
    const t = row / 16
    return thrownPoint(theta, 0.025 + Math.sin(t * Math.PI) * 0.0025, 0.385 * t)
  }, (_, __, point) => [0.5 + point.x / 0.777, 0.5 + point.z / 0.777])
  const underNormals = under.getAttribute('normal')
  for (let index = 0; index <= segments; index++) underNormals.setXYZ(index, 0, -1, 0)
  addToCup(cup, new THREE.Mesh(under, materials.bottom), 'Gray-brown petal impressions under the foot')
  addToCup(cup, createFootChain(), 'Fourteen interlinked denim-blue ceramic links')
  return cup
}
