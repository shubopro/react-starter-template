import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createDiorama } from './dioramaModels';
import { isChinchillaBoard, type ChinchillaBoard, type ChinchillaDestination, type ChinchillaTarget } from './chinchillaHabitat';
import { createChinchillaTaps } from './chinchillaTaps';
import { disposeScene } from './disposeScene';
import { configureViewGestures } from './viewGestures';
import { createMinnieModel } from './minnieModel';
import { createMinnieBehavior } from './minnieBehavior';
import { minnieFoodBowlId, minnieFoodLevels, minnieWaterBowlId, minnieWaterLevels, watchMinnieBowl } from './minnieMeal';
import type { Exhibit } from './exhibits';

interface DioramaProps {
	items: readonly Exhibit[];
	onSelect: (id: string) => void;
	onAvailabilityChange: (available: boolean) => void;
}

const cameraOffset = new THREE.Vector3(-5.3, 10, 16).setLength(25);
const hoverColor = new THREE.Color(0xffbf73);
const cageDestinations = [
	['upper', '上层'], ['middle', '中层'], ['lower', '下层'], ['floor', '笼底'], ['wheel', '跑轮'],
] as const satisfies readonly (readonly [ChinchillaDestination, string])[];

type MeshMaterial = THREE.Material | THREE.Material[];

function makeHighlight(material: THREE.Material) {
	const highlighted = material.clone();
	if (highlighted instanceof THREE.MeshStandardMaterial) {
		highlighted.emissive.copy(hoverColor);
		highlighted.emissiveIntensity = 0.34;
	}
	if (highlighted instanceof THREE.MeshBasicMaterial) highlighted.color.lerp(hoverColor, 0.38);
	return highlighted;
}

