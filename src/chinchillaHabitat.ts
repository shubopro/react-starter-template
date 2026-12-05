import * as THREE from 'three'
import { createChinchillaBehavior, type ChinchillaBoard } from './chinchillaBehavior'
import { chinchillaWheel, createChinchillaCage } from './chinchillaCage'
import { createChinchillaModel } from './chinchillaModel'
import { createChinchillaRig } from './chinchillaPose'

export type { ChinchillaBoard } from './chinchillaBehavior'
export type ChinchillaDestination = ChinchillaBoard | 'wheel'
export type ChinchillaTarget = ChinchillaDestination | 'chinchilla'

export function isChinchillaBoard(target: ChinchillaTarget | null | undefined): target is ChinchillaBoard {
  return !!target && target !== 'chinchilla' && target !== 'wheel'
}

const animalScale = 0.75
const boardNames = {
  floor: 'chinchilla-cage-floor',
  lower: 'chinchilla-lower-shelf',
  middle: 'chinchilla-middle-shelf',
  upper: 'chinchilla-upper-shelf',
} as const

export function createChinchillaHabitat(options?: Parameters<typeof createChinchillaBehavior>[1]) {
  const cage = createChinchillaCage()
  cage.name = 'chinchilla-cage'
  const bounds = new THREE.Box3().setFromObject(cage, true)
  const boards = new Map<THREE.Mesh, ChinchillaBoard>()
  const boardBounds = new THREE.Box3()
  const shelves = Object.fromEntries(Object.entries(boardNames).map(([level, name]) => {
    const board = cage.getObjectByName(name)
    if (!(board instanceof THREE.Mesh)) throw new Error(`Missing chinchilla enclosure board: ${level}`)
    boards.set(board, level as ChinchillaBoard)
    const edge = cage.getObjectByName(`${name}-edge`)
    if (edge instanceof THREE.Mesh) boards.set(edge, level as ChinchillaBoard)
    boardBounds.setFromObject(board, true)
    return [level, {
      x: board.position.x, y: boardBounds.max.y, z: board.position.z,
      width: boardBounds.max.x - boardBounds.min.x, depth: boardBounds.max.z - boardBounds.min.z,
    }]
  })) as Record<ChinchillaBoard, { x: number; y: number; z: number; width: number; depth: number }>

  const amber = 0xffbc61
  const boardHighlight = new THREE.MeshBasicMaterial({
    color: amber, transparent: true, opacity: 0.55, toneMapped: false, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  })
  const highlights = new Map<THREE.Mesh, ChinchillaDestination>()
  for (const [wood, board] of boards) {
    const tint = new THREE.Mesh(wood.geometry, boardHighlight)
    tint.name = `${wood.name}-highlight`
    tint.visible = false
    tint.raycast = () => {}
    wood.add(tint)
    highlights.set(tint, board)
  }

  const animal = new THREE.Group()
  animal.name = 'chinchilla'
  animal.scale.setScalar(animalScale)
  const model = createChinchillaModel()
  animal.add(model)
  cage.add(animal)
  const rig = createChinchillaRig(model)
  const body = model.getObjectByName('Cream plush coat with silver crown and charcoal cheek patches') ?? model
  model.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return
    object.castShadow = false
    if (object !== body) object.raycast = () => {}
  })
  const behavior = createChinchillaBehavior(shelves, options)
  const wheel = cage.getObjectByName('chinchilla-wheel-spinner')
  const wheelOpening = new THREE.Mesh(new THREE.CircleGeometry(chinchillaWheel.radius, 48),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, visible: false }))
  wheelOpening.name = 'chinchilla-wheel-opening'
  wheelOpening.position.set(chinchillaWheel.x, chinchillaWheel.y, chinchillaWheel.z + chinchillaWheel.treadWidth / 2)
  cage.add(wheelOpening)
  const wheelOutline = new THREE.Mesh(new THREE.RingGeometry(chinchillaWheel.radius - 0.026, chinchillaWheel.radius + 0.004, 48),
    new THREE.MeshBasicMaterial({ color: amber, side: THREE.DoubleSide, toneMapped: false }))
  wheelOutline.name = 'chinchilla-wheel-highlight'
  wheelOutline.position.copy(wheelOpening.position)
  wheelOutline.position.z += 0.007
  wheelOutline.visible = false
  wheelOutline.raycast = () => {}
  highlights.set(wheelOutline, 'wheel')
  cage.add(wheelOutline)
  const cameraLocal = new THREE.Vector3()

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.63, 0.51), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { strength: { value: 0.22 } },
    vertexShader: `varying vec2 uvPoint;
      void main() { uvPoint = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float strength; varying vec2 uvPoint;
      void main() { float alpha = 1.0 - smoothstep(0.05, 1.0, length(uvPoint * 2.0 - 1.0));
      gl_FragColor = vec4(0.21, 0.14, 0.09, alpha * strength); }`,
  }))
  shadow.rotation.x = -Math.PI / 2
  shadow.raycast = () => {}
  cage.add(shadow)
  const supports = Object.values(shelves).sort((a, b) => b.y - a.y)
  const targets = [body, ...boards.keys(), wheelOpening, ...(wheel ? [wheel] : [])]

  function update(delta: number) {
    const frame = behavior.update(delta)
    animal.position.set(frame.x, frame.y, frame.z)
    animal.rotation.y = frame.yaw
    const wheelRadius = frame.onWheel ? chinchillaWheel.treadRadius / animalScale : undefined
    const shuffle = frame.shuffle && {
      progress: frame.shuffle.progress,
      x: frame.shuffle.x / animalScale,
      z: frame.shuffle.z / animalScale,
    }
    rig.apply(frame.pose, frame.phase, frame.previousPose, frame.blend, wheelRadius, frame.jump, frame.turn, shuffle)
    if (wheel) wheel.rotation.z += (frame.wheelSpeed ?? 0) * delta
    const support = supports.find((surface) => frame.y >= surface.y - 0.012
      && Math.abs(frame.x - surface.x) < surface.width / 2 - 0.012
      && Math.abs(frame.z - surface.z) < surface.depth / 2 - 0.012)
    const lift = support ? Math.max(0, frame.y - support.y) : Infinity
    shadow.visible = !!support && lift < 0.24
    if (support && shadow.visible) {
      shadow.position.set(frame.x, support.y + 0.0015, frame.z)
      shadow.scale.setScalar(1 + lift * 1.4)
      shadow.material.uniforms.strength.value = 0.28 * (1 - lift / 0.24)
    }
    return frame
  }

  function pick(raycaster: THREE.Raycaster): ChinchillaTarget | null {
    const hits = raycaster.intersectObjects(targets)
    // The open wheel can be selected through its center, but the invisible disk
    // should never cover a visible wooden board.
    const hit = hits.find((intersection) => intersection.object !== wheelOpening)
    if (!hit) return hits.length ? 'wheel' : null
    if (hit.object === body) return 'chinchilla'
    if (wheel?.getObjectById(hit.object.id)) return 'wheel'
    return hit.object instanceof THREE.Mesh ? boards.get(hit.object) ?? null : null
  }

  function approach(board: ChinchillaBoard, cameraPosition: THREE.Vector3) {
    cage.worldToLocal(cameraLocal.copy(cameraPosition))
    const landing = shelves[board]
    behavior.approach(board, Math.atan2(cameraLocal.x - landing.x, cameraLocal.z - landing.z))
  }

  function highlight(target: ChinchillaTarget | null) {
    for (const [mesh, name] of highlights) mesh.visible = name === target
  }

  function tap(target: ChinchillaTarget, double: boolean, cameraPosition: THREE.Vector3) {
    if (target === 'wheel') {
      if (double) behavior.cue('wheel')
    } else if (isChinchillaBoard(target)) approach(target, cameraPosition)
    else if (double) behavior.descend()
    else behavior.avoid()
  }

  const initialFrame = update(0)
  return {
    cage, animal, model, bounds, shelves, initialFrame, update, pick, approach, tap, highlight,
    avoid: behavior.avoid, cue: behavior.cue, setReducedMotion: behavior.setReducedMotion,
    hasMovement: behavior.hasMovement,
  }
}
