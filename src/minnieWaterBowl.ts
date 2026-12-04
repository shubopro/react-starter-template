import * as THREE from "three";

const fills = [
	[0, 0], [0.073, 0.125], [0.089, 0.146], [0.108, 0.166], [0.126, 0.183],
	[0.146, 0.195], [0.165, 0.205], [0.182, 0.216], [0.198, 0.220],
] as const;

export function createMinnieWaterBowl() {
	const object = new THREE.Group();
	const ceramic = new THREE.MeshStandardMaterial({ color: 0x648f88, roughness: 0.31 });
	const porcelain = new THREE.MeshStandardMaterial({ color: 0xdce2bd, roughness: 0.36 });
	const base = new THREE.Mesh(
		new THREE.CylinderGeometry(0.279, 0.263, 0.031, 32),
		new THREE.MeshStandardMaterial({ color: 0xb6ab83, roughness: 0.79 }),
	);
	base.position.y = 0.017;
	base.receiveShadow = true;
	object.add(base);

	const shell = new THREE.Mesh(new THREE.LatheGeometry([
		[0, 0.025], [0.126, 0.025], [0.145, 0.042], [0.196, 0.086], [0.232, 0.139],
		[0.253, 0.194], [0.254, 0.213], [0.246, 0.221], [0.229, 0.216], [0.216, 0.180],
		[0.188, 0.131], [0.147, 0.089], [0.108, 0.061], [0, 0.061],
	].map(([radius, height]) => new THREE.Vector2(radius, height)), 40), ceramic);
	shell.castShadow = shell.receiveShadow = true;
	object.add(shell);

	const lip = new THREE.Mesh(new THREE.TorusGeometry(0.243, 0.011, 8, 40), porcelain);
	lip.position.y = 0.213;
	lip.rotation.x = -Math.PI / 2;
	lip.receiveShadow = true;
	object.add(lip);

	const water = new THREE.Group();
	water.visible = false;
	object.add(water);

	const surface = new THREE.Mesh(
		new THREE.CylinderGeometry(1, 1, 0.006, 40),
		new THREE.MeshPhysicalMaterial({
			color: 0x85c1c5, roughness: 0.17, metalness: 0.09,
			clearcoat: 0.66, clearcoatRoughness: 0.16, emissive: 0x093134, emissiveIntensity: 0.31,
		}),
	);
	water.add(surface);
	const reflection = new THREE.MeshBasicMaterial({
		color: 0xdcefeb, opacity: 0.46, transparent: true, depthWrite: false, toneMapped: false,
	});
	for (const [inner, outer, fraction, start] of [[0.56, 0.585, 0.7, 0.24], [0.73, 0.758, 0.37, 1.45]]) {
		const glint = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 24, 1, start, Math.PI * fraction), reflection);
		glint.rotation.x = -Math.PI / 2;
		glint.position.y = 0.0036;
		water.add(glint);
	}

	function setLevel(level: number) {
		const fill = Number.isFinite(level) ? THREE.MathUtils.clamp(Math.round(level), 0, fills.length - 1) : 0;
		water.visible = fill > 0;
		if (!water.visible) return;
		const [height, radius] = fills[fill];
		water.position.y = height;
		water.scale.set(radius, 1, radius);
	}

	return { object, setLevel };
}
