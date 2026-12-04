import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createGalleryArtwork } from './galleryArtwork'
import { createPondView } from './pondWindow'
import { createStudioSetup } from './studioSetup'
import { createAeronChair } from './aeronChair'
import { createChinchillaCage } from './chinchillaCage'
import { createMinnieFoodBowl } from './minnieFoodBowl'
import { createMinnieMat } from './minnieMat'
import { createMinnieWaterBowl } from './minnieWaterBowl'
import { minnieBowlPositions, minnieFoodBowlId, minnieWaterBowlId } from './minnieMeal'

export { createGalleryArtwork } from './galleryArtwork'

type Landmark = { object: THREE.Object3D; anchor: THREE.Vector3 }
type Profile = [number, number][]
type Surface = THREE.MeshStandardMaterial

const floorBackZ = -3.33
const floorDepth = 7.77
const floorCenterZ = floorBackZ + floorDepth / 2
const galleryTilePitch = 0.74
const collectionCabinetX = -5.98
const collectionCabinetWidth = 2.11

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

function addWindow(
  parent: THREE.Group, x: number, material: Surface,
  view: THREE.MeshBasicMaterial, studio: boolean,
) {
  const width = 2.16
  const height = 2.68
  const bottom = 0.54
  const backZ = -3.12
  const trim = studio ? surface(0xe9d1a3) : surface(0xf6d7b0)
  const oak = studio ? surface(0xc6ac80) : surface(0xddb48d)
  panel(parent, studio ? 0 : -7.4, studio ? 7.4 : 0, 3.58, backZ, material, arch(x, bottom, width, height))
  archTrim(parent, x, bottom, backZ, width, height, 0.095, trim)

  const landscape = new THREE.PlaneGeometry(width + 0.05, height + 0.05)
  const uv = landscape.getAttribute('uv')
  for (let index = 0; index < uv.count; index++) {
    uv.setX(index, uv.getX(index) * 0.43 + (studio ? 0.57 : 0))
  }
  mesh(parent, landscape, view, x, bottom + height / 2, backZ - 0.20, false)

  box(parent, x, bottom - 0.082, backZ + 0.06, width + 0.25, 0.10, 0.28, oak, 0.025)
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
  box(parent, 0, -0.28, floorCenterZ, 14.98, 0.44, floorDepth + 0.21, surface(0xcba180), 0.12)
  box(parent, 0, -0.48, floorCenterZ, 14.82, 0.13, floorDepth + 0.08, surface(0x976449), 0.055)
  box(parent, 0, -0.079, floorCenterZ, 14.92, 0.11, floorDepth + 0.10, surface(0xecd0a7), 0.055)
  box(parent, -3.7, -0.029, floorCenterZ, 7.36, 0.076, floorDepth, surface(0xd6ae91), 0.022)
  box(parent, 3.7, -0.029, floorCenterZ, 7.36, 0.076, floorDepth, surface(0xc39265), 0.022)

  const tiles = [0xf1dbbc, 0xeed4b4, 0xf4dec4, 0xe8c8a9, 0xe9cdae, 0xefdbbf]
  const tileDepth = floorDepth / 11
  for (let row = 0; row < 11; row++) {
    for (let column = 0; column < 10; column++) {
      const tileColor = tiles[(row * 11 + column * 5 + row * column) % tiles.length]
      box(parent, -7.4 + (column + 0.5) * galleryTilePitch, 0.018, floorBackZ + (row + 0.5) * tileDepth,
        0.716, 0.032, tileDepth - 0.023, surface(tileColor), 0.016, false)
    }
  }

  const planks = [0xd39d67, 0xc89260, 0xdba66f, 0xd4a170, 0xddab75, 0xca9564]
  const plankDepth = floorDepth / 18
  for (let row = 0; row < 18; row++) {
    const breakpoints = row % 3 === 0 ? [0, 2.08, 4.77, 7.4] :
      row % 3 === 1 ? [0, 1.19, 4.07, 6.13, 7.4] : [0, 2.8, 5.55, 7.4]
    for (let segment = 0; segment < breakpoints.length - 1; segment++) {
      const start = breakpoints[segment]
      const end = breakpoints[segment + 1]
      box(parent, (start + end) / 2, 0.019, floorBackZ + (row + 0.5) * plankDepth,
        end - start - 0.02, 0.035, plankDepth - 0.018, surface(planks[(row + segment * 3) % planks.length]), 0.012, false)
    }
  }
  box(parent, 0, 0.033, floorCenterZ, 0.105, 0.04, floorDepth, walnut, 0.012, false)

  const walnutGrain = surface(0xb98255)
  for (let i = 0; i < 26; i++) {
    const grainX = 0.45 + (i * 37 % 66) * 0.1
    const grainZ = -3.17 + (i * 21 % 76) * 0.1
    box(parent, grainX, 0.037, grainZ, 0.19 + (i % 3) * 0.09, 0.002, 0.008, walnutGrain, 0, false)
  }
}

