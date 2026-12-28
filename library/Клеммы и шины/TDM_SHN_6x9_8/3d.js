/**
 * 3D-модель нулевой шины TDM ШНИ 6x9-8 на DIN-изоляторе (72 × 45 × 30 мм)
 */
export default function createModel(THREE) {
  const W = 7.2;
  const L = 4.5;
  const group = new THREE.Group();
  group.name = 'TDM_SHN_6x9_8';

  const blueInsMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.38 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.26, metalness: 0.86 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.9 });

  // Основание изолятора с пазом под DIN-рейку
  const baseGeo = new THREE.BoxGeometry(W, 1.4, L);
  const baseMesh = new THREE.Mesh(baseGeo, blueInsMat);
  baseMesh.position.set(0, 0.7, 0);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  // Выступающая опора изолятора
  const holderGeo = new THREE.BoxGeometry(W - 0.6, 1.1, 2.2);
  const holderMesh = new THREE.Mesh(holderGeo, blueInsMat);
  holderMesh.position.set(0, 1.95, 0);
  holderMesh.castShadow = true;
  group.add(holderMesh);

  // Латунная шина 6x9
  const barMesh = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.9, 0.6), brassMat);
  barMesh.position.set(0, 2.55, 0);
  barMesh.castShadow = true;
  group.add(barMesh);

  // 8 зажимных винтов M4
  for (let i = 0; i < 8; i++) {
    const sx = -2.45 + i * 0.7;
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.32, 16), steelMat);
    screw.position.set(sx, 3.08, 0);
    screw.castShadow = true;
    group.add(screw);
  }

  return { group };
}