export default function Diorama({ items, onSelect, onAvailabilityChange }: DioramaProps) {
	const surfaceRef = useRef<HTMLDivElement>(null);
	const requestDrawRef = useRef<() => void>(null);
	const interactRef = useRef<(id: string) => void>(null);
	const moveChinchillaRef = useRef<(target: ChinchillaDestination) => void>(null);
	const focusedCageTarget = useRef<ChinchillaDestination | null>(null);
	const [foodLevel, setBowlLevel] = useState(0);
	const [waterLevel, setWaterReadout] = useState(0);
	const keyboardTargetRef = useRef<string | null>(null);
	const callbacks = useRef({ onSelect, onAvailabilityChange });

	useEffect(() => {
		callbacks.current = { onSelect, onAvailabilityChange };
	}, [onSelect, onAvailabilityChange]);

	useEffect(() => {
		const surface = surfaceRef.current;
		if (!surface) return;

		let renderer: THREE.WebGLRenderer;
		try {
			renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
		} catch {
			callbacks.current.onAvailabilityChange(false);
			return;
		}

		const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
		renderer.setPixelRatio(Math.min(window.devicePixelRatio, coarsePointer ? 1.5 : 2));
		renderer.shadowMap.enabled = true;
		renderer.shadowMap.type = THREE.PCFShadowMap;
		renderer.shadowMap.autoUpdate = false;
		renderer.shadowMap.needsUpdate = true;
		renderer.toneMapping = THREE.ACESFilmicToneMapping;
		renderer.toneMappingExposure = 1.08;
		const canvas = renderer.domElement;
		canvas.setAttribute('aria-hidden', 'true');
		surface.append(canvas);

		const { root, landmarks, floor, cutawayWalls, floorCenterZ, animatePond, animateStudio, chinchilla, setFoodLevel, setWaterLevel } = createDiorama();
		const minnie = createMinnieModel();
		const behavior = createMinnieBehavior(minnie, (kind) => {
			const bowl = kind === 'food' ? meal : drinkingWater;
			bowl.consume();
		});
		landmarks.minnie = { object: minnie.root, anchor: new THREE.Vector3() };
		minnie.root.traverse((object) => { object.castShadow = false; });
		const pickTargets = [root, minnie.root];
		const scene = new THREE.Scene();
		scene.add(root, minnie.root, new THREE.HemisphereLight(0xfff8ee, 0xd4ae9a, 1.7));
		root.updateMatrixWorld(true);

		const sunlight = new THREE.DirectionalLight(0xffecd6, 2.35);
		sunlight.position.set(-7, 13, 8);
		sunlight.castShadow = true;
		sunlight.shadow.mapSize.setScalar(coarsePointer ? 1024 : 2048);
		sunlight.shadow.camera.left = -13;
		sunlight.shadow.camera.right = 13;
		sunlight.shadow.camera.top = 10;
		sunlight.shadow.camera.bottom = -10;
		sunlight.shadow.camera.far = 38;
		sunlight.shadow.bias = -0.0002;
		sunlight.shadow.normalBias = 0.04;
		sunlight.shadow.radius = 3;
		sunlight.shadow.camera.updateProjectionMatrix();
		const fillLight = new THREE.DirectionalLight(0xe4f1ff, 0.85);
		fillLight.position.set(8, 5, -4);
		scene.add(sunlight, fillLight);

		const contactCanvas = document.createElement('canvas');
		contactCanvas.width = contactCanvas.height = 64;
		const contactContext = contactCanvas.getContext('2d');
		let minnieShadow: THREE.Mesh | undefined;
		if (contactContext) {
			const gradient = contactContext.createRadialGradient(32, 32, 5, 32, 32, 32);
			gradient.addColorStop(0, 'rgba(77, 54, 29, 0.46)');
			gradient.addColorStop(0.52, 'rgba(77, 54, 29, 0.29)');
			gradient.addColorStop(1, 'rgba(77, 54, 29, 0)');
			contactContext.fillStyle = gradient;
			contactContext.fillRect(0, 0, 64, 64);
			const map = new THREE.CanvasTexture(contactCanvas);
			map.colorSpace = THREE.SRGBColorSpace;
			const contactShadow = new THREE.Mesh(
				new THREE.PlaneGeometry(20, 12),
				new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
			);
			contactShadow.rotation.x = -Math.PI / 2;
			contactShadow.position.set(0, new THREE.Box3().setFromObject(root).min.y - 0.035, floorCenterZ);
			minnieShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.72), contactShadow.material);
			minnieShadow.rotation.x = -Math.PI / 2;
			minnieShadow.position.y = 0.041;
			scene.add(contactShadow, minnieShadow);
		}

		const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 90);
		const controls = new OrbitControls(camera, canvas);
		const disposeGestures = configureViewGestures(canvas, controls);
		const initialTarget = new THREE.Vector3(0, 1.65, floorCenterZ);
		controls.target.copy(initialTarget);
		controls.cursor.copy(initialTarget);
		controls.maxTargetRadius = 8;
		camera.position.copy(initialTarget).add(cameraOffset);
		controls.minPolarAngle = 0.35;
		controls.maxPolarAngle = 1.19;
		controls.minZoom = 0.75;
		controls.maxZoom = 3.5;
		controls.rotateSpeed = 0.72;
		controls.zoomSpeed = 0.85;
		controls.update();

		const landmarkIds = new Map<THREE.Object3D, string>();
		for (const [id, landmark] of Object.entries(landmarks)) landmarkIds.set(landmark.object, id);
		const raycaster = new THREE.Raycaster();
		const point = new THREE.Vector2();
		const direction = new THREE.Vector3();
		const cageTaps = createChinchillaTaps((target, double) => {
			if (target === 'chinchilla') selectedCageTarget = null;
			else if (target === 'wheel' && double) selectedCageTarget = target;
			chinchilla.tap(target, double, camera.position);
			wakeChinchilla();
		});
		const activePointers = new Set<number>();
		const highlightedMaterials = new Map<THREE.Mesh, MeshMaterial>();
		let highlightedId: string | null = null;
		let pointerPosition: { x: number; y: number } | null = null;
		let pointerMoved = false;
		let floorDwell: { x: number; y: number; touchId?: number; board?: ChinchillaBoard } | undefined;
		let floorDwellTimer: number | undefined;
		const dwellRadius = 3;
		let pickNeeded = false;
		let hovered: string | null = null;
		let hoveredCageTarget: ChinchillaTarget | null = null;
		let selectedCageTarget: ChinchillaDestination | null = null;
		let tap: { id: number; x: number; y: number } | null = null;
		let lastFloorTap: { type: string; x: number; y: number; at: number } | null = null;
		let touchSelection: { id: string; x: number; y: number; at: number } | null = null;
		let frame = 0;
		let width = 0;
		let height = 0;
		let contextLost = false;
		let animationTimer: number | undefined;
		let lastPondFrame = 0;
		let lastStudioFrame = 0;
		let lastChinchillaFrame = 0;
		let chinchillaResponding = false;
		let keepMinnieActiveUntil = 0;
		const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
		chinchilla.setReducedMotion(reduceMotion.matches);
		const pondStart = performance.now();

		function requestDraw() {
			if (!frame && !contextLost && width && height) frame = requestAnimationFrame(draw);
		}

		function resize() {
			const nextWidth = surface.clientWidth;
			const nextHeight = surface.clientHeight;
			if (!nextWidth || !nextHeight || (nextWidth === width && nextHeight === height)) return;
			cancelDwell();
			cageTaps.cancel();
			pointerMoved = false;
			width = nextWidth;
			height = nextHeight;
			const aspect = width / height;
			const frameHeight = Math.max(10.72, 18.1 / aspect);
			camera.left = -frameHeight * aspect / 2;
			camera.right = -camera.left;
			camera.top = frameHeight / 2;
			camera.bottom = -camera.top;
			camera.updateProjectionMatrix();
			renderer.setSize(width, height, false);
			requestDraw();
		}

		function syncAnimation() {
			const now = performance.now();
			const active = !document.hidden && !contextLost
				&& (!reduceMotion.matches || chinchillaResponding || now < keepMinnieActiveUntil);
			if (active && animationTimer === undefined) {
				animationTimer = window.setInterval(requestDraw, 40);
			} else if (!active && animationTimer !== undefined) {
				window.clearInterval(animationTimer);
				animationTimer = undefined;
			}
		}

		function motionPreferenceChanged() {
			lastChinchillaFrame = 0;
			chinchilla.setReducedMotion(reduceMotion.matches);
			if (reduceMotion.matches) behavior.update(performance.now(), false);
			syncAnimation();
			requestDraw();
		}

		function cameraChanged() {
			if (!tap) {
				lastFloorTap = null;
				cageTaps.cancel();
			}
			cancelDwell();
			pointerMoved = false;
			pickNeeded = true;
			requestDraw();
		}

		function visibilityChanged() {
			lastChinchillaFrame = 0;
			cancelDwell();
			cageTaps.cancel();
			pointerMoved = false;
			syncAnimation();
		}

		function wakeMinnie(now: number) {
			keepMinnieActiveUntil = now + 30_000;
			syncAnimation();
		}

		function wakeChinchilla() {
			chinchillaResponding = true;
			syncAnimation();
			requestDraw();
		}

		function moveChinchilla(target: ChinchillaDestination) {
			cancelDwell();
			cageTaps.cancel();
			pointerMoved = false;
			lastFloorTap = null;
			selectedCageTarget = target;
			chinchilla.tap(target, target === 'wheel', camera.position);
			wakeChinchilla();
		}

		function inviteFloor(point: THREE.Vector3) {
			const now = performance.now();
			if (behavior.invite(point.x, point.z, now)) {
				wakeMinnie(now);
				requestDraw();
			}
		}

		function cancelDwell() {
			window.clearTimeout(floorDwellTimer);
			floorDwellTimer = undefined;
			floorDwell = undefined;
		}

		function startDwell(candidate: NonNullable<typeof floorDwell>) {
			if (floorDwell && floorDwell.touchId === candidate.touchId && floorDwell.board === candidate.board
				&& Math.hypot(candidate.x - floorDwell.x, candidate.y - floorDwell.y) <= dwellRadius) return;
			cancelDwell();
			floorDwell = candidate;
			floorDwellTimer = window.setTimeout(() => {
				floorDwellTimer = undefined;
				if (document.hidden || contextLost || document.elementFromPoint(candidate.x, candidate.y) !== canvas) return;
				if (candidate.touchId !== undefined) {
					if (activePointers.size !== 1 || tap?.id !== candidate.touchId) return;
					tap = null;
					lastFloorTap = null;
				} else if (activePointers.size) return;
				const hit = findExhibit(candidate.x, candidate.y);
				if (candidate.board && hit?.cageTarget === candidate.board) {
					cageTaps.cancel();
					selectedCageTarget = candidate.board;
					chinchilla.approach(candidate.board, camera.position);
					wakeChinchilla();
				} else if (!candidate.board && hit?.floor) inviteFloor(hit.floor);
			}, 2000);
		}

		function tapFloor(point: THREE.Vector3, event: PointerEvent) {
			const { pointerType: type, clientX: x, clientY: y } = event;
			const now = performance.now();
			const touch = type === 'touch';
			const previous = lastFloorTap;
			const doubleTap = previous?.type === type && now - previous.at <= (touch ? 470 : 420)
				&& Math.hypot(x - previous.x, y - previous.y) <= (touch ? 25 : 16);
			if (doubleTap) {
				lastFloorTap = null;
				behavior.summon(point.x, point.z, now);
				wakeMinnie(now);
				return;
			}
			lastFloorTap = type === 'mouse' || touch ? { type, x, y, at: now } : null;
			if (!behavior.queueMealWalk(point.x, point.z)) inviteFloor(point);
		}

		function updateCutaway() {
			direction.subVectors(camera.position, controls.target);
			direction.y = 0;
			direction.normalize();
			const walls = [
				[cutawayWalls.back, direction.z > -0.27],
				[cutawayWalls.left, direction.x > -0.74],
				[cutawayWalls.right, direction.x < 0.32],
			] as const;
			for (const [wall, visible] of walls) {
				if (!wall || wall.visible === visible) continue;
				wall.visible = visible;
				renderer.shadowMap.needsUpdate = true;
			}
		}

		function findExhibit(clientX: number, clientY: number): {
			id: string | null; floor: THREE.Vector3 | null; cageTarget: ChinchillaTarget | null;
		} | null {
			const rect = canvas.getBoundingClientRect();
			if (!rect.width || !rect.height) return null;
			point.set(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2);
			if (Math.abs(point.x) > 1 || Math.abs(point.y) > 1) return null;
			camera.updateMatrixWorld();
			raycaster.setFromCamera(point, camera);
			for (const intersection of raycaster.intersectObjects(pickTargets, true)) {
				let id: string | null = null;
				let ground = false;
				let insideCage = false;
				let object: THREE.Object3D | null = intersection.object;
				while (object?.visible) {
					id ??= landmarkIds.get(object) ?? null;
					ground ||= object === floor;
					insideCage ||= object === chinchilla.cage;
					object = object.parent;
				}
				if (!object) return {
					id, floor: ground && intersection.point.y > 0 ? intersection.point : null,
					cageTarget: insideCage ? chinchilla.pick(raycaster) : null,
				};
			}
			return null;
		}

		function highlightExhibit(id: string | null) {
			if (id === highlightedId) return;
			for (const [mesh, material] of highlightedMaterials) {
				const highlights = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
				mesh.material = material;
				for (const highlight of highlights) highlight.dispose();
			}
			highlightedMaterials.clear();
			highlightedId = id;
			const target = id ? landmarks[id]?.object : undefined;
			target?.traverse((object) => {
				if (!(object instanceof THREE.Mesh)) return;
				for (let parent: THREE.Object3D | null = object; parent && parent !== target; parent = parent.parent) {
					if (landmarkIds.has(parent)) return;
				}
				highlightedMaterials.set(object, object.material);
				object.material = Array.isArray(object.material) ? object.material.map(makeHighlight) : makeHighlight(object.material);
			});
		}

		function revealKeyboardTarget(id: string) {
			const target = landmarks[id]?.object;
			if (!target) return;
			let visible = true;
			for (let object: THREE.Object3D | null = target; object; object = object.parent) {
				visible &&= object.visible;
			}
			camera.updateMatrixWorld();
			const location = new THREE.Box3().setFromObject(target).getCenter(direction).project(camera);
			if (visible && Math.abs(location.x) < 0.97 && Math.abs(location.y) < 0.97) return;
			controls.target.copy(initialTarget);
			camera.position.copy(initialTarget).add(cameraOffset);
			camera.zoom = 1;
			camera.updateProjectionMatrix();
			controls.update();
			updateCutaway();
		}

		function draw(time: number) {
			frame = 0;
			updateCutaway();
			let chinchillaInMotion = false;
			if (!document.hidden) {
				const ambient = !reduceMotion.matches;
				if (ambient || chinchillaResponding) {
					const delta = lastChinchillaFrame ? Math.min(0.08, (time - lastChinchillaFrame) / 1000) : 0;
					const pose = chinchilla.update(delta);
					chinchillaInMotion = !!(pose.jump || pose.turn || pose.shuffle || pose.wheelSpeed);
					if (chinchillaResponding) {
						chinchillaResponding = chinchilla.hasMovement();
						if (!chinchillaResponding) selectedCageTarget = null;
					}
					lastChinchillaFrame = ambient || chinchillaResponding ? time : 0;
				} else lastChinchillaFrame = 0;
				if (ambient || time < keepMinnieActiveUntil) {
					const moving = behavior.update(time, ambient);
					if (!ambient && !moving) keepMinnieActiveUntil = 0;
				}
				minnie.root.updateMatrixWorld(true);
				if (minnieShadow) {
					minnieShadow.position.x = minnie.root.position.x;
					minnieShadow.position.z = minnie.root.position.z;
				}
				if (ambient && (cutawayWalls.back.visible || cutawayWalls.right.visible) && time - lastPondFrame >= 95) {
					animatePond((time - pondStart) / 1000);
					lastPondFrame = time;
				}
				if (ambient && time - lastStudioFrame >= 75) {
					animateStudio(time / 1000);
					lastStudioFrame = time;
				}
			}
			syncAnimation();

			const dragging = activePointers.size > 0;
			const keyboardTarget = keyboardTargetRef.current;
			if (!dragging && keyboardTarget && keyboardTarget !== highlightedId) revealKeyboardTarget(keyboardTarget);
			if (dragging || !pointerPosition) {
				hovered = null;
				hoveredCageTarget = null;
			} else if (pickNeeded || hovered === 'minnie') {
				const hit = findExhibit(pointerPosition.x, pointerPosition.y);
				hovered = hit?.id ?? null;
				hoveredCageTarget = hit?.cageTarget ?? null;
				if (pointerMoved) {
					if (hit?.floor) startDwell(pointerPosition);
					else if (isChinchillaBoard(hit?.cageTarget)) {
						startDwell({ ...pointerPosition, board: hit.cageTarget });
					} else cancelDwell();
				}
			}
			pointerMoved = false;
			pickNeeded = false;
			highlightExhibit(dragging ? null : keyboardTarget ?? hovered);
			chinchilla.highlight(dragging ? null : focusedCageTarget.current ?? hoveredCageTarget ?? selectedCageTarget);
			canvas.style.cursor = dragging ? 'grabbing' : hovered || hoveredCageTarget ? 'pointer' : 'grab';
			renderer.render(scene, camera);
			if (chinchillaInMotion) requestDraw();
		}

		function pointerDown(event: PointerEvent) {
			if (event.pointerType !== 'touch' && (event.button < 0 || event.button > 2)) return;
			touchSelection = null;
			cancelDwell();
			pointerMoved = false;
			activePointers.add(event.pointerId);
			pointerPosition = null;
			keyboardTargetRef.current = null;
			const isTap = event.button === 0 && !event.shiftKey && !event.ctrlKey && !event.metaKey && activePointers.size === 1;
			tap = isTap ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
			if (!isTap) {
				lastFloorTap = null;
				cageTaps.cancel();
			}
			if (isTap && event.pointerType === 'touch') {
				const hit = findExhibit(event.clientX, event.clientY);
				const start = { x: event.clientX, y: event.clientY, touchId: event.pointerId };
				if (hit?.floor) startDwell(start);
				else if (isChinchillaBoard(hit?.cageTarget)) startDwell({ ...start, board: hit.cageTarget });
			}
			requestDraw();
		}

		function pointerMove(event: PointerEvent) {
			if (floorDwell && (floorDwell.touchId === event.pointerId || event.pointerType === 'mouse')
				&& Math.hypot(event.clientX - floorDwell.x, event.clientY - floorDwell.y) > dwellRadius) cancelDwell();
			if (tap?.id === event.pointerId && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 6) {
				tap = null;
				lastFloorTap = null;
				cageTaps.cancel();
			}
			if (event.pointerType !== 'mouse') return;
			keyboardTargetRef.current = null;
			pointerPosition = { x: event.clientX, y: event.clientY };
			pointerMoved = !activePointers.size && !event.buttons;
			pickNeeded = true;
			requestDraw();
		}

		function pointerCancel(event: PointerEvent) {
			if (floorDwell?.touchId === event.pointerId) cancelDwell();
			activePointers.delete(event.pointerId);
			if (event.type === 'pointercancel') touchSelection = null;
			if (event.type === 'pointercancel' || (event.type === 'lostpointercapture' && tap?.id === event.pointerId)) {
				lastFloorTap = null;
				cageTaps.cancel();
			}
			if (tap?.id === event.pointerId) tap = null;
			requestDraw();
		}

		function pointerUp(event: PointerEvent) {
			if (tap?.id === event.pointerId && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) <= 6) {
				updateCutaway();
				const hit = findExhibit(event.clientX, event.clientY);
				if (isChinchillaBoard(hit?.cageTarget)) {
					moveChinchilla(hit.cageTarget);
				} else if (hit?.cageTarget) {
					lastFloorTap = null;
					cageTaps.tap(hit.cageTarget, event);
				} else if (hit?.floor) {
					cageTaps.cancel();
					tapFloor(hit.floor, event);
				} else {
					lastFloorTap = null;
					cageTaps.cancel();
					if (hit?.id && event.pointerType === 'touch') {
						// Open the dialog on the tap's click so it cannot receive that same click.
						touchSelection = { id: hit.id, x: event.clientX, y: event.clientY, at: performance.now() };
					} else if (hit?.id) selectTarget(hit.id);
				}
			} else {
				lastFloorTap = null;
				cageTaps.cancel();
			}
			if (event.pointerType === 'mouse') pointerPosition = { x: event.clientX, y: event.clientY };
			pickNeeded = true;
			pointerCancel(event);
		}

		function clickTouchSelection(event: MouseEvent) {
			const selection = touchSelection;
			touchSelection = null;
			if (selection && performance.now() - selection.at <= 600
				&& Math.hypot(event.clientX - selection.x, event.clientY - selection.y) <= 9) {
				selectTarget(selection.id);
			}
		}

		function pointerLeave(event: PointerEvent) {
			cancelDwell();
			pointerMoved = false;
			pointerPosition = null;
			if (event.pointerType === 'mouse') {
				lastFloorTap = null;
				cageTaps.cancel();
			}
			requestDraw();
		}

		function loseContext() {
			cancelDwell();
			cageTaps.cancel();
			lastChinchillaFrame = 0;
			contextLost = true;
			syncAnimation();
			cancelAnimationFrame(frame);
			frame = 0;
			callbacks.current.onAvailabilityChange(false);
		}

		function restoreContext() {
			contextLost = false;
			renderer.shadowMap.needsUpdate = true;
			callbacks.current.onAvailabilityChange(true);
			requestDraw();
		}

		const meal = watchMinnieBowl("food", (level) => {
			setFoodLevel(level);
			setBowlLevel(level);
			behavior.setBowlLevel('food', level);
			requestDraw();
		});

		const drinkingWater = watchMinnieBowl("water", (level) => {
			setWaterLevel(level);
			setWaterReadout(level);
			behavior.setBowlLevel('water', level);
			requestDraw();
		});

		function selectTarget(id: string) {
			cancelDwell();
			cageTaps.cancel();
			pointerMoved = false;
			lastFloorTap = null;
			if (id === minnieFoodBowlId || id === minnieWaterBowlId) {
				const kind = id === minnieFoodBowlId ? 'food' : 'water';
				const bowl = kind === 'food' ? meal : drinkingWater;
				const now = performance.now();
				if (bowl.add() && behavior.offerMeal(kind, now)) wakeMinnie(now);
			} else if (id === 'minnie') {
				const now = performance.now();
				behavior.react('pet', now);
				wakeMinnie(now);
				requestDraw();
			} else {
				callbacks.current.onSelect(id);
			}
		}

		requestDrawRef.current = requestDraw;
		interactRef.current = selectTarget;
		moveChinchillaRef.current = moveChinchilla;
		controls.addEventListener('change', cameraChanged);
		canvas.addEventListener('pointerdown', pointerDown, true);
		canvas.addEventListener('pointermove', pointerMove, true);
		canvas.addEventListener('pointerup', pointerUp, true);
		canvas.addEventListener('pointercancel', pointerCancel, true);
		canvas.addEventListener('lostpointercapture', pointerCancel, true);
		canvas.addEventListener('pointerleave', pointerLeave);
		canvas.addEventListener('click', clickTouchSelection);
		canvas.addEventListener('webglcontextlost', loseContext);
		canvas.addEventListener('webglcontextrestored', restoreContext);
		reduceMotion.addEventListener('change', motionPreferenceChanged);
		document.addEventListener('visibilitychange', visibilityChanged);
		window.addEventListener('blur', visibilityChanged);
		const observer = new ResizeObserver(resize);
		observer.observe(surface);
		resize();
		callbacks.current.onAvailabilityChange(true);
		return () => {
			requestDrawRef.current = null;
			interactRef.current = null;
			moveChinchillaRef.current = null;
			meal.dispose();
			drinkingWater.dispose();
			observer.disconnect();
			reduceMotion.removeEventListener('change', motionPreferenceChanged);
			document.removeEventListener('visibilitychange', visibilityChanged);
			window.removeEventListener('blur', visibilityChanged);
			cancelDwell();
			cageTaps.cancel();
			window.clearInterval(animationTimer);
			cancelAnimationFrame(frame);
			disposeGestures();
			controls.dispose();
			canvas.removeEventListener('pointerdown', pointerDown, true);
			canvas.removeEventListener('pointermove', pointerMove, true);
			canvas.removeEventListener('pointerup', pointerUp, true);
			canvas.removeEventListener('pointercancel', pointerCancel, true);
			canvas.removeEventListener('lostpointercapture', pointerCancel, true);
			canvas.removeEventListener('pointerleave', pointerLeave);
			canvas.removeEventListener('click', clickTouchSelection);
			canvas.removeEventListener('webglcontextlost', loseContext);
			canvas.removeEventListener('webglcontextrestored', restoreContext);
			highlightExhibit(null);
			sunlight.shadow.dispose();
			disposeScene(scene);
			renderer.dispose();
			renderer.forceContextLoss();
			canvas.remove();
		};
	}, []);

	function focusExhibit(id: string | null) {
		keyboardTargetRef.current = id;
		requestDrawRef.current?.();
	}

	function focusCage(target: ChinchillaDestination | null) {
		focusedCageTarget.current = target;
		requestDrawRef.current?.();
	}

	return (
		<div className="diorama">
			<div className="diorama-surface" ref={surfaceRef} aria-hidden="true" />
			<div className="chinchilla-controls" role="group" aria-label="龙猫笼">
				<span aria-hidden="true">龙猫笼</span>
				{cageDestinations.map(([target, label]) => (
					<button
						key={target}
						type="button"
						aria-label={target === 'wheel' ? '跑轮' : `跳到${label}`}
						onFocus={() => focusCage(target)}
						onBlur={() => focusCage(null)}
						onPointerEnter={() => focusCage(target)}
						onPointerLeave={(event) => {
							if (event.currentTarget !== document.activeElement) focusCage(null);
						}}
						onClick={() => moveChinchillaRef.current?.(target)}
					>
						{label}
					</button>
				))}
			</div>
			<button
				className="diorama-keyboard-target"
				type="button"
				aria-label="摸摸 Minnie"
				onFocus={() => focusExhibit("minnie")}
				onBlur={() => focusExhibit(null)}
				onClick={() => interactRef.current?.("minnie")}
			/>
			<button
				className="diorama-keyboard-target"
				type="button"
				aria-label="给 Minnie 的饭盆添食"
				aria-description={minnieFoodLevels[foodLevel]}
				onFocus={() => focusExhibit(minnieFoodBowlId)}
				onBlur={() => focusExhibit(null)}
				onClick={() => interactRef.current?.(minnieFoodBowlId)}
			/>
			<button
				className="diorama-keyboard-target"
				type="button"
				aria-label="给 Minnie 的水碗添水"
				aria-description={minnieWaterLevels[waterLevel]}
				onFocus={() => focusExhibit(minnieWaterBowlId)}
				onBlur={() => focusExhibit(null)}
				onClick={() => interactRef.current?.(minnieWaterBowlId)}
			/>
			{items.map((item) => (
				<button
					className="diorama-keyboard-target"
					key={item.id}
					type="button"
					aria-label={`查看${item.title}`}
					onFocus={() => focusExhibit(item.id)}
					onBlur={() => focusExhibit(null)}
					onClick={() => onSelect(item.id)}
				/>
			))}
		</div>
	);
}
