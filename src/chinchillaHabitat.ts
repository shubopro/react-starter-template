import * as THREE from 'three'
import { createChinchillaBehavior, type ChinchillaBoard } from './chinchillaBehavior'
import { chinchillaWheel, createChinchillaCage } from './chinchillaCage'
import { createChinchillaModel } from './chinchillaModel'
import { createChinchillaRig } from './chinchillaPose'

export type { ChinchillaBoard } from './chinchillaBehavior'
export type ChinchillaTarget = ChinchillaBoard | 'chinchilla' | 'wheel'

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
  const boards = new Map<THREE.Object3D, ChinchillaBoard>()
  const boardBounds = new THREE.Box3()
  const shelves = Object.fromEntries(Object.entries(boardNames).map(([level, name]) => {
    const board = cage.getObjectByName(name)
    if (!board) throw new Error(`Missing chinchilla enclosure board: ${level}`)
    boards.set(board, level as ChinchillaBoard)
    boardBounds.setFromObject(board, true)
    return [level, {
      x: board.position.x, y: boardBounds.max.y, z: board.position.z,
      width: boardBounds.max.x - boardBounds.min.x, depth: boardBounds.max.z - boardBounds.min.z,
    }]
  })) as Record<ChinchillaBoard, { x: number; y: number; z: number; width: number; depth: number }>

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
    const hit = raycaster.intersectObjects(targets)[0]
    if (!hit) return null
    if (hit.object === body) return 'chinchilla'
    if (hit.object === wheelOpening || wheel?.getObjectById(hit.object.id)) return 'wheel'
    return boards.get(hit.object) ?? null
  }

  function approach(board: ChinchillaBoard, cameraPosition: THREE.Vector3) {
    cage.worldToLocal(cameraLocal.copy(cameraPosition))
    const landing = shelves[board]
    behavior.approach(board, Math.atan2(cameraLocal.x - landing.x, cameraLocal.z - landing.z))
  }

  function tap(target: ChinchillaTarget, double: boolean, cameraPosition: THREE.Vector3) {
    if (target === 'wheel') {
      if (double) behavior.cue('wheel')
    } else if (!double) behavior.avoid(target === 'chinchilla' ? undefined : target)
    else if (target === 'chinchilla') behavior.descend()
    else approach(target, cameraPosition)
  }

  const initialFrame = update(0)
  return {
    cage, animal, model, bounds, shelves, initialFrame, update, pick, approach, tap,
    avoid: behavior.avoid, cue: behavior.cue, setReducedMotion: behavior.setReducedMotion,
    hasMovement: behavior.hasMovement,
  }
}
