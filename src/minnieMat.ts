import * as THREE from 'three'

export const minnieMat = { x: -4.76, z: 3.53, width: 1.46, depth: 0.88, floorY: 0.045, rise: 0.059 } as const
const cornerRadius = 0.16

export function minnieMatRise(x: number, z: number) {
  const edgeX = Math.abs(x - minnieMat.x) - minnieMat.width / 2 + cornerRadius
  const edgeZ = Math.abs(z - minnieMat.z) - minnieMat.depth / 2 + cornerRadius
  const edgeDistance = Math.hypot(Math.max(edgeX, 0), Math.max(edgeZ, 0)) + Math.min(Math.max(edgeX, edgeZ), 0)
  const inside = cornerRadius - edgeDistance
  const cushion = minnieMat.rise * THREE.MathUtils.smoothstep(inside, 0.01, 0.16)
  const bolster = 0.116 * THREE.MathUtils.smoothstep(inside, 0.004, 0.068)
    * (1 - THREE.MathUtils.smoothstep(inside, 0.075, 0.163))
  return Math.max(cushion, bolster)
}

function outline(width: number, depth: number, radius: number) {
  const x = width / 2
  const z = depth / 2
  const shape = new THREE.Shape()
  shape.moveTo(-x + radius, -z)
  shape.lineTo(x - radius, -z)
  shape.quadraticCurveTo(x, -z, x, -z + radius)
  shape.lineTo(x, z - radius)
  shape.quadraticCurveTo(x, z, x - radius, z)
  shape.lineTo(-x + radius, z)
  shape.quadraticCurveTo(-x, z, -x, z - radius)
  shape.lineTo(-x, -z + radius)
  shape.quadraticCurveTo(-x, -z, -x + radius, -z)
  shape.closePath()
  return shape
}

function fleeceBump(repeatX: number, repeatY: number) {
  const size = 96
  const pixels = new Uint8Array(size * size)
  let seed = 6241
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const x = i % size
    const y = Math.floor(i / size)
    const tufts = Math.sin(x * Math.PI / 8 + 1.3 * Math.sin(y * Math.PI / 8))
      * Math.cos(y * Math.PI / 6 + 1.4 * Math.cos(x * Math.PI / 6))
    pixels[i] = 128 + 51 * tufts + 36 * ((seed >>> 24) / 255 - 0.5)
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RedFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(repeatX, repeatY)
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

export function createMinnieMat() {
  const { x, z, width, depth, floorY, rise } = minnieMat
  const mat = new THREE.Group()
  mat.name = 'minnie-sleep-mat'
  mat.position.set(-x, 0, z)

  function add(geometry: THREE.BufferGeometry, material: THREE.Material, y = 0) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.y = y
    mesh.castShadow = mesh.receiveShadow = true
    // Taps on the mat use the same floor gestures as the boards under it.
    mesh.raycast = () => undefined
    mat.add(mesh)
  }

  const base = new THREE.ExtrudeGeometry(outline(width - 0.03, depth - 0.03, cornerRadius), {
    depth: 0.034, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 3, curveSegments: 10,
  }).rotateX(-Math.PI / 2)
  add(base, new THREE.MeshStandardMaterial({ color: 0x77787b, roughness: 1 }), floorY + 0.01)

  const quilt = new THREE.PlaneGeometry(width - 0.16, depth - 0.16, 108, 64).rotateX(-Math.PI / 2)
  const points = quilt.attributes.position
  const colors = new Float32Array(points.count * 3)
  for (let i = 0; i < points.count; i++) {
    const diagonalX = points.getX(i) / 0.36
    const diagonalZ = points.getZ(i) / 0.32
    const across = diagonalX + diagonalZ + 0.5
    const along = diagonalX - diagonalZ + 0.5
    const seam = Math.min(Math.abs(across - Math.round(across)), Math.abs(along - Math.round(along)))
    const puff = THREE.MathUtils.smoothstep(seam, 0.008, 0.16)
    points.setY(i, floorY + rise - 0.012 * (1 - puff))
    colors.fill(0.83 + 0.17 * puff, i * 3, i * 3 + 3)
  }
  quilt.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  quilt.computeVertexNormals()
  add(quilt, new THREE.MeshStandardMaterial({
    color: 0xb5b5b7, roughness: 1, vertexColors: true, bumpMap: fleeceBump(5, 3), bumpScale: 0.026,
  }))

  const rimRadius = 0.072
  const outlinePoints = outline(width - 2 * rimRadius, depth - 2 * rimRadius, 0.105).getSpacedPoints(100)
  const rimPath = new THREE.CatmullRomCurve3(
    outlinePoints.slice(0, -1).map((point) => new THREE.Vector3(point.x, 0, -point.y)), true,
  )
  const rim = new THREE.TubeGeometry(rimPath, 144, rimRadius, 12, true).scale(1, 0.83, 1)
  add(rim, new THREE.MeshStandardMaterial({ color: 0xa0a1a4, roughness: 1, bumpMap: fleeceBump(12, 2), bumpScale: 0.024 }),
    floorY + 0.056)
  return mat
}
