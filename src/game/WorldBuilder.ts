/**
 * Photorealistic Procedural 3D World Builder
 * - Multi-octave ridge terrain with vertex-colored grass, roadside gravel, slate cliffs, and snow peaks
 * - Normal-mapped & roughness-mapped asphalt highways with gravel verges (dynamic wet sheen in rain)
 * - Instanced steel highway street lamps (auto-glowing at night), multi-tier pine forests, and mountain rocks
 * - Corrugated industrial freight depots with dock roll-up doors & illuminated petrol station
 */

import * as THREE from 'three';
import {
  getAsphaltRoadPBR,
  getTerrainPBR,
  getWarehouseWallPBR,
  getBarkPBR
} from './ProceduralTextures';

export interface LoadingBayZone {
  id: string;
  name: string;
  type: 'pickup' | 'dropoff';
  position: THREE.Vector3;
  size: THREE.Vector2;
  rotationY: number;
}

export interface GasStationZone {
  position: THREE.Vector3;
  radius: number;
}

export interface WorldData {
  sceneGroup: THREE.Group;
  loadingBays: LoadingBayZone[];
  gasStations: GasStationZone[];
  roadWaypoints: THREE.Vector3[];
  collisionBoxes: THREE.Box3[];
  updateAnimatedWorld: (delta: number) => void;
  setRoadWetness: (wetness: number) => void;
  setNightIllumination: (nightFactor: number) => void;
}