function shell(
  back: THREE.Group, gallerySide: THREE.Group,
  divider: THREE.Group, pond: THREE.MeshBasicMaterial,
) {
  const galleryWall = surface(0xcf8c76)
  const studioWall = surface(0x82947a)
  const galleryTrim = surface(0xe4ab8a)
  const studioTrim = surface(0xaeb799)
  const galleryBaseboard = surface(0x9b5f46)

  box(back, -3.7, 1.79, -3.24, 7.4, 3.58, 0.24, galleryWall, 0.018)
  addWindow(back, 3.7, studioWall, pond, true)
  box(back, -3.56, 3.59, -3.235, 7.12, 0.10, 0.31, galleryTrim, 0.047)
  box(back, 3.7, 3.59, -3.235, 7.4, 0.10, 0.31, studioTrim, 0.047)
  // End the molding beside the cabinet so its back can sit against the plaster.
  const baseboardEnd = collectionCabinetX + collectionCabinetWidth / 2
  box(back, baseboardEnd / 2, 0.108, -3.055, -baseboardEnd, 0.14, 0.11, galleryBaseboard)
  box(back, 3.7, 0.108, -3.055, 7.4, 0.14, 0.11, surface(0x566b56))

  picture(back, -2.68, 3.075, 0.62, 0.59, 0)
  picture(back, -5.25, 3.07, 0.56, 0.62, 1)
  picture(back, 6.16, 2.89, 0.68, 0.81, 1)

  // The side panel's horizontal local axis runs rear-to-front after the turn.
  const side = group(gallerySide, -7.27, 0, floorCenterZ)
  side.rotation.y = Math.PI / 2
  const halfDepth = floorDepth / 2
  const width = 2.50
  const height = 2.68
  const bottom = 0.54
  const front = 0.12
  panel(side, -halfDepth, halfDepth, 3.58, front, galleryWall, arch(0, bottom, width, height))
  archTrim(side, 0, bottom, front, width, height, 0.095, surface(0xf6d7b0))

  const landscape = new THREE.PlaneGeometry(width + 0.05, height + 0.05)
  const uv = landscape.getAttribute('uv')
  for (let index = 0; index < uv.count; index++) uv.setX(index, uv.getX(index) * 0.43)
  mesh(side, landscape, pond, 0, bottom + height / 2, front - 0.20, false)
  box(side, 0, bottom - 0.082, front + 0.06, width + 0.25, 0.10, 0.28, surface(0xddb48d), 0.025)
  box(side, 0, 3.59, 0, floorDepth, 0.10, 0.31, galleryTrim, 0.045)
  box(side, -0.106, 0.108, 0.170, floorDepth - 0.21, 0.14, 0.11, galleryBaseboard, 0.030)

  // The upper span and rear section leave the front of the connecting passage open.
  const passage = group(divider, 0.12, 0, 0)
  passage.rotation.y = Math.PI / 2
  const passageWall = surface(0xc6a27e)
  const doorShift = floorDepth / 11
  const doorCenter = 0.52 - doorShift
  const frontEdge = -0.65 - doorShift
  const backEdge = 3.33
  const archRadius = 0.78
  // Build the opening as an outline sharing the bottom edge to avoid overlapping faces.
  const contour = new THREE.Shape()
  contour.moveTo(frontEdge, 0)
  contour.lineTo(doorCenter - archRadius, 0)
  contour.lineTo(doorCenter - archRadius, 1.73)
  contour.absarc(doorCenter, 1.73, archRadius, Math.PI, 0, true)
  contour.lineTo(doorCenter + archRadius, 0)
  contour.lineTo(backEdge, 0)
  contour.lineTo(backEdge, 3.03)
  contour.lineTo(frontEdge, 3.03)
  contour.closePath()
  mesh(passage, new THREE.ExtrudeGeometry(contour, { steps: 1, depth: 0.23, bevelEnabled: false, curveSegments: 18 }),
    passageWall, 0, 0, -0.23)
  // A narrow cream border follows the curved lintel and jambs.
  archTrim(passage, doorCenter, 0.075, 0.003, 1.55, 2.435, 0.073, cream)
  archTrim(passage, doorCenter, 0.075, -0.306, 1.55, 2.435, 0.073, cream)
  box(passage, (frontEdge + backEdge) / 2, 3.04, -0.12, backEdge - frontEdge + 0.02, 0.10, 0.32, cream, 0.044)
}

