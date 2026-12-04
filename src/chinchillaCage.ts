import * as THREE from "three";

export function createChinchillaCage() {
	const cage = new THREE.Group();
	const width = 1.35;
	const depth = 0.91;
	const base = 0.36;
	const roof = 2.03;
	const frame = new THREE.MeshStandardMaterial({ color: 0x707b7d, roughness: 0.39, metalness: 0.36 });
	const steel = new THREE.MeshStandardMaterial({ color: 0xa9b6bb, roughness: 0.38, metalness: 0.43 });
	const tray = new THREE.MeshStandardMaterial({ color: 0x565b58, roughness: 0.66 });
	const oak = new THREE.MeshStandardMaterial({ color: 0xd8ae75, roughness: 0.79 });
	const endGrain = new THREE.MeshStandardMaterial({ color: 0xaf8256, roughness: 0.86 });

	function panel(x: number, y: number, z: number, w: number, h: number, d: number, material: THREE.Material) {
		const piece = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
		piece.position.set(x, y, z);
		piece.castShadow = piece.receiveShadow = true;
		cage.add(piece);
		return piece;
	}

	for (const x of [-width / 2, width / 2]) {
		for (const z of [-depth / 2, depth / 2]) {
			panel(x, 1.077, z, 0.059, 1.88, 0.059, frame);
			const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.034, 16), tray);
			caster.rotation.x = Math.PI / 2;
			caster.position.set(x * 0.94, 0.092, z * 0.94);
			caster.castShadow = true;
			cage.add(caster);
			panel(x * 0.94, 0.16, z * 0.94, 0.053, 0.092, 0.055, steel);
		}
	}
	for (const y of [0.23, base, 1.15, roof]) {
		for (const z of [-depth / 2, depth / 2]) panel(0, y, z, width, 0.053, 0.052, frame);
		for (const x of [-width / 2, width / 2]) panel(x, y, 0, 0.052, 0.053, depth, frame);
	}
	panel(0, 0.294, 0, width, 0.114, depth, tray);
	panel(0, 0.295, depth / 2 + 0.035, 0.25, 0.038, 0.040, steel);
	panel(0, 0.395, 0, width - 0.10, 0.034, depth - 0.105, oak);
	panel(0, 0.203, 0, width - 0.03, 0.035, depth - 0.012, frame);

	const wires: Array<[number, number, number, number, number, number]> = [];
	for (let index = 1; index < 21; index++) {
		const x = (index / 21 - 0.5) * width;
		wires.push([x, (base + roof) / 2, -depth / 2, 0.011, roof - base, 0.011]);
	}
	for (const x of [-width / 2, width / 2]) {
		for (let index = 1; index < 15; index++) {
			const z = (index / 15 - 0.5) * depth;
			wires.push([x, (base + roof) / 2, z, 0.011, roof - base, 0.011]);
		}
	}
	for (let index = 1; index < 26; index++) {
		const y = base + (roof - base) * index / 26;
		wires.push([0, y, -depth / 2, width, 0.011, 0.011]);
		for (const x of [-width / 2, width / 2]) wires.push([x, y, 0, 0.011, 0.011, depth]);
	}
	const grid = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), steel, wires.length);
	const wire = new THREE.Object3D();
	for (const [index, [x, y, z, w, h, d]] of wires.entries()) {
		wire.position.set(x, y, z);
		wire.scale.set(w, h, d);
		wire.updateMatrix();
		grid.setMatrixAt(index, wire.matrix);
	}
	grid.instanceMatrix.needsUpdate = true;
	cage.add(grid);

	for (const [x, y, z, w, d] of [
		[-0.36, 0.80, -0.18, 0.56, 0.41],
		[0.34, 1.18, -0.10, 0.54, 0.51],
		[-0.30, 1.61, -0.18, 0.64, 0.45],
	] as const) {
		panel(x, y, z, w, 0.065, d, oak);
		panel(x, y - 0.022, z + d / 2 + 0.004, w, 0.033, 0.012, endGrain);
		panel(x, y - 0.067, -depth / 2 + 0.058, w - 0.084, 0.080, 0.055, steel);
	}

	const glazing = new THREE.Mesh(
		new THREE.PlaneGeometry(width - 0.085, roof - base - 0.070),
		new THREE.MeshPhysicalMaterial({
			color: 0xd9f1f5, transparent: true, opacity: 0.13, depthWrite: false,
			roughness: 0.11, clearcoat: 0.8, side: THREE.DoubleSide,
		}),
	);
	glazing.position.set(0, (base + roof) / 2, depth / 2 + 0.017);
	cage.add(glazing);
	const reflection = new THREE.MeshBasicMaterial({
		color: 0xf6fbff, transparent: true, opacity: 0.19, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
	});
	for (const [x, y, length] of [[-0.32, 1.38, 0.58], [-0.23, 1.63, 0.49]]) {
		const glint = new THREE.Mesh(new THREE.PlaneGeometry(0.025, length), reflection);
		glint.position.set(x, y, depth / 2 + 0.021);
		glint.rotation.z = -0.39;
		cage.add(glint);
	}
	for (const y of [0.69, 1.70]) panel(-0.64, y, depth / 2 + 0.041, 0.083, 0.12, 0.026, steel);
	panel(0.525, 1.15, depth / 2 + 0.049, 0.041, 0.19, 0.052, steel);
	panel(0.565, 1.145, depth / 2 + 0.078, 0.077, 0.047, 0.039, frame);
	return cage;
}
