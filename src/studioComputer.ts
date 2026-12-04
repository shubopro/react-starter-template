import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { sampleStudioRainbow, studioRainbowShift, studioRainbowSpan } from './studioRainbow'

type Material = THREE.Material
type Point = [x: number, y: number, z: number]
type Plan = [x: number, z: number][]

const tau = Math.PI * 2

function part(parent: THREE.Group, x = 0, y = 0, z = 0) {
  const group = new THREE.Group()
  group.position.set(x, y, z)
  parent.add(group)
  return group
}

function solid(color: number, roughness = 0.62, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness })
}

function addMesh(
  parent: THREE.Group, geometry: THREE.BufferGeometry, material: Material,
  x = 0, y = 0, z = 0, castShadow = true,
) {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.castShadow = castShadow
  mesh.receiveShadow = material instanceof THREE.MeshStandardMaterial
  parent.add(mesh)
  return mesh
}

function block(
  parent: THREE.Group, x: number, y: number, z: number,
  width: number, height: number, depth: number, material: Material, radius = 0.004,
) {
  const geometry = radius > 0
    ? new RoundedBoxGeometry(width, height, depth, 1, Math.min(radius, width / 2, height / 2, depth / 2))
    : new THREE.BoxGeometry(width, height, depth)
  return addMesh(parent, geometry, material, x, y, z)
}

function facing(
  parent: THREE.Group, x: number, y: number, z: number,
  width: number, height: number, material: Material,
) {
  return addMesh(parent, new THREE.PlaneGeometry(width, height), material, x, y, z, false)
}

function cylinderFront(
  parent: THREE.Group, x: number, y: number, z: number, radius: number, depth: number,
  material: Material, segments = 16,
) {
  const geometry = new THREE.CylinderGeometry(radius, radius, depth, segments)
  geometry.rotateX(Math.PI / 2)
  return addMesh(parent, geometry, material, x, y, z)
}

function tube(parent: THREE.Group, points: Point[], radius: number, material: Material) {
  const curve = new THREE.CatmullRomCurve3(points.map((data) => new THREE.Vector3(...data)))
  return addMesh(parent, new THREE.TubeGeometry(curve, 20, radius, 7, false), material)
}

function panelBeam(
  parent: THREE.Group, start: [number, number], end: [number, number],
  y: number, height: number, depth: number, material: Material,
) {
  const dx = end[0] - start[0]
  const dz = end[1] - start[1]
  const beam = block(parent, (start[0] + end[0]) / 2, y, (start[1] + end[1]) / 2,
    Math.hypot(dx, dz), height, depth, material, 0.002)
  beam.rotation.y = -Math.atan2(dz, dx)
  return beam
}

function planShape(plan: Plan, holes: Plan[] = []) {
  const shape = new THREE.Shape(plan.map(([x, z]) => new THREE.Vector2(x, -z)))
  for (const hole of holes) shape.holes.push(new THREE.Path(hole.map(([x, z]) => new THREE.Vector2(x, -z))))
  return shape
}

function casePlate(parent: THREE.Group, outline: Plan, y: number, height: number, material: Material, holes?: Plan[]) {
  const shape = planShape(outline, holes)
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false })
  geometry.rotateX(-Math.PI / 2)
  addMesh(parent, geometry, material, 0, y, 0)
}

function art(
  width: number, height: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  fallback: number, mirror = true,
) {
  const material = new THREE.MeshBasicMaterial({ color: fallback, toneMapped: false })
  if (typeof document === 'undefined') return material
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return material

  // Glass-tower orientation cancels the room mirror. The monitor retains it.
  if (mirror) {
    ctx.translate(width, 0)
    ctx.scale(-1, 1)
  }
  draw(ctx, width, height)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  material.color.setHex(0xffffff)
  material.map = map
  return material
}

function rogMark(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, color: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(-36, 12)
  ctx.lineTo(-5, -8)
  ctx.quadraticCurveTo(13, -18, 42, -10)
  ctx.lineTo(30, -3)
  ctx.quadraticCurveTo(14, -7, 0, 1)
  ctx.lineTo(-34, 16)
  ctx.lineTo(-16, 16)
  ctx.lineTo(3, 8)
  ctx.lineTo(1, 14)
  ctx.lineTo(-18, 21)
  ctx.lineTo(-41, 21)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

const movieWidth = 480
const movieHeight = 200
const pondLine = 110

function duskScenery(ctx: CanvasRenderingContext2D) {
  const sky = ctx.createLinearGradient(0, 0, 0, pondLine)
  sky.addColorStop(0, '#171f39')
  sky.addColorStop(0.56, '#493f6c')
  sky.addColorStop(1, '#ce889b')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, movieWidth, pondLine)

  const moon = ctx.createRadialGradient(348, 50, 9, 348, 50, 44)
  moon.addColorStop(0, '#ffe7bd')
  moon.addColorStop(0.30, '#e9a29a7c')
  moon.addColorStop(1, '#e9a29a00')
  ctx.fillStyle = moon
  ctx.fillRect(304, 6, 88, 88)
  ctx.fillStyle = '#ffe1b2'
  ctx.beginPath()
  ctx.arc(348, 50, 13, 0, tau)
  ctx.fill()

  for (const [index, color] of ['#a16d88', '#735b83', '#55496c'].entries()) {
    const rise = index * 7
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(-10, 92 + rise)
    ctx.bezierCurveTo(44, 37 + rise, 93, 71 + rise, 141, 85 + rise)
    ctx.bezierCurveTo(191, 101 + rise, 219, 65 + rise, 280, 84 + rise)
    ctx.bezierCurveTo(332, 101 + rise, 394, 73 + rise, 490, 89 + rise)
    ctx.lineTo(490, pondLine)
    ctx.lineTo(-10, pondLine)
    ctx.fill()
  }

  const water = ctx.createLinearGradient(0, pondLine, 0, movieHeight)
  water.addColorStop(0, '#9c697f')
  water.addColorStop(0.48, '#505477')
  water.addColorStop(1, '#262f4a')
  ctx.fillStyle = water
  ctx.fillRect(0, pondLine, movieWidth, movieHeight - pondLine)

  ctx.strokeStyle = '#232840'
  ctx.lineWidth = 1.5
  for (let i = 0; i < 9; i++) {
    const x = i < 5 ? 8 + i * 11 : 431 + (i - 5) * 13
    const height = 7 + i * 13 % 30
    const bend = i % 2 ? 8 : -9
    ctx.beginPath()
    ctx.moveTo(x, movieHeight)
    ctx.quadraticCurveTo(x, movieHeight - height * 0.54, x + bend, movieHeight - height)
    ctx.stroke()
  }
}

