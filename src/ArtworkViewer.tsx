import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { disposeScene } from './disposeScene';
import { configureViewGestures } from './viewGestures';
import type { Exhibit } from './exhibits';
import { createGalleryArtwork } from './galleryArtwork';
import { createStudioSetup } from './studioSetup';

type ArtworkAction = 'in' | 'out' | 'reset' | 'inside' | 'base';

interface ArtworkControls {
	setPlaying: (playing: boolean) => void;
	changeView: (action: ArtworkAction) => void;
}

const motionPreference = '(prefers-reduced-motion: reduce)';
const orbitKeys: Record<string, [horizontal: number, vertical: number]> = {
	ArrowLeft: [0.13, 0],
	ArrowRight: [-0.13, 0],
	ArrowUp: [0, 0.13],
	ArrowDown: [0, -0.13],
};

export default function ArtworkViewer({ item }: { item: Exhibit }) {
	const isArtwork = item.room === 'gallery';
	const isFlowerCup = item.id === 'blue-flower-cup';
	const surfaceRef = useRef<HTMLDivElement>(null);
	const controlsRef = useRef<ArtworkControls | null>(null);
	const explicitMotionChoice = useRef(false);
	const [playing, setPlaying] = useState(() => isArtwork && !window.matchMedia(motionPreference).matches);
	const [available, setAvailable] = useState(true);

	useEffect(() => {
		const surface = surfaceRef.current;
		if (!surface) return;

		const artwork = isArtwork ? createGalleryArtwork(item.id) : new THREE.Group();
		if (!artwork) {
			setAvailable(false);
			return;
		}
		const studioSetup = isArtwork ? null : createStudioSetup();
		if (studioSetup) {
			artwork.scale.x = -1;
			artwork.add(studioSetup);
		}

		let renderer: THREE.WebGLRenderer;
		try {
			renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
		} catch {
			disposeScene(artwork);
			setAvailable(false);
			return;
		}

		const touch = window.matchMedia('(pointer: coarse)').matches;
		renderer.setPixelRatio(Math.min(window.devicePixelRatio, touch ? 1.5 : 2));
		renderer.toneMapping = THREE.ACESFilmicToneMapping;
		renderer.toneMappingExposure = isFlowerCup ? 1.02 : 1.09;
		const canvas = renderer.domElement;
		canvas.tabIndex = 0;
		canvas.setAttribute('role', 'img');
		canvas.setAttribute('aria-label', `${item.title}的 3D 模型，可用方向键旋转`);
		surface.append(canvas);

		const bounds = new THREE.Box3().setFromObject(artwork);
		const sphere = bounds.getBoundingSphere(new THREE.Sphere());
		const diameter = Math.max(0.2, sphere.radius * 2);
		artwork.position.sub(sphere.center);
		const floating = new THREE.Group();
		floating.add(artwork);
		const scene = new THREE.Scene();
		scene.add(floating);
		let cupEnvironment: THREE.WebGLRenderTarget | undefined;

		function lightCup() {
			cupEnvironment?.dispose();
			const room = new RoomEnvironment();
			const generator = new THREE.PMREMGenerator(renderer);
			cupEnvironment = generator.fromScene(room, 0.10);
			scene.environment = cupEnvironment.texture;
			scene.environmentIntensity = 0.72;
			room.dispose();
			generator.dispose();
		}

		if (isFlowerCup) {
			lightCup();
			scene.add(new THREE.HemisphereLight(0xfff7ed, 0xa99d8b, 0.55));
			const key = new THREE.DirectionalLight(0xfff1de, 1.56);
			key.position.set(-3.6, 5.4, 4.4);
			const fill = new THREE.DirectionalLight(0xf0f5ff, 0.58);
			fill.position.set(4.2, 2.2, 2);
			const rim = new THREE.DirectionalLight(0xffefdc, 0.70);
			rim.position.set(0.5, 3.7, -4.8);
			scene.add(key, fill, rim);
		} else {
			scene.add(new THREE.HemisphereLight(0xfffaee, 0xcfb5a5, 1.9));
			const key = new THREE.DirectionalLight(0xffeee0, 2.45);
			key.position.set(-3, 5, 4);
			const rim = new THREE.DirectionalLight(0xe0ecff, 1.55);
			rim.position.set(4, 2, -3);
			scene.add(key, rim);
		}

		const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, diameter / 100, diameter * 10);
		if (isFlowerCup) camera.position.set(0.13, 0.23, 1);
		else camera.position.set(0.62, isArtwork ? 0.54 : 0.79, 1.24);
		camera.position.setLength(diameter * 2.5);
		const controls = new OrbitControls(camera, canvas);
		controls.cursorStyle = 'grab';
		controls.maxTargetRadius = diameter * 0.95;
		controls.minPolarAngle = 0.06;
		controls.maxPolarAngle = Math.PI - 0.06;
		controls.minZoom = 0.72;
		controls.maxZoom = isArtwork ? 3.8 : 5.2;
		controls.rotateSpeed = 0.7;
		controls.zoomSpeed = 0.9;
		controls.autoRotateSpeed = 1.4;
		controls.update();
		controls.saveState();

		let frame = 0;
		let width = 0;
		let height = 0;
		let resumeTimer: number | undefined;
		let studioTimer: number | undefined;
		let phase = 0;
		let lastMotionTime = 0;
		let lastStudioFrame = 0;
		let interacting = false;
		let contextLost = false;
		let motionEnabled = false;
		const preference = window.matchMedia(motionPreference);

		function requestDraw() {
			if (!frame && !contextLost && width && height) frame = requestAnimationFrame(draw);
		}

		function draw(time: number) {
			frame = 0;
			const moving = motionEnabled && !interacting && resumeTimer === undefined;
			const delta = moving && lastMotionTime ? Math.min((time - lastMotionTime) / 1000, 0.05) : 0;
			lastMotionTime = moving ? time : 0;
			phase += delta;
			if (isArtwork) floating.position.y = Math.sin(phase * 1.65) * diameter * 0.033;
			controls.autoRotate = moving;
			controls.update(delta);
			if (studioSetup && studioTimer !== undefined && time - lastStudioFrame >= 75) {
				studioSetup.updateLighting(time / 1000);
				lastStudioFrame = time;
			}
			renderer.render(scene, camera);
			if (moving) requestDraw();
		}

		function syncStudioMotion() {
			const active = studioSetup && !preference.matches && !document.hidden && !contextLost;
			if (active && studioTimer === undefined) {
				studioTimer = window.setInterval(requestDraw, 80);
			} else if (!active && studioTimer !== undefined) {
				window.clearInterval(studioTimer);
				studioTimer = undefined;
			}
		}

		function resize() {
			width = surface.clientWidth;
			height = surface.clientHeight;
			if (!width || !height) return;
			const aspect = width / height;
			const halfHeight = diameter * 0.645 * Math.max(1, 1 / aspect);
			camera.left = -halfHeight * aspect;
			camera.right = halfHeight * aspect;
			camera.top = halfHeight;
			camera.bottom = -halfHeight;
			camera.updateProjectionMatrix();
			renderer.setSize(width, height, false);
			requestDraw();
		}

		function holdMotion() {
			interacting = true;
			controls.autoRotate = false;
			window.clearTimeout(resumeTimer);
			resumeTimer = undefined;
			requestDraw();
		}

		function releaseMotion() {
			interacting = false;
			resumeTimer = window.setTimeout(() => {
				resumeTimer = undefined;
				requestDraw();
			}, 1600);
		}

		function changeView(action: ArtworkAction) {
			holdMotion();
			if (action === 'reset' || action === 'inside' || action === 'base') {
				phase = 0;
				controls.reset();
				if (action !== 'reset') {
					camera.position.set(0.10, action === 'inside' ? 1 : -1, 0.20).setLength(diameter * 2.5);
					controls.update();
				}
			} else {
				const scale = action === 'in' ? 1.24 : 1 / 1.24;
				camera.zoom = THREE.MathUtils.clamp(camera.zoom * scale, controls.minZoom, controls.maxZoom);
				camera.updateProjectionMatrix();
				controls.update();
			}
			releaseMotion();
		}

		function orbitWithKeys(event: KeyboardEvent) {
			const step = orbitKeys[event.key];
			if (!step) return;
			event.preventDefault();
			holdMotion();
			const [horizontal, vertical] = step;
			controls.rotateLeft(horizontal);
			controls.rotateUp(vertical);
			releaseMotion();
		}

		function loseContext() {
			contextLost = true;
			syncStudioMotion();
			cancelAnimationFrame(frame);
			frame = 0;
			canvas.style.visibility = 'hidden';
			setAvailable(false);
		}

		function restoreContext() {
			contextLost = false;
			if (isFlowerCup) lightCup();
			syncStudioMotion();
			canvas.style.visibility = '';
			setAvailable(true);
			requestDraw();
		}

		function honorMotionPreference(event: MediaQueryListEvent) {
			if (event.matches || (isArtwork && !explicitMotionChoice.current)) setPlaying(!event.matches);
			syncStudioMotion();
		}

		controlsRef.current = {
			setPlaying(next) {
				motionEnabled = next;
				if (next) {
					window.clearTimeout(resumeTimer);
					resumeTimer = undefined;
				}
				requestDraw();
			},
			changeView,
		};
		const disposeGestures = configureViewGestures(canvas, controls, holdMotion, releaseMotion);
		controls.addEventListener('start', holdMotion);
		controls.addEventListener('end', releaseMotion);
		controls.addEventListener('change', requestDraw);
		canvas.addEventListener('keydown', orbitWithKeys);
		canvas.addEventListener('webglcontextlost', loseContext);
		canvas.addEventListener('webglcontextrestored', restoreContext);
		preference.addEventListener('change', honorMotionPreference);
		document.addEventListener('visibilitychange', syncStudioMotion);
		const observer = new ResizeObserver(resize);
		observer.observe(surface);
		resize();
		syncStudioMotion();
		setAvailable(true);

		return () => {
			controlsRef.current = null;
			observer.disconnect();
			preference.removeEventListener('change', honorMotionPreference);
			document.removeEventListener('visibilitychange', syncStudioMotion);
			cancelAnimationFrame(frame);
			window.clearTimeout(resumeTimer);
			window.clearInterval(studioTimer);
			canvas.removeEventListener('keydown', orbitWithKeys);
			canvas.removeEventListener('webglcontextlost', loseContext);
			canvas.removeEventListener('webglcontextrestored', restoreContext);
			disposeGestures();
			controls.dispose();
			disposeScene(scene);
			cupEnvironment?.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
			canvas.remove();
		};
	}, [isArtwork, isFlowerCup, item.id, item.title]);

	useEffect(() => {
		controlsRef.current?.setPlaying(playing);
	}, [item.id, item.title, playing]);

	const playLabel = playing ? '暂停自动旋转' : '继续自动旋转';
	const viewName = isArtwork ? '作品' : '模型';
	return (
		<div className="artwork-viewer">
			<div className="artwork-surface" ref={surfaceRef}>
				{!available && <p className="artwork-fallback" role="status">此浏览器暂时无法显示 3D 模型。</p>}
			</div>
			{available && (
				<div className={`artwork-controls${isFlowerCup ? ' cup-angles' : ''}`} role="group" aria-label={`${viewName}视角控制`}>
					<button type="button" title={playLabel} aria-label={playLabel} onClick={() => {
						explicitMotionChoice.current = true;
						setPlaying((current) => !current);
					}}>{playing ? 'Ⅱ' : '▶'}</button>
					<button type="button" title={`缩小${viewName}`} aria-label={`缩小${viewName}`} onClick={() => controlsRef.current?.changeView('out')}>−</button>
					<button type="button" title={`放大${viewName}`} aria-label={`放大${viewName}`} onClick={() => controlsRef.current?.changeView('in')}>+</button>
					<button type="button" title={`重置${viewName}视角`} aria-label={`重置${viewName}视角`} onClick={() => controlsRef.current?.changeView('reset')}>⟲</button>
					{isFlowerCup && (
						<>
							<button type="button" className="cup-angle" onClick={() => controlsRef.current?.changeView('inside')}>杯内</button>
							<button type="button" className="cup-angle" onClick={() => controlsRef.current?.changeView('base')}>杯底</button>
						</>
					)}
				</div>
			)}
		</div>
	);
}
