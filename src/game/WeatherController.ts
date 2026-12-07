/**
 * Photorealistic Atmospheric Sky, Sun/Moon & Weather Controller
 * Uses Three.js physical Sky shader (Rayleigh + Mie scattering), drifting cloud layers,
 * night starfield, dynamic wet-asphalt reflection control, and single shadow-casting Sun/Moon.
 */

import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { WeatherType } from '../types/game';
import { getCloudTexture } from './ProceduralTextures';

export interface WeatherWorldHooks {
  onWetnessChange?: (wetness: number) => void; // 0 = dry, 1 = wet rain sheen
  onNightFactorChange?: (nightFactor: number) => void; // 0 = day, 1 = night
}

export class WeatherController {
  private scene: THREE.Scene;
  private renderer: THREE.WebGLRenderer | null = null;
  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private envScene: THREE.Scene | null = null;
  private envSky: Sky | null = null;

  private sky: Sky;
  private sunVec: THREE.Vector3 = new THREE.Vector3();
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  private cloudGroup: THREE.Group;
  private cloudMat: THREE.MeshBasicMaterial;
  private starPoints: THREE.Points | null = null;
  private starMat: THREE.PointsMaterial | null = null;

  private rainParticles: THREE.Points | null = null;
  private rainGeometry: THREE.BufferGeometry | null = null;
  private isRaining: boolean = false;
  private currentWeather: WeatherType = 'clear';

  private hooks: WeatherWorldHooks;

  // Day/Night cycle (0.25 = bright morning/midday, 0.48 = golden sunset, 0.75 = midnight)
  private timeOfDay: number = 0.22;
  private dayDurationSec: number = 480;
  private isCycleRunning: boolean = true;
  private envRefreshTimer: number = 0;

  constructor(scene: THREE.Scene, renderer?: THREE.WebGLRenderer, hooks: WeatherWorldHooks = {}) {
    this.scene = scene;
    this.renderer = renderer || null;
    this.hooks = hooks;

    // 1. Physical Atmospheric Sky Dome
    this.sky = new Sky();
    this.sky.scale.setScalar(12000);
    this.scene.add(this.sky);

    // 2. Warm Key Sun / Cool Moon Directional Light
    this.sunLight = new THREE.DirectionalLight(0xfff5e4, 2.2);
    this.sunLight.position.set(60, 85, 45);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 260;
    const d = 65;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // 3. Cool Sky / Earth Bounce Hemisphere Light
    this.hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x3f4a2e, 0.75);
    this.scene.add(this.hemiLight);

    // 4. Subtle Rim/Back Fill Light (enhances truck bevels & chrome edges without extra shadow cost)
    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
    this.rimLight.position.set(-50, 30, -60);
    this.scene.add(this.rimLight);

    // 5. Atmospheric Distance Fog
    this.scene.fog = new THREE.FogExp2(0xc7dff2, 0.0022);

    // 6. Procedural Drifting Cloud Layer
    this.cloudGroup = new THREE.Group();
    this.cloudMat = new THREE.MeshBasicMaterial({
      map: getCloudTexture(),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true
    });
    this.createCloudLayer();
    this.scene.add(this.cloudGroup);

    // 7. Starfield for Night Sky
    this.createStarfield();

    // 8. Rain Streaks System
    this.createRainSystem();

    // 9. Environment Reflection Probe Setup
    if (this.renderer) {
      this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
      this.pmremGenerator.compileEquirectangularShader();
      this.envScene = new THREE.Scene();
      this.envSky = new Sky();
      this.envSky.scale.setScalar(100);
      this.envScene.add(this.envSky);

      // Ground bounce disc inside envScene so bottom reflections on chrome look earthy, not black
      const groundBounce = new THREE.Mesh(
        new THREE.CircleGeometry(90, 24),
        new THREE.MeshBasicMaterial({ color: 0x3b4534, side: THREE.DoubleSide })
      );
      groundBounce.rotation.x = -Math.PI / 2;
      groundBounce.position.y = -2;
      this.envScene.add(groundBounce);
    }