function drawPondMovement(ctx: CanvasRenderingContext2D, phase: number) {
  for (let i = 0; i < 26; i++) {
    const x = (i * 77) % movieWidth + Math.sin(phase + i) * 5
    const y = pondLine + 1 + (i * 13) % 87 + 1.1 * Math.cos(phase + i * 0.7)
    const length = 3 + (y - pondLine) * 0.15 + i % 7
    ctx.globalAlpha = 0.16 + 0.16 * Math.sin(phase * 2 + i * 0.63) ** 2
    ctx.fillStyle = i % 4 === 0 ? '#f7b1b6' : '#d2b5d1'
    ctx.fillRect(x, y, length, 0.8)
  }

  ctx.fillStyle = '#ffd2af'
  for (let i = 0; i < 11; i++) {
    const y = pondLine + 4 + i * 5.8
    const width = 10 + i * 2.2 + Math.sin(phase * 2 + i * 1.1) * 5
    const midpoint = 348 + Math.sin(phase + i * 0.81) * (4 + i * 0.74)
    ctx.globalAlpha = 0.68 - i * 0.044
    ctx.fillRect(midpoint - width / 2, y, width, 1 + i * 0.08)
  }

  const boatX = 193 + 98 * Math.sin(phase)
  const boatY = 154 + Math.cos(phase * 2) * 2.1
  ctx.globalAlpha = 1
  ctx.fillStyle = '#202b42'
  ctx.beginPath()
  ctx.moveTo(boatX - 12, boatY)
  ctx.quadraticCurveTo(boatX + 2, boatY + 2, boatX + 12, boatY - 1)
  ctx.lineTo(boatX + 7, boatY + 3.5)
  ctx.lineTo(boatX - 7, boatY + 4)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#f2b49d'
  ctx.fillRect(boatX - 1.6, boatY - 4, 3.2, 4)
  ctx.globalAlpha = 0.36
  ctx.fillStyle = '#f8c9a7'
  ctx.fillRect(boatX - 2.5, boatY + 7, 5, 1)

  for (let i = 0; i < 12; i++) {
    const x = 14 + i * 79 % 450
    const y = 9 + i * 27 % 51
    ctx.globalAlpha = 0.13 + Math.sin(phase + i * 2.1) ** 2 * 0.48
    ctx.fillStyle = '#f3daca'
    ctx.fillRect(x, y, i % 4 === 0 ? 1.5 : 1, i % 4 === 0 ? 1.5 : 1)
  }
  ctx.globalAlpha = 1
}

function monitorImage() {
  const material = new THREE.MeshBasicMaterial({ color: 0x776491, toneMapped: false })
  const still = typeof document === 'undefined' ? null : document.createElement('canvas')
  const screen = typeof document === 'undefined' ? null : document.createElement('canvas')
  if (!still || !screen) return { material, update: (_seconds: number) => {} }

  still.width = screen.width = movieWidth
  still.height = screen.height = movieHeight
  const background = still.getContext('2d')
  const ctx = screen.getContext('2d')
  if (!background || !ctx) return { material, update: (_seconds: number) => {} }
  duskScenery(background)
  ctx.translate(movieWidth, 0)
  ctx.scale(-1, 1)
  const frame = new THREE.CanvasTexture(screen)
  frame.colorSpace = THREE.SRGBColorSpace
  frame.generateMipmaps = false
  frame.minFilter = THREE.LinearFilter
  material.color.setHex(0xffffff)
  material.map = frame
  const update = (seconds: number) => {
    ctx.drawImage(still, 0, 0)
    drawPondMovement(ctx, seconds % 14 / 14 * tau)
    frame.needsUpdate = true
  }
  update(0)
  return { material, update }
}

function curvedPanel(width: number, height: number, curvature: number) {
  const geometry = new THREE.PlaneGeometry(width, height, 24, 1)
  const positions = geometry.getAttribute('position')
  for (let index = 0; index < positions.count; index++) {
    const falloff = positions.getX(index) / (width / 2)
    positions.setZ(index, curvature * falloff * falloff)
  }
  geometry.computeVertexNormals()
  return geometry
}

function drawMonitor(parent: THREE.Group) {
  const monitor = part(parent, -0.401, 0, -0.105)
  monitor.name = 'ROG Swift 34-inch curved display'
  const bezel = solid(0x25292d, 0.43, 0.18)
  const back = solid(0x36393d, 0.51, 0.14)
  const accent = solid(0x4d4f57, 0.48, 0.16)

  for (const side of [-1, 1]) {
    panelBeam(monitor, [0, -0.044], [side * 0.234, 0.117], 0.024, 0.042, 0.047, bezel)
    block(monitor, side * 0.234, 0.014, 0.117, 0.053, 0.018, 0.061, back)
  }
  panelBeam(monitor, [0, -0.188], [0, -0.025], 0.024, 0.042, 0.061, bezel)
  block(monitor, 0, 0.177, -0.053, 0.089, 0.302, 0.075, back, 0.011)
  panelBeam(monitor, [-0.021, -0.073], [0.021, -0.072], 0.186, 0.197, 0.007, accent)
  block(monitor, 0, 0.333, -0.080, 0.121, 0.080, 0.092, bezel, 0.014)

  const screen = part(monitor, 0, 0.460, 0)
  screen.rotation.x = -0.047
  addMesh(screen, curvedPanel(1.157, 0.482, 0.075), bezel, 0, 0, -0.010)
  addMesh(screen, curvedPanel(1.151, 0.473, 0.073), back, 0, 0, -0.029).material.side = THREE.DoubleSide
  const movie = monitorImage()
  addMesh(screen, curvedPanel(1.124, 0.453, 0.072), movie.material, 0, 0.007, 0.003, false)
  for (const x of [-0.579, 0.579]) {
    block(screen, x, 0, 0.054, 0.013, 0.476, 0.034, bezel, 0.003)
  }
  block(screen, 0, -0.230, -0.002, 0.126, 0.026, 0.026, bezel)
  const logo = art(128, 39, (ctx) => { rogMark(ctx, 64, 18, 0.78, '#cf7487') }, 0xc28283)
  logo.transparent = true
  facing(screen, 0, -0.231, 0.013, 0.088, 0.025, logo)
  return movie.update
}

