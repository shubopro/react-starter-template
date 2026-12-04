import { MOUSE } from "three";
import type { OrbitControls } from "three/addons/controls/OrbitControls.js";

type Point = { x: number; y: number };
type Pair = [Point, Point];
type SingleFinger = { start: Point; previous?: Point };
type TwoFingers = {
	start: Pair;
	previous: Pair;
	mode: "pending" | "rotate" | "pinch";
	driver: 0 | 1;
	anchorSince?: number;
};

const dragSlop = 6;
const anchorSlop = 5;
const anchorDelay = 50;

function distance(a: Point, b: Point) {
	return Math.hypot(a.x - b.x, a.y - b.y);
}

function classifyPair(gesture: TwoFingers, pair: Pair, now: number) {
	const [first, second] = gesture.start;
	const baseGap = distance(first, second);
	if (baseGap < 12) return false;
	const [a, b] = pair;
	const dx = (second.x - first.x) / baseGap;
	const dy = (second.y - first.y) / baseGap;
	const radialA = (a.x - first.x) * dx + (a.y - first.y) * dy;
	const radialB = (b.x - second.x) * dx + (b.y - second.y) * dy;
	if (radialA * radialB < 0 && Math.abs(radialA) >= 3 && Math.abs(radialB) >= 3
		&& Math.abs(distance(a, b) - baseGap) >= 8) {
		gesture.mode = "pinch";
		return false;
	}

	const travel = [distance(a, first), distance(b, second)];
	const driver = travel[0] >= travel[1] ? 0 : 1;
	if (travel[1 - driver] > anchorSlop || travel[driver] < 11) {
		gesture.anchorSince = undefined;
		return false;
	}
	// Touch changes can arrive separately even when both fingers move together.
	if (gesture.anchorSince === undefined || gesture.driver !== driver) gesture.anchorSince = now;
	gesture.driver = driver;
	if (now - gesture.anchorSince < anchorDelay) return true;
	gesture.mode = "rotate";
	return false;
}

