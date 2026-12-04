import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { sampleStudioRainbow, studioRainbowShift, studioRainbowSpan } from './studioRainbow'

const caseWidth = 0.68
const caseDepth = 0.24
const pitch = 0.0273
const rowPitch = 0.029
const capHeight = 0.0175
const typingLeft = -0.322
const navigationLeft = typingLeft + 15.65 * pitch
const numberPadLeft = navigationLeft + 3.60 * pitch

type Ornament = 'flowers' | 'paw' | 'corgi' | 'loaf' | 'gem' | 'cake' | 'berry' | 'bunny' | 'ghost' | 'bear'
type KeyColor = 'rgb' | 'pink' | 'pearl' | 'lilac' | 'mint'
interface Keycap {
  x: number
  y: number
  z: number
  width: number
  depth: number
  legend: string
  color: KeyColor
  ornament?: Ornament
}

function layout() {
  const caps: Keycap[] = []
  const functions = -0.089
  const row = [-0.046, -0.017, 0.012, 0.041, 0.070]
  const heights = [0.031, 0.029, 0.028, 0.029, 0.031]

  function add(x: number, z: number, y: number, legend: string, width = 1, depth = 1,
    color: KeyColor = 'rgb', ornament?: Ornament) {
    caps.push({ x: x + width * pitch / 2, y, z: z + (depth - 1) * rowPitch / 2,
      width: width * pitch - 0.0023, depth: depth * rowPitch - 0.003, legend, color, ornament })
  }

  function main(index: number, entries: (string | [string, number, KeyColor?])[]) {
    let x = typingLeft
    for (const entry of entries) {
      const [legend, width, color] = typeof entry === 'string' ? [entry, 1, 'rgb'] as const : entry
      add(x, row[index], heights[index], legend, width, 1, color)
      x += width * pitch
    }
  }

  add(typingLeft, functions, 0.034, 'Esc', 1, 1, 'pearl', 'flowers')
  const functionOrnaments: Partial<Record<number, [KeyColor, Ornament]>> = {
    1: ['lilac', 'paw'], 5: ['pink', 'corgi'], 6: ['pink', 'loaf'], 7: ['mint', 'gem'],
    9: ['lilac', 'cake'], 11: ['mint', 'cake'], 12: ['pink', 'berry'],
  }
  for (let key = 1; key <= 12; key++) {
    const x = typingLeft + (1.55 + key - 1 + Math.floor((key - 1) / 4) * 0.50) * pitch
    const [color, ornament] = functionOrnaments[key] ?? ['rgb', undefined]
    add(x, functions, 0.034, `F${key}`, 1, 1, color, ornament)
  }

  main(0, ['`', '1|!', '2|@', '3|#', '4|$', '5|%', '6|^', '7|&', '8|*', '9|(', '0|)', '-|_', '=|+', ['Backspace', 2]])
  main(1, [['Tab', 1.5], ...'QWERTYUIOP', '[|{', ']|}', ['\\', 1.5]])
  main(2, [['Caps Lock', 1.75], ...'ASDFGHJKL', ';|:', "'|\"", ['Enter', 2.25]])
  main(3, [['Shift', 2.25], ...'ZXCVBNM', ',|<', '.|>', '/|?', ['Shift', 2.75]])
  main(4, [['Ctrl', 1.25], ['◇', 1.25], ['Alt', 1.25], ['', 6.25, 'pink'], ['Alt', 1.25], ['Fn', 1.25], ['Menu', 1.25], ['Ctrl', 1.25]])

  for (const [column, [color, ornament]] of ([['pearl', 'bunny'], ['pink', 'ghost'], ['lilac', 'bear']] as const).entries()) {
    add(navigationLeft + column * pitch, functions, 0.034, ['PrtSc', 'ScrLk', 'Pause'][column], 1, 1, color, ornament)
  }
  for (const [line, labels] of [['Insert', 'Home', 'PgUp'], ['Delete', 'End', 'PgDn']].entries()) {
    for (const [column, label] of labels.entries()) add(navigationLeft + column * pitch, row[line], heights[line], label)
  }
  add(navigationLeft + pitch, row[3], heights[3], '↑')
  for (const [column, arrow] of ['←', '↓', '→'].entries()) add(navigationLeft + column * pitch, row[4], heights[4], arrow)

  for (const [line, labels] of [['Num', '/', '*', '−'], ['7', '8', '9', '+'], ['4', '5', '6'], ['1', '2', '3', 'Enter']].entries()) {
    for (const [column, label] of labels.entries()) {
      add(numberPadLeft + column * pitch, row[line], heights[line], label, 1, column === 3 && line > 0 ? 2 : 1)
    }
  }
  add(numberPadLeft, row[4], heights[4], '0', 2)
  add(numberPadLeft + 2 * pitch, row[4], heights[4], '.')
  return caps
}