const spectrum = [0xf588b4, 0xfec38c, 0xf1e492, 0x91e1cd, 0x80b8f3, 0xb493f3]

function colorStrip(width: number, sampleColor: (phase: number, color: THREE.Color) => THREE.Color) {
  const pixels = new Uint8Array(width * 4)
  const color = new THREE.Color()
  const sample = { r: 0, g: 0, b: 0 }
  for (let index = 0; index < width; index++) {
    sampleColor(index / width, color).getRGB(sample, THREE.SRGBColorSpace)
    pixels.set([Math.round(sample.r * 255), Math.round(sample.g * 255), Math.round(sample.b * 255), 255], index * 4)
  }
  const texture = new THREE.DataTexture(pixels, width, 1)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.offset.x = 0.5 / width
  texture.needsUpdate = true
  return texture
}

function paletteStrip(colors: number[]) {
  const next = new THREE.Color()
  return colorStrip(colors.length * 32, (phase, color) => {
    const position = phase * colors.length
    const segment = Math.floor(position)
    return color.setHex(colors[segment]).lerp(next.setHex(colors[(segment + 1) % colors.length]), position - segment)
  })
}

function rainbow(phase: number, inner: number, outer: number) {
  const segments = 32
  const geometry = new THREE.RingGeometry(inner, outer, segments)
  const uv = geometry.getAttribute('uv')
  for (let index = 0; index < uv.count; index++) {
    uv.setXY(index, (index % (segments + 1)) / segments + phase, 0.5)
  }
  return geometry
}