export function configureViewGestures(
	canvas: HTMLCanvasElement,
	controls: OrbitControls,
	onPinchStart?: () => void,
	onPinchEnd?: () => void,
	dragAction: "pan" | "rotate" = "pan",
) {
	controls.mouseButtons.LEFT = dragAction === "rotate" ? MOUSE.ROTATE : MOUSE.PAN;
	controls.mouseButtons.RIGHT = MOUSE.ROTATE;

	const contacts = new Map<number, Point>();
	const finePointer = window.matchMedia("(any-pointer: fine)");
	let single: SingleFinger | undefined;
	let pair: TwoFingers | undefined;
	let frame = 0;
	let trackpadPinch = false;
	let lastScale = 1;

	function beginInteraction() {
		if (onPinchStart) onPinchStart();
		else controls.dispatchEvent({ type: "start" });
	}

	function endInteraction() {
		if (onPinchEnd) onPinchEnd();
		else controls.dispatchEvent({ type: "end" });
	}

	function rebaseTouches() {
		cancelAnimationFrame(frame);
		frame = 0;
		const [first, second] = contacts.values();
		single = contacts.size === 1 ? { start: first } : undefined;
		pair = contacts.size === 2 ? { start: [first, second], previous: [first, second], mode: "pending", driver: 0 } : undefined;
	}

	function scheduleTouchFrame() {
		if (!frame) frame = requestAnimationFrame(updateTouch);
	}

	function rotateDrag(from: Point, to: Point) {
		if (!controls.enableRotate || !canvas.clientHeight) return;
		const radiansPerPixel = 2 * Math.PI * controls.rotateSpeed / canvas.clientHeight;
		if (to.x !== from.x) controls.rotateLeft((to.x - from.x) * radiansPerPixel);
		if (to.y !== from.y) controls.rotateUp((to.y - from.y) * radiansPerPixel);
	}

	function updateTouch(now: number) {
		frame = 0;
		if (!controls.enabled) return;
		const [first, second] = contacts.values();
		if (single) {
			if (!single.previous && distance(first, single.start) <= dragSlop) return;
			const from = single.previous ?? single.start;
			if (dragAction === "rotate") rotateDrag(from, first);
			else if (controls.enablePan) {
				controls.pan((first.x - from.x) * controls.panSpeed, (first.y - from.y) * controls.panSpeed);
			}
			single.previous = first;
		} else if (pair) {
			const next: Pair = [first, second];
			if (pair.mode === "pending" && classifyPair(pair, next, now)) {
				scheduleTouchFrame();
				return;
			}
			if (pair.mode === "pinch" && controls.enableZoom) {
				const from = distance(...pair.previous);
				const to = distance(...next);
				if (from > 0 && to > 0 && from !== to) controls.dollyOut((to / from) ** controls.zoomSpeed);
			} else if (pair.mode === "rotate") {
				rotateDrag(pair.previous[pair.driver], next[pair.driver]);
			}
			if (pair.mode !== "pending") pair.previous = next;
		}
	}

	function touchDown(event: PointerEvent) {
		if (event.pointerType !== "touch" || !controls.enabled) return;
		event.stopImmediatePropagation();
		if (!contacts.size && !trackpadPinch) beginInteraction();
		contacts.set(event.pointerId, { x: event.clientX, y: event.clientY });
		if (!canvas.hasPointerCapture(event.pointerId)) canvas.setPointerCapture(event.pointerId);
		if (controls.cursorStyle === "grab") canvas.style.cursor = "grabbing";
		rebaseTouches();
	}

	function touchMove(event: PointerEvent) {
		if (event.pointerType !== "touch" || !contacts.has(event.pointerId)) return;
		event.stopImmediatePropagation();
		contacts.set(event.pointerId, { x: event.clientX, y: event.clientY });
		scheduleTouchFrame();
	}

	function touchEnd(event: PointerEvent) {
		if (!contacts.has(event.pointerId)) return;
		event.stopImmediatePropagation();
		if (event.type === "pointerup" && frame) {
			cancelAnimationFrame(frame);
			updateTouch(performance.now());
		}
		contacts.delete(event.pointerId);
		rebaseTouches();
		if (contacts.size) return;
		if (controls.cursorStyle === "grab") canvas.style.cursor = "grab";
		if (!trackpadPinch) endInteraction();
	}

	function clearTouches() {
		const pointerIds = [...contacts.keys()];
		contacts.clear();
		rebaseTouches();
		for (const pointerId of pointerIds) {
			if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
		}
	}

	function cancelInteractions() {
		if (!contacts.size && !trackpadPinch) return;
		trackpadPinch = false;
		clearTouches();
		if (controls.cursorStyle === "grab") canvas.style.cursor = "grab";
		endInteraction();
	}

	function visibilityChanged() {
		if (document.hidden) cancelInteractions();
	}

	// Safari can emit both pointer events and gesture events for the same pinch.
	function start(event: Event) {
		if (!contacts.size && (!finePointer.matches || !controls.enabled || !controls.enableZoom)) return;
		event.preventDefault();
		if (contacts.size || trackpadPinch) return;
		lastScale = 1;
		trackpadPinch = true;
		beginInteraction();
	}

	function change(event: Event) {
		if (!contacts.size && !trackpadPinch) return;
		event.preventDefault();
		if (contacts.size || !controls.enabled || !controls.enableZoom) return;
		const scale = (event as Event & { scale?: number }).scale;
		if (typeof scale !== "number" || !Number.isFinite(scale) || scale <= 0) return;
		controls.dollyOut(scale / lastScale);
		lastScale = scale;
	}

	function end(event: Event) {
		if (!contacts.size && !trackpadPinch) return;
		event.preventDefault();
		if (!trackpadPinch) return;
		trackpadPinch = false;
		if (!contacts.size) endInteraction();
	}

	const touchListeners = [
		["pointerdown", touchDown], ["pointermove", touchMove], ["pointerup", touchEnd],
		["pointercancel", touchEnd], ["lostpointercapture", touchEnd],
	] as const;
	for (const [type, listener] of touchListeners) canvas.addEventListener(type, listener);
	// Reconnect after these handlers. App capture listeners still receive the touch events first.
	const cursorStyle = controls.cursorStyle;
	controls.connect(canvas);
	controls.cursorStyle = cursorStyle;
	canvas.addEventListener("gesturestart", start, { passive: false });
	canvas.addEventListener("gesturechange", change, { passive: false });
	canvas.addEventListener("gestureend", end, { passive: false });
	window.addEventListener("blur", cancelInteractions);
	document.addEventListener("visibilitychange", visibilityChanged);
	return () => {
		for (const [type, listener] of touchListeners) canvas.removeEventListener(type, listener);
		window.removeEventListener("blur", cancelInteractions);
		document.removeEventListener("visibilitychange", visibilityChanged);
		clearTouches();
		canvas.removeEventListener("gesturestart", start);
		canvas.removeEventListener("gesturechange", change);
		canvas.removeEventListener("gestureend", end);
	};
}
