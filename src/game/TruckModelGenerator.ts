/**
 * High-Detail Procedural 3D Truck & Trailer Model Generator
 * - Beveled ExtrudeGeometry aerodynamic cabin profiles & wheel arches
 * - MeshPhysicalMaterial automotive clearcoat paint & anisotropic brushed chrome
 * - Normal-mapped heavy tire treads, deep-dish rims with lug nuts & brake drums
 * - Grounded radial contact shadow planes under tractor & trailer
 * - Volumetric headlight beam cones & DOT conspicuity tape
 */

import * as THREE from 'three';
import { TruckType, TrailerType } from '../types/game';
import {
  getTireTreadPBR,
  getGrillePBR,
  getContainerPBR,
  getBarkPBR,
  getRealisticDashboardTexture,
  getContactShadowTexture
} from './ProceduralTextures';

/**
 * Helper to create beveled extruded geometry centered along X (side profile extruded across width)
 */
function createBeveledProfile(
  points: [number, number][],
  width: number,
  bevelSize = 0.06,
  bevelThickness = 0.06
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevelThickness * 2,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize,
    bevelThickness
  });
  // Center along Z (extrusion depth) then rotate so profile (X=forward-Z, Y=up) aligns with +Z forward
  geo.translate(0, 0, -(width - bevelThickness * 2) / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a detailed Multi-Part Wheel Assembly (Normal-mapped Tire + Sidewall + Deep-Dish Rim + Lug Ring + Hub)
 */
export function createWheelMesh(isFront: boolean = false, rimColor: string = '#d1d5db'): THREE.Group {
  const wheelGroup = new THREE.Group();
  const tireWidth = isFront ? 0.34 : 0.48;
  const tirePBR = getTireTreadPBR();

  // 1. Treaded Rubber Tire (Cylinder)
  const tireGeo = new THREE.CylinderGeometry(0.52, 0.52, tireWidth, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1d2024,
    roughness: 0.86,
    metalness: 0.06,
    map: tirePBR.map,
    normalMap: tirePBR.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4)
  });
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  wheelGroup.add(tire);

  // 2. Sculpted Tire Sidewall Bulge Rings
  const sidewallGeo = new THREE.TorusGeometry(0.41, 0.085, 8, 24);
  sidewallGeo.rotateY(Math.PI / 2);
  const sidewallMat = new THREE.MeshStandardMaterial({
    color: 0x181a1d,
    roughness: 0.82,
    metalness: 0.05
  });
  const swOuter = new THREE.Mesh(sidewallGeo, sidewallMat);
  swOuter.position.x = (tireWidth * 0.42) * (isFront ? 1 : 1);
  wheelGroup.add(swOuter);

  // 3. Deep-Dish Alloy / Chrome Rim
  const rimGeo = new THREE.CylinderGeometry(0.32, 0.32, tireWidth + 0.02, 20);
  rimGeo.rotateZ(Math.PI / 2);
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(rimColor),
    roughness: 0.16,
    metalness: 0.94,
    anisotropy: 0.75,
    clearcoat: 0.4
  });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  wheelGroup.add(rim);

  // 4. Inner Brake Drum / Dark Dish Recess
  const dishGeo = new THREE.CylinderGeometry(0.24, 0.24, tireWidth + 0.03, 16);
  dishGeo.rotateZ(Math.PI / 2);
  const dishMat = new THREE.MeshStandardMaterial({
    color: 0x11151c,
    roughness: 0.55,
    metalness: 0.7
  });
  const dish = new THREE.Mesh(dishGeo, dishMat);
  wheelGroup.add(dish);

  // 5. Center Axle Hub & Lug Nut Cap
  const hubGeo = new THREE.CylinderGeometry(0.11, 0.13, tireWidth + 0.07, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const hubMat = new THREE.MeshPhysicalMaterial({
    color: 0x334155,
    roughness: 0.25,
    metalness: 0.88
  });
  const hub = new THREE.Mesh(hubGeo, hubMat);
  wheelGroup.add(hub);

  return wheelGroup;
}

export interface TruckMeshComponents {
  root: THREE.Group;
  cabin: THREE.Group;
  wheels: {
    frontLeft: THREE.Group;
    frontRight: THREE.Group;
    rearLeft1: THREE.Group;
    rearRight1: THREE.Group;
    rearLeft2: THREE.Group;
    rearRight2: THREE.Group;
  };
  headlights: THREE.Mesh[];
  headlightBeams: THREE.Mesh[];
  brakeLights: THREE.Mesh[];
  turnIndicators: {
    left: THREE.Mesh[];
    right: THREE.Mesh[];
  };
  reverseLights: THREE.Mesh[];
  wipers: THREE.Group[];
  interiorSteeringWheel: THREE.Group;
  fifthWheelHitch: THREE.Vector3;
  exhaustOffsets: THREE.Vector3[];
}

