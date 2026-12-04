import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createGalleryArtwork } from './galleryArtwork'

export { createGalleryArtwork } from './galleryArtwork'

type Landmark = { object: THREE.Object3D; anchor: THREE.Vector3 }
type Profile = [number, number][]
type Surface = THREE.MeshStandardMaterial

const cache = new Map<string, Surface>()

function surface(color: number, roughness = 0.8, metalness = 0): Surface {
  const key = `${color}/${roughness}/${metalness}`
  const existing = cache.get(key)
  if (existing) return existing
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness })
  cache.set(key, material)
  return material
}

function group(parent: THREE.Group, x = 0, y = 0, z = 0) {
  const result = new THREE.Group()
  result.position.set(x, y, z)
  parent.add(result)
  return result
}

function mesh(
  parent: THREE.Group,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  shadow = true,
) {
  const result = new THREE.Mesh(geometry, material)
  result.position.set(x, y, z)
  result.castShadow = shadow
  result.receiveShadow = true
  parent.add(result)
  return result
}

function box(
  parent: THREE.Group, x: number, y: number, z: number,
  width: number, height: number, depth: number,
  material: Surface, radius = 0.035, shadow = true,
) {
  const geometry = radius
    ? new RoundedBoxGeometry(width, height, depth, 1, Math.min(radius, width / 2, height / 2, depth / 2))
    : new THREE.BoxGeometry(width, height, depth)
  return mesh(parent, geometry, material, x, y, z, shadow)
}

function cylinder(
  parent: THREE.Group, x: number, y: number, z: number,
  top: number, bottom: number, height: number, material: Surface, segments = 24,
) {
  return mesh(parent, new THREE.CylinderGeometry(top, bottom, height, segments), material, x, y, z)
}

function rod(
  parent: THREE.Group, start: [number, number, number], end: [number, number, number],
  radius: number, material: Surface,
) {
  const a = new THREE.Vector3(...start)
  const b = new THREE.Vector3(...end)
  const middle = a.clone().lerp(b, 0.5)
  const piece = cylinder(parent, middle.x, middle.y, middle.z, radius, radius, a.distanceTo(b), material, 8)
  piece.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize())
  return piece
}

function ring(
  parent: THREE.Group, x: number, y: number, z: number,
  radius: number, tube: number, material: Surface,
) {
  const result = mesh(parent, new THREE.TorusGeometry(radius, tube, 8, 32), material, x, y, z)
  result.rotation.x = Math.PI / 2
  return result
}

function vessel(
  parent: THREE.Group, x: number, y: number, z: number,
  profile: Profile, material: Surface, scale = 1,
) {
  const piece = mesh(parent, new THREE.LatheGeometry(
    profile.map(([radius, height]) => new THREE.Vector2(radius, height)), 32,
  ), material, x, y, z)
  piece.scale.setScalar(scale)
  return piece
}

const clayRed = surface(0xb45137)
const clayLight = surface(0xda815e)
const walnut = surface(0x7e5038)
const wood = surface(0xbb8554)
const paleWood = surface(0xe2ad76)
const cream = surface(0xf5dec0)
const ink = surface(0x46362c)
const sage = surface(0x6d8d77)
const brass = surface(0xc19b52, 0.56, 0.16)

const cupProfile: Profile = [
  [0, 0], [0.12, 0], [0.15, 0.035], [0.16, 0.12], [0.18, 0.31],
  [0.18, 0.34], [0.157, 0.34], [0.15, 0.29], [0.13, 0.08], [0, 0.06],
]

const bowlProfile: Profile = [
  [0, 0], [0.2, 0], [0.23, 0.035], [0.29, 0.065], [0.4, 0.11], [0.51, 0.19],
  [0.58, 0.29], [0.59, 0.33], [0.56, 0.34], [0.53, 0.28], [0.47, 0.22],
  [0.37, 0.15], [0.24, 0.1], [0.12, 0.08], [0, 0.08],
]

const jarProfile: Profile = [
  [0, 0], [0.19, 0], [0.24, 0.05], [0.29, 0.14], [0.31, 0.26], [0.29, 0.37],
  [0.24, 0.44], [0.14, 0.5], [0.13, 0.58], [0.15, 0.6], [0.15, 0.627],
  [0.115, 0.628], [0.1, 0.52], [0.2, 0.43], [0.25, 0.36], [0.27, 0.22],
  [0.22, 0.11], [0.16, 0.06], [0, 0.06],
]

function arch(x: number, floor: number, width: number, height: number) {
  const half = width / 2
  const spring = floor + height - half
  const shape = new THREE.Shape()
  shape.moveTo(x - half, floor)
  shape.lineTo(x + half, floor)
  shape.lineTo(x + half, spring)
  shape.absarc(x, spring, half, 0, Math.PI, false)
  shape.lineTo(x - half, floor)
  return shape
}

