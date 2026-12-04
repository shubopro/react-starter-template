import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createDiorama } from './dioramaModels';
import { disposeScene } from './disposeScene';
import type { Exhibit } from './exhibits';

interface DioramaProps {
	items: readonly Exhibit[];
	onSelect: (id: string) => void;
	onAvailabilityChange: (available: boolean) => void;
}

const cameraOffset = new THREE.Vector3(-5.3, 10, 16).setLength(25);
const hoverColor = new THREE.Color(0xffbf73);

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

		const { root, landmarks, cutawayWalls } = createDiorama();
		const scene = new THREE.Scene();
		scene.add(root, new THREE.HemisphereLight(0xfff8ee, 0xd4ae9a, 1.7));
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
			contactShadow.position.y = new THREE.Box3().setFromObject(root).min.y - 0.035;
			scene.add(contactShadow);
		}

		const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 90);
		const controls = new OrbitControls(camera, canvas);
		controls.target.set(0, 1.65, 0);
		camera.position.copy(controls.target).add(cameraOffset);
		controls.enablePan = false;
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
		const activePointers = new Set<number>();
		const highlightedMaterials = new Map<THREE.Mesh, MeshMaterial>();
		let highlightedId: string | null = null;
		let pointerPosition: { x: number; y: number } | null = null;
		let tap: { id: number; x: number; y: number } | null = null;
		let frame = 0;
		let width = 0;
		let height = 0;
		let contextLost = false;

		function requestDraw() {
			if (!frame && !contextLost && width && height) frame = requestAnimationFrame(draw);
		}

		function resize() {
			const nextWidth = surface.clientWidth;
			const nextHeight = surface.clientHeight;
			if (!nextWidth || !nextHeight || (nextWidth === width && nextHeight === height)) return;
			width = nextWidth;
			height = nextHeight;
			const aspect = width / height;
			const frameHeight = Math.max(10.15, 17.95 / aspect);
			camera.left = -frameHeight * aspect / 2;
			camera.right = -camera.left;
			camera.top = frameHeight / 2;
			camera.bottom = -camera.top;
			camera.updateProjectionMatrix();
			renderer.setSize(width, height, false);
			requestDraw();
		}

		function updateCutaway() {
			direction.subVectors(camera.position, controls.target);
			direction.y = 0;
			direction.normalize();
			const walls = [
				[cutawayWalls.back, direction.z > -0.27],
				[cutawayWalls.left, direction.x > -0.74],
				[cutawayWalls.right, direction.x < 0.74],
			] as const;
			for (const [wall, visible] of walls) {
				if (!wall || wall.visible === visible) continue;
				wall.visible = visible;
				renderer.shadowMap.needsUpdate = true;
			}
		}

		function findExhibit(clientX: number, clientY: number) {
			const rect = canvas.getBoundingClientRect();
			if (!rect.width || !rect.height) return null;
			point.set(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2);
			if (Math.abs(point.x) > 1 || Math.abs(point.y) > 1) return null;
			camera.updateMatrixWorld();
			raycaster.setFromCamera(point, camera);
			for (const intersection of raycaster.intersectObject(root, true)) {
				let id: string | null = null;
				let object: THREE.Object3D | null = intersection.object;
				while (object?.visible) {
					id ??= landmarkIds.get(object) ?? null;
					object = object.parent;
				}
				if (!object) return id;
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
			camera.position.copy(controls.target).add(cameraOffset);
			camera.zoom = 1;
			camera.updateProjectionMatrix();
			controls.update();
			updateCutaway();
		}

		function draw() {
			frame = 0;
			updateCutaway();
			const dragging = activePointers.size > 0;
			const keyboardTarget = keyboardTargetRef.current;
			if (!dragging && keyboardTarget && keyboardTarget !== highlightedId) revealKeyboardTarget(keyboardTarget);
			const hovered = pointerPosition && !dragging ? findExhibit(pointerPosition.x, pointerPosition.y) : null;
			highlightExhibit(dragging ? null : keyboardTarget ?? hovered);
			canvas.style.cursor = dragging ? 'grabbing' : hovered ? 'pointer' : 'grab';
			renderer.render(scene, camera);
		}

		function pointerDown(event: PointerEvent) {
			if (event.pointerType !== 'touch' && event.button !== 0 && event.button !== 1) return;
			activePointers.add(event.pointerId);
			pointerPosition = null;
			keyboardTargetRef.current = null;
			tap = event.button === 0 && activePointers.size === 1 ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
			requestDraw();
		}

		function pointerMove(event: PointerEvent) {
			if (tap?.id === event.pointerId && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 6) tap = null;
			if (event.pointerType !== 'mouse') return;
			keyboardTargetRef.current = null;
			pointerPosition = { x: event.clientX, y: event.clientY };
			requestDraw();
		}

		function pointerCancel(event: PointerEvent) {
			activePointers.delete(event.pointerId);
			if (tap?.id === event.pointerId) tap = null;
			requestDraw();
		}

		function pointerUp(event: PointerEvent) {
			if (tap?.id === event.pointerId) {
				updateCutaway();
				const id = findExhibit(event.clientX, event.clientY);
				if (id) callbacks.current.onSelect(id);
			}
			if (event.pointerType === 'mouse') pointerPosition = { x: event.clientX, y: event.clientY };
			pointerCancel(event);
		}

		function pointerLeave() {
			pointerPosition = null;
			requestDraw();
		}

		function loseContext() {
			contextLost = true;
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

		requestDrawRef.current = requestDraw;
		controls.addEventListener('change', requestDraw);
		canvas.addEventListener('pointerdown', pointerDown, true);
		canvas.addEventListener('pointermove', pointerMove, true);
		canvas.addEventListener('pointerup', pointerUp, true);
		canvas.addEventListener('pointercancel', pointerCancel, true);
		canvas.addEventListener('lostpointercapture', pointerCancel, true);
		canvas.addEventListener('pointerleave', pointerLeave);
		canvas.addEventListener('webglcontextlost', loseContext);
		canvas.addEventListener('webglcontextrestored', restoreContext);
		const observer = new ResizeObserver(resize);
		observer.observe(surface);
		resize();
		callbacks.current.onAvailabilityChange(true);
		return () => {
			requestDrawRef.current = null;
			observer.disconnect();
			cancelAnimationFrame(frame);
			controls.dispose();
			canvas.removeEventListener('pointerdown', pointerDown, true);
			canvas.removeEventListener('pointermove', pointerMove, true);
			canvas.removeEventListener('pointerup', pointerUp, true);
			canvas.removeEventListener('pointercancel', pointerCancel, true);
			canvas.removeEventListener('lostpointercapture', pointerCancel, true);
			canvas.removeEventListener('pointerleave', pointerLeave);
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

	return (
		<div className="diorama">
			<div className="diorama-surface" ref={surfaceRef} aria-hidden="true" />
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