function coaster(parent: THREE.Group, x: number, y: number, z: number, radius: number, color: Surface) {
  cylinder(parent, x, y, z, radius, radius * 0.98, 0.052, color)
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

  const display = (
    id: string, parent: THREE.Group, x: number, y: number, z: number, offset: number, scale = 1,
  ) => {
    const artwork = createGalleryArtwork(id)
    if (!artwork) return
    artwork.name = id
    artwork.position.set(x, y, z)
    // The room template is mirrored as a whole. Preserve the artwork's original handedness.
    artwork.scale.set(-scale, scale, scale)
    parent.add(artwork)
    const anchor = artwork.getWorldPosition(new THREE.Vector3())
    anchor.x *= -1
    anchor.y += offset * scale
    landmarks[id] = { object: artwork, anchor }
    keep.add(artwork)
    return artwork
  }

  // The two largest pieces retain their original positions and plinths.
  box(decor, -5.39, 0.536, 1.02, 1.46, 1.0, 1.24, sandstone, 0.048)
  box(decor, -5.39, 1.076, 1.02, 1.51, 0.083, 1.29, plaster, 0.031)
  display('tide-vessel', decor, -5.39, 1.12, 1.02, 0.56)

  box(decor, -3.04, 0.650, -0.23, 1.25, 1.23, 1.23, terracotta, 0.048)
  box(decor, -3.04, 1.301, -0.23, 1.30, 0.075, 1.28, plaster, 0.031)
  display('folded-form', decor, -3.04, 1.34, -0.23, 0.73)

  const shelves = group(back)
  shelves.name = 'gallery-floating-shelves'
  keep.add(shelves)
  const shelfX = -2.50
  const shelfWidth = 4.52
  for (const { y, depth, z } of [
    { y: 1.25, depth: 0.91, z: -2.60 },
    { y: 2.365, depth: 0.85, z: -2.64 },
  ]) {
    box(shelves, shelfX, y - 0.08, -3.034, shelfWidth - 0.29, 0.16, 0.145, wood, 0.024)
    box(shelves, shelfX, y, z, shelfWidth, 0.12, depth, paleWood, 0.039)
    box(shelves, shelfX, y + 0.036, z + depth / 2 - 0.015, shelfWidth - 0.09, 0.018, 0.032, cream, 0.007)
  }
  display('ash-bowl', back, -1.61, 1.311, -2.51, 0.19, 0.83)
  display('copper-cup', back, -3.92, 1.311, -2.49, 0.23, 1.10)
  display('reed-bottle', back, -1.42, 2.426, -2.58, 0.35, 1.08)
  display('blue-study', back, -4.16, 2.426, -2.59, 0.55, 0.88)

  const cabinet = group(decor, collectionCabinetX, 0.034, -2.704)
  cabinet.name = 'collection-cabinet'
  const caseBase = 0.43
  const roofY = 2.538
  const shelfY = 1.39
  const caseHeight = roofY - caseBase
  const caseCenter = (roofY + caseBase) / 2
  const cabinetWood = surface(0x956b51)
  const cabinetEdge = surface(0xbd926e)
  const cabinetLining = surface(0x73524b)
  box(cabinet, 0, 0.085, 0, 1.96, 0.17, 0.72, walnut, 0.038)
  box(cabinet, 0, 0.28, 0, 2.02, 0.33, 0.77, cabinetWood, 0.027)
  box(cabinet, 0, caseCenter, -0.33, 2.02, caseHeight, 0.105, cabinetLining, 0.02)
  for (const x of [-0.96, 0.96]) {
    box(cabinet, x, caseCenter, -0.252, 0.11, caseHeight, 0.20, cabinetWood, 0.028)
    box(cabinet, x, caseCenter, 0.31, 0.083, caseHeight, 0.083, cabinetEdge, 0.019)
    box(cabinet, x * 0.49, 0.28, 0.399, 0.86, 0.24, 0.024, cabinetEdge, 0.024)
    cylinder(cabinet, x * 0.49, 0.297, 0.427, 0.039, 0.039, 0.032, brass)
  }
  box(cabinet, 0, 0.485, 0, collectionCabinetWidth, 0.104, 0.804, cabinetEdge, 0.031)
  const glazing = new THREE.MeshStandardMaterial({
    color: 0xf0ddc2, transparent: true, opacity: 0.26, roughness: 0.25, depthWrite: false,
  })
  for (const y of [shelfY, roofY]) {
    const glass = group(cabinet, 0, y, 0)
    const panel = box(glass, 0, 0, 0, 1.97, 0.042, 0.65, glazing, 0.009, false)
    panel.raycast = () => undefined
    keep.add(glass)
    for (const z of [-0.36, 0.36]) box(cabinet, 0, y, z, collectionCabinetWidth, 0.074, 0.075, cabinetEdge, 0.016)
    for (const x of [-0.995, 0.995]) box(cabinet, x, y, 0, 0.078, 0.074, 0.69, cabinetEdge, 0.016)
  }
  box(cabinet, 0, shelfY + 0.053, -0.267, 1.90, 0.018, 0.022, brass, 0.007, false)
  box(cabinet, -0.35, 0.55, 0.065, 0.88, 0.031, 0.53, cabinetLining, 0.018)
  box(cabinet, 0.28, shelfY + 0.069, 0.050, 0.97, 0.031, 0.51, cabinetLining, 0.018)
  display('collection-amber', cabinet, -0.35, 0.566, 0.064, 0.25, 1.04)
  const shell = display('collection-shell', cabinet, 0.28, shelfY + 0.085, 0.08, 0.24, 1.05)
  if (shell) shell.rotation.y = 0.10
  cabinet.updateWorldMatrix(true, true)
  compact(cabinet, keep)
  keep.add(cabinet)

  // Each small ceramic sits on its own clear acrylic riser.
  const smallPlinth = group(decor, -1.42 - galleryTilePitch, 0, 2.88)
  smallPlinth.name = 'small-pottery-plinth'
  keep.add(smallPlinth)
  const plinthTop = 0.806
  box(smallPlinth, 0, 0.389, 0, 1.69, 0.71, 1.45, surface(0xd5ae91), 0.052)
  box(smallPlinth, 0, 0.775, 0, 1.75, 0.062, 1.51, plaster, 0.027)
  const acrylic = new THREE.MeshStandardMaterial({
    color: 0xc0e3e0, transparent: true, opacity: 0.28, roughness: 0.20, depthWrite: false,
  })
  const acrylicEdge = new THREE.MeshStandardMaterial({
    color: 0xd5eeeb, transparent: true, opacity: 0.69, roughness: 0.29, depthWrite: false,
  })
  for (const { id, x, z, width, depth, height, offset, scale = 1, yaw = 0 } of [
    { id: 'seed-pod', x: -0.39, z: -0.37, width: 0.47, depth: 0.49, height: 0.53, offset: 0.28 },
    {
      id: 'blue-flower-cup', x: 0.43, z: -0.16, width: 0.50, depth: 0.45, height: 0.31,
      offset: 0.66, scale: 0.27, yaw: 0.45,
    },
    { id: 'petal-dish', x: -0.08, z: 0.35, width: 0.58, depth: 0.51, height: 0.145, offset: 0.08 },
    {
      id: 'scaled-chain-cup', x: 0.49, z: 0.44, width: 0.43, depth: 0.40, height: 0.19,
      offset: 0.66, scale: 0.27, yaw: 0.31,
    },
  ]) {
    const riser = group(smallPlinth, x, plinthTop, z)
    const block = box(riser, 0, height / 2, 0, width, height, depth, acrylic, 0.012, false)
    const topRim = box(riser, 0, height - 0.012, 0, width + 0.012, 0.021, depth + 0.012, acrylicEdge, 0.009, false)
    for (const acrylicPiece of [block, topRim]) {
      acrylicPiece.receiveShadow = false
      // The clear display material must never intercept a click meant for the ceramic.
      acrylicPiece.raycast = () => undefined
    }
    keep.add(riser)
    const artwork = display(id, smallPlinth, x, plinthTop + height + 0.002, z, offset, scale)
    if (artwork) artwork.rotation.y = yaw
  }


}

type RegisterStudioObject = (id: string, parent: THREE.Group, x: number, z: number, y: number) => THREE.Group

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

