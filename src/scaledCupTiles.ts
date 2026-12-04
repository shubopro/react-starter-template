import * as THREE from 'three'
import { scaledCupSurface } from './scaledCupBody'

const tau = Math.PI * 2
const tileCount = 28
const tileStep = tau / tileCount
const longitudinalSteps = [0.016, 0.045, 0.085, 0.13, 0.19, 0.26, 0.34, 0.43, 0.53, 0.63, 0.73, 0.82, 0.89, 0.95, 1]
const columns = 10
const atlasVariants = 8
const atlasTileWidth = 48

const glazeColors = {
  sage: 0x8b9f8c,
  denim: 0x486c8c,
  gray: 0x7c8890,
  plum: 0x322937,
  olive: 0x4a5035,
  red: 0xae2e31,
}
const { sage, denim, gray, plum, olive, red } = glazeColors

const courses = [
  { bottom: .907, top: 1.267, shift: 0, hues: [
    sage, red, sage, gray, olive, plum, denim, sage, gray, plum, red, sage, denim, gray,
    olive, denim, red, gray, sage, denim, plum, red, sage, olive, gray, plum, denim, sage,
  ] },
  { bottom: .735, top: 1.030, shift: .48, hues: [
    plum, denim, olive, denim, sage, gray, red, olive, denim, plum, olive, red, gray, sage,
    denim, plum, gray, sage, denim, red, gray, olive, plum, denim, gray, red, olive, gray,
  ] },
  { bottom: .553, top: .853, shift: .09, hues: [
    denim, olive, gray, red, plum, denim, sage, gray, plum, red, gray, denim, olive, sage,
    red, sage, plum, denim, olive, gray, denim, plum, sage, gray, red, denim, olive, plum,
  ] },
  { bottom: .394, top: .683, shift: .53, hues: [
    denim, plum, sage, denim, gray, olive, plum, red, sage, denim, gray, olive, red, plum,
    gray, denim, sage, red, plum, olive, gray, denim, red, sage, plum, gray, olive, denim,
  ] },
]

function makeRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function glazeTexture(feather: boolean) {
  const random = makeRandom(912808)
  const width = atlasTileWidth * atlasVariants
  const height = 128
  const pixels = new Uint8Array(width * height * 4)
  const featherStarts = [.72, .80, .62, .74, .84, .67, .76, .69]
  for (let y = 0; y < height; y++) {
    const v = y / (height - 1)
    for (let x = 0; x < width; x++) {
      const variant = Math.floor(x / atlasTileWidth)
      const u = (x % atlasTileWidth) / (atlasTileWidth - 1)
      const striation = Math.sin(u * 30 + v * 3 + variant * 1.8)
      const dust = random()
      const grain = Math.round(250 + striation * 1.6 + dust * 3 - (dust < .033 ? 18 * random() : 0))
      const irregular = Math.sin(13 * u + variant * 2.2) * .027
        + Math.sin(27 * u + v * 4) * .016 + striation * .010 + (random() - .5) * .038
      const fadeAt = featherStarts[variant] + irregular - .085 * Math.abs(2 * u - 1) ** 1.8
      const alpha = feather ? 1 - THREE.MathUtils.smoothstep(v, fadeAt, Math.min(.994, fadeAt + .15)) : 1
      pixels.set([grain, grain, grain, Math.round(255 * alpha)], 4 * (y * width + x))
    }
  }
  const texture = new THREE.DataTexture(pixels, width, height)
  texture.name = feather ? 'Feathered glaze and clay speckles' : 'Slip glaze speckles'
  texture.colorSpace = THREE.SRGBColorSpace
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

type Tile = {
  theta: number
  width: number
  bottom: number
  top: number
  curve: number
  lean: number
  uneven: number
  rounding: number
  tipLift: number
  shoulder: number
  color: THREE.Color
  variant: number
  feather: boolean
}

type Vertex = {
  theta: number
  y: number
  lift: number
  u: number
  v: number
  shade: number
}

function tileVertex(tile: Tile, widthPoint: number, v: number): Vertex {
  const tip = Math.min(1, v / tile.rounding)
  const cap = Math.sqrt(tip * (2 - tip))
  const scallop = widthPoint * cap
  const side = Math.abs(widthPoint)
  const drape = 1 + tile.uneven * Math.sin(v * 6.7 + tile.variant) - .064 * v
  const theta = tile.theta + tile.lean * (1 - v) + tile.curve * Math.sin(Math.PI * v)
    + tile.width * .5 * scallop * drape
  const y = THREE.MathUtils.lerp(tile.bottom, tile.top, v) + scallop * tile.uneven * .084 * (1 - v)
  const bevel = THREE.MathUtils.smoothstep(side, .68, 1) * cap
  const crown = Math.cos(widthPoint * Math.PI / 2) * Math.sin(Math.PI * v) * .009
  const shoulder = THREE.MathUtils.smoothstep(1 - v, .01, .62) * tile.shoulder
  const lift = (tile.feather ? .0006 : .0028) + tile.tipLift * (1 - v) ** 1.62 + shoulder + crown - bevel * .005 * (1 - v)
  const shade = 1.03 - .15 * bevel - .065 * (1 - v) ** 3
    + .035 * Math.sin(13 * v + tile.variant + scallop * 3)
  return { theta, y, lift, u: widthPoint * .5 + .5, v, shade }
}

function makeTileBatch(feather: boolean) {
  const positions: number[] = []
  const colors: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  function addVertex(point: Vertex, tile: Tile, lift = point.lift, brightness = 1) {
    const index = positions.length / 3
    const position = scaledCupSurface(point.theta, point.y, lift)
    positions.push(position.x, position.y, position.z)
    const tint = point.shade * brightness
    colors.push(tile.color.r * tint, tile.color.g * tint, tile.color.b * tint)
    const acrossVariant = .5 + point.u * (atlasTileWidth - 1)
    uvs.push((tile.variant * atlasTileWidth + acrossVariant) / (atlasTileWidth * atlasVariants), point.v)
    return index
  }

  function addTile(tile: Tile) {
    const tip = tileVertex(tile, 0, 0)
    const tipIndex = addVertex(tip, tile)
    const rows = longitudinalSteps.map((v) => Array.from({ length: columns + 1 }, (_, column) => {
      const vertex = tileVertex(tile, column * 2 / columns - 1, v)
      return { vertex, index: addVertex(vertex, tile) }
    }))
    for (let column = 0; column < columns; column++) {
      indices.push(tipIndex, rows[0][column].index, rows[0][column + 1].index)
      for (let row = 1; row < rows.length; row++) {
        const lower = rows[row - 1]
        const upper = rows[row]
        indices.push(lower[column].index, upper[column].index, lower[column + 1].index,
          lower[column + 1].index, upper[column].index, upper[column + 1].index)
      }
    }

    const outline = [{ vertex: tip, index: tipIndex }, ...rows.map((row) => row[0]),
      ...rows[rows.length - 1].slice(1), ...rows.slice(0, -1).reverse().map((row) => row[columns])]
    const underside = outline.map(({ vertex }) => addVertex(vertex, tile, Math.max(.0001, vertex.lift - .025), .69))
    const bottomCenter = addVertex(tileVertex(tile, 0, .55), tile, .0001, .70)
    for (let edge = 0; edge < outline.length; edge++) {
      const next = (edge + 1) % outline.length
      indices.push(outline[next].index, outline[edge].index, underside[edge],
        outline[next].index, underside[edge], underside[next], underside[next], underside[edge], bottomCenter)
    }
  }

  function finish() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const material = new THREE.MeshPhysicalMaterial({
      map: glazeTexture(feather), vertexColors: true,
      roughness: feather ? .32 : .29, clearcoat: .65, clearcoatRoughness: .23,
      transparent: feather, alphaTest: feather ? .018 : 0,
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = feather ? 'Brush-feathered top row of ceramic slips' : 'Three lapped rows of glazed ceramic slips'
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }

  return { addTile, finish }
}

export function createScaledCupTiles() {
  const group = new THREE.Group()
  group.name = 'Four lapped courses of colorful ceramic slips'
  const top = makeTileBatch(true)
  const lower = makeTileBatch(false)
  const random = makeRandom(417033)

  for (const [row, course] of courses.entries()) {
    for (let i = 0; i < tileCount; i++) {
      if (row === 0 && i === 0) continue
      const theta = (i + course.shift) * tileStep + (random() - .5) * .030
      const byHandle = Math.abs(Math.atan2(Math.sin(theta), Math.cos(theta))) < .155
      const wave = .011 * Math.sin(theta * 4 + row * 1.7)
      const bottom = course.bottom + wave + (random() - .5) * .033 + (row === 3 && byHandle ? .078 : 0)
      const roof = course.top + (random() - .5) * (row === 0 ? .011 : .035)
      const batch = row === 0 ? top : lower
      batch.addTile({
        theta, width: tileStep * (.99 + random() * .13), bottom, top: roof,
        curve: (random() - .5) * .035, lean: (random() - .5) * .059, uneven: (random() - .5) * .15,
        rounding: .29 + random() * .10, tipLift: .024 + random() * .026, shoulder: .009 + random() * .007,
        color: new THREE.Color(course.hues[i]).multiplyScalar(.88 + random() * .23),
        variant: (i * 5 + row * 3) % atlasVariants, feather: row === 0,
      })
    }
  }

  group.add(lower.finish(), top.finish())
  return group
}