function solid(color: number, roughness = 0.54, metalness = 0.04) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness })
}

function part(parent: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material,
  x: number, y: number, z: number, shadow = true) {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.castShadow = shadow
  mesh.receiveShadow = shadow
  parent.add(mesh)
  return mesh
}

function box(parent: THREE.Group, material: THREE.Material, x: number, y: number, z: number,
  width: number, height: number, depth: number, radius: number, shadow = true) {
  return part(parent, new RoundedBoxGeometry(width, height, depth, 1, radius), material, x, y, z, shadow)
}

const perimeter = [
  [0.50, 0.36], [0.46, 0.46], [0.36, 0.50], [-0.36, 0.50], [-0.46, 0.46], [-0.50, 0.36],
  [-0.50, -0.36], [-0.46, -0.46], [-0.36, -0.50], [0.36, -0.50], [0.46, -0.46], [0.50, -0.36],
]

function capGeometry(levels: [height: number, width: number][], top?: number) {
  const vertices: number[] = []
  const faces: number[] = []
  const points = perimeter.length
  for (const [row, [y, width]] of levels.entries()) {
    for (const [x, z] of perimeter) vertices.push(x * width, y, z * width)
    if (row === 0) continue
    for (let index = 0; index < points; index++) {
      const next = (index + 1) % points
      const a = (row - 1) * points + index
      const b = (row - 1) * points + next
      faces.push(a, a + points, b, b, a + points, b + points)
    }
  }
  if (top !== undefined) {
    const center = vertices.length / 3
    const ring = (levels.length - 1) * points
    vertices.push(0, top, 0)
    for (let index = 0; index < points; index++) faces.push(center, ring + (index + 1) % points, ring + index)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  return geometry
}

function instances(parent: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material,
  count: number, shadow = false) {
  const mesh = new THREE.InstancedMesh(geometry, material, count)
  mesh.castShadow = shadow
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function capsAndLights(parent: THREE.Group, keys: Keycap[]) {
  const luminous = keys.filter((key) => key.color === 'rgb')
  const opaque = keys.filter((key) => key.color !== 'rgb')
  const skirt = instances(parent, capGeometry([[0, 0.97], [0.15, 1], [0.62, 0.87]]),
    new THREE.MeshStandardMaterial({ color: 0xffffff, opacity: 0.57, transparent: true, depthWrite: false, roughness: 0.29 }), luminous.length)
  const frosting = instances(parent, capGeometry([[0.53, 0.91], [0.70, 0.87], [0.90, 0.77], [1, 0.71]], 0.955),
    solid(0xffffff, 0.41, 0), luminous.length)
  const opaqueCaps = instances(parent, capGeometry([[0, 0.97], [0.15, 1], [0.62, 0.87], [0.90, 0.77], [1, 0.71]], 0.955),
    solid(0xffffff, 0.53, 0), opaque.length)
  const glow = instances(parent, new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), luminous.length)
  const position = new THREE.Object3D()
  const tint = new THREE.Color(0xf9eff8)
  const shellColors = { pink: 0xbf7296, pearl: 0xdcc8d2, lilac: 0xc5aedf, mint: 0xaececc }

  for (const [index, key] of luminous.entries()) {
    position.position.set(key.x, key.y, key.z)
    position.scale.set(key.width, capHeight, key.depth)
    position.updateMatrix()
    skirt.setMatrixAt(index, position.matrix)
    frosting.setMatrixAt(index, position.matrix)

    position.position.set(key.x, key.y + 0.0021, key.z + key.depth * 0.18)
    position.scale.set(key.width * 0.89, 0.0038, key.depth * 0.60)
    position.updateMatrix()
    glow.setMatrixAt(index, position.matrix)
  }
  for (const [index, key] of opaque.entries()) {
    position.position.set(key.x, key.y, key.z)
    position.scale.set(key.width, capHeight, key.depth)
    position.updateMatrix()
    opaqueCaps.setMatrixAt(index, position.matrix)
    opaqueCaps.setColorAt(index, new THREE.Color(shellColors[key.color as Exclude<KeyColor, 'rgb'>]))
  }

  const offsets = luminous.map(({ x, z }) => (
    THREE.MathUtils.clamp((x + caseWidth / 2) / caseWidth - z * 0.20, 0, 1) * studioRainbowSpan
  ))
  const hue = new THREE.Color()
  const blend = new THREE.Color()
  const update = (seconds: number) => {
    const shift = studioRainbowShift(seconds)
    for (const [index, offset] of offsets.entries()) {
      sampleStudioRainbow(offset + shift, hue)
      skirt.setColorAt(index, hue)
      frosting.setColorAt(index, blend.copy(hue).lerp(tint, 0.24))
      glow.setColorAt(index, blend.copy(hue).lerp(tint, 0.095))
    }
    for (const layer of [skirt, frosting, glow]) {
      if (layer.instanceColor) layer.instanceColor.needsUpdate = true
    }
  }
  update(0)
  for (const layer of [skirt, frosting, glow]) layer.instanceColor?.setUsage(THREE.DynamicDrawUsage)
  return update
}

function legends(parent: THREE.Group, keys: Keycap[]) {
  if (typeof document === 'undefined') return
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const xPixel = (x: number) => (x / caseWidth + 0.5) * canvas.width
  const zPixel = (z: number) => (z / caseDepth + 0.5) * canvas.height
  const positions: number[] = []
  const coordinates: number[] = []
  const indices: number[] = []
  ctx.fillStyle = '#303247'
  ctx.textBaseline = 'middle'
  for (const key of keys) {
    if (!key.legend || key.ornament) continue
    const [label, symbol] = key.legend.split('|')
    const x = xPixel(key.x - key.width * 0.255)
    const z = zPixel(key.z + key.depth * (symbol ? 0.020 : -0.035))
    ctx.font = `${label.length <= 1 ? 21 : label.length <= 4 ? 14 : 13}px Arial, sans-serif`
    ctx.fillText(label, x, z + (symbol ? 8 : 0), key.width * 0.60 / caseWidth * canvas.width)
    if (symbol) {
      ctx.font = '13px Arial, sans-serif'
      ctx.fillText(symbol, x + 1, z - 10)
    }

    const first = positions.length / 3
    const y = key.y + capHeight + 0.00015
    for (const [signX, signZ] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const vx = key.x + signX * key.width * 0.345
      const vz = key.z + signZ * key.depth * 0.345
      positions.push(vx, y, vz)
      coordinates.push(vx / caseWidth + 0.5, 0.5 - vz / caseDepth)
    }
    indices.push(first, first + 2, first + 1, first, first + 3, first + 2)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(coordinates, 2))
  geometry.setIndex(indices)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  part(parent, geometry, new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.05,
    depthWrite: false, toneMapped: false }), 0, 0, 0, false)
}