function makeWheelBucket(wheel: THREE.Group) {
  const bucket = group(wheel, -0.23, 0.037, 1.16)
  bucket.name = 'Mint YETI bucket'
  bucket.rotation.y = -0.30
  const mint = surface(0x91d8c2, 0.54)
  const mintRim = surface(0xa8e5d0, 0.46)
  const rubber = surface(0x262828, 0.76)
  vessel(bucket, 0, 0, 0, [
    [0, 0], [0.192, 0], [0.216, 0.018], [0.220, 0.075], [0.245, 0.325],
    [0.245, 0.346], [0.278, 0.355], [0.295, 0.371], [0.290, 0.406],
    [0.256, 0.410], [0.270, 0.506], [0.295, 0.518], [0.295, 0.548], [0, 0.548],
  ], mint)
  ring(bucket, 0, 0.537, 0, 0.285, 0.012, mintRim)
  vessel(bucket, 0, 0.541, 0, [
    [0, 0], [0.282, 0], [0.292, 0.014], [0.281, 0.029], [0.278, 0.074],
    [0.269, 0.096], [0.246, 0.109], [0, 0.113],
  ], rubber)
  for (const side of [-1, 1]) {
    const button = cylinder(bucket, side * 0.279, 0.372, 0.007, 0.035, 0.035, 0.018, rubber, 16)
    button.rotation.z = Math.PI / 2
  }
  const strap = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.296, 0.386, 0.004), new THREE.Vector3(-0.277, 0.289, 0.161),
    new THREE.Vector3(-0.14, 0.225, 0.271), new THREE.Vector3(0.085, 0.240, 0.272),
    new THREE.Vector3(0.237, 0.305, 0.173), new THREE.Vector3(0.296, 0.386, 0.004),
  ])
  const strapGeometry = new THREE.PlaneGeometry(1, 1, 24, 1)
  const corners = strapGeometry.attributes.position
  for (let i = 0; i < corners.count; i++) {
    const point = strap.getPoint(corners.getX(i) + 0.5)
    corners.setXYZ(i, point.x, point.y + corners.getY(i) * 0.041, point.z)
  }
  strapGeometry.computeVertexNormals()
  mesh(bucket, strapGeometry, new THREE.MeshStandardMaterial({ color: 0x222223, side: THREE.DoubleSide }), 0, 0, 0)
  rod(bucket, [-0.161, 0.233, 0.269], [-0.016, 0.229, 0.286], 0.026, rubber)
  illustration(bucket, 0, 0.463, 0.270, 0.17, 0.047, (ctx) => {
    ctx.translate(256, 0)
    ctx.scale(-1, 1)
    ctx.fillStyle = '#222526'
    ctx.fillRect(1, 8, 254, 240)
    ctx.fillStyle = '#e4e2d7'
    ctx.font = '900 126px system-ui'
    ctx.textAlign = 'center'
    ctx.fillText('YETI', 128, 172, 220)
  })
  return bucket
}

function makeBrentTabletop(wheel: THREE.Group, frontZ: number, material: Surface) {
  const table = group(wheel)
  table.name = 'brent-cxc-tabletop'
  const outline = new THREE.Shape()
  // Trace in the X/-Z plane, starting at the narrow operator edge.
  outline.moveTo(-0.425, -frontZ)
  outline.lineTo(0.425, -frontZ)
  outline.quadraticCurveTo(0.484, -frontZ, 0.491, -frontZ + 0.062)
  outline.lineTo(0.627, 0.419)
  outline.quadraticCurveTo(0.655, 0.486, 0.655, 0.568)
  outline.lineTo(0.655, 0.707)
  outline.quadraticCurveTo(0.655, 0.775, 0.590, 0.775)
  outline.lineTo(-0.590, 0.775)
  outline.quadraticCurveTo(-0.655, 0.775, -0.655, 0.707)
  outline.lineTo(-0.655, 0.568)
  outline.quadraticCurveTo(-0.655, 0.486, -0.627, 0.419)
  outline.lineTo(-0.491, -frontZ + 0.062)
  outline.quadraticCurveTo(-0.484, -frontZ, -0.425, -frontZ)
  outline.closePath()

  const body = new THREE.ExtrudeGeometry(outline, {
    depth: 0.114, bevelSegments: 2, bevelSize: 0.013, bevelThickness: 0.013, curveSegments: 9,
  })
  body.rotateX(-Math.PI / 2)
  mesh(table, body, material, 0, 0.678, 0)

  const lipOutline = outline.clone()
  const inset = new THREE.Path(outline.getPoints(9).map((point) => point.multiply(new THREE.Vector2(0.953, 0.963))))
  lipOutline.holes.push(inset)
  const lip = new THREE.ExtrudeGeometry(lipOutline, { depth: 0.014, bevelEnabled: false, curveSegments: 9 })
  lip.rotateX(-Math.PI / 2)
  mesh(table, lip, surface(0x292c2c, 0.49, 0.11), 0, 0.804, 0)
  return table
}