function panel(
  parent: THREE.Group, left: number, right: number, height: number,
  frontZ: number, material: Surface, opening: THREE.Path,
) {
  const shape = new THREE.Shape()
  shape.moveTo(left, 0)
  shape.lineTo(right, 0)
  shape.lineTo(right, height)
  shape.lineTo(left, height)
  shape.closePath()
  shape.holes.push(opening)
  return mesh(parent, new THREE.ExtrudeGeometry(shape, {
    steps: 1, depth: 0.24, bevelEnabled: false, curveSegments: 20,
  }), material, 0, 0, frontZ - 0.24)
}

function archTrim(
  parent: THREE.Group, x: number, y: number, z: number,
  width: number, height: number, trimWidth: number, material: Surface,
) {
  const contour = arch(x, y - trimWidth, width + 2 * trimWidth, height + 2 * trimWidth)
  contour.holes.push(arch(x, y, width, height))
  return mesh(parent, new THREE.ExtrudeGeometry(contour, {
    steps: 1, depth: 0.065, bevelEnabled: false, curveSegments: 20,
  }), material, 0, 0, z)
}

function illustration(
  parent: THREE.Group, x: number, y: number, z: number,
  width: number, height: number, painter: (ctx: CanvasRenderingContext2D) => void, transparent = false,
) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  painter(ctx)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const material = new THREE.MeshBasicMaterial({
    map: texture, transparent, alphaTest: transparent ? 0.5 : 0, toneMapped: false,
  })
  mesh(parent, new THREE.PlaneGeometry(width, height), material, x, y, z, false)
}

function windowView(ctx: CanvasRenderingContext2D, studio: boolean) {
  ctx.beginPath()
  ctx.moveTo(0, 256)
  ctx.lineTo(0, 100)
  ctx.bezierCurveTo(0, -30, 256, -30, 256, 100)
  ctx.lineTo(256, 256)
  ctx.closePath()
  ctx.clip()

  const sky = ctx.createLinearGradient(0, 0, 0, 220)
  sky.addColorStop(0, studio ? '#d0e6d2' : '#ecd2a0')
  sky.addColorStop(1, '#fff4d2')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 256, 256)

  ctx.fillStyle = studio ? '#eff3c8' : '#fff0bd'
  ctx.beginPath()
  ctx.arc(176, 91, 28, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = studio ? '#a9c0a3' : '#d4b787'
  ctx.beginPath()
  ctx.moveTo(0, 182)
  ctx.bezierCurveTo(56, 90, 107, 144, 156, 161)
  ctx.bezierCurveTo(193, 168, 218, 126, 256, 144)
  ctx.lineTo(256, 256)
  ctx.lineTo(0, 256)
  ctx.fill()

  ctx.fillStyle = studio ? '#8eaa8c' : '#bd976e'
  ctx.beginPath()
  ctx.moveTo(0, 192)
  ctx.bezierCurveTo(64, 164, 112, 210, 181, 179)
  ctx.bezierCurveTo(213, 164, 246, 177, 256, 190)
  ctx.lineTo(256, 256)
  ctx.lineTo(0, 256)
  ctx.fill()

  ctx.strokeStyle = studio ? '#698b70' : '#a27857'
  ctx.lineWidth = 2
  for (let stem = 0; stem < 8; stem++) {
    const x = 9 + stem * 34
    const top = 194 + ((stem * 13) % 27)
    ctx.beginPath()
    ctx.moveTo(x, 256)
    ctx.quadraticCurveTo(x + 6, top + 18, x + 10, top)
    ctx.moveTo(x + 7, top + 21)
    ctx.quadraticCurveTo(x + 1, top + 10, x - 5, top + 10)
    ctx.moveTo(x + 7, top + 17)
    ctx.quadraticCurveTo(x + 14, top + 7, x + 21, top + 5)
    ctx.stroke()
  }
}

function addWindow(parent: THREE.Group, x: number, y: number, material: Surface, studio: boolean) {
  const width = studio ? 2.02 : 1.98
  const height = studio ? 2.08 : 2.12
  const z = -3.12
  const trim = studio ? surface(0xe9d1a3) : surface(0xf6d7b0)
  panel(parent, studio ? 0 : -7.4, studio ? 7.4 : 0, 3.58, z, material, arch(x, y, width, height))
  archTrim(parent, x, y, z, width, height, 0.105, trim)
  illustration(parent, x, y + height / 2 - 0.04, z - 0.105, width + 0.035, height + 0.07,
    (ctx) => windowView(ctx, studio), true)
  box(parent, x, y + height * 0.5 - 0.07, z + 0.025, 0.055, height - 0.1, 0.11, trim)
  box(parent, x, y + height * 0.51, z + 0.025, width, 0.057, 0.11, trim)
  box(parent, x, y - 0.065, z + 0.085, width + 0.35, 0.12, 0.39, trim)
}

