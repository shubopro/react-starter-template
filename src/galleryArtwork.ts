import * as THREE from 'three'
import { createCupBody } from './blueFlowerCup/cupBody.js'
import { createCupDecoration } from './blueFlowerCup/cupDecoration.js'
import { createScaledCupBody } from './scaledCupBody'
import { createScaledCupTiles } from './scaledCupTiles'

type Meridian = [radius: number, height: number][]
type ShapePoint = (angle: number, radius: number, height: number) => THREE.Vector3

const tau = Math.PI * 2

function seededRandom(seed: number) {
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

interface GlazeOptions {
  colors: string[]
  flecks: string[]
  seed: number
  roughness: number
  paint?: (ctx: CanvasRenderingContext2D, width: number, height: number) => void
}

function glaze({ colors, flecks, seed, roughness, paint }: GlazeOptions) {
  const material = new THREE.MeshStandardMaterial({ color: colors[0], roughness })
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  if (!ctx) return material

  const { width, height } = canvas
  const background = ctx.createLinearGradient(0, height, 0, 0)
  colors.forEach((color, index) => background.addColorStop(index / (colors.length - 1), color))
  ctx.fillStyle = background
  ctx.fillRect(0, 0, width, height)

  // Diffuse pools in the glaze soften the edges of each applied pigment.
  const random = seededRandom(seed)
  for (let index = 0; index < 42; index++) {
    const x = random() * width
    const y = random() * height
    const radius = 16 + random() * 78
    const tone = index % 3 === 0 ? '37, 31, 22' : '255, 244, 212'
    for (const offset of [-width, 0, width]) {
      const pool = ctx.createRadialGradient(x + offset, y, 0, x + offset, y, radius)
      pool.addColorStop(0, `rgba(${tone}, 0.09)`)
      pool.addColorStop(1, `rgba(${tone}, 0)`)
      ctx.fillStyle = pool
      ctx.fillRect(x + offset - radius, y - radius, radius * 2, radius * 2)
    }
  }
  paint?.(ctx, width, height)

  for (let index = 0; index < 2500; index++) {
    ctx.fillStyle = flecks[index % flecks.length]
    ctx.globalAlpha = 0.12 + random() * 0.52
    ctx.beginPath()
    ctx.ellipse(
      random() * width, random() * height, 0.35 + random() ** 3 * 2.4,
      0.36 + random() ** 2 * 1.48, random() * Math.PI, 0, tau,
    )
    ctx.fill()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = THREE.RepeatWrapping
  map.anisotropy = 4
  material.color.set(0xffffff)
  material.map = map
  material.bumpMap = map
  material.bumpScale = 0.006
  return material
}

function artworkMesh(geometry: THREE.BufferGeometry, material: THREE.Material) {
  const item = new THREE.Mesh(geometry, material)
  item.castShadow = true
  item.receiveShadow = true
  return item
}

function averageSeam(geometry: THREE.BufferGeometry, first: number, last: number) {
  const normals = geometry.getAttribute('normal')
  const combined = new THREE.Vector3().fromBufferAttribute(normals, first)
    .add(new THREE.Vector3().fromBufferAttribute(normals, last)).normalize()
  normals.setXYZ(first, combined.x, combined.y, combined.z)
  normals.setXYZ(last, combined.x, combined.y, combined.z)
}

function handFormed(
  profile: Meridian,
  material: THREE.Material,
  shape: ShapePoint,
  useHeightUV = true,
) {
  const curve = new THREE.CatmullRomCurve3(profile.map(([radius, y]) => new THREE.Vector3(radius, y, 0)))
  const meridian = curve.getPoints(profile.length * 3)
  const segments = 80
  const geometry = new THREE.LatheGeometry(meridian.map(({ x, y }) => new THREE.Vector2(x, y)), segments)
  const positions = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  const height = Math.max(...profile.map(([, height]) => height))
  const pointOnVessel = (angle: number, position: number) => {
    const { x, y } = curve.getPoint(THREE.MathUtils.clamp(position, 0, 1))
    return shape(angle, Math.max(0, x), Math.max(0, y))
  }
  for (let index = 0; index < positions.count; index++) {
    const angle = uv.getX(index) * tau
    const position = uv.getY(index)
    const {x, y, z} = pointOnVessel(angle, position)
    positions.setXYZ(index, x, y, z)
    if (useHeightUV) uv.setY(index, THREE.MathUtils.clamp(meridian[index % meridian.length].y / height, 0, 1))
  }
  geometry.computeVertexNormals()
  for (let row = 0; row < meridian.length; row++) {
    averageSeam(geometry, row, segments * meridian.length + row)
  }
  return { object: artworkMesh(geometry, material), pointOnVessel }
}

function wave(
  ctx: CanvasRenderingContext2D, width: number, baseline: number,
  scale: number, color: string, thickness: number, phase: number,
) {
  ctx.strokeStyle = color
  ctx.lineWidth = thickness
  ctx.beginPath()
  for (let x = 0; x <= width; x += 3) {
    const angle = x / width * tau
    const y = baseline + scale * (Math.sin(angle * 2 + phase) + 0.38 * Math.sin(angle * 5 - phase))
    if (x === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
}

function tideVessel() {
  return handFormed([
    [0, 0], [0.23, 0], [0.26, 0.019], [0.267, 0.053], [0.32, 0.086], [0.405, 0.18],
    [0.454, 0.35], [0.419, 0.47], [0.341, 0.575], [0.23, 0.64], [0.16, 0.692],
    [0.139, 0.8], [0.157, 0.89], [0.191, 0.927], [0.17, 0.945], [0.137, 0.92],
    [0.113, 0.83], [0.111, 0.713], [0.164, 0.64], [0.26, 0.57], [0.332, 0.48],
    [0.37, 0.36], [0.366, 0.23], [0.281, 0.14], [0.163, 0.094], [0, 0.09],
  ], glaze({
    colors: ['#89573e', '#345958', '#467c78', '#65958a', '#91ab8d', '#decaa0'],
    flecks: ['#e0cdb0', '#446d67', '#354b47'],
    seed: 19,
    roughness: 0.35,
    paint(ctx, width, height) {
      for (let band = 0; band < 13; band++) {
        const y = height * 0.40 + band * height * 0.028
        wave(ctx, width, y, 20 - band, band % 4 === 0 ? '#a7c7b39e' : '#b9d1b553',
          band % 4 === 0 ? 4 : 1.7, band * 0.11 + 0.85)
      }
      wave(ctx, width, height * 0.112, 5, '#dcc6a19c', 16, 0.25)
    },
  }), (angle, radius, y) => {
    const swell = Math.sin(Math.PI * Math.min(1, y / 0.7))
    const uneven = 1 + swell * (Math.cos(angle * 3 + y * 4) * 0.038 + Math.sin(angle - y * 3) * 0.07)
    const offCenter = 0.12 * y * y - 0.06 * swell
    const rim = Math.max(0, (y - 0.72) / 0.22)
    return new THREE.Vector3(
      radius * Math.sin(angle) * uneven + offCenter,
      y + Math.cos(angle + 0.2) * rim * 0.028 * Math.min(1, radius / 0.1),
      radius * Math.cos(angle) * uneven * 0.86 + 0.07 * y * y,
    )
  }).object
}

function foldedForm() {
  return handFormed([
    [0, 0], [0.175, 0], [0.222, 0.047], [0.25, 0.14], [0.273, 0.24], [0.337, 0.37],
    [0.362, 0.54], [0.325, 0.69], [0.343, 0.88], [0.352, 1.027], [0.326, 1.055],
    [0.295, 1.028], [0.306, 0.87], [0.265, 0.70], [0.297, 0.55],
    [0.263, 0.41], [0.201, 0.23], [0.155, 0.126], [0, 0.09],
  ], glaze({
    colors: ['#713728', '#a7492c', '#c57043', '#d78f54', '#bc5e37', '#e6a67a'],
    flecks: ['#f4bf8c', '#82432c', '#753626'],
    seed: 71,
    roughness: 0.56,
    paint(ctx, width, height) {
      // Five slip trails follow the fold and twist of the clay body.
      for (let strip = -1; strip <= 5; strip++) {
        const start = (strip + 0.24) * width / 5
        for (let line = 0; line < 4; line++) {
          ctx.lineWidth = line === 0 ? 13 : 2.5
          ctx.strokeStyle = line === 0 ? '#853d2d63' : '#ecb67c78'
          ctx.beginPath()
          for (let y = 0; y <= height; y += 7) {
            const progress = 1 - y / height
            const x = start - progress * width * 0.27 + Math.sin(progress * 7 + strip) * 11 + line * 7
            if (!y) ctx.moveTo(x, y)
            else ctx.lineTo(x, y)
          }
          ctx.stroke()
        }
      }
    },
  }), (angle, radius, y) => {
    const twist = angle + y * 1.65
    const peak = Math.cos(twist * 5)
    const folded = Math.sign(peak) * (1 - (1 - Math.abs(peak)) ** 0.55)
    const body = 1 + Math.min(1, y * 1.75) * (0.31 * folded + Math.sin(twist + 1.1) * 0.11)
    const rim = Math.max(0, (y - 0.61) / 0.44) ** 1.5
    return new THREE.Vector3(
      radius * Math.sin(angle) * body + y * 0.13,
      y + rim * (Math.sin(twist * 3) * 0.105 + peak * 0.049),
      radius * Math.cos(angle) * body - 0.09 * y * y,
    )
  }).object
}

function goldSeam(
  point: (angle: number, profile: number) => THREE.Vector3,
  start: number, end: number, angleAt: (progress: number) => number, radius: number,
) {
  const points: THREE.Vector3[] = []
  for (let index = 0; index <= 24; index++) {
    const progress = index / 24
    const profile = THREE.MathUtils.lerp(start, end, progress)
    const angle = angleAt(progress)
    const horizontal = point(angle + 0.003, profile).sub(point(angle - 0.003, profile))
    const normal = horizontal.cross(point(angle, profile + 0.003).sub(point(angle, profile - 0.003))).normalize()
    points.push(point(angle, profile).addScaledVector(normal, 0.003))
  }
  return artworkMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 32, radius, 6, false),
    new THREE.MeshStandardMaterial({ color: 0xb68b43, metalness: 0.52, roughness: 0.39 }))
}

function ashBowl() {
  const { object, pointOnVessel } = handFormed([
    [0, 0], [0.191, 0], [0.221, 0.019], [0.235, 0.053], [0.291, 0.073], [0.382, 0.11],
    [0.478, 0.177], [0.526, 0.24], [0.572, 0.312], [0.581, 0.346], [0.562, 0.364],
    [0.538, 0.353], [0.519, 0.315], [0.477, 0.257], [0.414, 0.20], [0.337, 0.158],
    [0.249, 0.130], [0.16, 0.117], [0, 0.121],
  ], glaze({
    colors: ['#78553c', '#a28a6b', '#c8b499', '#d8ccb2', '#bcc0a4', '#807c63'],
    flecks: ['#5a4637', '#789087', '#f8e7c5', '#9e7858'],
    seed: 38,
    roughness: 0.45,
    paint(ctx, width, height) {
      wave(ctx, width, height * 0.14, 8, '#8f806585', 24, 0.55)
      wave(ctx, width, height * 0.26, 5, '#b5b49b69', 15, 0.2)
      wave(ctx, width, height * 0.84, 15, '#76513e58', 21, 0.36)
    },
  }), (angle, radius, y) => {
    const edge = Math.min(1, radius / 0.53) ** 3
    const irregular = 1 + edge * (0.063 * Math.cos(angle * 2 + 0.4) + 0.024 * Math.sin(angle * 5))
    return new THREE.Vector3(
      Math.sin(angle) * radius * irregular,
      Math.max(0, y + edge * (0.034 * Math.sin(angle * 3 + 0.21) + 0.02 * Math.cos(angle * 2))),
      Math.cos(angle) * radius * irregular * 0.88,
    )
  })
  const bowl = new THREE.Group()
  bowl.add(
    object,
    goldSeam(pointOnVessel, 0.24, 0.85, (t) => 0.56 + t * 0.58 + Math.sin(t * 18) * 0.042, 0.007),
    goldSeam(pointOnVessel, 0.63, 0.76, (t) => 0.93 + t * 0.39 + Math.sin(t * 7) * 0.025, 0.0048),
  )
  return bowl
}

function blueStudy() {
  const material = glaze({
    colors: ['#17354f', '#244a72', '#31527e', '#4f78a4', '#466497', '#2c4d77'],
    flecks: ['#7e9db1', '#c9d5d7', '#2c4664'],
    seed: 11,
    roughness: 0.29,
    paint(ctx, width, height) {
      for (let band = 0; band < 10; band++) {
        const y = height * (0.12 + band * 0.076)
        wave(ctx, width, y, 20, band % 3 === 0 ? '#c8d7d962' : '#909cc330', band % 3 === 0 ? 6 : 1.5, band)
      }
    },
  })

  const crossSections = 32
  const segments = 80
  const geometry = new THREE.TorusGeometry(0.335, 0.138, crossSections, segments)
  const positions = geometry.getAttribute('position')
  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index)
    const y = positions.getY(index)
    const z = positions.getZ(index)
    const radialAngle = Math.atan2(y, x)
    const form = 1 + Math.cos(radialAngle * 2 + 0.6) * 0.09 + Math.sin(radialAngle * 3 + 1.3) * 0.046
    positions.setXYZ(
      index,
      x * form + y * y * 0.24,
      Math.max(0, 0.414 + y * form * 0.9 + x * 0.07),
      (z * (1.1 - 0.48 * y) + Math.sin(radialAngle) * 0.046) + x * 0.11,
    )
  }
  geometry.computeVertexNormals()
  const stride = segments + 1
  for (let row = 0; row <= crossSections; row++) averageSeam(geometry, row * stride, row * stride + segments)
  for (let column = 0; column <= segments; column++) averageSeam(geometry, column, crossSections * stride + column)

  const vessel = new THREE.Group()
  const aperture = artworkMesh(geometry, material)
  const spout = artworkMesh(new THREE.LatheGeometry([
    [0, 0], [0.139, 0], [0.115, 0.04], [0.084, 0.114], [0.106, 0.203], [0.096, 0.228],
    [0.071, 0.223], [0.058, 0.166], [0.058, 0.079], [0, 0.06],
  ].map(([x, y]) => new THREE.Vector2(x, y)), 48), material)
  spout.position.set(0.095, 0.726, 0.058)
  spout.rotation.z = -0.17
  const foot = artworkMesh(new THREE.LatheGeometry([
    [0, 0], [0.236, 0], [0.252, 0.034], [0.193, 0.074], [0, 0.074],
  ].map(([x, y]) => new THREE.Vector2(x, y)), 48), material)
  foot.scale.z = 0.77
  foot.position.x = 0.033
  vessel.add(aperture, spout, foot)
  vessel.rotation.y = -0.09
  return vessel
}

