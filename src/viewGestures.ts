import { MOUSE } from "three";
import type { OrbitControls } from "three/addons/controls/OrbitControls.js";

export function configureViewGestures(
	canvas: HTMLCanvasElement,
	controls: OrbitControls,
	onPinchStart?: () => void,
	onPinchEnd?: () => void,
) {
	controls.mouseButtons.LEFT = MOUSE.PAN;
	controls.mouseButtons.RIGHT = MOUSE.ROTATE;

	// Safari on desktop exposes trackpad magnification separately from wheel events.
	// On touchscreen devices, OrbitControls already handles pinch via pointer input.
	if (!window.matchMedia("(pointer: fine)").matches) return () => {};

	let lastScale = 1;
	function start(event: Event) {
		event.preventDefault();
		lastScale = 1;
		onPinchStart?.();
	}

	function change(event: Event) {
		const scale = (event as Event & { scale?: number }).scale;
		if (typeof scale !== "number" || !Number.isFinite(scale) || scale <= 0) return;
		event.preventDefault();
		controls.dollyOut(scale / lastScale);
		lastScale = scale;
	}

	function end(event: Event) {
		event.preventDefault();
		onPinchEnd?.();
	}

	canvas.addEventListener("gesturestart", start, { passive: false });
	canvas.addEventListener("gesturechange", change, { passive: false });
	canvas.addEventListener("gestureend", end, { passive: false });
	return () => {
		canvas.removeEventListener("gesturestart", start);
		canvas.removeEventListener("gesturechange", change);
		canvas.removeEventListener("gestureend", end);
	};
}
