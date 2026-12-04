import * as THREE from 'three';

export function disposeScene(root: THREE.Object3D) {
	const resources = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture | THREE.Skeleton>();
	root.traverse((object) => {
		if (!(object instanceof THREE.Mesh)) return;
		resources.add(object.geometry);
		if (object instanceof THREE.SkinnedMesh) resources.add(object.skeleton);
		const materials: THREE.Material[] = Array.isArray(object.material) ? object.material : [object.material];
		for (const material of materials) {
			resources.add(material);
			for (const value of Object.values(material)) {
				if (value instanceof THREE.Texture) resources.add(value);
			}
		}
	});
	for (const resource of resources) resource.dispose();
}