function smallCeramic(
  profile: Meridian, colors: string[], seed: number, folds = 0.045,
) {
  const material = glaze({
    colors, flecks: ['#ede0c2', '#735441'], seed, roughness: 0.43,
    paint(ctx, width, height) {
      wave(ctx, width, height * 0.18, 12, '#f5e4c97f', 5, 0.55)
      wave(ctx, width, height * 0.76, 9, '#634a3a33', 9, seed)
    },
  })
  return handFormed(profile, material, (angle, radius, y) => {
    const uneven = 1 + folds * Math.cos(angle * 5 + y * 4)
    return new THREE.Vector3(
      Math.sin(angle) * radius * uneven + 0.075 * y * y,
      Math.max(0, y + radius * 0.038 * Math.sin(angle * 3 + seed)),
      Math.cos(angle) * radius * uneven * 0.92,
    )
  }).object
}

function reedBottle() {
  return smallCeramic([
    [0, 0], [0.11, 0], [0.14, 0.034], [0.168, 0.13], [0.16, 0.27], [0.12, 0.36],
    [0.071, 0.45], [0.06, 0.55], [0.073, 0.607], [0.046, 0.61], [0.041, 0.52],
    [0.045, 0.45], [0.092, 0.35], [0.139, 0.26], [0.14, 0.13], [0.11, 0.07], [0, 0.06],
  ], ['#76614a', '#7b8a61', '#a7ad7b', '#dad3a9'], 53)
}