export function buildRealisticWorld(): WorldData {
  const sceneGroup = new THREE.Group();
  sceneGroup.name = 'GameWorld_Environment';

  const loadingBays: LoadingBayZone[] = [];
  const gasStations: GasStationZone[] = [];
  const collisionBoxes: THREE.Box3[] = [];
  const roadWaypoints: THREE.Vector3[] = [];
  const windmillRotors: THREE.Group[] = [];

  // --- 1. MULTI-BIOME TERRAIN WITH VERTEX COLORS & NORMAL MAP ---
  const groundGeo = new THREE.PlaneGeometry(1400, 1400, 72, 72);
  groundGeo.rotateX(-Math.PI / 2);

  const posAttr = groundGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cMeadow = new THREE.Color(0x526b36);
  const cDryGrass = new THREE.Color(0x6e693b);
  const cRock = new THREE.Color(0x5b5d61);
  const cSnow = new THREE.Color(0xdbe4ee);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);

    // Keep road corridors & industrial zones flat
    const onMainCross = Math.abs(x) < 28 || Math.abs(z) < 28;
    const nearDepot = Math.hypot(x + 110, z + 120) < 68;
    const nearPort = Math.hypot(x - 160, z + 140) < 70;
    const nearGas = Math.hypot(x - 50, z - 70) < 48;

    let elevation = 0;
    const distFromCenter = Math.hypot(x, z);

    if (!onMainCross && !nearDepot && !nearPort && !nearGas && distFromCenter > 150) {
      const ridge1 = Math.abs(Math.sin(x * 0.008) * Math.cos(z * 0.008));
      const ridge2 = Math.sin(x * 0.021 + 1.4) * Math.cos(z * 0.019) * 0.5;
      const distFactor = THREE.MathUtils.clamp((distFromCenter - 150) / 140, 0, 1);
      elevation = (ridge1 * 48 + ridge2 * 14 + (distFromCenter - 150) * 0.12) * distFactor;
    }

    posAttr.setY(i, elevation);

    // Vertex color biome blending based on elevation & noise
    const patch = 0.5 + 0.5 * Math.sin(x * 0.035) * Math.cos(z * 0.035);
    tmpColor.copy(cMeadow).lerp(cDryGrass, patch * 0.45);
    if (elevation > 14) {
      const rockT = THREE.MathUtils.clamp((elevation - 14) / 22, 0, 1);
      tmpColor.lerp(cRock, rockT);
    }
    if (elevation > 44) {
      const snowT = THREE.MathUtils.clamp((elevation - 44) / 18, 0, 1);
      tmpColor.lerp(cSnow, snowT);
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  groundGeo.computeVertexNormals();

  const terrainPBR = getTerrainPBR(56);
  const groundMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: terrainPBR.map,
    normalMap: terrainPBR.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.94,
    metalness: 0.02
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  sceneGroup.add(ground);

  // --- 2. GRAVEL ROAD SHOULDERS + NORMAL-MAPPED ASPHALT HIGHWAYS ---
  const roadPBR = getAsphaltRoadPBR(1, 44);
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadPBR.map,
    normalMap: roadPBR.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: roadPBR.roughnessMap,
    roughness: 0.85,
    metalness: 0.08,
    envMapIntensity: 0.8
  });

  const crossRoadPBR = getAsphaltRoadPBR(1, 36);
  const crossRoadMat = new THREE.MeshStandardMaterial({
    map: crossRoadPBR.map,
    normalMap: crossRoadPBR.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: crossRoadPBR.roughnessMap,
    roughness: 0.85,
    metalness: 0.08,
    envMapIntensity: 0.8
  });

  const shoulderMat = new THREE.MeshStandardMaterial({
    color: 0x52525b,
    roughness: 0.95,
    metalness: 0.05
  });

  // Main North-South Highway + Gravel Shoulder Bed
  const nsShoulder = new THREE.Mesh(new THREE.PlaneGeometry(18.5, 610).rotateX(-Math.PI / 2), shoulderMat);
  nsShoulder.position.set(0, 0.02, 0);
  nsShoulder.receiveShadow = true;
  sceneGroup.add(nsShoulder);

  const highway = new THREE.Mesh(new THREE.PlaneGeometry(14, 600).rotateX(-Math.PI / 2), roadMat);
  highway.position.set(0, 0.045, 0);
  highway.receiveShadow = true;
  sceneGroup.add(highway);

  for (let z = -280; z <= 280; z += 40) {
    roadWaypoints.push(new THREE.Vector3(3.2, 0, z));
    roadWaypoints.push(new THREE.Vector3(-3.2, 0, -z));
  }

  // East-West Expressway + Gravel Shoulder
  const ewShoulder = new THREE.Mesh(new THREE.PlaneGeometry(18.5, 510).rotateX(-Math.PI / 2), shoulderMat);
  ewShoulder.rotation.y = Math.PI / 2;
  ewShoulder.position.set(0, 0.025, 0);
  ewShoulder.receiveShadow = true;
  sceneGroup.add(ewShoulder);

  const crossRoad = new THREE.Mesh(new THREE.PlaneGeometry(14, 500).rotateX(-Math.PI / 2), crossRoadMat);
  crossRoad.rotation.y = Math.PI / 2;
  crossRoad.position.set(0, 0.05, 0);
  crossRoad.receiveShadow = true;
  sceneGroup.add(crossRoad);

  // Industrial Depot Access Road & Concrete Yard Apron
  const depotRoad = new THREE.Mesh(new THREE.PlaneGeometry(12, 220).rotateX(-Math.PI / 2), crossRoadMat);
  depotRoad.position.set(-110, 0.04, -120);
  depotRoad.receiveShadow = true;
  sceneGroup.add(depotRoad);

  const mountainRoad = new THREE.Mesh(new THREE.PlaneGeometry(11, 260).rotateX(-Math.PI / 2), crossRoadMat);
  mountainRoad.rotation.y = -0.4;
  mountainRoad.position.set(120, 0.04, 140);
  mountainRoad.receiveShadow = true;
  sceneGroup.add(mountainRoad);

  // Concrete Logistics Yard Pads
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9, metalness: 0.05 });
  const depotApron = new THREE.Mesh(new THREE.PlaneGeometry(66, 74).rotateX(-Math.PI / 2), concreteMat);
  depotApron.position.set(-110, 0.035, -104);
  depotApron.receiveShadow = true;
  sceneGroup.add(depotApron);

  const portApron = new THREE.Mesh(new THREE.PlaneGeometry(70, 80).rotateX(-Math.PI / 2), concreteMat);
  portApron.position.set(160, 0.035, -122);
  portApron.receiveShadow = true;
  sceneGroup.add(portApron);

  const gasApron = new THREE.Mesh(new THREE.PlaneGeometry(42, 42).rotateX(-Math.PI / 2), concreteMat);
  gasApron.position.set(50, 0.035, 65);
  gasApron.receiveShadow = true;
  sceneGroup.add(gasApron);

  // --- 3. GALVANIZED STEEL GUARDRAILS + POSTS ---
  const railGeo = new THREE.BoxGeometry(0.14, 0.34, 4.0);
  const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.82, roughness: 0.32 });
  const postGeo = new THREE.BoxGeometry(0.12, 0.78, 0.12);
  const railCount = 120;

  const railInstanced = new THREE.InstancedMesh(railGeo, railMat, railCount);
  const postInstanced = new THREE.InstancedMesh(postGeo, railMat, railCount);
  railInstanced.castShadow = true;
  postInstanced.castShadow = true;

  const dummy = new THREE.Object3D();
  let rIdx = 0;
  for (let z = -240; z <= 240; z += 8) {
    // Leave intersection gap near z = 0
    if (Math.abs(z) < 16) continue;
    [-7.6, 7.6].forEach((rx) => {
      if (rIdx < railCount) {
        dummy.position.set(rx, 0.56, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        railInstanced.setMatrixAt(rIdx, dummy.matrix);

        dummy.position.set(rx + (rx > 0 ? 0.1 : -0.1), 0.39, z);
        dummy.updateMatrix();
        postInstanced.setMatrixAt(rIdx, dummy.matrix);
        rIdx++;
      }
    });
  }
  railInstanced.count = rIdx;
  postInstanced.count = rIdx;
  railInstanced.instanceMatrix.needsUpdate = true;
  postInstanced.instanceMatrix.needsUpdate = true;
  railInstanced.computeBoundingSphere();
  postInstanced.computeBoundingSphere();
  sceneGroup.add(railInstanced);
  sceneGroup.add(postInstanced);

  // --- 4. HIGHWAY STREET LAMPS (Auto-illuminated at dusk/night) ---
  const lampCount = 24;
  const lampPoleGeo = new THREE.CylinderGeometry(0.1, 0.16, 8.2, 8);
  const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.35 });
  const lampHeadGeo = new THREE.BoxGeometry(1.1, 0.18, 0.45);
  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xffd166,
    emissiveIntensity: 0.25,
    roughness: 0.2
  });

  const poleMesh = new THREE.InstancedMesh(lampPoleGeo, lampPoleMat, lampCount);
  const headMesh = new THREE.InstancedMesh(lampHeadGeo, lampGlowMat, lampCount);
  poleMesh.castShadow = true;

  let lIdx = 0;
  for (let z = -220; z <= 220; z += 40) {
    if (Math.abs(z) < 12) continue;
    const side = (lIdx % 2 === 0) ? 8.2 : -8.2;
    if (lIdx < lampCount) {
      dummy.position.set(side, 4.1, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleMesh.setMatrixAt(lIdx, dummy.matrix);

      dummy.position.set(side + (side > 0 ? -0.65 : 0.65), 8.2, z);
      dummy.updateMatrix();
      headMesh.setMatrixAt(lIdx, dummy.matrix);
      lIdx++;
    }
  }
  poleMesh.count = lIdx;
  headMesh.count = lIdx;
  poleMesh.instanceMatrix.needsUpdate = true;
  headMesh.instanceMatrix.needsUpdate = true;
  poleMesh.computeBoundingSphere();
  headMesh.computeBoundingSphere();
  sceneGroup.add(poleMesh);
  sceneGroup.add(headMesh);

  // --- 5. MULTI-TIER INSTANCED PINE FOREST & ROADSIDE BOULDERS ---
  const barkPBR = getBarkPBR();
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 3.0, 8);
  const woodMat = new THREE.MeshStandardMaterial({
    map: barkPBR.map,
    normalMap: barkPBR.normalMap,
    roughness: 0.92
  });

  const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.02 });
  const tier1Geo = new THREE.ConeGeometry(2.4, 3.4, 8);
  const tier2Geo = new THREE.ConeGeometry(1.9, 3.0, 8);
  const tier3Geo = new THREE.ConeGeometry(1.3, 2.6, 8);

  const treeCount = 220;
  const trunkInst = new THREE.InstancedMesh(trunkGeo, woodMat, treeCount);
  const tier1Inst = new THREE.InstancedMesh(tier1Geo, foliageMat, treeCount);
  const tier2Inst = new THREE.InstancedMesh(tier2Geo, foliageMat, treeCount);
  const tier3Inst = new THREE.InstancedMesh(tier3Geo, foliageMat, treeCount);
  trunkInst.castShadow = true;
  tier1Inst.castShadow = true;
  tier2Inst.castShadow = true;
  tier3Inst.castShadow = true;
  tier1Inst.receiveShadow = true;

  const pineTints = [new THREE.Color(0x1e3f20), new THREE.Color(0x254b27), new THREE.Color(0x2e5928), new THREE.Color(0x19341b)];

  let tIdx = 0;
  for (let i = 0; i < treeCount; i++) {
    let tx = (Math.random() - 0.5) * 620;
    let tz = (Math.random() - 0.5) * 620;

    if (Math.abs(tx) < 16) tx += Math.sign(tx || 1) * 24;
    if (Math.abs(tz) < 16) tz += Math.sign(tz || 1) * 24;
    if (Math.hypot(tx + 110, tz + 120) < 55) tx -= 65;
    if (Math.hypot(tx - 160, tz + 140) < 55) tx += 65;
    if (Math.hypot(tx - 50, tz - 70) < 38) tx += 45;

    const scale = 0.82 + Math.random() * 0.55;
    const rotY = Math.random() * Math.PI * 2;
    const tint = pineTints[i % pineTints.length];

    dummy.scale.set(scale, scale, scale);
    dummy.rotation.set(0, rotY, 0);

    dummy.position.set(tx, 1.5 * scale, tz);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(tIdx, dummy.matrix);

    dummy.position.set(tx, 3.6 * scale, tz);
    dummy.updateMatrix();
    tier1Inst.setMatrixAt(tIdx, dummy.matrix);
    tier1Inst.setColorAt(tIdx, tint);

    dummy.position.set(tx, 5.4 * scale, tz);
    dummy.updateMatrix();
    tier2Inst.setMatrixAt(tIdx, dummy.matrix);
    tier2Inst.setColorAt(tIdx, tint);

    dummy.position.set(tx, 7.0 * scale, tz);
    dummy.updateMatrix();
    tier3Inst.setMatrixAt(tIdx, dummy.matrix);
    tier3Inst.setColorAt(tIdx, tint);

    tIdx++;
  }
  [trunkInst, tier1Inst, tier2Inst, tier3Inst].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    sceneGroup.add(inst);
  });

  // Instanced Granite Boulders
  const rockGeo = new THREE.DodecahedronGeometry(1.4, 1);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.92, metalness: 0.05 });
  const rockCount = 70;
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  for (let i = 0; i < rockCount; i++) {
    let rx = (Math.random() - 0.5) * 580;
    let rz = (Math.random() - 0.5) * 580;
    if (Math.abs(rx) < 15) rx += Math.sign(rx || 1) * 20;
    if (Math.abs(rz) < 15) rz += Math.sign(rz || 1) * 20;
    const sx = 0.7 + Math.random() * 1.6;
    const sy = 0.5 + Math.random() * 1.1;
    dummy.position.set(rx, sy * 0.6, rz);
    dummy.scale.set(sx, sy, sx * 0.9);
    dummy.rotation.set(Math.random(), Math.random(), Math.random());
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  sceneGroup.add(rockInst);

  // --- 6. CORRUGATED LOGISTICS DEPOT & HARBOR PORT ---
  const whWallPBR = getWarehouseWallPBR();
  const whMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: whWallPBR.map,
    normalMap: whWallPBR.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughness: 0.62,
    metalness: 0.35
  });

  const buildIndustrialWarehouse = (
    parentGroup: THREE.Group,
    w: number,
    h: number,
    d: number,
    signText: string,
    accentColor: string
  ) => {
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), whMat);
    body.position.set(0, h / 2, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    parentGroup.add(body);
    collisionBoxes.push(new THREE.Box3().setFromObject(body));

    // Roof coping trim & HVAC units
    const roofCap = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.6, 0.5, d + 0.6),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.4 })
    );
    roofCap.position.set(0, h + 0.25, 0);
    parentGroup.add(roofCap);

    // 3 Roll-up loading bay shutter doors on front facade
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5, metalness: 0.6 });
    const bumperMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
    [-8, 0, 8].forEach((dx) => {
      const door = new THREE.Mesh(new THREE.BoxGeometry(4.2, 4.6, 0.2), doorMat);
      door.position.set(dx, 2.3, d / 2 + 0.05);
      parentGroup.add(door);

      // Yellow safety bollards
      [-2.35, 2.35].forEach((bx) => {
        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.1, 8), bumperMat);
        bollard.position.set(dx + bx, 0.55, d / 2 + 0.65);
        parentGroup.add(bollard);
      });
    });

    // High-contrast crisp depot signage
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 128;
    const sCtx = signCanvas.getContext('2d')!;
    sCtx.fillStyle = accentColor;
    sCtx.fillRect(0, 0, 512, 128);
    sCtx.fillStyle = '#ffffff';
    sCtx.font = 'bold 38px sans-serif';
    sCtx.textAlign = 'center';
    sCtx.fillText(signText, 256, 78);

    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 4.5),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    signMesh.position.set(0, h - 1.6, d / 2 + 0.18);
    parentGroup.add(signMesh);
  };

  const warehouseGroup = new THREE.Group();
  warehouseGroup.position.set(-110, 0, -120);
  buildIndustrialWarehouse(warehouseGroup, 32, 10, 48, 'TRANS-GLOBAL DEPOT', '#0369a1');

  const bayCanvas = document.createElement('canvas');
  bayCanvas.width = 128;
  bayCanvas.height = 256;
  const bCtx = bayCanvas.getContext('2d')!;
  bCtx.strokeStyle = '#22c55e';
  bCtx.lineWidth = 10;
  bCtx.strokeRect(10, 10, 108, 236);
  bCtx.fillStyle = 'rgba(34, 197, 94, 0.25)';
  bCtx.fillRect(10, 10, 108, 236);
  bCtx.fillStyle = '#ffffff';
  bCtx.font = 'bold 24px monospace';
  bCtx.fillText('BAY 01', 20, 130);

  const bayTex = new THREE.CanvasTexture(bayCanvas);
  bayTex.colorSpace = THREE.SRGBColorSpace;
  const bayMat = new THREE.MeshBasicMaterial({
    map: bayTex,
    transparent: true,
    opacity: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -2
  });

  const bay1Mesh = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 14.0), bayMat);
  bay1Mesh.rotateX(-Math.PI / 2);
  bay1Mesh.position.set(-8, 0.06, 32);
  warehouseGroup.add(bay1Mesh);

  loadingBays.push({
    id: 'depot_bay_1',
    name: 'Trans-Global Freight Bay 1',
    type: 'pickup',
    position: new THREE.Vector3(-118, 0, -88),
    size: new THREE.Vector2(4.0, 14.0),
    rotationY: 0
  });

  const portGroup = new THREE.Group();
  portGroup.position.set(160, 0, -140);
  buildIndustrialWarehouse(portGroup, 36, 12, 54, 'EAST HARBOR PORT', '#0f766e');

  const bay2Mesh = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 14.0), bayMat);
  bay2Mesh.rotateX(-Math.PI / 2);
  bay2Mesh.position.set(0, 0.06, 34);
  portGroup.add(bay2Mesh);

  loadingBays.push({
    id: 'port_bay_2',
    name: 'East Harbor Logistics Port',
    type: 'dropoff',
    position: new THREE.Vector3(160, 0, -106),
    size: new THREE.Vector2(4.0, 14.0),
    rotationY: 0
  });

  sceneGroup.add(warehouseGroup);
  sceneGroup.add(portGroup);

  // --- 7. ILLUMINATED PETROL STATION & TRUCK STOP ---
  const gasStationGroup = new THREE.Group();
  gasStationGroup.position.set(50, 0, 70);

  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(22, 1.3, 16),
    new THREE.MeshPhysicalMaterial({ color: 0xdc2626, roughness: 0.25, clearcoat: 0.8 })
  );
  canopy.position.set(0, 5.8, 0);
  canopy.castShadow = true;
  gasStationGroup.add(canopy);

  // Glowing canopy under-lights
  const canopyGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff8e7,
    emissiveIntensity: 0.85
  });
  const canopyUnderLight = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), canopyGlowMat);
  canopyUnderLight.rotation.x = Math.PI / 2;
  canopyUnderLight.position.set(0, 5.13, 0);
  gasStationGroup.add(canopyUnderLight);

  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75, roughness: 0.25 });
  [
    [-8, 2.9, -5],
    [8, 2.9, -5],
    [-8, 2.9, 5],
    [8, 2.9, 5]
  ].forEach(([px, py, pz]) => {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 5.8, 12), pillarMat);
    pillar.position.set(px, py, pz);
    pillar.castShadow = true;
    gasStationGroup.add(pillar);
  });

  // Diesel Fuel Pumps on Concrete Islands
  const pumpMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.3, metalness: 0.3 });
  [-3.5, 3.5].forEach((px) => {
    const pump = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 1.0), pumpMat);
    pump.position.set(px, 1.1, 0);
    pump.castShadow = true;
    gasStationGroup.add(pump);
  });

  const refuelPadCanvas = document.createElement('canvas');
  refuelPadCanvas.width = 256;
  refuelPadCanvas.height = 256;
  const pCtx = refuelPadCanvas.getContext('2d')!;
  pCtx.strokeStyle = '#eab308';
  pCtx.lineWidth = 12;
  pCtx.strokeRect(10, 10, 236, 236);
  pCtx.fillStyle = 'rgba(234, 179, 8, 0.22)';
  pCtx.fillRect(10, 10, 236, 236);
  pCtx.fillStyle = '#ffffff';
  pCtx.font = 'bold 28px sans-serif';
  pCtx.textAlign = 'center';
  pCtx.fillText('DIESEL REFUEL', 128, 136);

  const refuelTex = new THREE.CanvasTexture(refuelPadCanvas);
  refuelTex.colorSpace = THREE.SRGBColorSpace;
  const refuelPad = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 12),
    new THREE.MeshBasicMaterial({
      map: refuelTex,
      transparent: true,
      opacity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -2
    })
  );
  refuelPad.rotateX(-Math.PI / 2);
  refuelPad.position.set(0, 0.06, 0);
  gasStationGroup.add(refuelPad);

  gasStations.push({
    position: new THREE.Vector3(50, 0, 70),
    radius: 10.0
  });

  const store = new THREE.Mesh(
    new THREE.BoxGeometry(18, 4.5, 10),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55 })
  );
  store.position.set(0, 2.25, -16);
  store.castShadow = true;
  gasStationGroup.add(store);
  collisionBoxes.push(new THREE.Box3().setFromObject(store));

  sceneGroup.add(gasStationGroup);

  // --- 8. OVERHEAD HIGHWAY GANTRY SIGN ---
  const gantryGroup = new THREE.Group();
  gantryGroup.position.set(0, 0, -80);

  const postMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.85, roughness: 0.3 });
  [-8.6, 8.6].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 7.6, 12), postMat);
    post.position.set(px, 3.8, 0);
    post.castShadow = true;
    gantryGroup.add(post);
  });

  const beam = new THREE.Mesh(new THREE.BoxGeometry(17.8, 0.42, 0.42), postMat);
  beam.position.set(0, 7.2, 0);
  beam.castShadow = true;
  gantryGroup.add(beam);

  const gantryCanvas = document.createElement('canvas');
  gantryCanvas.width = 512;
  gantryCanvas.height = 128;
  const gCtx = gantryCanvas.getContext('2d')!;
  gCtx.fillStyle = '#14532d';
  gCtx.fillRect(0, 0, 512, 128);
  gCtx.strokeStyle = '#ffffff';
  gCtx.lineWidth = 6;
  gCtx.strokeRect(8, 8, 496, 112);
  gCtx.fillStyle = '#ffffff';
  gCtx.font = 'bold 30px sans-serif';
  gCtx.fillText('↑ NORTH HARBOR EXPRESSWAY', 26, 52);
  gCtx.font = '22px sans-serif';
  gCtx.fillText('EXIT 3: TRUCK STOP & DIESEL  500m', 26, 94);

  const gantryTex = new THREE.CanvasTexture(gantryCanvas);
  gantryTex.colorSpace = THREE.SRGBColorSpace;
  const gantrySign = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 3),
    new THREE.MeshBasicMaterial({ map: gantryTex })
  );
  gantrySign.position.set(0, 6.2, 0.25);
  gantryGroup.add(gantrySign);
  sceneGroup.add(gantryGroup);

  // --- 9. DISTANT MOUNTAIN WIND TURBINES ---
  [
    [180, 0, 180],
    [220, 0, 240],
    [-200, 0, 180]
  ].forEach(([wx, wy, wz]) => {
    const wmGroup = new THREE.Group();
    wmGroup.position.set(wx, wy, wz);

    const wmMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.1 });
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.8, 40, 16), wmMat);
    tower.position.set(0, 20, 0);
    tower.castShadow = true;
    wmGroup.add(tower);

    const nacelle = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 5.2), wmMat);
    nacelle.position.set(0, 40, 0);
    wmGroup.add(nacelle);

    const rotor = new THREE.Group();
    rotor.position.set(0, 40, 2.7);
    const bladeGeo = new THREE.BoxGeometry(0.45, 16, 0.16);
    bladeGeo.translate(0, 8, 0);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(bladeGeo, wmMat);
      blade.rotation.z = (b * Math.PI * 2) / 3;
      rotor.add(blade);
    }
    wmGroup.add(rotor);
    windmillRotors.push(rotor);
    sceneGroup.add(wmGroup);
  });

  const updateAnimatedWorld = (delta: number) => {
    const rotSpeed = 0.65 * delta;
    windmillRotors.forEach((rotor) => {
      rotor.rotation.z += rotSpeed;
    });
  };

  const setRoadWetness = (wetness: number) => {
    const targetRoughness = THREE.MathUtils.lerp(0.85, 0.16, wetness);
    const targetEnv = THREE.MathUtils.lerp(0.8, 1.85, wetness);
    roadMat.roughness = targetRoughness;
    roadMat.envMapIntensity = targetEnv;
    crossRoadMat.roughness = targetRoughness;
    crossRoadMat.envMapIntensity = targetEnv;
  };

  const setNightIllumination = (nightFactor: number) => {
    lampGlowMat.emissiveIntensity = 0.25 + nightFactor * 2.4;
    canopyGlowMat.emissiveIntensity = 0.6 + nightFactor * 1.4;
  };

  return {
    sceneGroup,
    loadingBays,
    gasStations,
    roadWaypoints,
    collisionBoxes,
    updateAnimatedWorld,
    setRoadWetness,
    setNightIllumination
  };
}