function makeFanParts(spectrumMap: THREE.Texture) {
  const blade = new THREE.Shape()
  blade.moveTo(0.12, -0.005)
  blade.bezierCurveTo(0.255, -0.018, 0.364, 0.029, 0.402, 0.139)
  blade.quadraticCurveTo(0.353, 0.226, 0.287, 0.253)
  blade.bezierCurveTo(0.302, 0.158, 0.217, 0.101, 0.111, 0.080)
  blade.closePath()
  const rotorParts = Array.from({ length: 7 }, (_, index) => {
    const geometry = new THREE.ShapeGeometry(blade, 5).rotateZ(index * tau / 7)
    const flat = geometry.toNonIndexed()
    geometry.dispose()
    return flat
  })
  const rotors = mergeGeometries(rotorParts) ?? new THREE.ShapeGeometry(blade, 5)
  for (const geometry of rotorParts) geometry.dispose()

  const frameShape = new THREE.Shape()
  frameShape.moveTo(-0.43, -0.50)
  frameShape.lineTo(0.43, -0.50)
  frameShape.quadraticCurveTo(0.50, -0.50, 0.50, -0.43)
  frameShape.lineTo(0.50, 0.43)
  frameShape.quadraticCurveTo(0.50, 0.50, 0.43, 0.50)
  frameShape.lineTo(-0.43, 0.50)
  frameShape.quadraticCurveTo(-0.50, 0.50, -0.50, 0.43)
  frameShape.lineTo(-0.50, -0.43)
  frameShape.quadraticCurveTo(-0.50, -0.50, -0.43, -0.50)
  const opening = new THREE.Path()
  opening.absarc(0, 0, 0.453, 0, tau, true)
  frameShape.holes.push(opening)

  return {
    rotors,
    frame: new THREE.ExtrudeGeometry(frameShape, { depth: 0.096, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -0.048),
    rings: [0.02, 0.29, 0.56].map((phase) => rainbow(phase, 0.415, 0.459)),
    accents: [0.24, 0.51, 0.78].map((phase) => rainbow(phase, 0.399, 0.419)),
    ringPaint: new THREE.MeshBasicMaterial({ map: spectrumMap, side: THREE.DoubleSide, toneMapped: false }),
    hubs: [0.25, 0.53, 0.87].map((phase) => rainbow(phase, 0.130, 0.181)),
    fanFrame: solid(0xede7e7, 0.59),
    fanBlades: new THREE.MeshStandardMaterial({
      color: 0xe7e2ec, roughness: 0.59, side: THREE.DoubleSide,
      transparent: true, opacity: 0.84, depthWrite: false,
      emissive: 0x855fa3, emissiveIntensity: 0.24,
    }),
    darkBlade: solid(0x3d3b46, 0.56, 0.18),
    darkCenter: solid(0x232129, 0.52, 0.11),
    hub: solid(0x776a82, 0.51, 0.13),
    screw: solid(0xada0a7, 0.49, 0.23),
    sideLamp: new THREE.MeshBasicMaterial({ color: 0xf0e4f8, toneMapped: false }),
    glowDisc: new THREE.CircleGeometry(0.407, 32),
    glowPaint: new THREE.MeshBasicMaterial({
      color: 0xc0aff5, opacity: 0.20, transparent: true, depthWrite: false,
      side: THREE.DoubleSide, toneMapped: false,
    }),
  }
}

type FanParts = ReturnType<typeof makeFanParts>

function rgbFan(parent: THREE.Group, x: number, y: number, z: number, size: number, phase: number, parts: FanParts) {
  const fan = part(parent, x, y, z)
  fan.scale.setScalar(size)
  addMesh(fan, parts.frame, parts.fanFrame)
  addMesh(fan, parts.glowDisc, parts.glowPaint, 0, 0, -0.042, false)
  cylinderFront(fan, 0, 0, -0.007, 0.133, 0.113, parts.hub, 24)
  addMesh(fan, parts.rotors, parts.fanBlades, 0, 0, 0.031, false)
  for (const direction of [-1, 1]) {
    addMesh(fan, parts.rings[phase], parts.ringPaint, 0, 0, direction * 0.058, false)
    addMesh(fan, parts.hubs[phase], parts.ringPaint, 0, 0, direction * 0.058, false)
  }
  addMesh(fan, parts.accents[phase], parts.ringPaint, 0, 0, 0.055, false)
  block(fan, 0.471, 0, 0.052, 0.028, 0.713, 0.024, parts.sideLamp, 0.007)
  for (const x of [-0.419, 0.419]) {
    for (const y of [-0.419, 0.419]) cylinderFront(fan, x, y, 0.057, 0.023, 0.018, parts.screw, 8)
  }
  return fan
}

function screenCase() {
  return art(212, 890, (ctx, w, h) => {
    const field = ctx.createLinearGradient(0, 0, w, h)
    field.addColorStop(0, '#182845')
    field.addColorStop(0.61, '#111d36')
    field.addColorStop(1, '#1a1232')
    ctx.fillStyle = field
    ctx.fillRect(0, 0, w, h)
    const card = (top: number, height: number) => {
      ctx.fillStyle = '#273e61'
      ctx.beginPath()
      ctx.roundRect(10, top, 192, height, 13)
      ctx.fill()
    }
    card(13, 162)
    ctx.fillStyle = '#f0d595'
    ctx.beginPath()
    ctx.arc(51, 66, 24, 0, tau)
    ctx.fill()
    ctx.fillStyle = '#bedaf5'
    for (const [x, y, radius] of [[36, 78, 17], [57, 75, 20], [77, 85, 12]]) {
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, tau)
      ctx.fill()
    }
    ctx.fillStyle = '#edf3fc'
    ctx.font = '720 57px sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText('24°', 94, 95)
    ctx.font = '600 17px sans-serif'
    ctx.fillText('Cloudy', 26, 133)

    card(187, 124)
    ctx.fillStyle = '#edf3fc'
    ctx.textAlign = 'center'
    ctx.font = '720 52px sans-serif'
    ctx.fillText('09:40', 106, 260)
    ctx.fillStyle = '#99afd2'
    ctx.font = '650 14px sans-serif'
    ctx.fillText('STUDIO TIME', 106, 288)

    card(324, 294)
    for (const [index, [label, value]] of [['CPU', '18%'], ['GPU', '31°'], ['RAM', '22%'], ['DISK', '45%']].entries()) {
      const x = 58 + (index % 2) * 96
      const y = 393 + Math.floor(index / 2) * 123
      ctx.lineWidth = 6
      ctx.strokeStyle = '#355780'
      ctx.beginPath()
      ctx.arc(x, y, 32, 0, tau)
      ctx.stroke()
      ctx.strokeStyle = index % 2 ? '#bf81ff' : '#5fc5f4'
      ctx.beginPath()
      ctx.arc(x, y, 32, -1.59, 0.66 + 0.23 * index)
      ctx.stroke()
      ctx.fillStyle = '#f2f4ff'
      ctx.font = '700 24px sans-serif'
      ctx.fillText(value, x, y + 8)
      ctx.fillStyle = '#97abd0'
      ctx.font = '650 14px sans-serif'
      ctx.fillText(label, x, y + 55)
    }

    card(632, 227)
    ctx.strokeStyle = '#6177a4'
    ctx.lineWidth = 2
    for (let row = 0; row < 4; row++) {
      ctx.beginPath()
      ctx.moveTo(27, 684 + row * 41)
      ctx.lineTo(185, 684 + row * 41)
      ctx.stroke()
    }
    const graph = ctx.createLinearGradient(23, 0, 185, 0)
    graph.addColorStop(0, '#7cbaf5')
    graph.addColorStop(1, '#ef86e8')
    ctx.strokeStyle = graph
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(26, 791)
    ctx.bezierCurveTo(45, 802, 48, 745, 81, 755)
    ctx.bezierCurveTo(105, 763, 118, 711, 138, 732)
    ctx.bezierCurveTo(156, 749, 162, 702, 184, 710)
    ctx.stroke()
    ctx.fillStyle = '#d3daf6'
    ctx.font = '650 14px sans-serif'
    ctx.fillText('SYSTEM', 106, 840)
  }, 0x284063, false)
}

function pumpScreen() {
  return art(256, 256, (ctx, w, h) => {
    const shade = ctx.createRadialGradient(128, 109, 8, 128, 128, 130)
    shade.addColorStop(0, '#222b3d')
    shade.addColorStop(1, '#161927')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#bec4ea'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(128, 128, 111, 0, tau)
    ctx.stroke()
    ctx.fillStyle = '#ecf4f7'
    ctx.textAlign = 'center'
    ctx.font = '700 14px sans-serif'
    ctx.fillText('NZXT', 128, 77)
    ctx.font = '750 64px sans-serif'
    ctx.fillText('23°', 128, 151)
    ctx.font = '600 16px sans-serif'
    ctx.fillText('Liquid', 128, 181)
  }, 0x1f213a, false)
}