function copperCup() {
  const body = smallCeramic([
    [0, 0], [0.13, 0], [0.17, 0.04], [0.194, 0.14], [0.208, 0.24], [0.22, 0.356],
    [0.224, 0.382], [0.198, 0.389], [0.193, 0.36], [0.18, 0.25], [0.166, 0.15], [0.12, 0.08], [0, 0.066],
  ], ['#574035', '#6c3e37', '#a4503a', '#c87854', '#d79065'], 23)
  const handleLine = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.19, 0.29, 0),
    new THREE.Vector3(0.30, 0.33, 0),
    new THREE.Vector3(0.36, 0.22, 0),
    new THREE.Vector3(0.296, 0.12, 0),
    new THREE.Vector3(0.18, 0.125, 0),
  ])
  const handle = artworkMesh(new THREE.TubeGeometry(handleLine, 22, 0.030, 9, false),
    new THREE.MeshStandardMaterial({ color: 0xad654c, roughness: 0.42 }))
  const cup = new THREE.Group()
  cup.add(body, handle)
  return cup
}

function seedPod() {
  return smallCeramic([
    [0, 0], [0.102, 0], [0.151, 0.045], [0.195, 0.13], [0.177, 0.24], [0.119, 0.36],
    [0.095, 0.424], [0.085, 0.443], [0.061, 0.438], [0.066, 0.39], [0.09, 0.30],
    [0.143, 0.22], [0.157, 0.14], [0.106, 0.07], [0, 0.055],
  ], ['#5c493b', '#79523e', '#a5754d', '#c8a36b', '#ddb980'], 63, 0.20)
}

