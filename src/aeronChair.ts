import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

type SurfacePoint = (u: number, v: number) => THREE.Vector3

export function createAeronChair() {
  const chair = new THREE.Group()
  chair.name = 'Herman Miller Aeron Size B'
  const aluminum = new THREE.MeshStandardMaterial({ color: 0xadb4b5, roughness: 0.44, metalness: 0.35 })
  const frame = new THREE.MeshStandardMaterial({ color: 0x818a8d, roughness: 0.57 })
  const pads = new THREE.MeshStandardMaterial({ color: 0x5d666a, roughness: 0.82 })
  const tires = new THREE.MeshStandardMaterial({ color: 0x363d41, roughness: 0.86 })
  const weave = new THREE.MeshStandardMaterial({ color: 0xaaafb0, roughness: 0.94, side: THREE.DoubleSide })
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.fillStyle = '#999fa2'
      ctx.fillRect(0, 0, 128, 128)
      for (let coordinate = 0; coordinate < 128; coordinate += 4) {
        ctx.fillStyle = '#7b8286'
        ctx.fillRect(coordinate, 0, 1, 128)
        ctx.fillStyle = '#b6babe'
        ctx.fillRect(0, coordinate, 128, 1)
      }
      const texture = new THREE.CanvasTexture(canvas)
      texture.colorSpace = THREE.SRGBColorSpace
      texture.anisotropy = 4
      weave.color.setHex(0xffffff)
      weave.map = texture
    }
  }

  function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) {
    const object = new THREE.Mesh(geometry, material)
    object.position.set(x, y, z)
    object.castShadow = object.receiveShadow = true
    chair.add(object)
    return object
  }

  function box(x: number, y: number, z: number, w: number, h: number, d: number, material: THREE.Material) {
    return mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(h, w, d) * 0.32), material, x, y, z)
  }

  function tube(points: THREE.Vector3[], radius: number, material: THREE.Material, closed = false) {
    const curve = new THREE.CatmullRomCurve3(points, closed)
    mesh(new THREE.TubeGeometry(curve, closed ? 48 : 14, radius, 8, closed), material)
  }

  function upholsteredFrame(surface: SurfacePoint) {
    const panel = new THREE.PlaneGeometry(2, 2, 16, 16)
    const vertices = panel.attributes.position
    for (let index = 0; index < vertices.count; index++) {
      const u = vertices.getX(index)
      const v = vertices.getY(index)
      const point = surface(u * Math.sqrt(1 - 0.39 * v * v), v * Math.sqrt(1 - 0.39 * u * u))
      vertices.setXYZ(index, point.x, point.y, point.z)
    }
    panel.computeVertexNormals()
    mesh(panel, weave)

    const border = [
      [-1, -1], [-0.5, -1], [0, -1], [0.5, -1], [1, -1], [1, -0.5], [1, 0], [1, 0.5],
      [1, 1], [0.5, 1], [0, 1], [-0.5, 1], [-1, 1], [-1, 0.5], [-1, 0], [-1, -0.5],
    ].map(([u, v]) => surface(u * Math.sqrt(1 - 0.39 * v * v), v * Math.sqrt(1 - 0.39 * u * u)))
    tube(border, 0.025, aluminum, true)
  }

  mesh(new THREE.CylinderGeometry(0.050, 0.062, 0.26, 16), frame, 0, 0.265, 0)
  mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.217, 16), aluminum, 0, 0.423, 0)
  box(0, 0.52, -0.055, 0.289, 0.114, 0.29, frame)

  for (let index = 0; index < 5; index++) {
    const angle = (index / 5) * Math.PI * 2
    const x = Math.cos(angle)
    const z = Math.sin(angle)
    tube([
      new THREE.Vector3(x * 0.035, 0.208, z * 0.035),
      new THREE.Vector3(x * 0.20, 0.151, z * 0.20),
      new THREE.Vector3(x * 0.40, 0.121, z * 0.40),
    ], 0.032, aluminum)
    for (const side of [-1, 1]) {
      const wheel = mesh(new THREE.CylinderGeometry(0.050, 0.050, 0.023, 14), tires,
        x * 0.40 + x * side * 0.017, 0.087, z * 0.40 + z * side * 0.017)
      wheel.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, 0, z))
    }
  }

  upholsteredFrame((u, v) => new THREE.Vector3(u * (0.34 + v * 0.016),
    0.603 + v * 0.032 - 0.028 * (1 - u * u) * (1 - v * v), 0.263 * v + 0.029))
  upholsteredFrame((u, v) => new THREE.Vector3(u * (0.326 + 0.044 * v - 0.008 * v * v),
    1.039 + v * 0.326, -0.299 - v * 0.084 + u * u * 0.082))

  for (const side of [-1, 1]) {
    tube([
      new THREE.Vector3(side * 0.23, 0.52, -0.10),
      new THREE.Vector3(side * 0.275, 0.59, -0.26),
      new THREE.Vector3(side * 0.243, 0.80, -0.29),
    ], 0.032, frame)
    tube([
      new THREE.Vector3(side * 0.30, 0.55, -0.137),
      new THREE.Vector3(side * 0.397, 0.65, -0.125),
      new THREE.Vector3(side * 0.405, 0.818, -0.081),
    ], 0.031, aluminum)
    box(side * 0.402, 0.848, -0.045, 0.109, 0.043, 0.30, pads)
  }

  tube([new THREE.Vector3(0, 0.604, -0.225), new THREE.Vector3(0, 0.740, -0.315),
    new THREE.Vector3(0, 0.94, -0.344)], 0.034, frame)
  box(0, 0.825, -0.327, 0.219, 0.073, 0.042, frame)
  box(0.233, 0.519, 0.108, 0.12, 0.030, 0.066, pads)
  return chair
}
