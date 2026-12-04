import { CanvasTexture, SRGBColorSpace } from "three";

const width = 640;
const height = 320;
const period = 28;
const twoPi = Math.PI * 2;

function oval(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string) {
	ctx.fillStyle = color;
	ctx.beginPath();
	ctx.ellipse(x, y, rx, ry, 0, 0, twoPi);
	ctx.fill();
}

function paintLandscape(ctx: CanvasRenderingContext2D) {
	const sky = ctx.createLinearGradient(0, 0, 0, 176);
	sky.addColorStop(0, "#bfdeda");
	sky.addColorStop(1, "#fff0c9");
	ctx.fillStyle = sky;
	ctx.fillRect(0, 0, width, height);
	oval(ctx, 445, 62, 29, 29, "#fff1c1");
	oval(ctx, 445, 62, 40, 40, "#fff5cf40");

	ctx.fillStyle = "#afc4a3";
	ctx.beginPath();
	ctx.moveTo(0, 116);
	ctx.bezierCurveTo(96, 35, 149, 101, 239, 118);
	ctx.bezierCurveTo(322, 137, 368, 65, 462, 110);
	ctx.bezierCurveTo(541, 141, 580, 82, 640, 99);
	ctx.lineTo(640, 179);
	ctx.lineTo(0, 179);
	ctx.fill();

	ctx.fillStyle = "#77987a";
	ctx.beginPath();
	ctx.moveTo(0, 145);
	ctx.bezierCurveTo(110, 135, 158, 170, 222, 147);
	ctx.bezierCurveTo(355, 110, 376, 163, 470, 143);
	ctx.bezierCurveTo(529, 126, 586, 169, 640, 151);
	ctx.lineTo(640, 179);
	ctx.lineTo(0, 179);
	ctx.fill();
	for (let index = 0; index < 28; index++) {
		const x = 11 + index * 24 + index % 3 * 5;
		const y = 147 + Math.sin(index * 1.41) * 7;
		oval(ctx, x, y, 9 + index % 4 * 3, 5 + index % 6 * 2, index % 2 ? "#7b9970" : "#719168");
	}

	const water = ctx.createLinearGradient(0, 160, 0, height);
	water.addColorStop(0, "#b8cec0");
	water.addColorStop(0.34, "#90baab");
	water.addColorStop(1, "#5e9582");
	ctx.fillStyle = water;
	ctx.fillRect(0, 163, width, 157);

	// Horizontal reflections widen toward the viewer.
	for (let index = 0; index < 62; index++) {
		const y = 168 + (index * 19 % 147);
		const x = (index * 107) % width;
		oval(ctx, x, y, 7 + index % 7 * 6 + (y - 163) * 0.06, 0.4 + index % 4 * 0.2,
			index % 3 ? "#eff6db54" : "#41756828");
	}
	for (let index = 0; index < 11; index++) {
		const spread = index * 3;
		oval(ctx, 438 + index % 4 * 5, 176 + index * 6, 21 + spread, 1.4, "#fff2c17a");
	}

	ctx.fillStyle = "#739361";
	ctx.beginPath();
	ctx.moveTo(0, 260);
	ctx.bezierCurveTo(68, 253, 103, 292, 117, 320);
	ctx.lineTo(0, 320);
	ctx.fill();
	ctx.beginPath();
	ctx.moveTo(640, 257);
	ctx.bezierCurveTo(595, 260, 564, 279, 545, 320);
	ctx.lineTo(640, 320);
	ctx.fill();
	oval(ctx, 27, 297, 23, 10, "#627a59");
	oval(ctx, 75, 314, 18, 8, "#8f9b75");
	oval(ctx, 610, 292, 24, 10, "#657e65");
}

