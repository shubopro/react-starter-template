import * as THREE from "three";

export const chinchillaWheel = {
	x: 0.286,
	y: 0.790,
	z: -0.228,
	radius: 0.344,
	treadRadius: 0.316,
	treadWidth: 0.350,
	footY: 0.476,
	strideZ: -0.196,
};

function addMesh(parent: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) {
	const piece = new THREE.Mesh(geometry, material);
	piece.position.set(x, y, z);
	piece.castShadow = piece.receiveShadow = true;
	parent.add(piece);
	return piece;
}

function addRunningWheel(cage: THREE.Group, frame: THREE.Material, floorY: number) {
	const { x, y, z, radius, treadRadius, treadWidth } = chinchillaWheel;
	const drum = new THREE.MeshStandardMaterial({ color: 0xa67c55, roughness: 0.65 });
	const rim = new THREE.MeshStandardMaterial({ color: 0xd1a574, roughness: 0.5, side: THREE.DoubleSide });
	const tread = new THREE.MeshStandardMaterial({ color: 0xb99973, roughness: 0.86, side: THREE.BackSide });
	const rib = new THREE.MeshStandardMaterial({ color: 0x937658, roughness: 0.78 });
	const accent = new THREE.MeshStandardMaterial({ color: 0x597886, roughness: 0.58 });
	const backZ = z - treadWidth / 2 + 0.005;
	const columnHeight = y - floorY;
	const stand = new THREE.Group();
	stand.name = 'chinchilla-wheel-stand';
	cage.add(stand);
	addMesh(stand, new THREE.BoxGeometry(0.31, 0.027, 0.076), frame, x, floorY + 0.0135, -0.384);
	addMesh(stand, new THREE.BoxGeometry(0.038, columnHeight, 0.044), frame, x, floorY + columnHeight / 2, -0.415);
	const axle = addMesh(stand, new THREE.CylinderGeometry(0.033, 0.033, 0.096, 24), frame, x, y, backZ);
	axle.rotation.x = Math.PI / 2;

	const spinner = new THREE.Group();
	spinner.name = 'chinchilla-wheel-spinner';
	spinner.position.set(x, y, z);
	cage.add(spinner);
	for (const [outerRadius, material] of [[radius, drum], [treadRadius, tread]] as const) {
		const barrel = addMesh(spinner, new THREE.CylinderGeometry(outerRadius, outerRadius, treadWidth, 72, 1, true), material, 0, 0, 0);
		barrel.rotation.x = Math.PI / 2;
	}
	for (const edge of [-1, 1]) {
		addMesh(spinner, new THREE.RingGeometry(treadRadius, radius, 72), rim, 0, 0, edge * treadWidth / 2);
	}
	const wheelHub = addMesh(spinner, new THREE.CylinderGeometry(0.055, 0.048, 0.032, 28), rim, 0, 0, -treadWidth / 2 + 0.012);
	wheelHub.rotation.x = Math.PI / 2;
	const spoke = new THREE.BoxGeometry(0.039, 0.278, 0.016);
	for (let index = 0; index < 5; index++) {
		const angle = index * Math.PI * 2 / 5;
		const arm = addMesh(spinner, spoke, drum, Math.cos(angle) * 0.177, Math.sin(angle) * 0.177, -treadWidth / 2 + 0.012);
		arm.rotation.z = angle - Math.PI / 2;
	}
	const slats = new THREE.InstancedMesh(new THREE.BoxGeometry(0.008, 0.004, treadWidth - 0.015), rib, 42);
	const slat = new THREE.Object3D();
	for (let index = 0; index < slats.count; index++) {
		const angle = index * Math.PI * 2 / slats.count;
		slat.position.set(Math.cos(angle) * treadRadius, Math.sin(angle) * treadRadius, 0);
		slat.rotation.z = angle - Math.PI / 2;
		slat.updateMatrix();
		slats.setMatrixAt(index, slat.matrix);
	}
	slats.instanceMatrix.needsUpdate = true;
	spinner.add(slats);
	for (const angle of [0.34, 0.52, 3.35]) {
		const marker = addMesh(spinner, new THREE.BoxGeometry(0.012, 0.015, 0.003), accent,
			Math.cos(angle) * 0.330, Math.sin(angle) * 0.330, treadWidth / 2 + 0.002);
		marker.rotation.z = angle - Math.PI / 2;
	}
}