    this.applyWeather('clear');
  }

  private createCloudLayer() {
    const cloudGeo = new THREE.PlaneGeometry(180, 90);
    cloudGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < 24; i++) {
      const cloud = new THREE.Mesh(cloudGeo, this.cloudMat);
      const angle = (i / 24) * Math.PI * 2 + Math.random() * 0.3;
      const dist = 120 + Math.random() * 380;
      cloud.position.set(
        Math.cos(angle) * dist,
        130 + Math.random() * 55,
        Math.sin(angle) * dist
      );
      cloud.rotation.y = Math.random() * Math.PI;
      const s = 0.8 + Math.random() * 1.4;
      cloud.scale.set(s, 1, s);
      this.cloudGroup.add(cloud);
    }
  }

  private createStarfield() {
    const count = 450;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.15 + Math.random() * 0.85); // Upper hemisphere only
      const r = 900;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xe2e8f0,
      size: 2.2,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      fog: false
    });
    this.starPoints = new THREE.Points(geo, this.starMat);
    this.scene.add(this.starPoints);
  }

  private createRainSystem() {
    const rainCount = 1600;
    const positions = new Float32Array(rainCount * 3);

    for (let i = 0; i < rainCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 85;
      positions[i * 3 + 1] = Math.random() * 38;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 85;
    }

    this.rainGeometry = new THREE.BufferGeometry();
    this.rainGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const rainMat = new THREE.PointsMaterial({
      color: 0xcbd5e1,
      size: 0.16,
      transparent: true,
      opacity: 0.55
    });

    this.rainParticles = new THREE.Points(this.rainGeometry, rainMat);
    this.rainParticles.visible = false;
    this.scene.add(this.rainParticles);
  }

  private refreshEnvironmentMap() {
    if (!this.pmremGenerator || !this.envScene || !this.envSky) return;
    const skyUniforms = this.sky.material.uniforms;
    const envUniforms = this.envSky.material.uniforms;
    envUniforms['turbidity'].value = skyUniforms['turbidity'].value;
    envUniforms['rayleigh'].value = skyUniforms['rayleigh'].value;
    envUniforms['mieCoefficient'].value = skyUniforms['mieCoefficient'].value;
    envUniforms['mieDirectionalG'].value = skyUniforms['mieDirectionalG'].value;
    envUniforms['sunPosition'].value.copy(this.sunVec);

    const oldEnv = this.scene.environment;
    this.scene.environment = this.pmremGenerator.fromScene(this.envScene, 0.04).texture;
    if (oldEnv) oldEnv.dispose();
  }

  public update(delta: number, cameraPos: THREE.Vector3) {
    if (this.isCycleRunning && this.currentWeather !== 'sunset' && this.currentWeather !== 'night') {
      this.timeOfDay = (this.timeOfDay + delta / this.dayDurationSec) % 1.0;
    }

    // Sun orbital elevation & azimuth
    const sunAngle = this.timeOfDay * Math.PI * 2 - Math.PI / 2;
    const sunHeight = Math.sin(sunAngle); // -1..1
    const sunCos = Math.cos(sunAngle);

    // Elevation for Sky shader (in degrees)
    const elevationDeg = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(sunHeight, -0.35, 0.98)));
    const phi = THREE.MathUtils.degToRad(90 - elevationDeg);
    const theta = THREE.MathUtils.degToRad(145);

    this.sunVec.setFromSphericalCoords(1, phi, theta);
    const skyUniforms = this.sky.material.uniforms;
    skyUniforms['sunPosition'].value.copy(this.sunVec);

    // Keep Sky & Clouds & Stars centered horizontally around camera
    this.sky.position.set(cameraPos.x, 0, cameraPos.z);
    this.cloudGroup.position.set(cameraPos.x, 0, cameraPos.z);
    if (this.starPoints) {
      this.starPoints.position.set(cameraPos.x, 0, cameraPos.z);
    }

    // Gentle cloud drift
    for (let i = 0; i < this.cloudGroup.children.length; i++) {
      const c = this.cloudGroup.children[i];
      c.position.x += delta * (1.2 + (i % 3) * 0.4);
      if (c.position.x > 520) c.position.x = -520;
    }

    // Position directional sun/moon light to follow player area for crisp shadow texels
    const lightDist = 90;
    const activeSunY = Math.max(14, Math.abs(sunHeight) * lightDist);
    this.sunLight.position.set(
      cameraPos.x + this.sunVec.x * lightDist,
      activeSunY,
      cameraPos.z + this.sunVec.z * lightDist
    );
    this.sunLight.target.position.set(cameraPos.x, 0, cameraPos.z);
    this.sunLight.target.updateMatrixWorld();

    this.rimLight.position.set(
      cameraPos.x - this.sunVec.x * 60,
      28,
      cameraPos.z - this.sunVec.z * 60
    );

    const nightFactor = THREE.MathUtils.clamp((-sunHeight + 0.05) / 0.25, 0, 1);
    this.hooks.onNightFactorChange?.(nightFactor);

    if (this.starMat) {
      this.starMat.opacity = nightFactor * 0.85;
    }

    // Adjust colors smoothly if dynamic cycle is active
    if (this.currentWeather === 'clear') {
      const isGolden = sunHeight > -0.05 && sunHeight < 0.25;
      if (sunHeight <= -0.05) {
        // Night
        this.sunLight.color.setHex(0x93c5fd);
        this.sunLight.intensity = 0.35;
        this.hemiLight.color.setHex(0x1e293b);
        this.hemiLight.groundColor.setHex(0x0f172a);
        this.hemiLight.intensity = 0.28;
        this.rimLight.intensity = 0.2;
        (this.scene.fog as THREE.FogExp2).color.setHex(0x0b1220);
        this.cloudMat.color.setHex(0x1e293b);
        this.cloudMat.opacity = 0.35;
      } else if (isGolden) {
        // Warm Golden Hour
        const t = THREE.MathUtils.clamp((0.25 - sunHeight) / 0.3, 0, 1);
        this.sunLight.color.setHex(0xfff5e4).lerp(new THREE.Color(0xff8c42), t);
        this.sunLight.intensity = THREE.MathUtils.lerp(2.3, 1.5, t);
        this.hemiLight.color.setHex(0xbae6fd).lerp(new THREE.Color(0xfdba74), t * 0.7);
        this.hemiLight.groundColor.setHex(0x3f4a2e);
        this.hemiLight.intensity = THREE.MathUtils.lerp(0.8, 0.55, t);
        (this.scene.fog as THREE.FogExp2).color.setHex(0xc7dff2).lerp(new THREE.Color(0xe69f6c), t * 0.75);
        this.cloudMat.color.setHex(0xffffff).lerp(new THREE.Color(0xfdba74), t);
        this.cloudMat.opacity = 0.75;
      } else {
        // Crisp Daylight
        this.sunLight.color.setHex(0xfff7ea);
        this.sunLight.intensity = 2.4;
        this.hemiLight.color.setHex(0xbde4ff);
        this.hemiLight.groundColor.setHex(0x475235);
        this.hemiLight.intensity = 0.85;
        this.rimLight.intensity = 0.45;
        (this.scene.fog as THREE.FogExp2).color.setHex(0xc4ddf0);
        this.cloudMat.color.setHex(0xffffff);
        this.cloudMat.opacity = 0.75;
      }
      void sunCos;
    }

    // Periodically refresh sky IBL probe cleanly every 6 seconds during dynamic time
    this.envRefreshTimer += delta;
    if (this.envRefreshTimer > 6.0) {
      this.envRefreshTimer = 0;
      this.refreshEnvironmentMap();
    }

    // Update Rain particles relative to camera
    if (this.isRaining && this.rainParticles && this.rainGeometry) {
      this.rainParticles.position.set(cameraPos.x, 0, cameraPos.z);
      const posAttr = this.rainGeometry.attributes.position as THREE.BufferAttribute;
      const array = posAttr.array as Float32Array;

      for (let i = 0; i < array.length; i += 3) {
        array[i + 1] -= 44 * delta;
        array[i] -= 2.5 * delta; // Slight wind slant
        if (array[i + 1] < 0) {
          array[i + 1] = 34 + Math.random() * 5;
          array[i] = (Math.random() - 0.5) * 85;
        }
      }
      posAttr.needsUpdate = true;
    }
  }

  public applyWeather(weather: WeatherType) {
    this.currentWeather = weather;
    const skyUniforms = this.sky.material.uniforms;
    const fog = this.scene.fog as THREE.FogExp2;

    if (weather === 'clear') {
      this.isRaining = false;
      this.timeOfDay = 0.22;
      if (this.rainParticles) this.rainParticles.visible = false;
      skyUniforms['turbidity'].value = 4.2;
      skyUniforms['rayleigh'].value = 1.65;
      skyUniforms['mieCoefficient'].value = 0.004;
      skyUniforms['mieDirectionalG'].value = 0.82;
      fog.density = 0.0019;
      fog.color.setHex(0xc4ddf0);
      this.cloudMat.opacity = 0.72;
      this.hooks.onWetnessChange?.(0);
      this.hooks.onNightFactorChange?.(0);
    } else if (weather === 'rain') {
      this.isRaining = true;
      this.timeOfDay = 0.25;
      if (this.rainParticles) this.rainParticles.visible = true;
      skyUniforms['turbidity'].value = 12.0;
      skyUniforms['rayleigh'].value = 0.55;
      skyUniforms['mieCoefficient'].value = 0.015;
      skyUniforms['mieDirectionalG'].value = 0.6;
      fog.density = 0.0075;
      fog.color.setHex(0x64748b);
      this.sunLight.color.setHex(0xcbd5e1);
      this.sunLight.intensity = 0.85;
      this.hemiLight.color.setHex(0x94a3b8);
      this.hemiLight.groundColor.setHex(0x27302a);
      this.hemiLight.intensity = 0.65;
      this.cloudMat.color.setHex(0x64748b);
      this.cloudMat.opacity = 0.92;
      this.hooks.onWetnessChange?.(1);
      this.hooks.onNightFactorChange?.(0.35);
    } else if (weather === 'fog') {
      this.isRaining = false;
      this.timeOfDay = 0.2;
      if (this.rainParticles) this.rainParticles.visible = false;
      skyUniforms['turbidity'].value = 10.0;
      skyUniforms['rayleigh'].value = 0.8;
      skyUniforms['mieCoefficient'].value = 0.025;
      fog.density = 0.016;
      fog.color.setHex(0xaab7c4);
      this.sunLight.color.setHex(0xe2e8f0);
      this.sunLight.intensity = 1.0;
      this.hemiLight.color.setHex(0xcbd5e1);
      this.hemiLight.intensity = 0.7;
      this.cloudMat.color.setHex(0xcbd5e1);
      this.cloudMat.opacity = 0.85;
      this.hooks.onWetnessChange?.(0.2);
      this.hooks.onNightFactorChange?.(0.15);
    } else if (weather === 'sunset') {
      this.isRaining = false;
      this.timeOfDay = 0.48; // Low golden sun on horizon
      if (this.rainParticles) this.rainParticles.visible = false;
      skyUniforms['turbidity'].value = 8.5;
      skyUniforms['rayleigh'].value = 3.2;
      skyUniforms['mieCoefficient'].value = 0.008;
      skyUniforms['mieDirectionalG'].value = 0.88;
      fog.density = 0.0026;
      fog.color.setHex(0xd98a54);
      this.sunLight.color.setHex(0xff8e42);
      this.sunLight.intensity = 1.85;
      this.hemiLight.color.setHex(0xfdba74);
      this.hemiLight.groundColor.setHex(0x2d2420);
      this.hemiLight.intensity = 0.62;
      this.cloudMat.color.setHex(0xfdba74);
      this.cloudMat.opacity = 0.78;
      this.hooks.onWetnessChange?.(0);
      this.hooks.onNightFactorChange?.(0.25);
    } else if (weather === 'night') {
      this.isRaining = false;
      this.timeOfDay = 0.75;
      if (this.rainParticles) this.rainParticles.visible = false;
      skyUniforms['turbidity'].value = 2.0;
      skyUniforms['rayleigh'].value = 0.3;
      fog.density = 0.004;
      fog.color.setHex(0x070c17);
      this.sunLight.color.setHex(0x7aa8e8);
      this.sunLight.intensity = 0.38;
      this.hemiLight.color.setHex(0x1e293b);
      this.hemiLight.groundColor.setHex(0x090d14);
      this.hemiLight.intensity = 0.28;
      this.cloudMat.color.setHex(0x1e293b);
      this.cloudMat.opacity = 0.35;
      this.hooks.onWetnessChange?.(0);
      this.hooks.onNightFactorChange?.(1.0);
    }

    // Recompute sun position & IBL immediately
    const sunAngle = this.timeOfDay * Math.PI * 2 - Math.PI / 2;
    const sunHeight = Math.sin(sunAngle);
    const elevationDeg = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(sunHeight, -0.35, 0.98)));
    const phi = THREE.MathUtils.degToRad(90 - elevationDeg);
    const theta = THREE.MathUtils.degToRad(145);
    this.sunVec.setFromSphericalCoords(1, phi, theta);
    skyUniforms['sunPosition'].value.copy(this.sunVec);

    this.refreshEnvironmentMap();
  }

  public setShadowsEnabled(enabled: boolean) {
    this.sunLight.castShadow = enabled;
  }

  public getWeather(): WeatherType {
    return this.currentWeather;
  }
}