function blueFlowerCup() {
  const cup = new THREE.Group()
  cup.name = 'Shubo · Blue Flower Cup'
  cup.add(createCupBody(), createCupDecoration())
  return cup
}

function scaledChainCup() {
  const cup = new THREE.Group()
  cup.name = 'Shubo · Layered Chain-Foot Cup'
  cup.add(createScaledCupBody(), createScaledCupTiles())
  return cup
}

function petalDish() {
  return smallCeramic([
    [0, 0], [0.098, 0], [0.127, 0.02], [0.17, 0.043], [0.216, 0.073], [0.239, 0.104],
    [0.229, 0.127], [0.206, 0.122], [0.193, 0.101], [0.161, 0.079], [0.108, 0.063], [0, 0.061],
  ], ['#8e5d53', '#b87970', '#d7a29a', '#e3bdb0', '#d39c91'], 46, 0.10)
}

function amberStone() {
  const geometry = new THREE.DodecahedronGeometry(0.34)
  const positions = geometry.getAttribute('position')
  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index)
    const y = positions.getY(index)
    const z = positions.getZ(index)
    positions.setXYZ(index, x * 0.91 + 0.26 * y, Math.max(0, 0.19 + 0.80 * y - 0.16 * z), z * 0.7)
  }
  geometry.computeVertexNormals()
  const specimen = artworkMesh(geometry, new THREE.MeshStandardMaterial({
    color: 0xc9822d, emissive: 0x452019, emissiveIntensity: 0.13, roughness: 0.29, flatShading: true,
  }))
  specimen.rotation.y = 0.32
  return specimen
}