function addCageBottle(cage: THREE.Group, steel: THREE.Material) {
	const bottle = new THREE.Group();
	bottle.name = 'chinchilla-water-bottle';
	bottle.position.set(-0.597, 0.983, 0.305);
	cage.add(bottle);
	const shell = new THREE.MeshPhysicalMaterial({ color: 0xc0e0e1, transparent: true, opacity: 0.55, depthWrite: false,
		roughness: 0.24, clearcoat: 0.65 });
	const water = new THREE.MeshPhysicalMaterial({ color: 0x83c6d5, roughness: 0.37, clearcoat: 0.38 });
	const cap = new THREE.MeshStandardMaterial({ color: 0x416e80, roughness: 0.48 });
	const profile = [[0.030, -0.142], [0.033, -0.125], [0.050, -0.113], [0.056, -0.085], [0.056, 0.122],
		[0.051, 0.146], [0.033, 0.155], [0, 0.156]];
	const plastic = addMesh(bottle, new THREE.LatheGeometry(profile.map(([r, height]) => new THREE.Vector2(r, height)), 32), shell, 0, 0, 0);
	plastic.castShadow = false;
	addMesh(bottle, new THREE.CylinderGeometry(0.050, 0.046, 0.155, 32), water, 0, -0.024, 0);
	addMesh(bottle, new THREE.CylinderGeometry(0.038, 0.035, 0.039, 24), cap, 0, -0.145, 0);
	for (const height of [-0.065, 0.095]) {
		const strap = addMesh(bottle, new THREE.TorusGeometry(0.057, 0.005, 7, 34), steel, 0, height, 0);
		strap.rotation.x = Math.PI / 2;
		addMesh(bottle, new THREE.BoxGeometry(0.023, 0.021, 0.028), steel, -0.065, height, 0);
	}
	const sip = new THREE.CatmullRomCurve3([
		new THREE.Vector3(0, -0.158, 0), new THREE.Vector3(0.015, -0.201, 0),
		new THREE.Vector3(0.055, -0.229, 0), new THREE.Vector3(0.096, -0.243, 0),
	]);
	addMesh(bottle, new THREE.TubeGeometry(sip, 16, 0.010, 10, false), steel, 0, 0, 0);
	addMesh(bottle, new THREE.SphereGeometry(0.010, 12, 8), steel, 0.096, -0.243, 0);
}

function addPelletBowl(cage: THREE.Group, floorY: number) {
	const bowl = new THREE.Group();
	bowl.name = 'chinchilla-pellet-bowl';
	bowl.position.set(0.46, floorY, 0.24);
	cage.add(bowl);
	const glaze = new THREE.MeshPhysicalMaterial({ color: 0x638c94, roughness: 0.37, clearcoat: 0.46 });
	const bowlProfile = [[0, 0.002], [0.042, 0.001], [0.046, 0.008], [0.057, 0.010], [0.073, 0.042],
		[0.085, 0.052], [0.083, 0.058], [0.074, 0.057], [0.067, 0.043], [0.041, 0.021], [0, 0.021]];
	addMesh(bowl, new THREE.LatheGeometry(bowlProfile.map(([r, height]) => new THREE.Vector2(r, height)), 36), glaze, 0, 0, 0);
	const morsels = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0055, 0.0063, 0.020, 7),
		new THREE.MeshStandardMaterial({ color: 0xcab991, roughness: 0.89 }), 16);
	const grain = new THREE.Object3D();
	const pelletColors = [0x88684a, 0x9e7e54, 0x715f42].map((color) => new THREE.Color(color));
	for (let index = 0; index < morsels.count; index++) {
		const angle = index * 2.39996;
		const distance = 0.050 * Math.sqrt(index / morsels.count);
		grain.position.set(Math.cos(angle) * distance, 0.029 + 0.006 * (index % 3) / 2, Math.sin(angle) * distance);
		grain.rotation.set(Math.PI / 2 + 0.14 * Math.cos(angle), angle * 0.52, 0.24 * Math.sin(angle));
		grain.updateMatrix();
		morsels.setMatrixAt(index, grain.matrix);
		morsels.setColorAt(index, pelletColors[index % pelletColors.length]);
	}
	morsels.instanceMatrix.needsUpdate = true;
	if (morsels.instanceColor) morsels.instanceColor.needsUpdate = true;
	bowl.add(morsels);
}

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
		return addMesh(cage, new THREE.BoxGeometry(w, h, d), material, x, y, z);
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
	const floorY = 0.395 + 0.034 / 2;
	panel(0, 0.395, 0, width - 0.10, 0.034, depth - 0.105, oak).name = 'chinchilla-cage-floor';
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

	for (const [level, x, y, z, w, d] of [
		['lower', -0.36, 0.80, -0.18, 0.56, 0.41],
		['middle', 0.34, 1.18, -0.10, 0.54, 0.51],
		['upper', -0.30, 1.61, -0.18, 0.64, 0.45],
	] as const) {
		panel(x, y, z, w, 0.065, d, oak).name = `chinchilla-${level}-shelf`;
		panel(x, y - 0.022, z + d / 2 + 0.004, w, 0.033, 0.012, endGrain).name = `chinchilla-${level}-shelf-edge`;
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
	addRunningWheel(cage, frame, floorY);
	addCageBottle(cage, steel);
	addPelletBowl(cage, floorY);
	return cage;
}