function braidedSleeve() {
  const material = solid(0xe9e4e6, 0.88)
  if (typeof document === 'undefined') return material
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (!ctx) return material

  ctx.fillStyle = '#f8f3f5'
  ctx.fillRect(0, 0, 64, 64)
  ctx.lineWidth = 1.65
  for (let index = -8; index < 16; index++) {
    ctx.strokeStyle = index % 2 ? '#c2b8c4' : '#ddd2dc'
    ctx.beginPath()
    ctx.moveTo(index * 8, 0)
    ctx.lineTo(index * 8 + 32, 64)
    ctx.moveTo(index * 8 + 32, 0)
    ctx.lineTo(index * 8, 64)
    ctx.stroke()
  }
  const knit = new THREE.CanvasTexture(canvas)
  knit.colorSpace = THREE.SRGBColorSpace
  knit.wrapS = knit.wrapT = THREE.RepeatWrapping
  knit.repeat.set(6, 2)
  knit.anisotropy = 4
  material.map = knit
  return material
}

const cableColors = [
  0x973bfc, 0xb13dff, 0xc34dff, 0xe05bff, 0xea79ff, 0xd64fff,
  0xb487ff, 0x9385fd, 0x786bf5, 0x9e83ff, 0xd07af7, 0xf883df,
]

function cableBundle(
  parent: THREE.Group, path: Point[], breadth: number, count: number, direction: 'x' | 'y', light: Material,
  strandPhase: (index: number, count: number) => number = (index) => (index % 6) / cableColors.length,
) {
  const sheath = solid(0x5c416c, 0.71)
  const back = path.map(([x, y, z]) => [x, y, z - 0.014] as Point)
  tube(parent, back, 0.012, sheath)
  for (let index = 0; index < count; index++) {
    const displacement = (index / (count - 1) - 0.5) * breadth
    const route = path.map(([x, y, z]) => direction === 'x'
      ? [x + displacement, y, z] as Point : [x, y + displacement, z] as Point)
    const strand = tube(parent, route, breadth / count * 0.54, light)
    const uv = strand.geometry.getAttribute('uv')
    const phase = strandPhase(index, count)
    for (let vertex = 0; vertex < uv.count; vertex++) uv.setXY(vertex, phase, 0.5)
  }
  for (const [x, y, z] of [path[0], path[path.length - 1]]) {
    block(parent, x, y, z - 0.003, direction === 'x' ? breadth + 0.012 : 0.022,
      direction === 'y' ? breadth + 0.012 : 0.024, 0.027, sheath)
  }
}

function graphicsCard(parent: THREE.Group, fans: FanParts) {
  const gpu = part(parent, -0.048, 0.151, 0.195)
  gpu.name = 'SUPRIM three-fan graphics card'
  const shroud = solid(0x30303a, 0.56, 0.14)
  const facets = solid(0x44424a, 0.53, 0.24)
  const metallicEdge = solid(0x706976, 0.47, 0.28)
  block(gpu, 0, 0, 0, 0.530, 0.210, 0.084, shroud, 0.009)
  block(gpu, 0, 0.085, 0.039, 0.516, 0.035, 0.029, facets, 0.005)
  block(gpu, 0, -0.092, 0.041, 0.522, 0.023, 0.029, facets, 0.004)
  for (const [index, x] of [-0.168, 0, 0.168].entries()) {
    cylinderFront(gpu, x, -0.012, 0.047, 0.084, 0.018, facets, 8).rotation.z = Math.PI / 8
    cylinderFront(gpu, x, -0.012, 0.058, 0.077, 0.014, fans.darkCenter, 28)
    const blade = addMesh(gpu, fans.rotors, fans.darkBlade, x, -0.012, 0.067, false)
    blade.scale.setScalar(0.167)
    blade.rotation.z = index * 0.24
    cylinderFront(gpu, x, -0.012, 0.074, 0.020, 0.014, metallicEdge, 18)
    cylinderFront(gpu, x, -0.012, 0.084, 0.015, 0.009, shroud, 16)
  }
  for (const x of [-0.256, 0.256]) {
    block(gpu, x, 0.003, 0.048, 0.015, 0.179, 0.023, metallicEdge, 0.004)
  }

  const gpuText = art(320, 45, (ctx, w, h) => {
    ctx.fillStyle = '#37353f'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#d1c9d7'
    ctx.font = '650 26px sans-serif'
    ctx.fillText('GEFORCE RTX', 26, 32)
  }, 0x5e5466, false)
  const top = facing(gpu, 0.106, 0.104, 0.001, 0.229, 0.029, gpuText)
  top.rotation.x = -Math.PI / 2
  const shroudLabel = art(204, 34, (ctx, w, h) => {
    ctx.fillStyle = '#45414c'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#e0d4ea'
    ctx.font = '640 22px sans-serif'
    ctx.fillText('S U P R I M', 21, 25)
  }, 0x71667c, false)
  facing(gpu, 0.078, -0.092, 0.056, 0.142, 0.022, shroudLabel)
}