function makeWheel(
  decor: THREE.Group,
  register: RegisterStudioObject,
  keep: Set<THREE.Object3D>,
  back: THREE.Group,
) {
  const wheel = register('wheel', decor, 1.66, -1.65, 1.23)
  // The operator faces the rear window, with the pedal and seat on the room side.
  wheel.rotation.y = -0.13
  const black = surface(0x222425, 0.5, 0.13)
  const splashPan = surface(0x181b1c, 0.43)
  const charcoal = surface(0x343737, 0.55, 0.16)
  const aluminum = surface(0xc4c1b4, 0.43, 0.31)
  const frontZ = 0.608
  const headX = -0.035
  const headZ = 0.078
  keep.add(makeBrentTabletop(wheel, frontZ, black))

  const legs = group(wheel)
  legs.name = 'brent-cxc-legs'
  keep.add(legs)
  for (const [x, z] of [[0, 0.49], [-0.53, -0.63], [0.53, -0.63]]) {
    rod(legs, [x, 0.74, z], [x, 0.073, z], 0.068, black)
    cylinder(legs, x, 0.056, z, 0.080, 0.083, 0.042, charcoal, 16)
  }
  cylinder(wheel, headX, 0.555, headZ - 0.108, 0.18, 0.16, 0.22, black, 24)
  cylinder(wheel, headX, 0.442, headZ - 0.108, 0.167, 0.155, 0.052, aluminum, 24)
  illustration(wheel, 0, 0.749, frontZ + 0.016, 0.48, 0.084, (ctx) => {
    ctx.translate(256, 0)
    ctx.scale(-1, 1)
    ctx.fillStyle = '#1b2220'
    ctx.fillRect(0, 0, 256, 256)
    ctx.fillStyle = '#d9ba65'
    ctx.font = 'italic 800 156px system-ui'
    ctx.fillText('brent', 9, 181, 145)
    ctx.font = '800 123px system-ui'
    ctx.fillText('CXC', 169, 177, 79)
  })

  const controller = group(wheel, -0.501, 0.632, -0.18)
  controller.rotation.y = -1.43
  box(controller, 0, 0, 0, 0.43, 0.18, 0.16, black, 0.025)
  box(controller, 0, 0, 0.088, 0.37, 0.119, 0.012, charcoal, 0.011)
  for (const x of [-0.11, -0.029]) box(controller, x, -0.004, 0.105, 0.021, 0.048, 0.027, aluminum, 0.006)
  box(controller, 0.071, 0.031, 0.102, 0.023, 0.020, 0.012, surface(0x76936b), 0.007)

  vessel(wheel, headX, 0.814, headZ, [
    [0, 0], [0.49, 0], [0.54, 0.027], [0.562, 0.147], [0.583, 0.16],
    [0.575, 0.177], [0.548, 0.176], [0.535, 0.145], [0.514, 0.066],
    [0.470, 0.041], [0, 0.04],
  ], splashPan)
  ring(wheel, headX, 0.988, headZ, 0.560, 0.018, charcoal)
  for (const side of [-1, 1]) {
    box(wheel, headX + side * 0.56, 0.931, headZ, 0.061, 0.113, 0.061, splashPan, 0.014)
  }
  cylinder(wheel, headX, 0.867, headZ, 0.498, 0.48, 0.033, splashPan, 28)
  cylinder(wheel, headX, 0.912, headZ, 0.420, 0.395, 0.068, aluminum, 32)
  for (const radius of [0.296, 0.346, 0.383, 0.404]) {
    ring(wheel, headX, 0.947, headZ, radius, 0.002, surface(0xa9a89d, 0.57, 0.28))
  }
  for (const side of [-1, 1]) cylinder(wheel, headX + side * 0.316, 0.95, headZ, 0.018, 0.018, 0.021, aluminum, 12)
  vessel(wheel, headX, 0.952, headZ, [
    [0, 0], [0.149, 0], [0.195, 0.012], [0.237, 0.04], [0.249, 0.060],
    [0.249, 0.066], [0.236, 0.066], [0.225, 0.046], [0.175, 0.018], [0, 0.013],
  ], surface(0x86b6a8, 0.32))
  vessel(wheel, 0.423, 0.819, -0.507, [
    [0, 0], [0.124, 0], [0.162, 0.027], [0.171, 0.082], [0.147, 0.162],
    [0.149, 0.172], [0.131, 0.172], [0.132, 0.139], [0.144, 0.085], [0.116, 0.024], [0, 0.021],
  ], surface(0xc3a18b, 0.36))

  const bucket = makeWheelBucket(wheel)
  const seatedForward = new THREE.Vector3(headX - bucket.position.x, 0, headZ - bucket.position.z).normalize()
  // The room's X reflection reverses the operator's local handedness.
  const seatedRight = new THREE.Vector3(seatedForward.z, 0, -seatedForward.x)
  const footPosition = bucket.position.clone().addScaledVector(seatedForward, 0.397).addScaledVector(seatedRight, 0.31)
  const pedal = group(wheel, footPosition.x, 0.037, footPosition.z)
  pedal.name = 'brent-cxc-foot-pedal'
  pedal.rotation.y = Math.atan2(-seatedForward.x, -seatedForward.z)
  box(pedal, 0, 0.028, 0, 0.22, 0.048, 0.39, black, 0.023)
  const tread = group(pedal, 0, 0.059, 0)
  tread.rotation.x = -0.17
  box(tread, 0, 0.018, 0, 0.19, 0.044, 0.344, charcoal, 0.023)
  for (let line = 0; line < 5; line++) {
    box(tread, 0, 0.043, -0.111 + 0.047 * line, 0.113, 0.006, 0.012, aluminum, 0.003, false)
  }
  rod(pedal, [0, 0.041, -0.176], [0, 0.041, -0.211], 0.016, black)
  pedal.updateMatrix()
  const pedalTip = new THREE.Vector3(0, 0.041, -0.209).applyMatrix4(pedal.matrix)

  const cords = group(wheel)
  cords.name = 'brent-cxc-cords'
  keep.add(cords)
  const pedalCord = surface(0x343535, 0.74)
  const powerCord = surface(0x292a2b, 0.75)
  const pedalPort = rod(cords, [-0.546, 0.552, -0.112], [-0.558, 0.517, -0.108], 0.016, charcoal)
  pedalPort.name = 'brent-controller-pedal-port'
  const powerPort = rod(cords, [-0.543, 0.552, -0.292], [-0.556, 0.517, -0.306], 0.018, charcoal)
  powerPort.name = 'brent-controller-power-port'
  const pedalPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.557, 0.521, -0.108), new THREE.Vector3(-0.579, 0.409, -0.096),
    new THREE.Vector3(-0.598, 0.201, -0.042), new THREE.Vector3(-0.624, 0.062, 0.065),
    new THREE.Vector3(-0.641, 0.057, 0.254), new THREE.Vector3(-0.616, 0.059, 0.399), pedalTip,
  ])
  const pedalLead = mesh(cords, new THREE.TubeGeometry(pedalPath, 32, 0.010, 7, false), pedalCord, 0, 0, 0)
  pedalLead.name = 'brent-cxc-pedal-cable'

  const up = new THREE.Vector3(0, 1, 0)
  const roomToWheel = (x: number, y: number, z: number) => (
    new THREE.Vector3(x, y, z).sub(wheel.position).applyAxisAngle(up, -wheel.rotation.y)
  )
  const outlet = group(back, 1.20, 0.272, -3.107)
  outlet.name = 'brent-cxc-wall-outlet'
  keep.add(outlet)
  box(outlet, 0, 0, 0, 0.086, 0.124, 0.025, cream, 0.010)
  for (const x of [-0.014, 0.014]) box(outlet, x, 0.028, 0.014, 0.008, 0.024, 0.005, charcoal, 0.002)
  box(outlet, 0, -0.025, 0.030, 0.054, 0.043, 0.036, black, 0.009)
  rod(outlet, [0, -0.037, 0.034], [0, -0.065, 0.034], 0.014, black)
  // When the rear wall is cut away, leave only the portion resting on the floor.
  const risingLead = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.211, 0.184), new THREE.Vector3(0, -0.199, 0.153),
    new THREE.Vector3(0, -0.164, 0.136), new THREE.Vector3(0, -0.093, 0.127),
    new THREE.Vector3(0, -0.063, 0.034),
  ])
  mesh(outlet, new THREE.TubeGeometry(risingLead, 19, 0.012, 7, false), powerCord, 0, 0, 0)
  const powerPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.555, 0.521, -0.305), new THREE.Vector3(-0.598, 0.408, -0.352),
    new THREE.Vector3(-0.642, 0.187, -0.483), new THREE.Vector3(-0.663, 0.063, -0.559),
    new THREE.Vector3(-0.676, 0.059, -0.734), roomToWheel(1.20, 0.059, -2.755),
    roomToWheel(1.20, 0.061, -2.925),
  ])
  const powerLead = mesh(cords, new THREE.TubeGeometry(powerPath, 40, 0.012, 7, false), powerCord, 0, 0, 0)
  powerLead.name = 'brent-cxc-power-cable'

  bucket.updateWorldMatrix(true, true)
  compact(bucket, keep)
  keep.add(bucket)
}