function createContactShadowPlane(width: number, length: number, opacity = 0.6): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, length);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.055;
  mesh.renderOrder = 1;
  return mesh;
}

function createHeadlightBeamCone(): THREE.Mesh {
  const coneGeo = new THREE.ConeGeometry(2.6, 16, 16, 1, true);
  coneGeo.translate(0, -8, 0);
  coneGeo.rotateX(-Math.PI / 2);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfff8e1,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(coneGeo, coneMat);
  mesh.renderOrder = 3;
  return mesh;
}

/**
 * Builds European V8 Cabover Tractor with Automotive Clearcoat, Beveled Aero Cab, and Recessed Grille
 */
export function buildEuroCaboverTruck(bodyColorHex: string = '#2563eb', rimColorHex: string = '#e5e7eb'): TruckMeshComponents {
  const root = new THREE.Group();
  root.name = 'Truck_EuroCabover';

  // Grounded contact shadow under tractor
  const shadow = createContactShadowPlane(3.8, 7.6, 0.62);
  shadow.position.z = -0.2;
  root.add(shadow);

  const bodyColor = new THREE.Color(bodyColorHex);
  const cabPaintMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    roughness: 0.22,
    metalness: 0.68,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.35
  });

  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x161c24,
    roughness: 0.65,
    metalness: 0.5
  });

  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xe5e7eb,
    roughness: 0.12,
    metalness: 0.96,
    anisotropy: 0.8,
    envMapIntensity: 1.45
  });

  const trimPlasticMat = new THREE.MeshStandardMaterial({
    color: 0x171a1f,
    roughness: 0.72,
    metalness: 0.12
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1622,
    roughness: 0.04,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.52,
    envMapIntensity: 1.6
  });

  // --- 1. LADDER CHASSIS, CROSSMEMBERS & CATWALK ---
  const leftRail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 6.2), chassisMat);
  leftRail.position.set(-0.62, 0.68, -0.1);
  leftRail.castShadow = true;
  root.add(leftRail);

  const rightRail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 6.2), chassisMat);
  rightRail.position.set(0.62, 0.68, -0.1);
  rightRail.castShadow = true;
  root.add(rightRail);

  const catwalk = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 2.8), chromeMat);
  catwalk.position.set(0, 0.87, -0.5);
  root.add(catwalk);

  // Polished Aluminum Side Fuel Tanks with Straps
  const tankGeo = new THREE.CylinderGeometry(0.37, 0.37, 2.0, 20);
  tankGeo.rotateZ(Math.PI / 2);
  [-1.08, 1.08].forEach((tx) => {
    const tank = new THREE.Mesh(tankGeo, chromeMat);
    tank.position.set(tx, 0.62, -0.15);
    tank.castShadow = true;
    root.add(tank);

    // Retaining straps
    [-0.55, 0.55].forEach((sz) => {
      const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.382, 0.382, 0.06, 20), trimPlasticMat);
      strap.rotation.z = Math.PI / 2;
      strap.position.set(tx, 0.62, -0.15 + sz);
      root.add(strap);
    });
  });

  // Rear Contoured Mudguards (Wheel Fenders)
  const fenderGeo = new THREE.BoxGeometry(0.55, 0.12, 2.55);
  [-1.08, 1.08].forEach((fx) => {
    const fender = new THREE.Mesh(fenderGeo, trimPlasticMat);
    fender.position.set(fx, 1.15, -1.82);
    fender.castShadow = true;
    root.add(fender);
  });

  // --- 2. SCULPTED EURO CABIN GROUP ---
  const cabin = new THREE.Group();
  cabin.position.set(0, 0.9, 1.6);

  // Beveled aerodynamic cab main profile (X in shape = Z forward relative to cabin)
  const cabShellGeo = createBeveledProfile(
    [
      [-1.05, 0.0],
      [1.1, 0.0],
      [1.14, 1.15],
      [0.98, 2.25],
      [0.72, 2.85],
      [-0.88, 2.85],
      [-1.05, 2.45]
    ],
    2.44,
    0.07,
    0.07
  );
  const cabShell = new THREE.Mesh(cabShellGeo, cabPaintMat);
  cabShell.castShadow = true;
  cabShell.receiveShadow = true;
  cabin.add(cabShell);

  // Side Aero Wind Deflectors (behind cab)
  const aeroWingGeo = new THREE.BoxGeometry(0.12, 2.4, 0.55);
  [-1.2, 1.2].forEach((ax) => {
    const wing = new THREE.Mesh(aeroWingGeo, cabPaintMat);
    wing.position.set(ax, 1.35, -1.25);
    wing.rotation.y = ax < 0 ? 0.12 : -0.12;
    wing.castShadow = true;
    cabin.add(wing);
  });

  // Front Windshield with Black Ceramic Border
  const windshieldFrame = new THREE.Mesh(new THREE.BoxGeometry(2.22, 1.06, 0.05), trimPlasticMat);
  windshieldFrame.position.set(0, 1.72, 1.05);
  windshieldFrame.rotation.x = -0.14;
  cabin.add(windshieldFrame);

  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(2.08, 0.94), glassMat);
  windshield.position.set(0, 1.72, 1.08);
  windshield.rotation.x = -0.14;
  cabin.add(windshield);

  // Side Windows
  const sideWinGeo = new THREE.PlaneGeometry(0.95, 0.68);
  const leftWin = new THREE.Mesh(sideWinGeo, glassMat);
  leftWin.position.set(-1.23, 1.72, 0.32);
  leftWin.rotation.y = -Math.PI / 2;
  cabin.add(leftWin);

  const rightWin = new THREE.Mesh(sideWinGeo, glassMat);
  rightWin.position.set(1.23, 1.72, 0.32);
  rightWin.rotation.y = Math.PI / 2;
  cabin.add(rightWin);

  // Exterior Sun Visor with Amber Marker Lamps
  const visor = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.18, 0.34), trimPlasticMat);
  visor.position.set(0, 2.28, 1.12);
  visor.rotation.x = 0.22;
  cabin.add(visor);

  const markerMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4
  });
  [-0.9, -0.45, 0.45, 0.9].forEach((mx) => {
    const marker = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.04), markerMat);
    marker.position.set(mx, 2.31, 1.29);
    cabin.add(marker);
  });

  // Roof Twin Chrome Air Horns
  [-0.65, 0.65].forEach((hx) => {
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.025, 0.55, 10), chromeMat);
    horn.rotation.x = Math.PI / 2;
    horn.position.set(hx, 2.9, 0.2);
    cabin.add(horn);
  });

  // Normal-Mapped Recessed Front Grille with Chrome Surrounds
  const grillePBR = getGrillePBR();
  const grilleMat = new THREE.MeshStandardMaterial({
    map: grillePBR.map,
    normalMap: grillePBR.normalMap,
    roughness: 0.42,
    metalness: 0.7
  });
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.96, 0.08), grilleMat);
  grille.position.set(0, 0.72, 1.12);
  cabin.add(grille);

  // Chrome V-Emblem Bar on Grille
  const badgeBar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 0.09), chromeMat);
  badgeBar.position.set(0, 1.06, 1.14);
  cabin.add(badgeBar);

  // Heavy Contoured Front Bumper with Recessed Step & Fog Lamps
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.44, 0.36), trimPlasticMat);
  bumper.position.set(0, 0.12, 1.12);
  bumper.castShadow = true;
  cabin.add(bumper);

  // Side Mirrors on Tubular Arms
  [-1.38, 1.38].forEach((mx) => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.32, 8), trimPlasticMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(mx * 0.92, 1.95, 0.85);
    cabin.add(arm);

    const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.2), trimPlasticMat);
    mirrorHousing.position.set(mx, 1.72, 0.88);
    cabin.add(mirrorHousing);

    const mirrorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.42), chromeMat);
    mirrorGlass.position.set(mx, 1.72, 0.77);
    mirrorGlass.rotation.y = Math.PI;
    cabin.add(mirrorGlass);
  });

  // --- CABIN INTERIOR ---
  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(2.05, 0.42, 0.52),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.65,
      map: getRealisticDashboardTexture()
    })
  );
  dash.position.set(0, 1.15, 0.72);
  cabin.add(dash);

  const steeringGroup = new THREE.Group();
  steeringGroup.position.set(-0.55, 1.32, 0.44);
  steeringGroup.rotation.x = -0.55;
  const wheelTorus = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.028, 10, 22),
    trimPlasticMat
  );
  steeringGroup.add(wheelTorus);
  const wheelHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.04, 12),
    chromeMat
  );
  wheelHub.rotation.x = Math.PI / 2;
  steeringGroup.add(wheelHub);
  cabin.add(steeringGroup);

  // Seats
  const seatGeo = new THREE.BoxGeometry(0.55, 0.92, 0.55);
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.88 });
  const driverSeat = new THREE.Mesh(seatGeo, seatMat);
  driverSeat.position.set(-0.55, 1.1, -0.2);
  cabin.add(driverSeat);
  const passSeat = new THREE.Mesh(seatGeo, seatMat);
  passSeat.position.set(0.55, 1.1, -0.2);
  cabin.add(passSeat);

  // Windshield Wipers
  const wiperLeftGroup = new THREE.Group();
  wiperLeftGroup.position.set(-0.42, 1.24, 1.11);
  const wiperArm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.58, 0.02), trimPlasticMat);
  wiperArm.position.set(0, 0.27, 0);
  wiperLeftGroup.add(wiperArm);
  cabin.add(wiperLeftGroup);

  const wiperRightGroup = new THREE.Group();
  wiperRightGroup.position.set(0.42, 1.24, 1.11);
  const wiperArm2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.58, 0.02), trimPlasticMat);
  wiperArm2.position.set(0, 0.27, 0);
  wiperRightGroup.add(wiperArm2);
  cabin.add(wiperRightGroup);

  root.add(cabin);

  // --- 3. LED HEADLIGHTS, BEAMS, INDICATORS & BRAKE LIGHTS ---
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff3d1,
    emissiveIntensity: 0.4,
    roughness: 0.08
  });
  const leftHeadlight = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.08), headlightMat);
  leftHeadlight.position.set(-0.92, 1.02, 2.86);
  root.add(leftHeadlight);

  const rightHeadlight = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.08), headlightMat);
  rightHeadlight.position.set(0.92, 1.02, 2.86);
  root.add(rightHeadlight);

  const leftBeam = createHeadlightBeamCone();
  leftBeam.position.set(-0.92, 1.02, 2.9);
  root.add(leftBeam);

  const rightBeam = createHeadlightBeamCone();
  rightBeam.position.set(0.92, 1.02, 2.9);
  root.add(rightBeam);

  const turnMatLeft = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0x451a03 });
  const turnMatRight = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0x451a03 });
  const leftTurnFront = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.08), turnMatLeft);
  leftTurnFront.position.set(-1.17, 1.02, 2.86);
  root.add(leftTurnFront);

  const rightTurnFront = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.08), turnMatRight);
  rightTurnFront.position.set(1.17, 1.02, 2.86);
  root.add(rightTurnFront);

  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0x550000,
    emissiveIntensity: 0.4
  });
  const leftBrake = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.06), brakeMat);
  leftBrake.position.set(-0.88, 0.72, -3.18);
  root.add(leftBrake);

  const rightBrake = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.06), brakeMat);
  rightBrake.position.set(0.88, 0.72, -3.18);
  root.add(rightBrake);

  const reverseMat = new THREE.MeshBasicMaterial({ color: 0x333333 });
  const reverseLight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.06), reverseMat);
  reverseLight.position.set(0.48, 0.72, -3.18);
  root.add(reverseLight);

  // Rear Mudflaps
  [-0.95, 0.95].forEach((fx) => {
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.04), trimPlasticMat);
    flap.position.set(fx, 0.44, -3.14);
    root.add(flap);
  });

  // --- 4. FIFTH-WHEEL COUPLING PLATE ---
  const fifthWheel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.44, 0.48, 0.09, 18),
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.85 })
  );
  fifthWheel.position.set(0, 0.95, -1.65);
  root.add(fifthWheel);

  // --- 5. WHEEL ASSEMBLIES ---
  const frontLeft = createWheelMesh(true, rimColorHex);
  frontLeft.position.set(-1.08, 0.52, 1.85);
  root.add(frontLeft);

  const frontRight = createWheelMesh(true, rimColorHex);
  frontRight.position.set(1.08, 0.52, 1.85);
  root.add(frontRight);

  const rearLeft1 = createWheelMesh(false, rimColorHex);
  rearLeft1.position.set(-1.08, 0.52, -1.2);
  root.add(rearLeft1);

  const rearRight1 = createWheelMesh(false, rimColorHex);
  rearRight1.position.set(1.08, 0.52, -1.2);
  root.add(rearRight1);

  const rearLeft2 = createWheelMesh(false, rimColorHex);
  rearLeft2.position.set(-1.08, 0.52, -2.45);
  root.add(rearLeft2);

  const rearRight2 = createWheelMesh(false, rimColorHex);
  rearRight2.position.set(1.08, 0.52, -2.45);
  root.add(rearRight2);

  return {
    root,
    cabin,
    wheels: {
      frontLeft,
      frontRight,
      rearLeft1,
      rearRight1,
      rearLeft2,
      rearRight2
    },
    headlights: [leftHeadlight, rightHeadlight],
    headlightBeams: [leftBeam, rightBeam],
    brakeLights: [leftBrake, rightBrake],
    turnIndicators: {
      left: [leftTurnFront],
      right: [rightTurnFront]
    },
    reverseLights: [reverseLight],
    wipers: [wiperLeftGroup, wiperRightGroup],
    interiorSteeringWheel: steeringGroup,
    fifthWheelHitch: new THREE.Vector3(0, 0.95, -1.65),
    exhaustOffsets: [new THREE.Vector3(-0.7, 0.65, -0.5)]
  };
}

