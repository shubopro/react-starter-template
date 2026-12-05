import { CanvasTexture, SRGBColorSpace } from "three";

const width = 640;
const height = 320;
const period = 28;
const twoPi = Math.PI * 2;
const shoreTrees = [
	[59, 163, 37], [132, 159, 46], [234, 162, 35], [319, 160, 45],
	[493, 160, 37], [568, 164, 49],
] as const;
const rippleCenters = [
	[92, 199], [198, 236], [316, 198], [365, 250], [473, 192], [529, 233], [239, 278], [447, 280],
] as const;

function ease(value: number) {
	const t = Math.min(1, Math.max(0, value));
	return t * t * (3 - 2 * t);
}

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

function paintShoreTrees(ctx: CanvasRenderingContext2D, seconds: number, wind: number) {
	for (const [index, [x, y, size]] of shoreTrees.entries()) {
		const bend = wind * (7 + 4 * Math.sin(seconds * 4.5 + index * 0.7));
		const crownX = x + bend;
		const crownY = y - size * 0.68 + Math.abs(bend) * 0.09;
		ctx.strokeStyle = index % 2 ? "#65785f" : "#61765c";
		ctx.lineWidth = size * 0.055;
		ctx.beginPath();
		ctx.moveTo(x, y);
		ctx.quadraticCurveTo(x + bend * 0.24, y - size * 0.35, crownX, crownY);
		ctx.stroke();
		oval(ctx, crownX - size * 0.20, crownY + size * 0.05, size * 0.31, size * 0.26, "#789575");
		oval(ctx, crownX + size * 0.21, crownY + size * 0.08, size * 0.28, size * 0.23, "#809d77");
		oval(ctx, crownX, crownY - size * 0.11, size * 0.31, size * 0.30, index % 2 ? "#90ac83" : "#87a681");
		oval(ctx, crownX - size * 0.08, crownY - size * 0.24, size * 0.21, size * 0.13, "#aac3937d");
	}
}

function paintLeaves(ctx: CanvasRenderingContext2D, windTime: number) {
	for (let index = 0; index < 6; index++) {
		const age = (windTime - 3.9 - index * 0.54) / (2.7 + index % 3 * 0.36);
		if (age <= 0 || age >= 1) continue;
		const [x, y] = shoreTrees[index];
		ctx.save();
		ctx.globalAlpha = ease(age * 7) * ease((1 - age) * 3.7) * 0.89;
		ctx.translate(x + 9 + age * (104 + index * 7), y - 35 + age * 41 + Math.sin(age * 12 + index) * 8);
		ctx.rotate(0.32 + Math.sin(age * 13 + index) * 0.84);
		oval(ctx, 0, 0, 3.9 + index % 3 * 0.4, 1.65, index % 2 ? "#ac9b62" : "#6e955f");
		ctx.restore();
	}
}

function paintRipples(ctx: CanvasRenderingContext2D, seconds: number, light: number) {
	for (const [index, [x, y]] of rippleCenters.entries()) {
		const depth = (y - 177) / 142;
		const growth = (seconds / (3.9 + index % 3 * 0.52) + index * 0.34) % 1;
		const fade = Math.sin(Math.PI * growth) ** 1.45;
		const rx = 10 + growth * (26 + depth * 15);
		const ry = 1.3 + growth * (5 + depth * 4);
		ctx.beginPath();
		ctx.ellipse(x, y + 0.8, rx, ry, 0, 0, twoPi);
		ctx.strokeStyle = `rgba(53, 103, 90, ${fade * 0.41})`;
		ctx.lineWidth = 2.4 + depth;
		ctx.stroke();
		ctx.beginPath();
		ctx.ellipse(x, y, rx, ry, 0, 0, twoPi);
		ctx.strokeStyle = `rgba(249, 252, 215, ${fade * (0.73 + light * 0.19)})`;
		ctx.lineWidth = 2.2 + depth * 0.7;
		ctx.stroke();
	}
}

function paintPondMotion(ctx: CanvasRenderingContext2D, seconds: number) {
	const time = (seconds % period) / period;
	const phase = time * twoPi;
	const windTime = seconds % 19;
	const wind = ease((windTime - 2.8) / 2.4) * ease((11.4 - windTime) / 3.3);
	const veilX = -90 + ((seconds + 13) % 34) * 24.2;
	const cloudDistance = (veilX - 445) / 59;
	const shade = Math.exp(-(cloudDistance ** 2));
	const light = 1 - shade;

	for (const [cloudX, cloudY, drift] of [[127, 60, 39], [341, 41, 27], [566, 78, 33]]) {
		const x = cloudX + Math.sin(phase + cloudX) * drift;
		oval(ctx, x, cloudY, 28, 5, "#fff8e9c9");
		oval(ctx, x - 12, cloudY - 4, 15, 6, "#fff8e9af");
		oval(ctx, x + 8, cloudY - 6, 17, 8, "#fff8e9b0");
	}
	oval(ctx, veilX, 61, 54, 7.3, "#f1f0da64");
	oval(ctx, veilX + 19, 57, 38, 7.4, "#f4f4e38a");
	oval(ctx, veilX - 24, 64, 29, 4.7, "#faf3db50");
	paintShoreTrees(ctx, seconds, wind);

	for (let index = 0; index < 11; index++) {
		const glimmer = 0.88 + Math.sin(seconds * 2.2 + index * 1.36) * 0.12;
		const x = 438 + index % 4 * 5 + Math.sin(seconds * 0.8 + index) * 3;
		oval(ctx, x, 176 + index * 6, 21 + index * 3, 1.3 + light * 0.6,
			`rgba(255, 242, 193, ${(0.12 + light * 0.41) * glimmer})`);
	}
	paintRipples(ctx, seconds, light);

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
		const sway = Math.sin(phase * 2 + index * 0.54) * (2.1 + wind * 5.1) + wind * 4.8;
		ctx.strokeStyle = index % 2 ? "#476b49" : "#6b8d51";
		ctx.beginPath();
		ctx.moveTo(x, 320);
		ctx.bezierCurveTo(x - 3, 306, x + sway * 0.4, top + 14, x + sway, top);
		ctx.stroke();
		if (index % 5 === 0) oval(ctx, x + sway, top + 2, 2.3, 5.8, "#765e41");
	}
	paintLeaves(ctx, windTime);
	ctx.fillStyle = `rgba(60, 99, 108, ${shade * 0.235})`;
	ctx.fillRect(0, 0, width, height);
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
		paintPondMotion(frame, Math.max(0, seconds));
		texture.needsUpdate = true;
	}

	animate(0);
	return { texture, animate };
}