function paintPondMotion(ctx: CanvasRenderingContext2D, seconds: number) {
	const time = (seconds % period) / period;
	const phase = time * twoPi;

	for (const [cloudX, cloudY, drift] of [[127, 60, 39], [341, 41, 27], [566, 78, 33]]) {
		const x = cloudX + Math.sin(phase + cloudX) * drift;
		oval(ctx, x, cloudY, 28, 5, "#fff8e9c9");
		oval(ctx, x - 12, cloudY - 4, 15, 6, "#fff8e9af");
		oval(ctx, x + 8, cloudY - 6, 17, 8, "#fff8e9b0");
	}

	for (let index = 0; index < 15; index++) {
		const growth = (time * 3 + index * 0.137) % 1;
		const x = 24 + index * 42 + Math.sin(phase + index) * 8;
		const y = 181 + (index * 13 % 103);
		ctx.beginPath();
		ctx.ellipse(x, y, 7 + growth * 24, 1.2 + growth * 4, 0, 0, twoPi);
		ctx.strokeStyle = `rgba(248,255,221,${Math.sin(Math.PI * growth) * 0.61})`;
		ctx.lineWidth = 1.2;
		ctx.stroke();
	}

	for (const [index, centerX] of [192, 486].entries()) {
		const angle = phase * (index === 0 ? 1 : -1) + index * 1.4;
		ctx.save();
		ctx.translate(centerX + Math.sin(angle) * 53, 238 + Math.cos(angle) * 14 + index * 9);
		ctx.rotate(Math.atan2(-14 * Math.sin(angle), 53 * Math.cos(angle)));
		oval(ctx, -5, 0, 7, 2.3, "#d7a876b0");
		oval(ctx, -4, -0.6, 2.3, 1.65, "#f4dcc9c8");
		ctx.fillStyle = "#d8a473aa";
		ctx.beginPath();
		ctx.moveTo(-10, 0);
		ctx.lineTo(-16, -3 + Math.sin(angle * 12) * 1.1);
		ctx.lineTo(-15, 2.8);
		ctx.fill();
		ctx.restore();
	}

	for (const [index, pad] of [[83, 273], [139, 255], [283, 295], [378, 278], [545, 262], [564, 279]].entries()) {
		const x = pad[0] + Math.sin(phase + index) * 2.5;
		const y = pad[1] + Math.cos(phase * 2 + index) * 0.8;
		oval(ctx, x, y + 1, 12, 4.5, "#416f5980");
		oval(ctx, x, y, 10.7, 3.5, index % 2 ? "#83a470" : "#619067");
		if (index === 1 || index === 4) {
			oval(ctx, x - 2, y - 4, 3, 4, "#deb5ab");
			oval(ctx, x + 2, y - 4, 3, 4, "#ebbfb0");
			oval(ctx, x, y - 6, 2.7, 4, "#f3d8be");
		}
	}

	ctx.lineWidth = 1.7;
	for (let index = 0; index < 24; index++) {
		const x = index < 12 ? index * 7 : 640 - (index - 12) * 7;
		const top = 269 + index * 13 % 27;
		const sway = Math.sin(phase * 2 + index * 0.54) * 6;
		ctx.strokeStyle = index % 2 ? "#476b49" : "#6b8d51";
		ctx.beginPath();
		ctx.moveTo(x, 320);
		ctx.bezierCurveTo(x - 3, 306, x + sway * 0.4, top + 14, x + sway, top);
		ctx.stroke();
		if (index % 5 === 0) oval(ctx, x + sway, top + 2, 2.3, 5.8, "#765e41");
	}
}

export function createPondView() {
	const backdrop = document.createElement("canvas");
	const display = document.createElement("canvas");
	backdrop.width = display.width = width;
	backdrop.height = display.height = height;
	const scenery = backdrop.getContext("2d");
	const frame = display.getContext("2d");
	const texture = new CanvasTexture(display);
	texture.colorSpace = SRGBColorSpace;

	if (scenery) paintLandscape(scenery);

	function animate(seconds: number) {
		if (!frame) return;
		frame.drawImage(backdrop, 0, 0);
		paintPondMotion(frame, seconds);
		texture.needsUpdate = true;
	}

	animate(0);
	return { texture, animate };
}
