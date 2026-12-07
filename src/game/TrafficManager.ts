/**
 * Traffic Manager for Realistic Truck Simulator
 * Object-pooled AI Vehicles: Beveled Sedans, SUVs, Delivery Vans, Coach Buses
 * Clearcoat paint, spinning wheels, glowing LED brake/headlights, and grounded contact shadows.
 */

import * as THREE from 'three';
import { getContactShadowTexture } from './ProceduralTextures';

export interface AIVehicle {
  group: THREE.Group;
  speed: number;
  maxSpeed: number;
  laneOffset: number;
  currentZ: number;
  direction: number;
  length: number;
  width: number;
  brakeLights: THREE.Mesh[];
  wheels: THREE.Mesh[];
  isBraking: boolean;
}

function createExtrudedCarBody(profile: [number, number][], width: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(profile[0][0], profile[0][1]);
  for (let i = 1; i < profile.length; i++) {
    shape.lineTo(profile[i][0], profile[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - 0.1,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.05,
    bevelThickness: 0.05
  });
  geo.translate(0, 0, -(width - 0.1) / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export class TrafficManager {
  private vehicles: AIVehicle[] = [];
  public trafficGroup: THREE.Group;
  private readonly roadHalfLength = 280;

  constructor(scene: THREE.Scene, vehicleCount: number = 8) {
    this.trafficGroup = new THREE.Group();
    this.trafficGroup.name = 'AI_Traffic_Vehicles';
    scene.add(this.trafficGroup);

    this.spawnPooledVehicles(vehicleCount);
  }

  private spawnPooledVehicles(count: number) {
    const carColors = [0xb91c1c, 0x1d4ed8, 0x047857, 0xd97706, 0xe2e8f0, 0x1e293b];
    const types = ['sedan', 'van', 'suv', 'bus'];

    for (let i = 0; i < count; i++) {
      const type = types[i % types.length];
      const color = carColors[i % carColors.length];
      const direction = i % 2 === 0 ? 1 : -1;
      const laneOffset = direction === 1 ? 3.4 : -3.4;
      const initialZ = -220 + i * (440 / count) + (Math.random() * 20 - 10);

      const v = this.createVehicleMesh(type, color);
      v.group.position.set(laneOffset, 0, initialZ);
      v.group.rotation.y = direction === 1 ? 0 : Math.PI;

      this.trafficGroup.add(v.group);

      this.vehicles.push({
        group: v.group,
        speed: 12 + Math.random() * 6,
        maxSpeed: 16,
        laneOffset,
        currentZ: initialZ,
        direction,
        length: v.length,
        width: v.width,
        brakeLights: v.brakeLights,
        wheels: v.wheels,
        isBraking: false
      });
    }
  }

  private createVehicleMesh(
    type: string,
    colorHex: number
  ): { group: THREE.Group; length: number; width: number; brakeLights: THREE.Mesh[]; wheels: THREE.Mesh[] } {
    const group = new THREE.Group();
    const brakeLights: THREE.Mesh[] = [];
    const wheels: THREE.Mesh[] = [];

    let length = 4.4;
    let width = 1.88;
    let profile: [number, number][];

    if (type === 'van') {
      length = 5.2;
      width = 2.0;
      profile = [
        [-2.5, 0.3],
        [2.5, 0.3],
        [2.5, 1.05],
        [1.8, 1.45],
        [1.1, 2.2],
        [-2.45, 2.2]
      ];
    } else if (type === 'bus') {
      length = 9.6;
      width = 2.45;
      profile = [
        [-4.7, 0.38],
        [4.7, 0.38],
        [4.75, 2.95],
        [4.45, 3.15],
        [-4.65, 3.15]
      ];
    } else if (type === 'suv') {
      length = 4.6;
      width = 1.96;
      profile = [
        [-2.2, 0.34],
        [2.25, 0.34],
        [2.25, 1.0],
        [1.2, 1.15],
        [0.55, 1.78],
        [-1.85, 1.78],
        [-2.2, 1.1]
      ];
    } else {
      // Sedan sculpted fastback silhouette
      profile = [
        [-2.1, 0.28],
        [2.15, 0.28],
        [2.15, 0.85],
        [1.1, 0.96],
        [0.45, 1.46],
        [-0.95, 1.46],
        [-1.65, 1.0],
        [-2.1, 0.92]
      ];
    }

    // Contact shadow plane
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(width + 0.9, length + 1.0).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(),
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1
      })
    );
    shadow.position.y = 0.055;
    group.add(shadow);

    // Clearcoat Automotive Paint Body
    const bodyGeo = createExtrudedCarBody(profile, width);
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: colorHex,
      roughness: 0.24,
      metalness: 0.6,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Tinted Glass Windshield Band
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1622,
      roughness: 0.05,
      metalness: 0.2,
      clearcoat: 1.0
    });
    const glassBand = new THREE.Mesh(
      new THREE.BoxGeometry(width - 0.04, type === 'bus' ? 1.1 : 0.44, length * 0.52),
      glassMat
    );
    glassBand.position.set(0, type === 'bus' ? 2.1 : type === 'van' ? 1.65 : 1.18, type === 'bus' ? 0.2 : -0.15);
    group.add(glassBand);

    // Wheels + Alloy Rims
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.85 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.85, roughness: 0.2 });
    const wheelRadius = type === 'bus' ? 0.45 : 0.34;
    const wheelGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.24, 16);
    wheelGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(wheelRadius * 0.62, wheelRadius * 0.62, 0.25, 12);
    rimGeo.rotateZ(Math.PI / 2);

    const wheelZOffsets = [-length * 0.31, length * 0.31];
    wheelZOffsets.forEach((wz) => {
      [-width * 0.48, width * 0.48].forEach((wx) => {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, wheelRadius, wz);
        w.castShadow = true;
        const r = new THREE.Mesh(rimGeo, rimMat);
        w.add(r);
        group.add(w);
        wheels.push(w);
      });
    });

    // LED Headlights
    const hlMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff8e7,
      emissiveIntensity: 0.9
    });
    const lightY = type === 'bus' ? 0.8 : 0.62;
    [-width * 0.34, width * 0.34].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.06), hlMat);
      hl.position.set(lx, lightY, length * 0.5 + 0.02);
      group.add(hl);
    });

    // LED Brake Lights
    const brMat = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0x550000,
      emissiveIntensity: 0.5
    });
    [-width * 0.34, width * 0.34].forEach((lx) => {
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.15, 0.06), brMat);
      br.position.set(lx, lightY, -length * 0.5 - 0.02);
      group.add(br);
      brakeLights.push(br);
    });

    return { group, length, width, brakeLights, wheels };
  }

  /**
   * Update AI vehicles each frame with safe headway distance checking
   */
  public update(delta: number, playerPos: THREE.Vector3, playerVelocityZ: number) {
    const brakeEmissiveActive = new THREE.Color(0xff1e1e);
    const brakeEmissiveDim = new THREE.Color(0x450505);

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      let targetSpeed = v.maxSpeed;
      let shouldBrake = false;

      const distToPlayerZ = (playerPos.z - v.group.position.z) * v.direction;
      const isPlayerInFront = distToPlayerZ > 0 && distToPlayerZ < 35;
      const isPlayerInSameLane = Math.abs(playerPos.x - v.laneOffset) < 2.5;

      if (isPlayerInFront && isPlayerInSameLane) {
        if (distToPlayerZ < 14) {
          targetSpeed = 0;
          shouldBrake = true;
        } else {
          targetSpeed = Math.min(v.maxSpeed, Math.max(0, playerVelocityZ * v.direction));
          shouldBrake = true;
        }
      }

      for (let j = 0; j < this.vehicles.length; j++) {
        if (i === j) continue;
        const other = this.vehicles[j];
        if (other.direction === v.direction && Math.abs(other.laneOffset - v.laneOffset) < 1.0) {
          const distAhead = (other.group.position.z - v.group.position.z) * v.direction;
          if (distAhead > 0 && distAhead < 22) {
            targetSpeed = Math.min(targetSpeed, other.speed * 0.85);
            shouldBrake = true;
            break;
          }
        }
      }

      if (shouldBrake) {
        v.speed = Math.max(0, v.speed - 12 * delta);
      } else {
        v.speed = Math.min(v.maxSpeed, v.speed + 4 * delta);
      }

      if (v.isBraking !== shouldBrake) {
        v.isBraking = shouldBrake;
        const col = shouldBrake ? brakeEmissiveActive : brakeEmissiveDim;
        v.brakeLights.forEach((bl) => {
          const m = bl.material as THREE.MeshStandardMaterial;
          m.emissive.copy(col);
          m.emissiveIntensity = shouldBrake ? 2.0 : 0.4;
        });
      }

      const step = v.speed * delta;
      v.group.position.z += v.direction * step;
      v.wheels.forEach((w) => {
        w.rotation.x += step / 0.35;
      });

      if (v.direction === 1 && v.group.position.z > this.roadHalfLength) {
        v.group.position.z = -this.roadHalfLength;
      } else if (v.direction === -1 && v.group.position.z < -this.roadHalfLength) {
        v.group.position.z = this.roadHalfLength;
      }
    }
  }

  public getVehicles(): AIVehicle[] {
    return this.vehicles;
  }
}