function picture(parent: THREE.Group, x: number, y: number, width: number, height: number, variant: number) {
  box(parent, x, y, -3.044, width, height, 0.08, variant ? brass : walnut)
  box(parent, x, y, -2.995, width - 0.065, height - 0.065, 0.025, cream, 0.012)
  illustration(parent, x, y, -2.975, width - 0.22, height - 0.22, (ctx) => {
    ctx.fillStyle = variant ? '#e8c99a' : '#df9d77'
    ctx.fillRect(0, 0, 256, 256)
    ctx.fillStyle = variant ? '#9c5338' : '#f4d5ad'
    ctx.beginPath()
    ctx.ellipse(142, 110, 62, 79, -0.4, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = variant ? '#647961' : '#9c5848'
    ctx.beginPath()
    ctx.moveTo(0, 205)
    ctx.bezierCurveTo(45, 140, 98, 173, 123, 194)
    ctx.bezierCurveTo(146, 209, 203, 157, 256, 175)
    ctx.lineTo(256, 256)
    ctx.lineTo(0, 256)
    ctx.fill()
    ctx.strokeStyle = variant ? '#d9af7f' : '#b57f60'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.bezierCurveTo(80, 45, 100, 150, 235, 143)
    ctx.stroke()
  })
}

function foundation(parent: THREE.Group) {
  box(parent, 0, -0.28, 0, 14.98, 0.44, 6.87, surface(0xcba180), 0.12)
  box(parent, 0, -0.48, 0, 14.82, 0.13, 6.74, surface(0x976449), 0.055)
  box(parent, 0, -0.079, 0, 14.92, 0.11, 6.76, surface(0xecd0a7), 0.055)
  box(parent, -3.7, -0.029, 0, 7.36, 0.076, 6.66, surface(0xd6ae91), 0.022)
  box(parent, 3.7, -0.029, 0, 7.36, 0.076, 6.66, surface(0xc39265), 0.022)

  const tiles = [0xf1dbbc, 0xeed4b4, 0xf4dec4, 0xe8c8a9, 0xe9cdae, 0xefdbbf]
  for (let row = 0; row < 9; row++) {
    for (let column = 0; column < 10; column++) {
      const tileColor = tiles[(row * 11 + column * 5 + row * column) % tiles.length]
      box(parent, -7.4 + (column + 0.5) * 0.74, 0.018, -3.33 + (row + 0.5) * 0.74,
        0.716, 0.032, 0.716, surface(tileColor), 0.016, false)
    }
  }

  const planks = [0xd39d67, 0xc89260, 0xdba66f, 0xd4a170, 0xddab75, 0xca9564]
  for (let row = 0; row < 15; row++) {
    const breakpoints = row % 3 === 0 ? [0, 2.08, 4.77, 7.4] :
      row % 3 === 1 ? [0, 1.19, 4.07, 6.13, 7.4] : [0, 2.8, 5.55, 7.4]
    for (let segment = 0; segment < breakpoints.length - 1; segment++) {
      const start = breakpoints[segment]
      const end = breakpoints[segment + 1]
      box(parent, (start + end) / 2, 0.019, -3.33 + (row + 0.5) * 0.444,
        end - start - 0.02, 0.035, 0.426, surface(planks[(row + segment * 3) % planks.length]), 0.012, false)
    }
  }
  box(parent, 0, 0.033, 0, 0.105, 0.04, 6.66, walnut, 0.012, false)

  const walnutGrain = surface(0xb98255)
  for (let i = 0; i < 26; i++) {
    const grainX = 0.45 + (i * 37 % 66) * 0.1
    const grainZ = -3.17 + (i * 21 % 64) * 0.1
    box(parent, grainX, 0.037, grainZ, 0.19 + (i % 3) * 0.09, 0.002, 0.008, walnutGrain, 0, false)
  }
}

function shell(back: THREE.Group, left: THREE.Group, right: THREE.Group, divider: THREE.Group) {
  const galleryWall = surface(0xcf8c76)
  const studioWall = surface(0x82947a)
  const galleryTrim = surface(0xe4ab8a)
  const studioTrim = surface(0xaeb799)

  addWindow(back, -4.74, 1.18, galleryWall, false)
  addWindow(back, 5.19, 1.25, studioWall, true)
  box(back, -3.7, 3.59, -3.235, 7.4, 0.1, 0.31, galleryTrim, 0.047)
  box(back, 3.7, 3.59, -3.235, 7.4, 0.1, 0.31, studioTrim, 0.047)
  box(back, -3.7, 0.11, -3.055, 7.4, 0.15, 0.11, surface(0x9b5f46))
  box(back, 3.7, 0.115, -3.055, 7.4, 0.17, 0.11, surface(0x566b56))

  picture(back, -2.37, 2.71, 0.87, 1.06, 0)
  picture(back, -1.40, 2.58, 0.58, 0.72, 1)
  picture(back, -6.18, 2.88, 0.62, 0.76, 1)

  for (const [side, sideX, wall, trim] of [
    [left, -7.27, galleryWall, galleryTrim],
    [right, 7.27, studioWall, studioTrim],
  ] as const) {
    box(side, sideX, 1.15, -2.205, 0.225, 2.3, 2.265, wall, 0.035)
    box(side, sideX, 2.31, -2.205, 0.28, 0.10, 2.31, trim, 0.028)
    box(side, sideX * 0.988, 0.107, -2.20, 0.14, 0.145, 2.30, trim, 0.032)
    box(side, sideX, 0.52, -0.9, 0.22, 1.04, 0.44, wall, 0.04)
    box(side, sideX, 1.04, -0.9, 0.28, 0.08, 0.46, trim, 0.029)
  }

  // The upper span and rear section leave the front of the connecting passage open.
  const passage = group(divider, 0.12, 0, 0)
  passage.rotation.y = Math.PI / 2
  const passageWall = surface(0xc6a27e)
  // Build the opening as an outline sharing the bottom edge to avoid overlapping faces.
  const contour = new THREE.Shape()
  contour.moveTo(-0.14, 0)
  contour.lineTo(0.30, 0)
  contour.lineTo(0.30, 1.73)
  contour.absarc(1.08, 1.73, 0.78, Math.PI, 0, true)
  contour.lineTo(1.86, 0)
  contour.lineTo(3.33, 0)
  contour.lineTo(3.33, 3.03)
  contour.lineTo(-0.14, 3.03)
  contour.closePath()
  mesh(passage, new THREE.ExtrudeGeometry(contour, { steps: 1, depth: 0.23, bevelEnabled: false, curveSegments: 18 }),
    passageWall, 0, 0, -0.23)
  // A narrow cream border follows the curved lintel and jambs.
  archTrim(passage, 1.08, 0.075, 0.003, 1.55, 2.435, 0.073, cream)
  archTrim(passage, 1.08, 0.075, -0.306, 1.55, 2.435, 0.073, cream)
  box(passage, 1.595, 3.04, -0.12, 3.49, 0.10, 0.32, cream, 0.044)
}

function coaster(parent: THREE.Group, x: number, y: number, z: number, radius: number, color: Surface) {
  cylinder(parent, x, y, z, radius, radius * 0.98, 0.052, color)
}

function plant(parent: THREE.Group, x: number, y: number, z: number, scale: number) {
  const potted = group(parent, x, y, z)
  potted.scale.setScalar(scale)
  vessel(potted, 0, 0, 0, [
    [0, 0], [0.23, 0], [0.25, 0.06], [0.29, 0.36], [0.31, 0.37],
    [0.31, 0.43], [0.27, 0.43], [0.24, 0.12], [0, 0.12],
  ], clayRed)
  cylinder(potted, 0, 0.36, 0, 0.263, 0.24, 0.038, surface(0x6f4c34))
  const leaves = [0x5e7551, 0x7d9059, 0x8e9c68, 0x657f58, 0x556c49]
  for (let index = 0; index < 7; index++) {
    const angle = index * 2.39996
    const reach = index % 2 ? 0.36 : 0.43
    const height = 0.70 + (index * 7 % 6) * 0.085
    const end: [number, number, number] = [Math.cos(angle) * reach, height, Math.sin(angle) * reach]
    rod(potted, [0, 0.38, 0], end, 0.015, surface(0x667745))
    const leaf = mesh(potted, new THREE.SphereGeometry(1, 8, 6), surface(leaves[index % leaves.length]),
      end[0] * 0.89, end[1] + 0.026, end[2] * 0.89)
    leaf.scale.set(0.105, 0.23, 0.063)
    leaf.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(end[0], 0.34, end[2]).normalize())
  }
}