function hardware(parent: THREE.Group, parts: FanParts, cableMap: THREE.Texture, upperCableMap: THREE.Texture) {
  const interior = part(parent, 0.168, 0.100, -0.007)
  interior.rotation.y = -Math.PI / 2
  const black = solid(0x312b36, 0.62)
  const metal = solid(0xc6b8c2, 0.58, 0.18)
  const gray = solid(0x8c8392, 0.54, 0.17)
  const pcb = solid(0xb2a7b3, 0.68)
  const fanRail = solid(0xc890a6, 0.59, 0.08)
  const milkyPink = solid(0xcf99ab, 0.57, 0.08)
  const litEdge = new THREE.MeshBasicMaterial({ color: 0xdfd6ff, toneMapped: false })

  block(interior, -0.111, 0.336, 0.012, 0.428, 0.558, 0.021, pcb, 0.006)
  block(interior, -0.253, 0.499, 0.032, 0.139, 0.165, 0.043, metal, 0.009).rotation.z = 0.18
  block(interior, -0.110, 0.548, 0.026, 0.255, 0.054, 0.041, metal, 0.006)
  const downPlate = block(interior, -0.235, 0.454, 0.056, 0.063, 0.164, 0.014, gray, 0.008)
  downPlate.rotation.z = 0.26
  const heatsinkLight = new THREE.MeshBasicMaterial({ color: 0xdb467d, toneMapped: false })
  for (let index = 0; index < 3; index++) {
    const stripe = block(interior, -0.250 + index * 0.012, 0.474 - index * 0.013, 0.066,
      0.005, 0.076, 0.005, heatsinkLight, 0.0015)
    stripe.rotation.z = 0.37
  }
  for (let index = 0; index < 8; index++) {
    block(interior, -0.273 + index * 0.037, 0.271, 0.030, 0.018, 0.027, 0.010, gray, 0.0015)
    block(interior, -0.270 + index * 0.034, 0.309, 0.027, 0.021, 0.0025, 0.005, metal, 0)
  }

  const pump = part(interior, -0.141, 0.440, 0.077)
  pump.name = 'Round NZXT liquid temperature display'
  cylinderFront(pump, 0, 0, 0.016, 0.082, 0.084, black, 36)
  cylinderFront(pump, 0, 0, 0.059, 0.076, 0.011, gray, 36)
  addMesh(pump, new THREE.RingGeometry(0.0685, 0.0753, 48), litEdge, 0, 0, 0.0655, false)
  addMesh(pump, new THREE.CircleGeometry(0.0688, 48), pumpScreen(), 0, 0, 0.066, false)

  const tubePaint = braidedSleeve()
  for (const [index, z] of [0.116, 0.146].entries()) {
    cylinderFront(interior, -0.133 + index * 0.030, 0.380 + index * 0.013, z, 0.018, 0.020, gray, 18)
    tube(interior, [[-0.133 + index * 0.029, 0.378 + index * 0.015, z],
      [-0.084, 0.332 + index * 0.024, z + 0.036], [0.030, 0.319 + index * 0.028, z + 0.066],
      [0.125, 0.363 + index * 0.031, z + 0.079], [0.234, 0.471 + index * 0.018, z + 0.064],
      [0.235 - index * 0.029, 0.567 + index * 0.022, z + 0.036],
      [0.157 - index * 0.021, 0.646, z + 0.007]], 0.0135, tubePaint)
  }

  for (let index = 0; index < 4; index++) {
    const ramX = -0.036 + 0.020 * index
    block(interior, ramX, 0.446, 0.056, 0.017, 0.187, 0.027, metal, 0.003)
    block(interior, ramX, 0.446, 0.072, 0.006, 0.162, 0.005, gray, 0.002)
  }
  block(interior, -0.049, 0.443, 0.075, 0.004, 0.145, 0.005,
    new THREE.MeshBasicMaterial({ color: 0x9bdafa, toneMapped: false }), 0.0015)

  block(interior, 0.222, 0.340, -0.004, 0.208, 0.603, 0.025, fanRail, 0.006)
  block(interior, 0.111, 0.346, 0.028, 0.028, 0.606, 0.061, milkyPink, 0.005)
  for (let index = 0; index < 3; index++) {
    rgbFan(interior, 0.220, 0.137 + index * 0.192, 0.041, 0.188, index, parts)
  }
  graphicsCard(interior, parts)
  const cableLeds = new THREE.MeshBasicMaterial({ map: cableMap, toneMapped: false })
  const upperCableLeds = new THREE.MeshBasicMaterial({ map: upperCableMap, toneMapped: false })
  cableBundle(
    interior, [[-0.237, 0.505, 0.053], [-0.222, 0.566, 0.134], [-0.141, 0.627, 0.175],
      [-0.072, 0.626, 0.159], [-0.048, 0.555, 0.078]],
    0.080, 8, 'x', upperCableLeds, (index, count) => studioRainbowSpan * index / (count - 1),
  )
  cableBundle(interior, [[0.031, 0.429, 0.061], [0.051, 0.444, 0.121], [0.102, 0.453, 0.164],
    [0.151, 0.436, 0.139], [0.176, 0.406, 0.100]], 0.108, 12, 'y', cableLeds)
  cableBundle(interior, [[-0.055, 0.257, 0.227], [-0.065, 0.282, 0.280], [-0.077, 0.238, 0.339],
    [-0.085, 0.134, 0.365], [-0.063, 0.050, 0.347], [0.017, 0.037, 0.254]], 0.106, 12, 'x', cableLeds)

  rgbFan(parent, -0.126, 0.604, -0.321, 0.178, 1, parts)
  block(parent, 0.016, 0.747, -0.010, 0.218, 0.035, 0.631, fanRail, 0.008)
  for (let index = 0; index < 3; index++) {
    const topFan = rgbFan(parent, 0.016, 0.750, -0.190 + index * 0.191, 0.185, (index + 2) % 3, parts)
    topFan.rotation.x = Math.PI / 2
  }
}

function ventilatedFloor(parent: THREE.Group, grille: Material, tray: Material) {
  const shadow = solid(0x76536c, 0.64)
  const glow = [0xea9ef4, 0xe685db, 0x9daef2, 0xf9bdc8, 0x97e2f4, 0xf5c590]
    .map((color) => new THREE.MeshBasicMaterial({ color, toneMapped: false }))
  block(parent, 0.004, 0.104, -0.011, 0.493, 0.013, 0.600, shadow, 0.004)
  for (let row = 0; row < 22; row++) {
    const z = -0.290 + row * 0.0265
    const start: [number, number] = [-0.240, z - 0.019]
    const joint: [number, number] = [-0.047, z + 0.009]
    const end: [number, number] = [0.248, z + 0.009]
    if (z < 0.246) panelBeam(parent, start, joint, 0.117, 0.013, 0.014, grille)
    panelBeam(parent, joint, end, 0.117, 0.013, 0.014, grille)
    if (row < 18) {
      panelBeam(parent, [-0.217, z - 0.003], [-0.097, z + 0.014], 0.115, 0.0026, 0.0055, glow[row % glow.length])
      panelBeam(parent, [0.040, z + 0.022], [0.182, z + 0.022], 0.115, 0.0026, 0.0055, glow[(row + 3) % glow.length])
    }
  }
  block(parent, -0.250, 0.113, -0.028, 0.022, 0.023, 0.575, tray, 0.004)
  block(parent, 0.248, 0.113, 0.005, 0.020, 0.022, 0.632, tray, 0.004)
}