/**
 * Builds American Long-Nose Conventional Tractor with Beveled Fenders, Chrome Stacks, & Clearcoat Paint
 */
export function buildAmericanConventionalTruck(bodyColorHex: string = '#dc2626', rimColorHex: string = '#ffffff'): TruckMeshComponents {
  const root = new THREE.Group();
  root.name = 'Truck_AmericanConventional';

  const shadow = createContactShadowPlane(3.8, 8.4, 0.62);
  shadow.position.z = -0.2;
  root.add(shadow);

  const bodyColor = new THREE.Color(bodyColorHex);
  const cabPaintMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    roughness: 0.22,
    metalness: 0.66,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.35
  });

  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x161a22,
    roughness: 0.6,
    metalness: 0.55
  });

  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1f5f9,
    roughness: 0.1,
    metalness: 0.97,
    anisotropy: 0.85,
    envMapIntensity: 1.5
  });

  const trimPlasticMat = new THREE.MeshStandardMaterial({
    color: 0x171a1f,
    roughness: 0.72,
    metalness: 0.12
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1622,
    roughness: 0.04,
    metalness: 0.15,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.52,
    envMapIntensity: 1.6
  });

  // Extended Frame Rails
  [-0.62, 0.62].forEach((rx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 7.2), chassisMat);
    rail.position.set(rx, 0.68, 0);
    rail.castShadow = true;
    root.add(rail);
  });

  // Twin Chrome Fuel Tanks & Battery Steps
  const tankGeo = new THREE.CylinderGeometry(0.38, 0.38, 2.5, 20);
  tankGeo.rotateZ(Math.PI / 2);
  [-1.08, 1.08].forEach((tx) => {
    const tank = new THREE.Mesh(tankGeo, chromeMat);
    tank.position.set(tx, 0.62, -0.2);
    tank.castShadow = true;
    root.add(tank);
  });

  // --- CABIN & LONG HOOD ---
  const cabin = new THREE.Group();
  cabin.position.set(0, 0.9, 0.6);

  // Beveled Classic Long Engine Hood
  const hoodGeo = createBeveledProfile(
    [
      [0.65, 0.1],
      [3.0, 0.1],
      [3.02, 1.25],
      [2.85, 1.38],
      [0.65, 1.42]
    ],
    1.56,
    0.06,
    0.06
  );
  const hood = new THREE.Mesh(hoodGeo, cabPaintMat);
  hood.castShadow = true;
  hood.receiveShadow = true;
  cabin.add(hood);

  // Sculpted Front Wheel Fenders flanking the hood
  const fenderGeo = createBeveledProfile(
    [
      [1.2, 0.0],
      [2.95, 0.0],
      [2.92, 0.65],
      [2.4, 0.92],
      [1.3, 0.92]
    ],
    0.54,
    0.05,
    0.05
  );
  [-0.98, 0.98].forEach((fx) => {
    const f = new THREE.Mesh(fenderGeo, cabPaintMat);
    f.position.x = fx;
    f.castShadow = true;
    cabin.add(f);
  });

  // Massive Chrome American Radiator Grille
  const grillePBR = getGrillePBR();
  const grilleShell = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.26, 0.14), chromeMat);
  grilleShell.position.set(0, 0.78, 3.04);
  cabin.add(grilleShell);

  const grilleCore = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 1.1),
    new THREE.MeshStandardMaterial({
      map: grillePBR.map,
      normalMap: grillePBR.normalMap,
      roughness: 0.35,
      metalness: 0.85
    })
  );
  grilleCore.position.set(0, 0.78, 3.12);
  cabin.add(grilleCore);

  // Classic Texas-Style Heavy Chrome Drop Bumper
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.52, 0.24), chromeMat);
  bumper.position.set(0, 0.16, 3.16);
  bumper.castShadow = true;
  cabin.add(bumper);

  // External Dual Chrome Air Cleaners (iconic 389 canisters)
  [-0.94, 0.94].forEach((ax) => {
    const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.88, 16), chromeMat);
    canister.position.set(ax, 1.32, 0.82);
    canister.castShadow = true;
    cabin.add(canister);
  });

  // Driver Cab + Tall Sleeper Box (Beveled)
  const cabSleeperGeo = createBeveledProfile(
    [
      [-1.65, 0.0],
      [0.72, 0.0],
      [0.72, 2.2],
      [0.45, 2.4],
      [-0.35, 2.75],
      [-1.65, 2.75]
    ],
    2.36,
    0.07,
    0.07
  );
  const cabSleeper = new THREE.Mesh(cabSleeperGeo, cabPaintMat);
  cabSleeper.castShadow = true;
  cabSleeper.receiveShadow = true;
  cabin.add(cabSleeper);

  // Split 2-Piece Windshield
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.96, 0.82), glassMat);
  windshield.position.set(0, 1.72, 0.74);
  windshield.rotation.x = -0.14;
  cabin.add(windshield);

  const centerPost = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.84, 0.04), chromeMat);
  centerPost.position.set(0, 1.72, 0.75);
  centerPost.rotation.x = -0.14;
  cabin.add(centerPost);

  // Polished Chrome Drop Sun Visor + Roof Marker Lights
  const visor = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.18, 0.36), chromeMat);
  visor.position.set(0, 2.18, 0.85);
  visor.rotation.x = 0.28;
  cabin.add(visor);

  const markerMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5
  });
  [-0.8, -0.4, 0, 0.4, 0.8].forEach((mx) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.06), markerMat);
    m.position.set(mx, 2.38, 0.56);
    cabin.add(m);
  });

  // TWIN VERTICAL CHROME EXHAUST STACKS + PERFORATED HEAT SHIELDS
  const stackGeo = new THREE.CylinderGeometry(0.095, 0.095, 3.25, 16);
  const shieldGeo = new THREE.CylinderGeometry(0.135, 0.135, 1.6, 16);
  const tipGeo = new THREE.TorusGeometry(0.18, 0.088, 10, 14, Math.PI / 2);

  [-1.24, 1.24].forEach((sx) => {
    const stack = new THREE.Mesh(stackGeo, chromeMat);
    stack.position.set(sx, 2.1, -0.45);
    stack.castShadow = true;
    cabin.add(stack);

    const shield = new THREE.Mesh(shieldGeo, chromeMat);
    shield.position.set(sx, 1.65, -0.45);
    cabin.add(shield);

    const tip = new THREE.Mesh(tipGeo, chromeMat);
    tip.position.set(sx, 3.72, -0.63);
    tip.rotation.y = Math.PI;
    cabin.add(tip);
  });

  // Interior Dashboard & Steering Wheel
  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(1.85, 0.4, 0.5),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.65,
      map: getRealisticDashboardTexture()
    })
  );
  dash.position.set(0, 1.18, 0.45);
  cabin.add(dash);

  const steeringGroup = new THREE.Group();
  steeringGroup.position.set(-0.5, 1.32, 0.16);
  steeringGroup.rotation.x = -0.6;
  const wheelTorus = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.028, 10, 22), trimPlasticMat);
  steeringGroup.add(wheelTorus);
  cabin.add(steeringGroup);

  // Wipers
  const wiperLeftGroup = new THREE.Group();
  wiperLeftGroup.position.set(-0.35, 1.32, 0.78);
  const wiperArm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.48, 0.02), trimPlasticMat);
  wiperArm.position.set(0, 0.22, 0);
  wiperLeftGroup.add(wiperArm);
  cabin.add(wiperLeftGroup);

  const wiperRightGroup = new THREE.Group();
  wiperRightGroup.position.set(0.35, 1.32, 0.78);
  const wiperArm2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.48, 0.02), trimPlasticMat);
  wiperArm2.position.set(0, 0.22, 0);
  wiperRightGroup.add(wiperArm2);
  cabin.add(wiperRightGroup);

  root.add(cabin);

  // Dual Chrome Headlight Pods on Fenders
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff3d1,
    emissiveIntensity: 0.4,
    roughness: 0.08
  });
  const leftHeadlight = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 16), headlightMat);
  leftHeadlight.rotation.x = Math.PI / 2;
  leftHeadlight.position.set(-1.02, 1.25, 3.48);
  root.add(leftHeadlight);

  const rightHeadlight = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 16), headlightMat);
  rightHeadlight.rotation.x = Math.PI / 2;
  rightHeadlight.position.set(1.02, 1.25, 3.48);
  root.add(rightHeadlight);

  const leftBeam = createHeadlightBeamCone();
  leftBeam.position.set(-1.02, 1.25, 3.55);
  root.add(leftBeam);

  const rightBeam = createHeadlightBeamCone();
  rightBeam.position.set(1.02, 1.25, 3.55);
  root.add(rightBeam);

  const turnMat = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0x451a03 });
  const leftTurn = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.08), turnMat);
  leftTurn.position.set(-1.12, 1.0, 3.48);
  root.add(leftTurn);

  const rightTurn = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.08), turnMat);
  rightTurn.position.set(1.12, 1.0, 3.48);
  root.add(rightTurn);

  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0x550000,
    emissiveIntensity: 0.4
  });
  const leftBrake = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.06), brakeMat);
  leftBrake.position.set(-0.85, 0.72, -3.65);
  root.add(leftBrake);

  const rightBrake = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.06), brakeMat);
  rightBrake.position.set(0.85, 0.72, -3.65);
  root.add(rightBrake);

  const reverseMat = new THREE.MeshBasicMaterial({ color: 0x333333 });
  const reverseLight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.06), reverseMat);
  reverseLight.position.set(0.48, 0.72, -3.65);
  root.add(reverseLight);

  const fifthWheel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.44, 0.48, 0.09, 18),
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.85 })
  );
  fifthWheel.position.set(0, 0.95, -2.1);
  root.add(fifthWheel);

  const frontLeft = createWheelMesh(true, rimColorHex);
  frontLeft.position.set(-1.08, 0.52, 2.5);
  root.add(frontLeft);

  const frontRight = createWheelMesh(true, rimColorHex);
  frontRight.position.set(1.08, 0.52, 2.5);
  root.add(frontRight);

  const rearLeft1 = createWheelMesh(false, rimColorHex);
  rearLeft1.position.set(-1.08, 0.52, -1.7);
  root.add(rearLeft1);

  const rearRight1 = createWheelMesh(false, rimColorHex);
  rearRight1.position.set(1.08, 0.52, -1.7);
  root.add(rearRight1);

  const rearLeft2 = createWheelMesh(false, rimColorHex);
  rearLeft2.position.set(-1.08, 0.52, -2.95);
  root.add(rearLeft2);

  const rearRight2 = createWheelMesh(false, rimColorHex);
  rearRight2.position.set(1.08, 0.52, -2.95);
  root.add(rearRight2);

  return {
    root,
    cabin,
    wheels: {
      frontLeft,
      frontRight,
      rearLeft1,
      rearRight1,
      rearLeft2,
      rearRight2
    },
    headlights: [leftHeadlight, rightHeadlight],
    headlightBeams: [leftBeam, rightBeam],
    brakeLights: [leftBrake, rightBrake],
    turnIndicators: {
      left: [leftTurn],
      right: [rightTurn]
    },
    reverseLights: [reverseLight],
    wipers: [wiperLeftGroup, wiperRightGroup],
    interiorSteeringWheel: steeringGroup,
    fifthWheelHitch: new THREE.Vector3(0, 0.95, -2.1),
    exhaustOffsets: [
      new THREE.Vector3(-1.24, 4.75, -0.05),
      new THREE.Vector3(1.24, 4.75, -0.05)
    ]
  };
}