function gallery(
  decor: THREE.Group,
  back: THREE.Group,
  landmarks: Record<string, Landmark>,
  keep: Set<THREE.Object3D>,
) {
  const terracotta = surface(0xd99b7e)
  const plaster = surface(0xf0c6a7)
  const sandstone = surface(0xe1b68f)

  const display = (id: string, parent: THREE.Group, x: number, y: number, z: number, offset: number) => {
    const artwork = createGalleryArtwork(id)
    if (!artwork) return
    artwork.name = id
    artwork.position.set(x, y, z)
    // The room template is mirrored as a whole. Preserve the artwork's original handedness.
    artwork.scale.x = -1
    parent.add(artwork)
    landmarks[id] = { object: artwork, anchor: new THREE.Vector3(-x, y + offset, z) }
    keep.add(artwork)
  }

  box(decor, -4.5, 0.48, -2.36, 1.72, 0.16, 0.55, paleWood, 0.069)
  for (const x of [-5.15, -3.85]) {
    box(decor, x, 0.245, -2.36, 0.14, 0.43, 0.45, walnut, 0.03)
  }
  box(decor, -4.58, 0.587, -2.35, 0.51, 0.095, 0.32, surface(0xc07464), 0.047)
  plant(decor, -0.85, 0.035, -2.4, 1.13)
  plant(decor, -6.86, 0.035, -0.98, 0.84)

  // Two solid plinths sit on the tiled floor.
  box(decor, -5.39, 0.536, 1.02, 1.46, 1.0, 1.24, sandstone, 0.048)
  box(decor, -5.39, 1.076, 1.02, 1.51, 0.083, 1.29, plaster, 0.031)
  display('tide-vessel', decor, -5.39, 1.12, 1.02, 0.56)

  box(decor, -3.04, 0.650, -0.23, 1.25, 1.23, 1.23, terracotta, 0.048)
  box(decor, -3.04, 1.301, -0.23, 1.30, 0.075, 1.28, plaster, 0.031)
  display('folded-form', decor, -3.04, 1.34, -0.23, 0.73)

  // Low-profile brackets disappear into the plaster; the platforms float over open floor.
  box(back, -2.39, 1.243, -3.067, 1.60, 0.16, 0.10, walnut, 0.024)
  box(back, -2.39, 1.32, -2.716, 1.68, 0.15, 0.80, paleWood, 0.048)
  display('ash-bowl', back, -2.39, 1.397, -2.70, 0.19)

  box(back, -6.17, 1.375, -3.067, 1.17, 0.16, 0.10, walnut, 0.024)
  box(back, -6.17, 1.455, -2.747, 1.26, 0.15, 0.73, paleWood, 0.048)
  display('blue-study', back, -6.17, 1.532, -2.74, 0.55)
}