function makeKiln(
  decor: THREE.Group,
  register: RegisterStudioObject,
) {
  const kiln = register('kiln', decor, 6.20, -0.94, 1.72)
  kiln.rotation.y = 0.08
  const steel = surface(0xabb2b2, 0.37, 0.36)
  const brushed = surface(0xc1c7c3, 0.4, 0.32)
  const bright = surface(0xcad0cc, 0.33, 0.44)
  const frame = surface(0x777f7e, 0.49, 0.31)
  const firebrick = surface(0xd4be9d, 0.91)
  const red = surface(0x9f352d, 0.53)
  const darkRed = surface(0x762c2b, 0.59)
  const controller = surface(0x3b3834, 0.59)

  for (const x of [-0.45, 0.45]) {
    for (const z of [-0.42, 0.42]) {
      rod(kiln, [x, 0.30, z], [x * 1.14, 0.066, z * 1.17], 0.054, frame)
      cylinder(kiln, x * 1.14, 0.052, z * 1.17, 0.083, 0.086, 0.035, frame, 12)
    }
    box(kiln, x, 0.238, 0, 0.103, 0.09, 1.01, frame, 0.019)
  }
  cylinder(kiln, 0, 0.29, 0, 0.66, 0.6, 0.102, frame, 10)

  for (const [index, height] of [0.522, 0.903, 1.284].entries()) {
    cylinder(kiln, 0, height, 0, 0.682, 0.682, 0.36, index === 1 ? brushed : steel, 10)
    cylinder(kiln, 0, height - 0.176, 0, 0.698, 0.698, 0.038, bright, 10)
    cylinder(kiln, 0, height + 0.174, 0, 0.70, 0.70, 0.031, frame, 10)
  }

  cylinder(kiln, 0, 1.517, 0, 0.695, 0.708, 0.106, bright, 10)
  cylinder(kiln, 0, 1.575, 0, 0.662, 0.675, 0.036, firebrick, 10)
  box(kiln, 0, 1.583, -0.606, 0.31, 0.113, 0.18, frame, 0.031)
  for (const x of [-0.110, 0.110]) {
    box(kiln, x, 1.619, 0.43, 0.062, 0.069, 0.091, bright, 0.014)
    rod(kiln, [x, 1.623, 0.435], [x, 1.70, 0.487], 0.024, frame)
  }
  box(kiln, 0, 1.702, 0.487, 0.27, 0.043, 0.058, darkRed, 0.021)

  box(kiln, 0.07, 0.912, 0.605, 0.326, 1.107, 0.233, darkRed, 0.033)
  box(kiln, 0.07, 0.909, 0.730, 0.288, 1.068, 0.050, red, 0.020)
  const touchscreen = group(kiln, 0.07, 1.167, 0.76)
  touchscreen.rotation.x = -0.07
  box(touchscreen, 0, 0, 0, 0.245, 0.345, 0.036, surface(0x929996, 0.48), 0.026)
  box(touchscreen, 0, 0, 0.024, 0.208, 0.303, 0.010, controller, 0.013)
  illustration(touchscreen, 0, 0, 0.030, 0.188, 0.275, (ctx) => {
    // Reverse the artwork once because the assembled room mirrors X.
    ctx.translate(256, 0)
    ctx.scale(-1, 1)
    const glass = ctx.createLinearGradient(0, 0, 0, 256)
    glass.addColorStop(0, '#536c80')
    glass.addColorStop(1, '#233b49')
    ctx.fillStyle = glass
    ctx.fillRect(0, 0, 256, 256)
    ctx.fillStyle = '#92c9aa'
    ctx.fillRect(30, 32, 44, 12)
    ctx.fillStyle = '#e8eef1'
    ctx.font = 'bold 92px system-ui'
    ctx.textAlign = 'center'
    ctx.fillText('72°', 128, 154)
    ctx.fillStyle = '#6b9f84'
    ctx.fillRect(52, 195, 152, 23)
  })

  for (const y of [0.514, 0.901, 1.284]) {
    const fitting = cylinder(kiln, -0.33, y, 0.565, 0.045, 0.050, 0.058, frame, 12)
    fitting.rotation.set(Math.PI / 2, 0, 0.29)
    const plug = cylinder(kiln, -0.356, y, 0.612, 0.029, 0.037, 0.073, firebrick, 10)
    plug.rotation.set(Math.PI / 2, 0, 0.29)
    box(kiln, 0.40, y, 0.503, 0.074, 0.112, 0.053, bright, 0.012)
  }
}

function makeThrowingBats(decor: THREE.Group) {
  // All four throwing bats stand against the back stretch of the Studio partition, behind the arch.
  for (const [x, z, radius, lean, tone] of [
    [0.252, -2.80, 0.235, 0.43, 0xb6895c],
    [0.261, -2.30, 0.258, 0.41, 0x7e674f],
    [0.272, -1.77, 0.266, 0.44, 0xa68260],
    [0.247, -1.27, 0.218, 0.43, 0xc79f72],
  ]) {
    const bat = group(decor, x, radius * Math.cos(lean) + 0.051, z)
    bat.name = 'throwing-bat'
    bat.rotation.z = -Math.PI / 2 + lean
    cylinder(bat, 0, 0, 0, radius, radius, 0.043, surface(tone, 0.78), 32)
    for (const pinZ of [-0.105, 0.105]) {
      cylinder(bat, 0, 0.023, pinZ, 0.016, 0.016, 0.006, surface(0x564439), 10)
    }
  }
}