function reflectCaseParts(chassis: THREE.Group) {
  const reflected = new Set<THREE.BufferGeometry>()
  const flipX = new THREE.Matrix4().makeScale(-1, 1, 1)
  chassis.traverse((object) => {
    if (object === chassis) return
    object.position.x *= -1
    const { x, y, z, w } = object.quaternion
    object.quaternion.set(x, -y, -z, w)
    if (!(object instanceof THREE.Mesh) || reflected.has(object.geometry)) return
    const geometry: THREE.BufferGeometry = object.geometry
    reflected.add(geometry)
    geometry.applyMatrix4(flipX)

    // Preserve the winding so the room can safely merge the reflected meshes.
    const indices = geometry.getIndex()
    if (indices) {
      for (let index = 0; index < indices.count; index += 3) {
        const next = indices.getX(index + 1)
        indices.setX(index + 1, indices.getX(index + 2))
        indices.setX(index + 2, next)
      }
      indices.needsUpdate = true
      return
    }
    for (const attribute of Object.values(geometry.attributes)) {
      if (!(attribute instanceof THREE.BufferAttribute)) continue
      const { array, itemSize } = attribute
      for (let offset = 0; offset < array.length; offset += itemSize * 3) {
        for (let component = 0; component < itemSize; component++) {
          const second = offset + itemSize + component
          const third = second + itemSize
          const value = array[second]
          array[second] = array[third]
          array[third] = value
        }
      }
      attribute.needsUpdate = true
    }
  })
}

function drawCase(parent: THREE.Group) {
  const chassis = part(parent, 0.648, 0, 0.049)
  chassis.name = 'HYTE Y70 Touch Infinite Strawberry Milk'
  chassis.rotation.y = -Math.PI / 2
  const pink = solid(0xd4a0ae, 0.57, 0.06)
  const pinkLight = solid(0xe1b2bb, 0.59, 0.05)
  const pinkDark = solid(0xbb8497, 0.58, 0.08)
  const black = solid(0x51444a, 0.54, 0.10)
  const steel = solid(0xa18691, 0.54, 0.16)
  const glass = new THREE.MeshBasicMaterial({
    color: 0xf7e2f0, opacity: 0.054, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  })
  const glint = new THREE.MeshBasicMaterial({
    color: 0xffe8f2, opacity: 0.26, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  })
  const footprint: Plan = [
    [-0.285, -0.358], [0.285, -0.358], [0.285, 0.358],
    [-0.153, 0.358], [-0.285, 0.226],
  ]
  casePlate(chassis, footprint, 0.020, 0.072, pink)
  casePlate(chassis, footprint, 0.021, 0.014, pinkDark)
  casePlate(chassis, footprint, 0.088, 0.019, pinkLight)
  const roofOpening: Plan = [[-0.219, -0.299], [0.218, -0.299], [0.218, 0.290], [-0.131, 0.290], [-0.219, 0.199]]
  casePlate(chassis, footprint, 0.774, 0.038, pinkLight, [roofOpening])
  casePlate(chassis, footprint, 0.764, 0.015, pink, [roofOpening])
  for (const x of [-0.191, 0.183]) {
    for (const z of [-0.239, 0.145]) {
      block(chassis, x, 0.013, z, 0.113, 0.026, 0.111, pinkDark, 0.008)
    }
  }

  for (const [x, z] of footprint) {
    block(chassis, x * 0.98, 0.439, z * 0.983, 0.021, 0.667, 0.022, pink, 0.004)
  }
  block(chassis, 0.267, 0.437, -0.009, 0.028, 0.661, 0.699, pink, 0.007)
  block(chassis, 0.108, 0.433, -0.344, 0.339, 0.654, 0.022, pink, 0.008)
  for (let row = 0; row < 8; row++) {
    block(chassis, 0.112, 0.149 + row * 0.029, -0.359, 0.279, 0.010, 0.007, black, 0.002)
    block(chassis, 0.270, 0.158 + row * 0.026, 0.137, 0.030, 0.010, 0.211, pinkDark, 0.001)
  }
  block(chassis, 0.073, 0.604, -0.356, 0.158, 0.147, 0.014, steel, 0.005)
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 2; column++) {
      block(chassis, 0.031 + column * 0.068, 0.560 + row * 0.040, -0.365,
        0.038, 0.018, 0.008, black, 0.002)
    }
  }

  const glassSide = part(chassis, -0.285, 0.439, -0.066)
  glassSide.rotation.y = -Math.PI / 2
  facing(glassSide, 0, 0, 0, 0.564, 0.644, glass)
  for (const x of [-0.276, 0.276]) facing(glassSide, x, 0, 0.001, 0.0025, 0.643, glint)
  facing(glassSide, 0, 0.320, 0.001, 0.557, 0.003, glint)
  const glassFront = part(chassis, 0.064, 0.438, 0.358)
  facing(glassFront, 0, 0, 0, 0.414, 0.644, glass)
  facing(glassFront, 0.204, 0, 0.001, 0.004, 0.639, glint)
  facing(glassFront, 0, 0.319, 0.001, 0.409, 0.004, glint)
  const reflection = new THREE.Shape([
    new THREE.Vector2(-0.277, 0.271), new THREE.Vector2(-0.277, 0.312),
    new THREE.Vector2(0.24, 0.141), new THREE.Vector2(0.19, 0.133),
  ])
  addMesh(glassSide, new THREE.ShapeGeometry(reflection),
    new THREE.MeshBasicMaterial({ color: 0xfff3f6, side: THREE.DoubleSide, opacity: 0.06, transparent: true, depthWrite: false }),
    0, 0, 0.003, false)

  const touchscreen = part(chassis, -0.219, 0.434, 0.292)
  touchscreen.rotation.y = -Math.PI / 4
  block(touchscreen, 0, 0, 0, 0.191, 0.696, 0.028, pink, 0.005)
  block(touchscreen, 0, 0.013, 0.017, 0.151, 0.627, 0.012, pinkDark, 0.006)
  block(touchscreen, 0, 0.014, 0.024, 0.143, 0.624, 0.006, black, 0.003)
  facing(touchscreen, 0, 0.014, 0.028, 0.133, 0.608, screenCase())
  for (const [x, width] of [[-0.061, 0.012], [-0.035, 0.016], [-0.002, 0.021], [0.033, 0.011], [0.060, 0.014]]) {
    block(touchscreen, x, -0.378, 0.018, width, 0.017, 0.007, black, 0.002)
  }

  block(touchscreen, -0.002, -0.378, 0.023, 0.023, 0.022, 0.0045,
    new THREE.MeshBasicMaterial({ color: 0xf5e4d3, toneMapped: false }), 0.003)
  block(touchscreen, -0.002, -0.378, 0.026, 0.013, 0.013, 0.004, black, 0.002)
  ventilatedFloor(chassis, pinkLight, pink)
  const fanMap = paletteStrip(spectrum)
  const cableMap = paletteStrip(cableColors)
  const upperCableMap = colorStrip(1024, sampleStudioRainbow)
  upperCableMap.name = 'Upper Strimer RGB'
  const parts = makeFanParts(fanMap)
  hardware(chassis, parts, cableMap, upperCableMap)
  for (let slat = 0; slat < 20; slat++) {
    const z = -0.290 + slat * 0.029
    const left = Math.max(-0.221, z - 0.431)
    const right = 0.216
    block(chassis, (left + right) / 2, 0.806, z, right - left, 0.011, 0.011, pink, 0.002)
  }
  reflectCaseParts(chassis)
  const fanOrigin = fanMap.offset.x
  const cableOrigin = cableMap.offset.x
  const upperCableOrigin = upperCableMap.offset.x
  return (seconds: number) => {
    fanMap.offset.x = fanOrigin + seconds % 18 / 18
    cableMap.offset.x = cableOrigin + seconds % 23 / 23
    upperCableMap.offset.x = upperCableOrigin + studioRainbowShift(seconds)
  }
}