function spiralShell() {
  const segments = 72
  const sides = 18
  const trajectory = new THREE.CatmullRomCurve3(Array.from({ length: 45 }, (_, index) => {
    const t = index / 44
    const angle = 0.8 + t * tau * 1.64
    const radius = 0.047 + t ** 1.25 * 0.22
    return new THREE.Vector3(radius * Math.cos(angle), radius * Math.sin(angle), 0.034 * (1 - t))
  }))
  const geometry = new THREE.TubeGeometry(trajectory, segments, 1, sides, false)
  const positions = geometry.getAttribute('position')
  const vertex = new THREE.Vector3()
  const colors: number[] = []
  const shellLight = new THREE.Color(0xf3d8ad)
  const shellDark = new THREE.Color(0xb47b5d)
  const shellColor = new THREE.Color()
  for (let section = 0; section <= segments; section++) {
    const t = section / segments
    const center = trajectory.getPointAt(t)
    const ribs = 1 + Math.sin(t * tau * (11 + t * 9)) * 0.11
    const radius = (0.021 + 0.119 * t ** 1.28) * ribs
    for (let side = 0; side <= sides; side++) {
      const index = section * (sides + 1) + side
      vertex.fromBufferAttribute(positions, index).sub(center).multiplyScalar(radius).add(center)
      positions.setXYZ(index, vertex.x, vertex.y * 0.87, vertex.z * 0.76)
      const band = 0.30 + 0.26 * Math.sin(t * 61 + Math.cos(side / sides * tau) * 3) + t * 0.12
      shellColor.copy(shellLight).lerp(shellDark, band)
      colors.push(shellColor.r, shellColor.g, shellColor.b)
    }
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.translate(0, -(geometry.boundingBox?.min.y ?? 0), 0)
  return artworkMesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.63, side: THREE.DoubleSide }))
}

export function createGalleryArtwork(id: string): THREE.Object3D | null {
  switch (id) {
    case 'tide-vessel': return tideVessel()
    case 'folded-form': return foldedForm()
    case 'ash-bowl': return ashBowl()
    case 'blue-study': return blueStudy()
    case 'reed-bottle': return reedBottle()
    case 'copper-cup': return copperCup()
    case 'seed-pod': return seedPod()
    case 'blue-flower-cup': return blueFlowerCup()
    case 'scaled-chain-cup': return scaledChainCup()
    case 'petal-dish': return petalDish()
    case 'collection-amber': return amberStone()
    case 'collection-shell': return spiralShell()
    default: return null
  }
}
