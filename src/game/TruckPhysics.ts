/**
 * Realistic Truck Physics, 12-Speed Transmission & Trailer Articulation Engine
 * Computes torque curve, pneumatic air brake pressure, fuel consumption, and semi-trailer fifth-wheel pivot physics.
 */

import * as THREE from 'three';
import { TruckTelemetry, TrailerType } from '../types/game';
import { soundEngine } from '../audio/SoundEngine';

export interface TruckPhysicsInputs {
  steer: number;    // -1 to 1
  throttle: number; // 0 to 1
  brake: number;    // 0 to 1
  handbrake: boolean;
}

export class TruckPhysics {
  // World transforms
  public position: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
  public rotationY: number = 0;
  public velocity: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
  public speedKmh: number = 0;

  // Steering & dimensions
  public steerAngle: number = 0;
  public readonly wheelbase: number = 4.2; // meters between front and drive axles
  public readonly tractorMassKg: number = 8500;

  // Engine & 12-Speed Transmission specs
  public engineRPM: number = 650;
  public readonly idleRPM: number = 600;
  public readonly maxRPM: number = 2200;
  public currentGear: number = 1; // -1 = R, 0 = N, 1..12
  public isAutomatic: boolean = true;
  public isEngineRunning: boolean = true;
  public gearRatios: number[] = [14.8, 11.4, 8.8, 6.9, 5.3, 4.1, 3.2, 2.5, 1.9, 1.5, 1.15, 0.82];
  public reverseRatio: number = 13.8;
  public finalDriveRatio: number = 3.6;

  // Air brake pneumatic system
  public airPressureBar: number = 8.5; // Max 8.5 bar (123 psi)
  public readonly minAirBrakeCutoff: number = 4.0;

  // Fuel & Health
  public fuelLiters: number = 360;
  public readonly maxFuelLiters: number = 400;
  public truckHealth: number = 100;
  public cargoDamage: number = 0;

  // Trailer Articulation
  public hasTrailer: boolean = false;
  public trailerType?: TrailerType;
  public trailerPosition: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
  public trailerRotationY: number = 0;
  public readonly trailerLength: number = 11.0;
  public trailerMassKg: number = 24000; // Loaded semi-trailer (32.5 tons total)
  public isJackknifing: boolean = false;

  // Lights & auxiliary controls
  public headlights: boolean = false;
  public highBeams: boolean = false;
  public hazards: boolean = false;
  public leftIndicator: boolean = false;
  public rightIndicator: boolean = false;
  public wipers: boolean = false;

  private wheelRollAngle: number = 0;

  constructor(initialPos: THREE.Vector3 = new THREE.Vector3(3.2, 0, 20)) {
    this.position.copy(initialPos);
    this.rotationY = 0;
    this.updateTrailerInitialPosition();
  }

  public updateTrailerInitialPosition() {
    // Trailer rests directly behind tractor fifth wheel
    const hitchDist = 2.0;
    this.trailerRotationY = this.rotationY;
    this.trailerPosition.set(
      this.position.x - Math.sin(this.rotationY) * hitchDist,
      0,
      this.position.z - Math.cos(this.rotationY) * hitchDist
    );
  }

  public attachTrailer(type: TrailerType) {
    this.hasTrailer = true;
    this.trailerType = type;
    this.updateTrailerInitialPosition();
    soundEngine.playCoupling();
  }

  public detachTrailer() {
    this.hasTrailer = false;
    this.trailerType = undefined;
    soundEngine.playCoupling();
  }

  public toggleEngine() {
    if (this.fuelLiters <= 0 || this.truckHealth <= 0) {
      this.isEngineRunning = false;
      return;
    }
    this.isEngineRunning = !this.isEngineRunning;
    soundEngine.playIgnition(this.isEngineRunning);
  }

  public refuel(amountLiters: number = 50) {
    this.fuelLiters = Math.min(this.maxFuelLiters, this.fuelLiters + amountLiters);
    if (this.fuelLiters > 0 && this.truckHealth > 0) {
      // Allow restarting engine
    }
  }

  public repairTruck() {
    this.truckHealth = 100;
    this.cargoDamage = 0;
  }

  public shiftGear(delta: number) {
    const nextGear = Math.max(-1, Math.min(12, this.currentGear + delta));
    if (nextGear !== this.currentGear) {
      this.currentGear = nextGear;
      soundEngine.playGearShift();
    }
  }