function makeSitStandDesk(decor: THREE.Group, register: RegisterStudioObject, keep: Set<THREE.Object3D>) {
  const desktopWidth = 2.36
  const desktopDepth = 1.14
  const cornerInset = 0.03
  const desk = register('workbench', decor, desktopDepth / 2 + cornerInset,
    floorBackZ + floorDepth - desktopWidth / 2 - cornerInset, 1.43)
  desk.rotation.y = Math.PI / 2
  const rail = surface(0x686f6c, 0.49, 0.21)
  const column = surface(0x8c9693, 0.45, 0.22)
  const lift = surface(0xa8aea8, 0.43, 0.24)
  const slate = surface(0x474e4c, 0.54)
  const desktop = surface(0xe4dfce, 0.52)

  for (const x of [-0.91, 0.91]) {
    box(desk, x, 0.069, 0, 0.155, 0.070, 0.97, rail, 0.030)
    for (const z of [-0.41, 0.41]) {
      box(desk, x, 0.041, z, 0.124, 0.021, 0.112, slate, 0.009)
    }
    box(desk, x, 0.279, 0, 0.161, 0.465, 0.113, rail, 0.018)
    box(desk, x, 0.567, 0, 0.132, 0.342, 0.088, column, 0.012)
    box(desk, x, 0.817, 0, 0.106, 0.305, 0.067, lift, 0.009)
    box(desk, x, 0.916, -0.018, 0.250, 0.101, 0.71, rail, 0.021)
  }
  box(desk, 0, 0.931, -0.111, 1.87, 0.101, 0.163, rail, 0.021)
  box(desk, 0, 0.885, -0.252, 1.46, 0.093, 0.245, slate, 0.022)
  box(desk, 0, 1.021, 0, desktopWidth, 0.11, desktopDepth, desktop, 0.040).name = 'standing-desk-top'
  box(desk, -0.82, 0.934, 0.521, 0.280, 0.059, 0.113, slate, 0.017)
  for (const x of [-0.857, -0.782]) {
    box(desk, x, 0.935, 0.582, 0.032, 0.019, 0.010, lift, 0.004, false)
  }

  const computer = createStudioSetup()
  computer.position.set(0, 1.076, 0)
  desk.add(computer)
  const chair = createAeronChair()
  chair.position.set(-0.28, 0, 1.08)
  chair.rotation.y = Math.PI
  desk.add(chair)
  chair.updateWorldMatrix(true, true)
  compact(chair, keep)
  keep.add(chair)
  return computer.updateLighting
}

function makeIsland(decor: THREE.Group, register: RegisterStudioObject) {
  const islandX = 3.86
  const islandZ = 0.65
  const workHeight = 1.265
  const island = group(decor, islandX, 0, islandZ)
  island.name = 'vadholma-island'
  const paintedWood = surface(0x292b28, 0.72)
  const slat = surface(0x353632, 0.69)
  const steel = surface(0x242724, 0.49, 0.24)
  const hook = surface(0x41453f, 0.40, 0.27)
  const oak = surface(0xc99459, 0.66)

  for (const x of [-1.085, 1.085]) {
    for (const z of [-0.627, 0.627]) {
      box(island, x, 0.601, z, 0.105, 1.128, 0.107, paintedWood, 0.019)
    }
    for (const y of [0.264, 0.669, 1.112]) {
      box(island, x, y, 0, 0.103, 0.113, 1.161, paintedWood, 0.018)
    }
  }
  for (const z of [-0.627, 0.627]) {
    box(island, 0, 1.105, z, 2.06, 0.143, 0.106, paintedWood, 0.019)
  }
  box(island, 0, 0.696, -0.305, 2.053, 0.985, 0.084, paintedWood, 0.011)

  for (const y of [0.276, 0.681]) {
    for (const z of [-0.28, 0.632]) {
      box(island, 0, y, z, 2.088, 0.111, 0.082, paintedWood, 0.017)
    }
    for (let index = 0; index < 15; index++) {
      box(island, -0.975 + index * 0.139, y + 0.024, 0.17, 0.103, 0.051, 0.902, slat, 0.007)
    }
  }

  box(island, 0, workHeight - 0.072, 0, 2.42, 0.144, 1.50, oak, 0.040)
  const grainTones = [surface(0xc39055), surface(0xd3a368), surface(0xbc894f)]
  for (let row = 0; row < 28; row++) {
    const x = -0.98 + (row * 149 % 198) / 100
    const z = -0.655 + (row * 59 % 126) / 100
    box(island, x, workHeight + 0.001, z, 0.09 + row % 5 * 0.015, 0.002, 0.009, grainTones[row % 3], 0, false)
  }

  // The VADHOLMA rack bolts to the outer sides with a rounded outer tube and a straight hook rail.
  const rackZ = -0.29
  const top = 2.54
  const shoulder = top - 0.17
  const left = -1.186
  const right = 1.186
  const rack = new THREE.CurvePath<THREE.Vector3>()
  const point = (x: number, y: number) => new THREE.Vector3(x, y, rackZ)
  rack.add(new THREE.QuadraticBezierCurve3(point(left + 0.133, 0.70), point(left, 0.70), point(left, 0.853)))
  rack.add(new THREE.LineCurve3(point(left, 0.853), point(left, shoulder)))
  rack.add(new THREE.QuadraticBezierCurve3(point(left, shoulder), point(left, top), point(left + 0.17, top)))
  rack.add(new THREE.LineCurve3(point(left + 0.17, top), point(right - 0.17, top)))
  rack.add(new THREE.QuadraticBezierCurve3(point(right - 0.17, top), point(right, top), point(right, shoulder)))
  rack.add(new THREE.LineCurve3(point(right, shoulder), point(right, 0.853)))
  rack.add(new THREE.QuadraticBezierCurve3(point(right, 0.853), point(right, 0.70), point(right - 0.133, 0.70)))
  mesh(island, new THREE.TubeGeometry(rack, 56, 0.033, 8, false), steel, 0, 0, 0)
  const railY = 2.267
  rod(island, [-1.235, railY, rackZ + 0.04], [1.235, railY, rackZ + 0.04], 0.029, steel)
  for (const x of [-0.96, -0.76, -0.56, -0.24, 0.18, 0.73, 0.94]) {
    const hanging = mesh(island, new THREE.TorusGeometry(0.036, 0.008, 6, 12, Math.PI * 1.56),
      hook, x, railY - 0.066, rackZ + 0.045)
    hanging.rotation.y = Math.PI / 2
    hanging.rotation.z = 0.58
  }

  vessel(island, -0.55, 0.331, 0.13, bowlProfile, surface(0xb8ad8e, 0.7), 0.47)
  vessel(island, 0.55, 0.736, 0.18, jarProfile, surface(0x867b6a, 0.74), 0.42)

  const tools = register('tools', decor, islandX - 0.69, islandZ + 0.22, workHeight + 0.25)
  coaster(tools, 0, workHeight + 0.018, 0, 0.154, surface(0xc28663))
  vessel(tools, 0, workHeight + 0.044, 0, cupProfile, sage, 0.72)
  brush(tools, 0.011, workHeight + 0.173, 0.033, 0.38, 0.40, cream)
  brush(tools, -0.010, workHeight + 0.163, -0.035, -0.29, 0.37, walnut)
  brush(tools, -0.019, workHeight + 0.172, 0.022, 0.035, 0.42, clayRed)
  box(tools, 0.259, workHeight + 0.030, 0.031, 0.21, 0.059, 0.145, surface(0xd7ad6c), 0.025)
  const trimmer = group(tools, -0.235, workHeight + 0.014, 0.193)
  trimmer.rotation.y = 0.50
  box(trimmer, 0, 0, 0, 0.173, 0.028, 0.035, walnut, 0.011)
  const blade = mesh(trimmer, new THREE.TorusGeometry(0.041, 0.0065, 6, 14), brass, 0.118, 0, 0)
  blade.rotation.x = Math.PI / 2
  blade.scale.y = 0.66
  const rib = box(tools, 0.113, workHeight + 0.012, 0.238, 0.157, 0.023, 0.105, paleWood, 0.011)
  rib.rotation.y = -0.30

  addIslandSketchbook(decor, register, islandX + 0.40, islandZ + 0.20, workHeight)
}