function brush(
  parent: THREE.Group, x: number, y: number, z: number,
  tilt: number, length = 0.38, handle = walnut,
) {
  const item = group(parent, x, y, z)
  item.rotation.z = tilt
  cylinder(item, 0, length * 0.37, 0, 0.018, 0.014, length * 0.74, handle, 8)
  cylinder(item, 0, length * 0.77, 0, 0.029, 0.019, 0.038, brass, 8)
  cylinder(item, 0, length * 0.89, 0, 0.009, 0.028, length * 0.22, ink, 8)
}

function makeWheel(
  decor: THREE.Group,
  register: (id: string, parent: THREE.Group, x: number, z: number, y: number) => THREE.Group,
) {
  const wheel = register('wheel', decor, 1.59, 1.62, 1.26)
  const darkSage = surface(0x526e61)
  const paleSage = surface(0xa9b9a1)
  for (const z of [-0.43, 0.43]) {
    rod(wheel, [-0.44, 0.68, z], [-0.57, 0.08, z], 0.074, darkSage)
    rod(wheel, [0.44, 0.68, z], [0.57, 0.08, z], 0.074, darkSage)
    rod(wheel, [-0.55, 0.14, z], [0.55, 0.14, z], 0.035, darkSage)
  }
  box(wheel, 0, 0.61, 0, 1.18, 0.24, 1.07, sage, 0.108)
  box(wheel, 0, 0.52, 0.50, 0.63, 0.24, 0.16, darkSage, 0.057)
  box(wheel, 0.34, 0.7, 0.42, 0.27, 0.12, 0.21, paleSage, 0.035)
  const dial = cylinder(wheel, 0.34, 0.776, 0.42, 0.058, 0.058, 0.047, ink, 16)
  dial.rotation.x = 0.05

  cylinder(wheel, 0, 0.79, -0.075, 0.68, 0.57, 0.19, paleSage)
  ring(wheel, 0, 0.895, -0.075, 0.615, 0.055, surface(0xd9cfad))
  cylinder(wheel, 0, 0.888, -0.075, 0.44, 0.42, 0.077, surface(0x646961, 0.68, 0.18))
  ring(wheel, 0, 0.928, -0.075, 0.37, 0.012, surface(0xa1a397, 0.54, 0.14))
  ring(wheel, 0, 0.928, -0.075, 0.30, 0.009, surface(0xa1a397, 0.54, 0.14))
  vessel(wheel, 0.013, 0.932, -0.075, cupProfile, clayLight, 0.91)
  ring(wheel, 0.013, 1.21, -0.075, 0.164, 0.015, clayLight)

  const stool = group(decor, 1.12, 0, 2.65)
  for (let index = 0; index < 3; index++) {
    const angle = index * Math.PI * 2 / 3
    rod(stool, [Math.cos(angle) * 0.22, 0.48, Math.sin(angle) * 0.22],
      [Math.cos(angle) * 0.32, 0.045, Math.sin(angle) * 0.32], 0.051, walnut)
  }
  cylinder(stool, 0, 0.53, 0, 0.33, 0.31, 0.115, paleWood)
  ring(stool, 0, 0.58, 0, 0.278, 0.008, wood)
}