  public update(delta: number, inputs: TruckPhysicsInputs) {
    const dt = Math.min(delta, 0.05);

    // 1. Simulate Air Pressure & Fuel
    this.simulatePneumatics(dt, inputs);
    this.simulateFuel(dt, inputs);

    if (!this.isEngineRunning) {
      this.engineRPM = Math.max(0, this.engineRPM - 400 * dt);
      inputs.throttle = 0;
    }

    // 2. Transmission & Automatic Gear Shifting
    this.updateTransmission(dt, inputs);

    // 3. Acceleration & Driving Physics
    let driveForce = 0;
    const grossMass = this.tractorMassKg + (this.hasTrailer ? this.trailerMassKg : 0);

    if (this.isEngineRunning && this.airPressureBar > this.minAirBrakeCutoff) {
      const gearRatio = this.currentGear > 0 ? this.gearRatios[this.currentGear - 1] : (this.currentGear < 0 ? -this.reverseRatio : 0);
      const normRPM = (this.engineRPM - this.idleRPM) / (this.maxRPM - this.idleRPM);
      // Flat peak diesel torque between 1100-1500 RPM
      const torqueFactor = Math.sin(Math.min(1, Math.max(0.2, normRPM)) * Math.PI);
      const maxEngineTorque = 2600; // Nm for heavy-duty 16L turbo diesel

      const wheelTorque = inputs.throttle * maxEngineTorque * torqueFactor * gearRatio * this.finalDriveRatio;
      driveForce = (wheelTorque / 0.52); // divided by wheel radius (m)
    }

    // Rolling resistance + aerodynamic drag
    const currentSpeedMs = this.speedKmh / 3.6;
    const rollingResistance = grossMass * 9.81 * 0.015;
    const airDrag = 0.5 * 1.225 * 0.7 * 7.5 * (currentSpeedMs * currentSpeedMs);
    const totalDrag = (rollingResistance + airDrag) * Math.sign(currentSpeedMs || 1);

    // Braking force (including handbrake & emergency air brake)
    let totalBrakeForce = 0;
    if (inputs.brake > 0.02) {
      totalBrakeForce += inputs.brake * 28000; // Heavy pneumatic service brakes
    }
    if (inputs.handbrake || this.airPressureBar < this.minAirBrakeCutoff) {
      totalBrakeForce += 35000; // Spring parking brake locking rear axles
    }

    const netAcceleration = ((driveForce - totalDrag) - (totalBrakeForce * Math.sign(currentSpeedMs || 1))) / grossMass;

    // Integrate forward speed
    let nextSpeedMs = currentSpeedMs + netAcceleration * dt;
    if (Math.abs(currentSpeedMs) < 0.2 && inputs.throttle === 0 && (inputs.brake > 0.1 || inputs.handbrake)) {
      nextSpeedMs = 0; // Solid stop
    }

    this.speedKmh = nextSpeedMs * 3.6;

    // 4. Ackermann Steering with High-Speed Damping
    const speedRatio = Math.min(1.0, Math.abs(this.speedKmh) / 75);
    const maxSteerRad = THREE.MathUtils.degToRad(34 - speedRatio * 20); // 34 deg down to 14 deg
    const targetSteerAngle = -inputs.steer * maxSteerRad;
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, targetSteerAngle, 10, dt);

    // 5. Bicycle Kinematics Model for Tractor
    const headingDirection = currentSpeedMs >= 0 ? 1 : -1;
    if (Math.abs(this.speedKmh) > 0.05) {
      const angularVelocity = (currentSpeedMs / this.wheelbase) * Math.tan(this.steerAngle);
      this.rotationY += angularVelocity * dt;
    }

    // Position integration
    this.position.x += Math.sin(this.rotationY) * currentSpeedMs * dt;
    this.position.z += Math.cos(this.rotationY) * currentSpeedMs * dt;

    // 6. Realistic Semi-Trailer Articulation Dynamics
    if (this.hasTrailer) {
      this.updateTrailerKinematics(dt, currentSpeedMs);
    }

    // Wheel visual spin
    this.wheelRollAngle += (currentSpeedMs / 0.52) * dt;