function addIslandSketchbook(
  decor: THREE.Group, register: RegisterStudioObject, x: number, z: number, workHeight: number,
) {
  const sketch = register('sketchbook', decor, x, z, workHeight + 0.09)
  const book = group(sketch, 0, workHeight + 0.033, 0.025)
  book.rotation.y = 0.14
  box(book, 0, 0, 0, 0.728, 0.057, 0.51, surface(0x8c5446), 0.025)
  for (const direction of [-1, 1]) {
    const pages = box(book, 0.169 * direction, 0.037, 0, 0.338, 0.044, 0.461, cream, 0.021)
    pages.rotation.z = 0.07 * direction
  }
  box(book, 0, 0.051, 0, 0.015, 0.009, 0.404, surface(0xb69068), 0.003, false)
  const drawing = ring(book, -0.146, 0.067, -0.040, 0.073, 0.005, surface(0x8a745d))
  drawing.scale.y = 0.68
  for (let line = 0; line < 4; line++) {
    box(book, 0.155, 0.062, -0.128 + 0.067 * line, 0.167 - 0.022 * (line % 2), 0.002, 0.009,
      surface(0xb48d66), 0, false)
  }
  const pencil = group(book, 0.254, 0.069, 0.069)
  pencil.rotation.y = -0.34
  const pencilBody = cylinder(pencil, 0, 0, 0, 0.016, 0.016, 0.322, sage, 6)
  pencilBody.rotation.x = Math.PI / 2
  const pencilTip = cylinder(pencil, 0, 0, 0.176, 0.003, 0.016, 0.034, walnut, 6)
  pencilTip.rotation.x = Math.PI / 2
}

function studio(decor: THREE.Group, register: RegisterStudioObject, keep: Set<THREE.Object3D>, back: THREE.Group) {
  makeWheel(decor, register, keep, back)
  makeKiln(decor, register)
  makeThrowingBats(decor)
  makeIsland(decor, register)
  return makeSitStandDesk(decor, register, keep)
}

// Merge material-sharing details within a static layer while preserving each interactive object.

function compact(layer: THREE.Group, keep: Set<THREE.Object3D>) {
  const buckets = new Map<string, { material: THREE.Material; parts: THREE.Mesh[] }>()
  const collect = (object: THREE.Object3D) => {
    if (object !== layer && keep.has(object)) return
    // Preserve draw-time winding and rotations in independently mirrored models.
    if (object !== layer && object.scale.x * object.scale.y * object.scale.z < 0) return
    if (object instanceof THREE.InstancedMesh) return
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
  floor: THREE.Group
  cutawayWalls: { back: THREE.Group; left: THREE.Group; right: THREE.Group }
  floorCenterZ: number
  animatePond: (seconds: number) => void
  animateStudio: (seconds: number) => void
  setFoodLevel: (level: number) => void
  setWaterLevel: (level: number) => void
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
  const pond = createPondView()
  const view = new THREE.MeshBasicMaterial({ map: pond.texture, toneMapped: false })
  foundation(base)
  shell(cutawayWalls.back, cutawayWalls.right, divider, view)
  gallery(galleryDecor, cutawayWalls.back, landmarks, keep)
  const foodBowl = createMinnieFoodBowl()
  const waterBowl = createMinnieWaterBowl()
  for (const [id, bowl, { x, z }] of [
    [minnieFoodBowlId, foodBowl, minnieBowlPositions.food],
    [minnieWaterBowlId, waterBowl, minnieBowlPositions.water],
  ] as const) {
    bowl.object.name = id
    bowl.object.position.set(-x, 0.043, z)
    galleryDecor.add(bowl.object)
    landmarks[id] = { object: bowl.object, anchor: new THREE.Vector3(x, 0.23, z) }
    keep.add(bowl.object)
  }
  const chinchillaCage = createChinchillaCage()
  chinchillaCage.name = 'chinchilla-cage'
  // Align the furthest post and latch with the exposed Studio plank edges.
  const cageBounds = new THREE.Box3().setFromObject(chinchillaCage, true)
  chinchillaCage.position.set(7.39 - cageBounds.max.x, 0, floorBackZ + floorDepth - 0.009 - cageBounds.max.z)
  studioDecor.add(chinchillaCage)
  keep.add(chinchillaCage)
  const mat = createMinnieMat()
  studioDecor.add(mat)
  keep.add(mat)
  const animateStudio = studio(studioDecor, register, keep, cutawayWalls.back)

  root.updateMatrixWorld(true)
  for (const layer of [base, galleryDecor, studioDecor, divider, ...Object.values(cutawayWalls), ...studioObjects]) {
    compact(layer, keep)
  }

  root.scale.x = -1
  return {
    root, landmarks, floor: base, cutawayWalls, floorCenterZ,
    animatePond: pond.animate, animateStudio, setFoodLevel: foodBowl.setLevel, setWaterLevel: waterBowl.setLevel,
  }
}