function makeKiln(
  decor: THREE.Group,
  register: (id: string, parent: THREE.Group, x: number, z: number, y: number) => THREE.Group,
) {
  const kiln = register('kiln', decor, 6.04, 1.40, 1.81)
  kiln.rotation.y = -0.13
  const metal = surface(0x617970, 0.44, 0.17)
  const sheet = surface(0x91a497, 0.43, 0.19)
  const lid = surface(0xbcc1a8, 0.42, 0.17)
  for (const x of [-0.50, 0.50]) {
    for (const z of [-0.36, 0.36]) {
      box(kiln, x, 0.16, z, 0.145, 0.27, 0.17, metal, 0.036)
    }
  }
  cylinder(kiln, 0, 0.29, 0, 0.74, 0.67, 0.20, metal, 12)
  cylinder(kiln, 0, 0.87, 0, 0.72, 0.72, 1.04, sheet, 12)
  cylinder(kiln, 0, 0.54, 0, 0.75, 0.75, 0.088, metal, 12)
  cylinder(kiln, 0, 1.37, 0, 0.75, 0.75, 0.11, metal, 12)
  cylinder(kiln, 0, 1.49, 0, 0.71, 0.755, 0.13, lid, 12)
  cylinder(kiln, 0, 1.565, 0, 0.62, 0.67, 0.06, cream, 12)
  ring(kiln, 0, 1.598, 0, 0.52, 0.025, surface(0xc99c72))
  for (const x of [-0.125, 0.125]) {
    box(kiln, x, 1.658, 0.08, 0.09, 0.14, 0.09, walnut, 0.032)
  }
  box(kiln, 0, 1.727, 0.08, 0.35, 0.091, 0.098, walnut, 0.033)

  box(kiln, 0.24, 0.99, 0.675, 0.40, 0.43, 0.19, walnut, 0.053)
  box(kiln, 0.24, 1.072, 0.776, 0.27, 0.111, 0.03, surface(0x282f2a), 0.022)
  for (const x of [0.17, 0.30]) {
    box(kiln, x, 1.075, 0.792, 0.054, 0.027, 0.008, surface(0xead188), 0.003, false)
  }
  for (const x of [0.13, 0.24, 0.35]) {
    box(kiln, x, 0.925, 0.786, 0.061, 0.058, 0.025, x === 0.13 ? clayLight : cream, 0.018)
  }
  for (let index = 0; index < 4; index++) {
    box(kiln, -0.25, 0.705 + index * 0.079, 0.691, 0.24, 0.034, 0.022, metal, 0.014)
  }
}

function makeWorkbench(
  decor: THREE.Group,
  register: (id: string, parent: THREE.Group, x: number, z: number, y: number) => THREE.Group,
) {
  const bench = register('workbench', decor, 4.40, -0.94, 1.32)
  const frame = surface(0xac7047)
  const joinery = surface(0x8e583b)
  for (const x of [-1.05, 1.05]) {
    for (const z of [-0.43, 0.43]) {
      box(bench, x, 0.53, z, 0.15, 1.0, 0.15, frame)
    }
    box(bench, x, 0.30, 0, 0.105, 0.13, 0.90, joinery)
  }
  box(bench, 0, 0.927, 0, 2.3, 0.22, 0.99, frame, 0.045)
  box(bench, 0, 1.10, 0, 2.65, 0.20, 1.28, paleWood, 0.075)
  box(bench, 0, 0.36, 0, 2.14, 0.12, 0.88, wood, 0.031)
  box(bench, 0.55, 0.89, 0.534, 0.92, 0.17, 0.08, wood, 0.022)
  box(bench, 0.55, 0.893, 0.588, 0.20, 0.048, 0.044, brass, 0.015)
  box(bench, -0.55, 0.89, 0.534, 0.91, 0.17, 0.08, wood, 0.022)
  box(bench, -0.55, 0.893, 0.588, 0.20, 0.048, 0.044, brass, 0.015)
  for (let groove = 0; groove < 3; groove++) {
    box(bench, 0, 1.201, -0.36 + 0.27 * groove, 2.46, 0.003, 0.01, wood, 0, false)
  }
  const supplies = group(decor, 4.40, 0, -0.94)
  coaster(supplies, -0.69, 1.224, 0.078, 0.403, walnut)
  vessel(supplies, -0.69, 1.25, 0.078, bowlProfile, clayLight, 0.49)
  vessel(supplies, -0.97, 1.2, -0.35, cupProfile, sage, 0.87)
  brush(supplies, -0.97, 1.34, -0.35, 0.26, 0.49, cream)
  brush(supplies, -0.95, 1.34, -0.31, -0.18, 0.42, walnut)
  brush(supplies, -0.91, 1.34, -0.34, -0.34, 0.41, clayRed)

  const rollingPin = group(supplies, 0.02, 1.27, -0.33)
  rollingPin.rotation.z = Math.PI / 2
  rollingPin.rotation.y = 0.32
  cylinder(rollingPin, 0, 0, 0, 0.066, 0.066, 0.43, wood, 16)
  cylinder(rollingPin, 0, 0, 0, 0.033, 0.033, 0.62, walnut, 16)
  box(supplies, -0.50, 0.50, 0.00, 0.81, 0.17, 0.52, surface(0xa85642), 0.053)
  box(supplies, -0.50, 0.61, 0.00, 0.85, 0.085, 0.58, clayLight, 0.041)
  vessel(supplies, 0.57, 0.421, 0.05, jarProfile, cream, 0.68)
  vessel(supplies, 0.86, 0.42, -0.23, cupProfile, sage, 0.71)

  const sketch = register('sketchbook', decor, 5.17, -0.66, 1.27)
  const book = group(sketch, 0, 1.225, 0.025)
  book.rotation.y = 0.16
  box(book, 0, 0, 0, 0.80, 0.063, 0.60, surface(0x9b5b4d), 0.032)
  for (const direction of [-1, 1]) {
    const pages = box(book, 0.185 * direction, 0.039, 0, 0.372, 0.046, 0.54, cream, 0.025)
    pages.rotation.z = 0.07 * direction
  }
  box(book, 0, 0.055, 0, 0.018, 0.009, 0.47, surface(0xb69068), 0.003, false)
  const drawnBowl = ring(book, -0.18, 0.071, -0.055, 0.082, 0.006, surface(0x716752))
  drawnBowl.scale.y = 0.68
  for (let line = 0; line < 4; line++) {
    box(book, 0.18, 0.067, -0.14 + 0.08 * line, 0.20 - 0.02 * (line % 2), 0.002, 0.01,
      surface(0xb48d66), 0, false)
  }
  const pencil = group(book, 0.30, 0.078, 0.06)
  pencil.rotation.y = -0.34
  const pencilBody = cylinder(pencil, 0, 0, 0, 0.018, 0.018, 0.36, sage, 6)
  pencilBody.rotation.x = Math.PI / 2
  const pencilTip = cylinder(pencil, 0, 0, 0.196, 0.003, 0.018, 0.036, walnut, 6)
  pencilTip.rotation.x = Math.PI / 2
}

