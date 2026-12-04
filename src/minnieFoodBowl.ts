import * as THREE from 'three'

const levels = [
  { count: 0, radius: 0, edge: 0, rise: 0, pellet: 0 },
  { count: 6, radius: 0.074, edge: 0.069, rise: 0.003, pellet: 0.019 },
  { count: 12, radius: 0.104, edge: 0.072, rise: 0.005, pellet: 0.020 },
  { count: 25, radius: 0.132, edge: 0.083, rise: 0.012, pellet: 0.019 },
  { count: 38, radius: 0.156, edge: 0.092, rise: 0.020, pellet: 0.018 },
  { count: 54, radius: 0.180, edge: 0.110, rise: 0.020, pellet: 0.0175 },
  { count: 70, radius: 0.201, edge: 0.128, rise: 0.021, pellet: 0.017 },
  { count: 88, radius: 0.219, edge: 0.148, rise: 0.028, pellet: 0.0168 },
  { count: 106, radius: 0.237, edge: 0.168, rise: 0.036, pellet: 0.0165 },
] as const

const turn = Math.PI * (3 - Math.sqrt(5))
const earthColors = [0x654331, 0x765037, 0x8b5938, 0x9c6840, 0xaf774b]

export function createMinnieFoodBowl(): { object: THREE.Group; setLevel: (level: number) => void } {
  const object = new THREE.Group()
  object.name = 'minnie-food-bowl'
  const profile = [
    [0, 0.006, 0x985c48], [0.145, 0.006, 0x985c48], [0.178, 0.014, 0xa5654e],
    [0.191, 0.027, 0xad6c54], [0.209, 0.050, 0xb06b53], [0.234, 0.078, 0xb9735b],
    [0.251, 0.112, 0xc47c61], [0.261, 0.147, 0xc38065], [0.272, 0.166, 0xcc896d],
    [0.275, 0.178, 0xd89778], [0.270, 0.186, 0xe4a98a], [0.255, 0.188, 0xe5af90],
    [0.245, 0.182, 0xe8b99b], [0.238, 0.163, 0xe5b99d], [0.228, 0.128, 0xe2b697],
    [0.211, 0.099, 0xe7c09f], [0.187, 0.079, 0xe5bd9b], [0.162, 0.069, 0xe5be9e],
    [0.125, 0.068, 0xe1b796], [0, 0.068, 0xe1b796],
  ]
  const bowlGeometry = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 40)
  const color = new THREE.Color()
  const positions = bowlGeometry.getAttribute('position')
  const uv = bowlGeometry.getAttribute('uv')
  const ceramicColors = new Float32Array(positions.count * 3)
  for (let index = 0; index < positions.count; index++) {
    const angle = uv.getX(index) * Math.PI * 2
    const profileIndex = index % profile.length
    const [radius, height, tone] = profile[profileIndex]
    const handmade = 1 + Math.sin(angle * 5 + height * 14) * 0.010
    positions.setXYZ(index, positions.getX(index) * handmade,
      height + Math.sin(angle * 3 + 0.35) * 0.0015 * radius / 0.275, positions.getZ(index) * handmade)
    color.setHex(tone).multiplyScalar(0.98 + 0.04 * Math.cos(angle * 3 + 0.56))
    color.toArray(ceramicColors, index * 3)
  }
  bowlGeometry.setAttribute('color', new THREE.BufferAttribute(ceramicColors, 3))
  bowlGeometry.computeVertexNormals()
  const bowl = new THREE.Mesh(bowlGeometry, new THREE.MeshStandardMaterial({
    roughness: 0.57,
    vertexColors: true,
  }))
  bowl.castShadow = true
  bowl.receiveShadow = true
  object.add(bowl)

  const pileGeometry = new THREE.LatheGeometry([
    [0, 0], [0.86, 0], [0.99, 0.19], [1, 0.41], [0.95, 0.52], [0.82, 0.7],
    [0.59, 0.84], [0.34, 0.95], [0.18, 0.98], [0, 1],
  ].map(([r, h]) => new THREE.Vector2(r, h)), 22)
  const pile = new THREE.Mesh(pileGeometry, new THREE.MeshStandardMaterial({ color: 0x795039, roughness: 0.94 }))
  pile.receiveShadow = true
  object.add(pile)

  const pelletGeometry = new THREE.IcosahedronGeometry(1, 1)
  const pelletPositions = pelletGeometry.getAttribute('position')
  for (let index = 0; index < pelletPositions.count; index++) {
    const x = pelletPositions.getX(index)
    const y = pelletPositions.getY(index)
    const z = pelletPositions.getZ(index)
    const form = 1 + 0.12 * Math.sin(5 * x + 2 * z) * Math.cos(6 * y)
    pelletPositions.setXYZ(index, x * form, y * form, z * form)
  }

  const pellets = new THREE.InstancedMesh(
    pelletGeometry,
    new THREE.MeshStandardMaterial({ roughness: 0.94 }),
    levels[levels.length - 1].count,
  )
  pellets.castShadow = true
  pellets.receiveShadow = true
  object.add(pellets)
  const kernel = new THREE.Object3D()
  let previous = -1

  function setLevel(level: number) {
    const index = Number.isFinite(level) ? THREE.MathUtils.clamp(Math.round(level), 0, levels.length - 1) : 0
    if (index === previous) return
    previous = index
    const fill = levels[index]

    pile.visible = index >= 4
    pile.position.y = fill.edge - 0.016
    pile.scale.set(fill.radius, 0.016 + fill.rise, fill.radius)

    pellets.visible = fill.count > 0
    pellets.count = fill.count
    for (let pellet = 0; pellet < fill.count; pellet++) {
      const angle = pellet * turn + 0.2 * Math.sin(pellet * 1.321)
      const fraction = Math.sqrt((pellet + 0.5) / fill.count)
      const size = fill.pellet * (0.82 + 0.31 * (0.5 + 0.5 * Math.sin(pellet * 7.13)))
      const distance = fraction * (fill.radius - size * 0.53)
      const dome = (1 - fraction * fraction) * fill.rise
      kernel.position.set(Math.cos(angle) * distance, fill.edge + dome + size * 0.26, Math.sin(angle) * distance)
      kernel.rotation.set(pellet * 0.916, pellet * 1.731, pellet * 0.731)
      kernel.scale.set(size * 1.13, size * 0.79, size)
      kernel.updateMatrix()
      pellets.setMatrixAt(pellet, kernel.matrix)
      pellets.setColorAt(pellet, color.setHex(earthColors[(pellet * 7 + Math.floor(pellet / 4)) % earthColors.length]))
    }
    pellets.instanceMatrix.needsUpdate = true
    if (pellets.instanceColor) pellets.instanceColor.needsUpdate = true
    pellets.boundingSphere = null
    pellets.boundingBox = null
  }

  setLevel(0)
  return { object, setLevel }
}