type Shape = 'pebble' | 'point' | 'fluted' | 'stone'
type Detail = { x: number; y: number; z: number; width: number; height: number; depth: number; color: number; tilt: number }

function ornaments(parent: THREE.Group, keys: Keycap[]) {
  const details: Record<Shape, Detail[]> = { pebble: [], point: [], fluted: [], stone: [] }
  const ivory = 0xffe4c8
  const cocoa = 0x493547
  const rose = 0xe68ba5
  const caramel = 0xd98c55
  const mint = 0x82c9af
  for (const key of keys) {
    if (!key.ornament) continue
    const y = key.y + capHeight - 0.0006
    const add = (shape: Shape, x: number, height: number, z: number, width: number,
      radiusY: number, depth: number, color: number, tilt = 0) => {
      details[shape].push({ x: key.x + x, y: y + height, z: key.z + z, width, height: radiusY, depth, color, tilt })
    }
    const bean = (x: number, height: number, z: number, width: number, radiusY: number, depth: number, color: number) =>
      add('pebble', x, height, z, width, radiusY, depth, color)

    if (key.ornament === 'paw') {
      bean(0, 0.002, 0.003, 0.0070, 0.004, 0.0055, 0xa678aa)
      for (const [index, x] of [-0.0082, -0.0031, 0.0031, 0.0082].entries()) {
        bean(x, 0.0025, index === 0 || index === 3 ? -0.003 : -0.006, 0.0025, 0.0027, 0.0034, 0xe399b8)
      }
    } else if (key.ornament === 'flowers') {
      for (const [index, x, z] of [[0, -0.005, -0.003], [1, 0.005, 0.002], [2, -0.003, 0.006]]) {
        for (let petal = 0; petal < 5; petal++) {
          const angle = petal * Math.PI * 2 / 5
          bean(x + Math.cos(angle) * 0.0030, 0.003 + 0.0007 * index, z + Math.sin(angle) * 0.0030,
            0.0028, 0.0021, 0.0028, [rose, 0xbba4e6, 0x81c6b2][index])
        }
        bean(x, 0.0054 + index * 0.0007, z, 0.0022, 0.0018, 0.0022, 0xf5d389)
      }
    } else if (key.ornament === 'corgi' || key.ornament === 'loaf') {
      bean(0, 0.008, -0.002, 0.0103, 0.0081, 0.0097, caramel)
      for (const side of [-1, 1]) {
        if (key.ornament === 'corgi') {
          add('point', side * 0.0068, 0.020, -0.004, 0.0040, 0.017, 0.0036, caramel, side * -0.20)
          add('point', side * 0.0068, 0.020, -0.0008, 0.0021, 0.011, 0.0020, rose, side * -0.20)
          bean(side * 0.0046, 0.0116, 0.0061, 0.00135, 0.00150, 0.0011, cocoa)
          bean(side * 0.004, 0.007, 0.0071, 0.0046, 0.0044, 0.0039, ivory)
        } else {
          bean(side * 0.0045, 0.006, 0.006, 0.0046, 0.0054, 0.005, ivory)
          bean(side * 0.007, 0.0030, -0.009, 0.0030, 0.0028, 0.004, caramel)
        }
      }
      if (key.ornament === 'corgi') {
        bean(0, 0.013, 0.0046, 0.0020, 0.0049, 0.0028, ivory)
        bean(0, 0.0089, 0.010, 0.0026, 0.0017, 0.0018, cocoa)
      } else {
        bean(0.0040, 0.014, 0.0010, 0.0041, 0.0032, 0.0041, caramel)
      }
    } else if (key.ornament === 'cake') {
      add('fluted', 0, 0.0042, 0, 0.0083, 0.0085, 0.0083, key.color === 'mint' ? 0x94b4d9 : 0xd17f9d)
      bean(0, 0.010, 0, 0.0084, 0.0044, 0.0081, ivory)
      bean(-0.001, 0.014, 0, 0.0060, 0.0040, 0.0060, 0xf7bdc9)
      bean(0.001, 0.017, 0, 0.0039, 0.0032, 0.0038, ivory)
      bean(0.0015, 0.021, 0.0008, 0.0026, 0.0024, 0.0026, 0xd96981)
    } else if (key.ornament === 'berry') {
      bean(0, 0.0092, 0, 0.0090, 0.0100, 0.0085, 0xc75365)
      for (let seed = 0; seed < 8; seed++) {
        const angle = seed * 2.39996
        bean(Math.cos(angle) * 0.0079, 0.0078 + seed % 3 * 0.0035,
          Math.sin(angle) * 0.0079, 0.0009, 0.0010, 0.0009, 0xf9cf91)
      }
      for (const z of [-0.003, 0.003]) bean(0, 0.019, z, 0.0035, 0.0016, 0.0034, mint)
    } else if (key.ornament === 'gem') {
      add('stone', -0.0020, 0.0091, 0.001, 0.0063, 0.0104, 0.0072, 0x91cbe2, -0.23)
      add('stone', 0.0049, 0.0058, -0.002, 0.0054, 0.0060, 0.0050, 0xc1abd8, 0.34)
    } else {
      const color = key.ornament === 'ghost' ? 0xe9d1ed : key.ornament === 'bear' ? 0xb08579 : ivory
      bean(0, 0.0088, 0, 0.010, 0.0098, 0.0090, color)
      for (const side of [-1, 1]) {
        if (key.ornament === 'bunny') {
          add('pebble', side * 0.0047, 0.0190, -0.003, 0.0033, 0.0091, 0.0028, ivory, side * -0.22)
          add('pebble', side * 0.0047, 0.0195, -0.0008, 0.0018, 0.0060, 0.0015, rose, side * -0.22)
        }
        if (key.ornament === 'bear') bean(side * 0.0074, 0.016, -0.0025, 0.0034, 0.0034, 0.0030, color)
        bean(side * 0.0037, 0.0105, 0.0077, 0.00125, 0.00165, 0.00105, cocoa)
        bean(side * 0.0060, 0.0076, 0.0072, 0.0015, 0.0010, 0.0011, rose)
      }
      bean(0, 0.0072, 0.0093, 0.0018, 0.0016, 0.0011, cocoa)
    }
  }

  const shapes = {
    pebble: new THREE.SphereGeometry(1, 12, 8), point: new THREE.ConeGeometry(1, 1, 8),
    fluted: new THREE.CylinderGeometry(1, 0.72, 1, 12), stone: new THREE.DodecahedronGeometry(1),
  }
  const dummy = new THREE.Object3D()
  for (const shape of Object.keys(shapes) as Shape[]) {
    const batch = instances(parent, shapes[shape], solid(0xffffff, shape === 'stone' ? 0.31 : 0.54, 0), details[shape].length)
    for (const [index, detail] of details[shape].entries()) {
      dummy.position.set(detail.x, detail.y, detail.z)
      dummy.scale.set(detail.width, detail.height, detail.depth)
      dummy.rotation.z = detail.tilt
      dummy.updateMatrix()
      batch.setMatrixAt(index, dummy.matrix)
      batch.setColorAt(index, new THREE.Color(detail.color))
    }
  }
}