function makeToolRack(
  decor: THREE.Group,
  register: (id: string, parent: THREE.Group, x: number, z: number, y: number) => THREE.Group,
) {
  const tools = register('tools', decor, 1.91, -2.58, 2.42)
  const pegboard = surface(0xb48457)
  const frame = surface(0x9e6c47)
  box(tools, 0, 0.42, -0.07, 1.89, 0.76, 0.83, frame, 0.041)
  box(tools, 0, 0.84, -0.065, 2.03, 0.12, 0.91, paleWood, 0.055)
  for (const x of [-0.78, 0.78]) {
    box(tools, x, 1.88, -0.36, 0.11, 2.0, 0.14, wood, 0.027)
  }
  box(tools, 0, 2.04, -0.31, 1.69, 1.49, 0.12, pegboard, 0.045)
  box(tools, 0, 2.794, -0.25, 1.77, 0.089, 0.18, paleWood, 0.034)
  box(tools, 0, 1.36, -0.23, 1.79, 0.075, 0.215, paleWood, 0.028)
  for (let row = 0; row < 5; row++) {
    for (let column = 0; column < 7; column++) {
      const hole = cylinder(tools, (column - 3) * 0.214, 1.54 + row * 0.23, -0.241,
        0.024, 0.024, 0.014, walnut, 8)
      hole.rotation.x = Math.PI / 2
    }
  }
  for (const x of [-0.48, 0.48]) {
    box(tools, x, 0.45, 0.361, 0.87, 0.555, 0.052, wood, 0.026)
    box(tools, x, 0.57, 0.396, 0.19, 0.041, 0.052, brass, 0.017)
  }
  box(tools, 0, 0.17, 0.379, 1.73, 0.10, 0.062, walnut, 0.026)

  brush(tools, -0.59, 1.79, -0.145, 0.10, 0.54, cream)
  brush(tools, -0.38, 2.01, -0.145, -0.13, 0.46, clayLight)
  brush(tools, -0.19, 1.67, -0.13, 0.14, 0.55, walnut)
  for (const x of [0.12, 0.41, 0.61]) {
    rod(tools, [x, 1.92, -0.15], [x, 2.25, -0.15], 0.039, x < 0.3 ? clayRed : cream)
    const loop = mesh(tools, new THREE.TorusGeometry(0.076, 0.012, 6, 14),
      brass, x, 2.292, -0.15)
    loop.scale.y = 0.79 + x * 0.31
  }
  box(tools, 0.47, 1.54, -0.163, 0.42, 0.18, 0.045, sage, 0.052)
  vessel(tools, -0.48, 0.9, 0.115, jarProfile, clayLight, 0.57)
  vessel(tools, 0.39, 0.9, 0.02, cupProfile, cream, 0.85)
  brush(tools, 0.39, 1.04, 0.02, 0.26, 0.39, sage)
}

function studioShelf(decor: THREE.Group) {
  const shelf = group(decor, 6.54, 0, -2.14)
  const shelfGreen = surface(0x768e73)
  const shelfDark = surface(0x56715d)
  for (const x of [-0.54, 0.54]) {
    for (const z of [-0.32, 0.32]) {
      box(shelf, x, 1.24, z, 0.10, 2.41, 0.115, shelfDark, 0.026)
    }
  }
  for (const height of [0.18, 0.87, 1.52, 2.26]) {
    box(shelf, 0, height, 0, 1.23, 0.105, 0.79, shelfGreen, 0.041)
  }
  box(shelf, 0, 0.46, 0.06, 0.91, 0.45, 0.55, wood, 0.054)
  box(shelf, 0, 0.525, 0.344, 0.29, 0.087, 0.034, walnut, 0.022)

  vessel(shelf, -0.28, 0.925, 0.07, jarProfile, clayRed, 0.79)
  vessel(shelf, 0.30, 0.925, 0.04, jarProfile, cream, 0.65)
  vessel(shelf, -0.29, 1.573, 0.12, cupProfile, clayLight, 0.92)
  vessel(shelf, 0.19, 1.573, 0.03, bowlProfile, surface(0x6e9298, 0.41), 0.58)
  vessel(shelf, 0.29, 2.315, -0.07, cupProfile, surface(0xd8b197, 0.43), 0.85)
  plant(shelf, -0.25, 2.315, -0.02, 0.77)
}

