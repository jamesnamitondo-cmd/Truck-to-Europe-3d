/**
 * Core Three.js Game Engine for Realistic Truck Simulator Mobile
 * - Software-WebGL guard & frame pacing
 * - Sky-matched PMREM reflections + EffectComposer (UnrealBloomPass + OutputPass)
 * - Diesel exhaust smoke particles, headlight beam cones, & dynamic camera FOV
 * - Zero-allocation per-frame math helpers
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  CameraView,
  GraphicsPreset,
  TruckType,
  TrailerType,
  TruckTelemetry,
  WeatherType
} from '../types/game';
import {
  buildEuroCaboverTruck,
  buildAmericanConventionalTruck,
  buildTrailer,
  TruckMeshComponents,
  TrailerMeshComponents
} from './TruckModelGenerator';
import { buildRealisticWorld, WorldData } from './WorldBuilder';
import { TrafficManager } from './TrafficManager';
import { WeatherController } from './WeatherController';
import { TruckPhysics, TruckPhysicsInputs } from './TruckPhysics';
import { setMaxTextureAnisotropy } from './ProceduralTextures';

export interface GameEngineCallbacks {
  onTelemetryUpdate: (telemetry: TruckTelemetry) => void;
  onEnterGasStation: () => void;
  onExitGasStation: () => void;
  onInLoadingBay: (bayId: string) => void;
  onFpsUpdate: (fps: number) => void;
}

// Reusable math scratch objects (Zero GC in render loop)
const _tmpVec = new THREE.Vector3();
const _tmpLook = new THREE.Vector3();
const _tmpAxis = new THREE.Vector3(0, 1, 0);

interface ExhaustParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private usePostProcessing: boolean = false;

  public physics: TruckPhysics;
  private worldData: WorldData;
  private trafficManager: TrafficManager;
  private weatherController: WeatherController;

  // Active meshes
  private truckComponents: TruckMeshComponents | null = null;
  private trailerComponents: TrailerMeshComponents | null = null;
  private truckType: TruckType = 'euro_cabover';
  private truckColor: string = '#2563eb';
  private rimColor: string = '#e5e7eb';

  // Headlight real-time spotlights
  private leftSpotlight: THREE.SpotLight | null = null;
  private rightSpotlight: THREE.SpotLight | null = null;

  // Pooled Diesel Exhaust Smoke Particles
  private exhaustParticles: ExhaustParticle[] = [];
  private exhaustGeo: THREE.BufferGeometry | null = null;
  private exhaustPoints: THREE.Points | null = null;
  private exhaustPositions: Float32Array;
  private exhaustSpawnTimer: number = 0;

  // Camera settings
  private cameraView: CameraView = 'chase';
  private orbitAngle: number = 0;
  private targetFov: number = 58;

  // Runtime loop state
  private isRunning: boolean = false;
  private isPaused: boolean = false;
  private isContextLost: boolean = false;
  private frameId: number = 0;
  private clock: THREE.Clock;
  private isSoftwareGl: boolean = false;
  private callbacks: GameEngineCallbacks;

  // FPS calculation
  private frameCount: number = 0;
  private fpsTimer: number = 0;

  // Input states
  public currentInputs: TruckPhysicsInputs = {
    steer: 0,
    throttle: 0,
    brake: 0,
    handbrake: false
  };

  private inGasStationLast: boolean = false;
  private wiperAngle: number = 0;
  private blinkTimer: number = 0;

  constructor(container: HTMLElement, callbacks: GameEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.clock = new THREE.Clock();
    this.exhaustPositions = new Float32Array(60 * 3);

    // 1. Detect Software WebGL (SwiftShader / llvmpipe)
    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    // 2. Initialize WebGLRenderer with ACESFilmic HDR pipeline
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance'
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(this.renderer.domElement);

    setMaxTextureAnisotropy(this.renderer);

    // 3. Scene & Camera
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, container.clientWidth / container.clientHeight, 0.2, 1600);

    // 4. Build World & Subsystems
    this.physics = new TruckPhysics();
    this.worldData = buildRealisticWorld();
    this.scene.add(this.worldData.sceneGroup);

    this.trafficManager = new TrafficManager(this.scene, 8);
    this.weatherController = new WeatherController(this.scene, this.renderer, {
      onWetnessChange: (w) => this.worldData.setRoadWetness(w),
      onNightFactorChange: (nf) => this.worldData.setNightIllumination(nf)
    });

    // 5. Post-Processing Pipeline (Subtle Optical Bloom + OutputPass on Hardware GPUs)
    if (!this.isSoftwareGl) {
      this.setupPostProcessing(container.clientWidth, container.clientHeight);
    }

    // 6. Build Initial Player Truck & Exhaust
    this.spawnTruck('euro_cabover', '#2563eb', '#e5e7eb');
    this.setupHeadlightSpotlights();
    this.setupExhaustSystem();

    // 7. Pre-compile shaders on hardware GPUs
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 8. Window resize observer & WebGL context recovery (critical for 3GB RAM Android WebView)
    window.addEventListener('resize', this.onWindowResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);

    // 9. Start Game Loop
    this.startLoop();
  }

  private setupPostProcessing(width: number, height: number) {
    this.composer = new EffectComposer(this.renderer);
    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    // High threshold so only real bright glints, headlights, and sun reflections bloom gently
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.floor(width / 2), Math.floor(height / 2)),
      0.26,
      0.35,
      0.92
    );
    this.composer.addPass(this.bloomPass);

    const outputPass = new OutputPass();
    this.composer.addPass(outputPass);
    this.usePostProcessing = true;
  }

  private setupExhaustSystem() {
    const count = 60;
    for (let i = 0; i < count; i++) {
      this.exhaustParticles.push({
        pos: new THREE.Vector3(0, -50, 0),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1
      });
      this.exhaustPositions[i * 3 + 1] = -50;
    }

    this.exhaustGeo = new THREE.BufferGeometry();
    this.exhaustGeo.setAttribute('position', new THREE.BufferAttribute(this.exhaustPositions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0x64748b,
      size: 0.55,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    });
    this.exhaustPoints = new THREE.Points(this.exhaustGeo, mat);
    this.exhaustPoints.frustumCulled = false;
    this.scene.add(this.exhaustPoints);
  }

  public spawnTruck(type: TruckType, color: string, rimColor: string) {
    if (this.truckComponents) {
      this.scene.remove(this.truckComponents.root);
    }
    this.truckType = type;
    this.truckColor = color;
    this.rimColor = rimColor;

    if (type === 'euro_cabover') {
      this.truckComponents = buildEuroCaboverTruck(color, rimColor);
    } else {
      this.truckComponents = buildAmericanConventionalTruck(color, rimColor);
    }

    this.scene.add(this.truckComponents.root);
  }

  public setTrailer(type: TrailerType | null) {
    if (this.trailerComponents) {
      this.scene.remove(this.trailerComponents.root);
      this.trailerComponents = null;
    }

    if (type) {
      this.trailerComponents = buildTrailer(type, this.rimColor);
      this.scene.add(this.trailerComponents.root);
      this.physics.attachTrailer(type);
    } else {
      this.physics.detachTrailer();
    }
  }

  private setupHeadlightSpotlights() {
    this.leftSpotlight = new THREE.SpotLight(0xfff7e0, 0, 65, Math.PI / 5.5, 0.5, 1.1);
    this.leftSpotlight.castShadow = false;
    this.scene.add(this.leftSpotlight);
    this.scene.add(this.leftSpotlight.target);

    this.rightSpotlight = new THREE.SpotLight(0xfff7e0, 0, 65, Math.PI / 5.5, 0.5, 1.1);
    this.rightSpotlight.castShadow = false;
    this.scene.add(this.rightSpotlight);
    this.scene.add(this.rightSpotlight.target);
  }

  private onWindowResize = () => {
    if (!this.container || !this.renderer) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.floor(width / 2), Math.floor(height / 2));
    }
  };

  public setCameraView(view: CameraView) {
    this.cameraView = view;
  }

  public cycleCameraView() {
    const views: CameraView[] = ['chase', 'cabin', 'bumper', 'trailer_reverse'];
    const nextIdx = (views.indexOf(this.cameraView) + 1) % views.length;
    this.setCameraView(views[nextIdx]);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.isContextLost = true;
    this.setPaused(true);
  };

  private onContextRestored = () => {
    this.isContextLost = false;
    this.setPaused(false);
  };

  public setPaused(paused: boolean) {
    if (this.isPaused === paused) return;
    this.isPaused = paused;
    if (paused) {
      if (this.frameId) {
        cancelAnimationFrame(this.frameId);
        clearTimeout(this.frameId);
        this.frameId = 0;
      }
      this.clock.stop();
    } else if (this.isRunning && !this.isContextLost) {
      this.clock.start();
      this.scheduleNextTick();
    }
  }

  public trimMemory() {
    this.renderer.renderLists.dispose();
  }

  public setGraphicsPreset(preset: GraphicsPreset) {
    if (preset === 'low') {
      // 3GB RAM Android WebView budget: 0.85x resolution scale cuts fragment fill ~28% while keeping DOM HUD sharp
      this.renderer.setPixelRatio(0.85);
      this.renderer.shadowMap.enabled = false;
      this.renderer.toneMappingExposure = 1.08;
      this.weatherController.setShadowsEnabled(false);
      this.usePostProcessing = false;
    } else if (preset === 'medium') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      this.renderer.toneMappingExposure = 1.05;
      this.weatherController.setShadowsEnabled(!this.isSoftwareGl);
      this.usePostProcessing = false;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2.0));
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      this.renderer.toneMappingExposure = 1.05;
      this.weatherController.setShadowsEnabled(!this.isSoftwareGl);
      this.usePostProcessing = !this.isSoftwareGl && this.composer !== null;
    }
  }

  public setWeather(weather: WeatherType) {
    this.weatherController.applyWeather(weather);
  }

  private tickFn: (() => void) | null = null;

  private scheduleNextTick() {
    if (!this.tickFn || !this.isRunning || this.isPaused || this.isContextLost) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tickFn);
    } else {
      this.frameId = requestAnimationFrame(this.tickFn);
    }
  }

  private startLoop() {
    this.isRunning = true;
    this.clock.start();

    const tick = () => {
      if (!this.isRunning || this.isPaused || this.isContextLost) return;

      const delta = Math.min(this.clock.getDelta(), 0.05);

      this.frameCount++;
      this.fpsTimer += delta;
      if (this.fpsTimer >= 1.0) {
        this.callbacks.onFpsUpdate(Math.round(this.frameCount / this.fpsTimer));
        this.frameCount = 0;
        this.fpsTimer = 0;
      }

      this.physics.update(delta, this.currentInputs);
      this.syncTruckTransforms(delta);
      this.updateExhaust(delta);

      this.trafficManager.update(delta, this.physics.position, this.physics.speedKmh / 3.6);
      this.checkTrafficCollisions();

      this.worldData.updateAnimatedWorld(delta);
      this.weatherController.update(delta, this.camera.position);

      this.checkTriggers();
      this.updateCamera(delta);

      this.callbacks.onTelemetryUpdate(this.physics.getTelemetry());

      if (this.usePostProcessing && this.composer && !this.isSoftwareGl) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }

      this.scheduleNextTick();
    };

    this.tickFn = tick;
    this.scheduleNextTick();
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 60);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateExhaust(delta: number) {
    if (!this.exhaustGeo || !this.truckComponents) return;

    this.exhaustSpawnTimer += delta;
    const spawnInterval = this.currentInputs.throttle > 0.2 ? 0.045 : 0.14;

    if (this.physics.isEngineRunning && this.exhaustSpawnTimer >= spawnInterval) {
      this.exhaustSpawnTimer = 0;
      const offsets = this.truckComponents.exhaustOffsets;
      offsets.forEach((offset) => {
        const slot = this.exhaustParticles.find((p) => p.life <= 0);
        if (slot) {
          _tmpVec.copy(offset).applyAxisAngle(_tmpAxis, this.physics.rotationY);
          slot.pos.set(
            this.physics.position.x + _tmpVec.x,
            this.physics.position.y + _tmpVec.y,
            this.physics.position.z + _tmpVec.z
          );
          slot.vel.set(
            (Math.random() - 0.5) * 0.6,
            1.6 + this.currentInputs.throttle * 2.2,
            (Math.random() - 0.5) * 0.6
          );
          slot.maxLife = 0.75 + Math.random() * 0.35;
          slot.life = slot.maxLife;
        }
      });
    }

    for (let i = 0; i < this.exhaustParticles.length; i++) {
      const p = this.exhaustParticles[i];
      if (p.life > 0) {
        p.life -= delta;
        p.pos.addScaledVector(p.vel, delta);
        this.exhaustPositions[i * 3] = p.pos.x;
        this.exhaustPositions[i * 3 + 1] = p.pos.y;
        this.exhaustPositions[i * 3 + 2] = p.pos.z;
      } else {
        this.exhaustPositions[i * 3 + 1] = -50;
      }
    }

    (this.exhaustGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private syncTruckTransforms(delta: number) {
    if (!this.truckComponents) return;

    // Subtle diesel engine idle vibration on cab
    const cabVib = this.physics.isEngineRunning
      ? Math.sin(performance.now() * 0.045) * (0.004 + this.currentInputs.throttle * 0.004)
      : 0;

    this.truckComponents.root.position.copy(this.physics.position);
    this.truckComponents.root.rotation.y = this.physics.rotationY;
    this.truckComponents.cabin.position.y = 0.9 + cabVib;

    const frontSteer = this.physics.steerAngle;
    this.truckComponents.wheels.frontLeft.rotation.y = frontSteer;
    this.truckComponents.wheels.frontRight.rotation.y = frontSteer;

    const roll = this.physics.getWheelRoll();
    this.truckComponents.wheels.frontLeft.rotation.x = roll;
    this.truckComponents.wheels.frontRight.rotation.x = roll;
    this.truckComponents.wheels.rearLeft1.rotation.x = roll;
    this.truckComponents.wheels.rearRight1.rotation.x = roll;
    this.truckComponents.wheels.rearLeft2.rotation.x = roll;
    this.truckComponents.wheels.rearRight2.rotation.x = roll;

    if (this.truckComponents.interiorSteeringWheel) {
      this.truckComponents.interiorSteeringWheel.rotation.z = -this.physics.steerAngle * 4.0;
    }

    if (this.trailerComponents && this.physics.hasTrailer) {
      this.trailerComponents.root.position.copy(this.physics.trailerPosition);
      this.trailerComponents.root.rotation.y = this.physics.trailerRotationY;
      this.trailerComponents.wheels.forEach((w) => {
        w.rotation.x = roll;
      });
    }

    // Headlights, Emissive Lenses & Beam Cones
    const headlightsOn = this.physics.headlights;
    const isHigh = this.physics.highBeams;
    const intensity = headlightsOn ? (isHigh ? 5.5 : 3.2) : 0;
    const lensEmissive = headlightsOn ? (isHigh ? 2.4 : 1.6) : 0.25;

    this.truckComponents.headlights.forEach((hl) => {
      (hl.material as THREE.MeshStandardMaterial).emissiveIntensity = lensEmissive;
    });

    this.truckComponents.headlightBeams.forEach((beam) => {
      (beam.material as THREE.MeshBasicMaterial).opacity = headlightsOn
        ? (isHigh ? 0.14 : 0.08)
        : 0;
    });

    if (this.leftSpotlight && this.rightSpotlight) {
      this.leftSpotlight.intensity = intensity;
      this.rightSpotlight.intensity = intensity;

      const fwdX = Math.sin(this.physics.rotationY);
      const fwdZ = Math.cos(this.physics.rotationY);
      const cosY = Math.cos(this.physics.rotationY);
      const sinY = Math.sin(this.physics.rotationY);

      this.leftSpotlight.position.set(
        this.physics.position.x - 0.9 * cosY + fwdX * 2.9,
        1.15,
        this.physics.position.z + 0.9 * sinY + fwdZ * 2.9
      );
      this.leftSpotlight.target.position.set(
        this.leftSpotlight.position.x + fwdX * 32,
        0.1,
        this.leftSpotlight.position.z + fwdZ * 32
      );
      this.leftSpotlight.target.updateMatrixWorld();

      this.rightSpotlight.position.set(
        this.physics.position.x + 0.9 * cosY + fwdX * 2.9,
        1.15,
        this.physics.position.z - 0.9 * sinY + fwdZ * 2.9
      );
      this.rightSpotlight.target.position.set(
        this.rightSpotlight.position.x + fwdX * 32,
        0.1,
        this.rightSpotlight.position.z + fwdZ * 32
      );
      this.rightSpotlight.target.updateMatrixWorld();
    }

    // Turn Indicators & Hazard Blinking
    this.blinkTimer += delta;
    const blinkOn = Math.floor(this.blinkTimer * 2.2) % 2 === 0;
    const leftOn = (this.physics.leftIndicator || this.physics.hazards) && blinkOn;
    const rightOn = (this.physics.rightIndicator || this.physics.hazards) && blinkOn;

    this.truckComponents.turnIndicators.left.forEach((m) => {
      (m.material as THREE.MeshStandardMaterial).emissiveIntensity = leftOn ? 2.2 : 0.15;
    });
    this.truckComponents.turnIndicators.right.forEach((m) => {
      (m.material as THREE.MeshStandardMaterial).emissiveIntensity = rightOn ? 2.2 : 0.15;
    });

    // Wipers
    if (this.physics.wipers) {
      this.wiperAngle += delta * 7.2;
      const sweep = Math.sin(this.wiperAngle) * 0.85;
      this.truckComponents.wipers.forEach((w) => {
        w.rotation.z = sweep;
      });
    }

    // Brake Lights
    const isBraking = this.currentInputs.brake > 0.05 || this.currentInputs.handbrake;
    this.truckComponents.brakeLights.forEach((bl) => {
      const m = bl.material as THREE.MeshStandardMaterial;
      m.emissive.setHex(isBraking ? 0xff1e1e : 0x450505);
      m.emissiveIntensity = isBraking ? 2.2 : 0.35;
    });

    if (this.trailerComponents) {
      this.trailerComponents.brakeLights.forEach((bl) => {
        const m = bl.material as THREE.MeshStandardMaterial;
        m.emissive.setHex(isBraking ? 0xff1e1e : 0x450505);
        m.emissiveIntensity = isBraking ? 2.2 : 0.35;
      });
    }
  }

  private updateCamera(delta: number) {
    const truckPos = this.physics.position;
    const truckYaw = this.physics.rotationY;

    // Speed-sensitive dynamic FOV for realistic highway momentum
    const speedRatio = THREE.MathUtils.clamp(Math.abs(this.physics.speedKmh) / 100, 0, 1);
    this.targetFov = this.cameraView === 'cabin' ? 62 : 57 + speedRatio * 8;
    if (Math.abs(this.camera.fov - this.targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.targetFov, 5, delta);
      this.camera.updateProjectionMatrix();
    }

    if (this.cameraView === 'chase') {
      const followDist = this.physics.hasTrailer ? 14.5 : 10.2;
      const followHeight = this.physics.hasTrailer ? 4.8 : 3.9;

      const targetCamX = truckPos.x - Math.sin(truckYaw) * followDist;
      const targetCamZ = truckPos.z - Math.cos(truckYaw) * followDist;
      const targetCamY = truckPos.y + followHeight;

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetCamX, 6.5, delta);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetCamY, 6.5, delta);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetCamZ, 6.5, delta);

      _tmpLook.set(
        truckPos.x + Math.sin(truckYaw) * 4.5,
        truckPos.y + 1.85,
        truckPos.z + Math.cos(truckYaw) * 4.5
      );
      this.camera.lookAt(_tmpLook);
    } else if (this.cameraView === 'cabin') {
      const isEuro = this.truckType === 'euro_cabover';
      _tmpVec.set(isEuro ? -0.55 : -0.5, isEuro ? 2.32 : 2.26, isEuro ? 1.75 : 0.42);
      _tmpVec.applyAxisAngle(_tmpAxis, truckYaw);

      this.camera.position.set(
        truckPos.x + _tmpVec.x,
        truckPos.y + _tmpVec.y,
        truckPos.z + _tmpVec.z
      );

      _tmpLook.set(
        this.camera.position.x + Math.sin(truckYaw) * 18,
        this.camera.position.y - 0.1,
        this.camera.position.z + Math.cos(truckYaw) * 18
      );
      this.camera.lookAt(_tmpLook);
    } else if (this.cameraView === 'bumper') {
      _tmpVec.set(0, 0.72, 3.3).applyAxisAngle(_tmpAxis, truckYaw);
      this.camera.position.set(
        truckPos.x + _tmpVec.x,
        truckPos.y + _tmpVec.y,
        truckPos.z + _tmpVec.z
      );
      _tmpLook.set(
        this.camera.position.x + Math.sin(truckYaw) * 20,
        this.camera.position.y,
        this.camera.position.z + Math.cos(truckYaw) * 20
      );
      this.camera.lookAt(_tmpLook);
    } else if (this.cameraView === 'trailer_reverse') {
      const anchorPos = this.physics.hasTrailer ? this.physics.trailerPosition : truckPos;
      const anchorYaw = this.physics.hasTrailer ? this.physics.trailerRotationY : truckYaw;

      _tmpVec.set(0, 4.5, 7.0).applyAxisAngle(_tmpAxis, anchorYaw);
      this.camera.position.set(anchorPos.x + _tmpVec.x, anchorPos.y + _tmpVec.y, anchorPos.z + _tmpVec.z);

      _tmpLook.set(
        anchorPos.x - Math.sin(anchorYaw) * 6,
        anchorPos.y + 1.0,
        anchorPos.z - Math.cos(anchorYaw) * 6
      );
      this.camera.lookAt(_tmpLook);
    } else if (this.cameraView === 'orbit') {
      this.orbitAngle += delta * 0.4;
      const radius = 11.5;
      this.camera.position.set(
        truckPos.x + Math.cos(this.orbitAngle) * radius,
        truckPos.y + 3.4,
        truckPos.z + Math.sin(this.orbitAngle) * radius
      );
      this.camera.lookAt(truckPos.x, truckPos.y + 1.5, truckPos.z);
    }
  }

  private checkTrafficCollisions() {
    const playerPos = this.physics.position;
    const vehicles = this.trafficManager.getVehicles();

    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      const dist = playerPos.distanceTo(v.group.position);
      if (dist < 4.2) {
        const relSpeed = Math.abs(this.physics.speedKmh - v.speed * 3.6);
        if (relSpeed > 5) {
          this.physics.registerCollision(Math.min(1.0, relSpeed / 50));
        }
      }
    }
  }

  private checkTriggers() {
    const truckPos = this.physics.position;

    let insideGas = false;
    for (const station of this.worldData.gasStations) {
      if (truckPos.distanceTo(station.position) < station.radius) {
        insideGas = true;
        break;
      }
    }

    if (insideGas && !this.inGasStationLast) {
      this.inGasStationLast = true;
      this.callbacks.onEnterGasStation();
    } else if (!insideGas && this.inGasStationLast) {
      this.inGasStationLast = false;
      this.callbacks.onExitGasStation();
    }

    const checkPos = this.physics.hasTrailer ? this.physics.trailerPosition : truckPos;
    for (const bay of this.worldData.loadingBays) {
      const dx = Math.abs(checkPos.x - bay.position.x);
      const dz = Math.abs(checkPos.z - bay.position.z);
      if (dx < bay.size.x * 0.7 && dz < bay.size.y * 0.7) {
        this.callbacks.onInLoadingBay(bay.id);
        break;
      }
    }
  }

  public dispose() {
    this.isRunning = false;
    if (this.frameId) {
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
    }
    window.removeEventListener('resize', this.onWindowResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