function housing(parent: THREE.Group) {
  const bottom = solid(0x876778, 0.68, 0.02)
  const frame = solid(0xd196b4, 0.43, 0.09)
  const seam = solid(0xa77593, 0.54, 0.06)
  const plate = solid(0x754763, 0.67, 0.02)
  box(parent, bottom, 0, 0.005, 0, 0.673, 0.010, 0.233, 0.005)
  box(parent, seam, 0, 0.0103, 0, 0.677, 0.004, 0.237, 0.002)
  box(parent, frame, 0, 0.018, 0, caseWidth, 0.016, caseDepth, 0.008)
  box(parent, plate, typingLeft + 7.5 * pitch, 0.0265, 0.013, 0.414, 0.0020, 0.149, 0.001, false)
  box(parent, plate, navigationLeft + 1.5 * pitch, 0.0265, -0.030, 0.084, 0.0020, 0.057, 0.001, false)
  box(parent, plate, navigationLeft + 1.5 * pitch, 0.0265, 0.0555, 0.084, 0.0020, 0.055, 0.001, false)
  box(parent, plate, numberPadLeft + 2 * pitch, 0.0265, 0.0125, 0.112, 0.0020, 0.149, 0.001, false)

  const x = 0.304
  const z = -0.088
  const collar = solid(0xa2617f, 0.46, 0.09)
  const knob = solid(0xc47d9a, 0.35, 0.21)
  const top = solid(0xe0a3b7, 0.39, 0.14)
  part(parent, new THREE.CylinderGeometry(0.0190, 0.0195, 0.004, 28), collar, x, 0.0280, z)
  part(parent, new THREE.CylinderGeometry(0.0170, 0.0177, 0.0135, 32), knob, x, 0.0355, z)
  part(parent, new THREE.CylinderGeometry(0.0160, 0.0171, 0.0027, 32), top, x, 0.0431, z)
  const ridges = instances(parent, new THREE.BoxGeometry(0.0009, 0.0084, 0.00125), solid(0x9d5e80, 0.52, 0.14), 28)
  const dummy = new THREE.Object3D()
  for (let step = 0; step < 28; step++) {
    const angle = step * Math.PI * 2 / 28
    dummy.position.set(x + Math.sin(angle) * 0.0175, 0.0352, z + Math.cos(angle) * 0.0175)
    dummy.rotation.y = angle
    dummy.updateMatrix()
    ridges.setMatrixAt(step, dummy.matrix)
  }
  box(parent, collar, 0.254, 0.027, z, 0.029, 0.0040, 0.021, 0.002, false)
  box(parent, new THREE.MeshBasicMaterial({ color: 0x68e5e8, toneMapped: false }),
    0.250, 0.0295, z, 0.013, 0.0016, 0.0046, 0.0008, false)
}

export function createStudioKeyboard() {
  const keyboard = new THREE.Group()
  keyboard.name = 'Pink mechanical keyboard'
  const keys = layout()
  housing(keyboard)
  const updateLighting = capsAndLights(keyboard, keys)
  legends(keyboard, keys)
  ornaments(keyboard, keys)
  return Object.assign(keyboard, { updateLighting })
}