export function createStudioComputer() {
  const desktop = new THREE.Group()
  desktop.name = 'Studio computer'
  const updateMonitor = drawMonitor(desktop)
  const updateCase = drawCase(desktop)
  const updateLighting = (seconds: number) => {
    updateMonitor(seconds)
    updateCase(seconds)
  }
  return Object.assign(desktop, { updateLighting })
}

export function createStudioMouse() {
  const mouse = new THREE.Group()
  mouse.name = 'Pink wireless mouse'
  const shell = solid(0xe298af, 0.55)
  const side = solid(0xbe738b, 0.67)
  const seam = solid(0x956478, 0.68)
  const button = solid(0xeab0c0, 0.57)
  const wheel = solid(0x9c637c, 0.89)
  const tread = solid(0xc0819a, 0.72)
  const rings = 24
  const form = [
    [-0.097, 0, 0.013], [-0.093, 0.032, 0.021], [-0.080, 0.046, 0.029],
    [-0.050, 0.053, 0.043], [-0.022, 0.055, 0.054], [0.013, 0.057, 0.061],
    [0.046, 0.053, 0.059], [0.073, 0.043, 0.048], [0.088, 0.024, 0.032], [0.094, 0, 0.014],
  ]
  const spindle = new THREE.CatmullRomCurve3(form.map(([z, width, height]) => new THREE.Vector3(z, width, height)))
  const profile = spindle.getPoints(28)
  const vertices: number[] = []
  const indices: number[] = []
  for (const [row, { x: z, y: radius, z: height }] of profile.entries()) {
    for (let column = 0; column <= rings; column++) {
      const angle = column / rings * tau
      const arc = Math.sin(angle)
      const y = 0.014 + (arc >= 0 ? (height - 0.014) * arc ** 0.8 : 0.0105 * arc)
      vertices.push(Math.max(0, radius) * Math.cos(angle), y, z)
      if (row < profile.length - 1 && column < rings) {
        const a = row * (rings + 1) + column
        const b = a + rings + 1
        indices.push(a, a + 1, b, a + 1, b + 1, b)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  addMesh(mouse, geometry, shell)

  block(mouse, 0, 0.004, -0.051, 0.069, 0.008, 0.045, side, 0.007)
  block(mouse, 0, 0.004, 0.051, 0.071, 0.008, 0.045, side, 0.007)
  tube(mouse, [[0, 0.021, -0.093], [0, 0.030, -0.081], [0, 0.044, -0.051],
    [0, 0.054, -0.025], [0, 0.061, 0.004], [0, 0.062, 0.013]], 0.0014, seam)

  const wheelWell = block(mouse, 0, 0.040, -0.053, 0.023, 0.006, 0.044, seam, 0.004)
  wheelWell.rotation.x = -0.37
  const scroll = cylinderFront(mouse, 0, 0.043, -0.057, 0.013, 0.015, wheel)
  scroll.rotation.y = Math.PI / 2
  for (let groove = 0; groove < 12; groove++) {
    const a = groove / 12 * tau
    const rib = block(mouse, 0, 0.043 + Math.cos(a) * 0.013, -0.057 + Math.sin(a) * 0.013,
      0.014, 0.0023, 0.0023, tread, 0.0005)
    rib.rotation.x = a
  }
  const speedButton = block(mouse, 0, 0.056, -0.023, 0.015, 0.006, 0.016, button, 0.003)
  speedButton.rotation.x = -0.24
  const status = solid(0x89b799)
  block(mouse, 0, 0.0585, -0.006, 0.004, 0.0018, 0.004, status, 0.001)
  for (const z of [-0.034, -0.009]) {
    block(mouse, 0.055, 0.027, z, 0.006, 0.008, 0.019, button, 0.0025)
  }

  return mouse
}