export interface TrailerMeshComponents {
  root: THREE.Group;
  wheels: THREE.Group[];
  brakeLights: THREE.Mesh[];
  hitchPinOffset: THREE.Vector3;
  lengthMeters: number;
}

/**
 * Builds High-Detail Articulated Semi-Trailers with Normal-Mapped Surfaces, Side Guards & Grounded Shadows
 */
export function buildTrailer(type: TrailerType, rimColorHex: string = '#d1d5db'): TrailerMeshComponents {
  const root = new THREE.Group();
  root.name = `Trailer_${type}`;
  const wheels: THREE.Group[] = [];
  const brakeLights: THREE.Mesh[] = [];

  const trailerLength = 12.0;

  // Grounded contact shadow under trailer
  const shadow = createContactShadowPlane(3.8, trailerLength + 1.5, 0.58);
  shadow.position.z = -trailerLength * 0.4;
  root.add(shadow);

  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x16191f,
    roughness: 0.65,
    metalness: 0.55
  });

  // 1. I-Beam Chassis & Side Underrun Guard Rails
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.34, trailerLength), chassisMat);
  chassis.position.set(0, 0.9, -trailerLength * 0.4);
  chassis.castShadow = true;
  root.add(chassis);

  const railGuardGeo = new THREE.BoxGeometry(0.06, 0.14, 4.6);
  const railGuardMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.3 });
  [-1.16, 1.16].forEach((gx) => {
    const g = new THREE.Mesh(railGuardGeo, railGuardMat);
    g.position.set(gx, 0.65, -3.2);
    root.add(g);
  });

  // 2. Retractable Landing Gear Legs + Crossbrace
  const legMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75, metalness: 0.4 });
  [-0.85, 0.85].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.14), legMat);
    leg.position.set(lx, 0.52, 0.5);
    root.add(leg);
  });

  // 3. Superstructure
  if (type === 'box_cargo') {
    const containerPBR = getContainerPBR('#1e3a8a');
    const boxMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: containerPBR.map,
      normalMap: containerPBR.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughness: 0.42,
      metalness: 0.35
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.72, trailerLength - 0.15), boxMat);
    box.position.set(0, 2.38, -trailerLength * 0.4);
    box.castShadow = true;
    box.receiveShadow = true;
    root.add(box);
  } else if (type === 'fuel_tanker') {
    const tankGeo = new THREE.CylinderGeometry(1.26, 1.26, trailerLength - 0.5, 28);
    tankGeo.rotateX(Math.PI / 2);
    const tankMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      roughness: 0.12,
      metalness: 0.96,
      anisotropy: 0.8,
      clearcoat: 0.6,
      envMapIntensity: 1.5
    });
    const tank = new THREE.Mesh(tankGeo, tankMat);
    tank.position.set(0, 2.32, -trailerLength * 0.4);
    tank.castShadow = true;
    root.add(tank);

    // End dome caps
    const capGeo = new THREE.SphereGeometry(1.26, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    const frontCap = new THREE.Mesh(capGeo, tankMat);
    frontCap.rotation.x = Math.PI / 2;
    frontCap.scale.z = 0.45;
    frontCap.position.set(0, 2.32, -trailerLength * 0.4 + (trailerLength - 0.5) / 2);
    root.add(frontCap);

    const rearCap = new THREE.Mesh(capGeo, tankMat);
    rearCap.rotation.x = -Math.PI / 2;
    rearCap.scale.z = 0.45;
    rearCap.position.set(0, 2.32, -trailerLength * 0.4 - (trailerLength - 0.5) / 2);
    root.add(rearCap);

    // Top Safety Catwalk & Manway Hatches
    const catwalk = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, trailerLength - 1.5), chassisMat);
    catwalk.position.set(0, 3.6, -trailerLength * 0.4);
    root.add(catwalk);

    // Hazard Placard
    const placard = new THREE.Mesh(
      new THREE.PlaneGeometry(0.52, 0.52),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    placard.position.set(0, 2.3, -trailerLength * 0.9 - 0.25);
    placard.rotation.y = Math.PI;
    root.add(placard);
  } else if (type === 'timber_logs') {
    const bunkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45, metalness: 0.75 });
    for (let z = 0.5; z > -trailerLength * 0.85; z -= 2.6) {
      [-1.15, 1.15].forEach((bx) => {
        const bunk = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.85, 0.12), bunkMat);
        bunk.position.set(bx, 1.82, z);
        bunk.castShadow = true;
        root.add(bunk);
      });
    }

    const barkPBR = getBarkPBR();
    const logGeo = new THREE.CylinderGeometry(0.32, 0.34, trailerLength - 1.2, 14);
    logGeo.rotateX(Math.PI / 2);
    const logMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: barkPBR.map,
      normalMap: barkPBR.normalMap,
      normalScale: new THREE.Vector2(1.5, 1.5),
      roughness: 0.88
    });

    const logPositions = [
      [-0.74, 1.4], [0, 1.4], [0.74, 1.4],
      [-0.38, 1.96], [0.38, 1.96],
      [0, 2.52]
    ];
    logPositions.forEach(([x, y]) => {
      const log = new THREE.Mesh(logGeo, logMat);
      log.position.set(x, y, -trailerLength * 0.4);
      log.castShadow = true;
      root.add(log);
    });
  } else if (type === 'refrigerated') {
    const boxMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.28,
      metalness: 0.15,
      clearcoat: 0.45
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.72, trailerLength - 0.15), boxMat);
    box.position.set(0, 2.38, -trailerLength * 0.4);
    box.castShadow = true;
    box.receiveShadow = true;
    root.add(box);

    const coolingUnit = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 1.1, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3, metalness: 0.4 })
    );
    coolingUnit.position.set(0, 2.6, 0.85);
    root.add(coolingUnit);
  }

  // 4. Tri-Axle Rear Bogie
  [-trailerLength * 0.65, -trailerLength * 0.77, -trailerLength * 0.89].forEach((zPos) => {
    const leftW = createWheelMesh(false, rimColorHex);
    leftW.position.set(-1.08, 0.52, zPos);
    root.add(leftW);
    wheels.push(leftW);

    const rightW = createWheelMesh(false, rimColorHex);
    rightW.position.set(1.08, 0.52, zPos);
    root.add(rightW);
    wheels.push(rightW);
  });

  // 5. Rear Underrun Bumper, Reflective Conspicuity Tape & Brake Lights
  const rearBumper = new THREE.Mesh(
    new THREE.BoxGeometry(2.42, 0.35, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.5 })
  );
  rearBumper.position.set(0, 0.75, -trailerLength * 0.95);
  root.add(rearBumper);

  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x550000,
    emissiveIntensity: 0.4
  });
  const leftBrake = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.06), brakeMat);
  leftBrake.position.set(-0.85, 0.75, -trailerLength * 0.95 - 0.09);
  root.add(leftBrake);
  brakeLights.push(leftBrake);

  const rightBrake = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.06), brakeMat);
  rightBrake.position.set(0.85, 0.75, -trailerLength * 0.95 - 0.09);
  root.add(rightBrake);
  brakeLights.push(rightBrake);

  return {
    root,
    wheels,
    brakeLights,
    hitchPinOffset: new THREE.Vector3(0, 0.95, 1.2),
    lengthMeters: trailerLength
  };
}