    // 7. Update Web Audio Engine Telemetry
    soundEngine.updateEngineTelemetry(this.engineRPM, inputs.throttle, this.isEngineRunning, inputs.brake);
  }

  private updateTrailerKinematics(dt: number, tractorSpeedMs: number) {
    // Tractor fifth-wheel hitch position in world coordinates
    const hitchDistanceBehindCab = 1.8;
    const hitchWorldX = this.position.x - Math.sin(this.rotationY) * hitchDistanceBehindCab;
    const hitchWorldZ = this.position.z - Math.cos(this.rotationY) * hitchDistanceBehindCab;

    // Direction vector from trailer bogie pivot to hitch
    const dx = hitchWorldX - this.trailerPosition.x;
    const dz = hitchWorldZ - this.trailerPosition.z;
    const currentTrailerDistance = Math.hypot(dx, dz);

    if (currentTrailerDistance > 0.001) {
      // Natural trailer yaw angle aligns towards the moving hitch point
      const targetTrailerYaw = Math.atan2(dx, dz);

      // Interpolate trailer yaw based on speed
      const followRate = Math.max(1.5, Math.abs(tractorSpeedMs) / this.trailerLength * 3.8);
      this.trailerRotationY = THREE.MathUtils.damp(this.trailerRotationY, targetTrailerYaw, followRate, dt);

      // Maintain fixed rigid distance between hitch and trailer rear axles
      const trailerKingpinDistance = 9.2;
      this.trailerPosition.x = hitchWorldX - Math.sin(this.trailerRotationY) * trailerKingpinDistance;
      this.trailerPosition.z = hitchWorldZ - Math.cos(this.trailerRotationY) * trailerKingpinDistance;

      // Jackknife detection: Angle between tractor and trailer > 65 degrees
      let angleDiff = Math.abs(this.rotationY - this.trailerRotationY) % (Math.PI * 2);
      if (angleDiff > Math.PI) angleDiff = Math.PI * 2 - angleDiff;
      this.isJackknifing = angleDiff > THREE.MathUtils.degToRad(65);
    }
  }

  private updateTransmission(dt: number, inputs: TruckPhysicsInputs) {
    const wheelRPM = (Math.abs(this.speedKmh) / (0.52 * 2 * Math.PI)) * 60;

    if (this.currentGear > 0) {
      const gearRatio = this.gearRatios[this.currentGear - 1];
      const targetRPM = wheelRPM * gearRatio * this.finalDriveRatio;
      this.engineRPM = THREE.MathUtils.damp(
        this.engineRPM,
        Math.max(this.idleRPM, Math.min(this.maxRPM, targetRPM + (inputs.throttle * 250))),
        12,
        dt
      );
    } else if (this.currentGear < 0) {
      const targetRPM = wheelRPM * this.reverseRatio * this.finalDriveRatio;
      this.engineRPM = THREE.MathUtils.damp(
        this.engineRPM,
        Math.max(this.idleRPM, Math.min(this.maxRPM, targetRPM)),
        12,
        dt
      );
    } else {
      // Neutral revving
      const revTarget = this.idleRPM + inputs.throttle * 1400;
      this.engineRPM = THREE.MathUtils.damp(this.engineRPM, revTarget, 8, dt);
    }

    // Automatic Gear Upshifting & Downshifting
    if (this.isAutomatic && this.currentGear > 0) {
      if (this.engineRPM > 1850 && this.currentGear < 12) {
        this.currentGear++;
        soundEngine.playGearShift();
      } else if (this.engineRPM < 1050 && this.currentGear > 1) {
        this.currentGear--;
        soundEngine.playGearShift();
      }
    }
  }

  private simulatePneumatics(dt: number, inputs: TruckPhysicsInputs) {
    // Air compressor builds pressure when engine is running
    if (this.isEngineRunning && this.airPressureBar < 8.5) {
      this.airPressureBar = Math.min(8.5, this.airPressureBar + 0.12 * dt);
    }

    // Braking consumes pneumatic air
    if (inputs.brake > 0.1) {
      this.airPressureBar = Math.max(0, this.airPressureBar - 0.22 * inputs.brake * dt);
    }
  }

  private simulateFuel(dt: number, inputs: TruckPhysicsInputs) {
    if (!this.isEngineRunning) return;

    // Fuel burn: 0.002 L/sec base + throttle burn
    const consumption = (0.0025 + inputs.throttle * 0.015) * dt;
    this.fuelLiters = Math.max(0, this.fuelLiters - consumption);

    if (this.fuelLiters <= 0) {
      this.fuelLiters = 0;
      this.isEngineRunning = false;
    }
  }

  public registerCollision(impactIntensity: number) {
    const damage = Math.min(30, impactIntensity * 8);
    this.truckHealth = Math.max(0, this.truckHealth - damage);
    if (this.hasTrailer) {
      this.cargoDamage = Math.min(100, this.cargoDamage + damage * 0.7);
    }
    soundEngine.playCollision(impactIntensity);
  }

  public getTelemetry(): TruckTelemetry {
    return {
      speedKmh: Math.round(this.speedKmh),
      rpm: Math.round(this.engineRPM),
      gear: this.currentGear,
      isAutomatic: this.isAutomatic,
      isEngineRunning: this.isEngineRunning,
      fuelLiters: Math.round(this.fuelLiters),
      maxFuelLiters: this.maxFuelLiters,
      airPressureBar: Math.round(this.airPressureBar * 10) / 10,
      truckHealth: Math.round(this.truckHealth),
      headlights: this.headlights,
      highBeams: this.highBeams,
      hazards: this.hazards,
      leftIndicator: this.leftIndicator,
      rightIndicator: this.rightIndicator,
      wipers: this.wipers,
      handbrake: false,
      hasTrailer: this.hasTrailer,
      trailerType: this.trailerType,
      cargoDamage: Math.round(this.cargoDamage)
    };
  }

  public getWheelRoll(): number {
    return this.wheelRollAngle;
  }
}