function studio(
  decor: THREE.Group,
  register: (id: string, parent: THREE.Group, x: number, z: number, y: number) => THREE.Group,
) {
  makeWorkbench(decor, register)
  makeToolRack(decor, register)
  makeWheel(decor, register)
  makeKiln(decor, register)
  studioShelf(decor)

  const mat = group(decor, 4.05, 0.049, 1.67)
  mat.rotation.y = 0.07
  box(mat, 0, 0, 0, 1.20, 0.031, 1.26, surface(0x6d8270), 0.039, false)
  for (const x of [-0.50, 0.50]) {
    box(mat, x, 0.016, 0, 0.04, 0.005, 1.17, surface(0xc4b38c), 0.002, false)
  }
  for (let fringe = 0; fringe < 11; fringe++) {
    const x = -0.51 + fringe * 0.102
    box(mat, x, 0, 0.655, 0.025, 0.012, 0.086, surface(0xc4b38c), 0.003, false)
    box(mat, x, 0, -0.655, 0.025, 0.012, 0.086, surface(0xc4b38c), 0.003, false)
  }
  plant(decor, 3.18, 0.04, -2.36, 0.91)

  const bucket = group(decor, 2.79, 0.045, 0.12)
  vessel(bucket, 0, 0, 0, [
    [0, 0], [0.18, 0], [0.20, 0.05], [0.23, 0.32], [0.245, 0.358], [0.245, 0.38],
    [0.214, 0.381], [0.186, 0.12], [0, 0.08],
  ], surface(0x839189, 0.52, 0.22))
  ring(bucket, 0, 0.338, 0, 0.235, 0.018, surface(0xb6bdae, 0.52, 0.19))
  const handle = mesh(bucket, new THREE.TorusGeometry(0.226, 0.018, 7, 18, Math.PI),
    walnut, 0, 0.305, 0)
  handle.rotation.y = 0.35
}

// Merge material-sharing details within a static layer while preserving each interactive object.
function compact(layer: THREE.Group, keep: Set<THREE.Object3D>) {
  const buckets = new Map<string, { material: THREE.Material; parts: THREE.Mesh[] }>()
  const collect = (object: THREE.Object3D) => {
    if (object !== layer && keep.has(object)) return
    if (object instanceof THREE.Mesh && !Array.isArray(object.material)) {
      const key = `${object.material.id}/${object.castShadow}`
      const bucket = buckets.get(key) ?? { material: object.material, parts: [] }
      bucket.parts.push(object)
      buckets.set(key, bucket)
    }
    for (const child of object.children) collect(child)
  }
  collect(layer)
  const origin = new THREE.Matrix4().copy(layer.matrixWorld).invert()
  for (const { material, parts } of buckets.values()) {
    if (parts.length < 2) continue
    const geometries = parts.map((part) => {
      const geometry = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone()
      return geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(origin, part.matrixWorld))
    })
    const geometry = mergeGeometries(geometries)
    for (const input of geometries) input.dispose()
    if (!geometry) continue
    mesh(layer, geometry, material, 0, 0, 0, parts[0].castShadow)
    for (const part of parts) {
      part.removeFromParent()
      part.geometry.dispose()
    }
  }
}

export function createDiorama(): {
  root: THREE.Group
  landmarks: Record<string, Landmark>
  cutawayWalls: { back: THREE.Group; left: THREE.Group; right: THREE.Group }
} {
  const root = new THREE.Group()
  const landmarks: Record<string, Landmark> = {}
  const keep = new Set<THREE.Object3D>()
  const studioObjects: THREE.Group[] = []
  const register = (id: string, parent: THREE.Group, x: number, z: number, y: number) => {
    const object = group(parent, x, 0, z)
    object.name = id
    landmarks[id] = { object, anchor: new THREE.Vector3(-x, y, z) }
    keep.add(object)
    studioObjects.push(object)
    return object
  }

  const base = group(root)
  const galleryDecor = group(root)
  const studioDecor = group(root)
  const divider = group(root)
  const cutawayWalls = { back: group(root), left: group(root), right: group(root) }
  foundation(base)
  shell(cutawayWalls.back, cutawayWalls.right, cutawayWalls.left, divider)
  gallery(galleryDecor, cutawayWalls.back, landmarks, keep)
  studio(studioDecor, register)
  landmarks.workbench.anchor.set(-3.55, 1.58, -0.58)

  root.updateMatrixWorld(true)
  for (const layer of [base, galleryDecor, studioDecor, divider, ...Object.values(cutawayWalls), ...studioObjects]) {
    compact(layer, keep)
  }

  root.scale.x = -1
  return { root, landmarks, cutawayWalls }
}
