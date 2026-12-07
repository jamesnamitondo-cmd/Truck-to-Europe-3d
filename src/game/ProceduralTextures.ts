/**
 * Procedural PBR Texture & Normal-Map Synthesizer
 * Generates zero-404 high-detail CanvasTextures (Albedo sRGB, Tangent NormalMap, RoughnessMap)
 * with anisotropic filtering and memory-safe caching.
 */

import * as THREE from 'three';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
}

const textureCache = new Map<string, THREE.CanvasTexture>();
const pbrSetCache = new Map<string, PBRTextureSet>();

let maxAnisotropy = 4;

export function setMaxTextureAnisotropy(renderer: THREE.WebGLRenderer) {
  maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Deterministic 2D hash for crisp procedural noise without external images
 */
function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Converts a grayscale height canvas into a Tangent-Space RGB Normal Map using Sobel operator
 */
function createNormalMapFromHeight(
  heightCanvas: HTMLCanvasElement,
  strength: number = 2.0,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = w;
  normalCanvas.height = h;
  const nCtx = normalCanvas.getContext('2d')!;
  const dst = nCtx.createImageData(w, h);
  const out = dst.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * w + x) * 4;
      out[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }

  nCtx.putImageData(dst, 0, 0);
  return configureTexture(normalCanvas, false, repeatX, repeatY);
}

/**
 * Photorealistic Asphalt Road PBR Set (Aggregate, Tire Wear Tracks, Markings, Normal & Roughness)
 */
export function getAsphaltRoadPBR(repeatX = 1, repeatY = 40): PBRTextureSet {
  const key = `asphalt_${repeatX}_${repeatY}`;
  if (pbrSetCache.has(key)) return pbrSetCache.get(key)!;

  const size = 512;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const height = document.createElement('canvas');
  height.width = size;
  height.height = size;
  const hCtx = height.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rCtx = rough.getContext('2d')!;

  // Base dark weathered asphalt
  aCtx.fillStyle = '#25282c';
  aCtx.fillRect(0, 0, size, size);

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#d4d4d4'; // Roughness ~0.83
  rCtx.fillRect(0, 0, size, size);

  // Subtle darker tire-wear tracks in both lanes
  const laneCenters = [size * 0.27, size * 0.73];
  laneCenters.forEach((cx) => {
    [-34, 34].forEach((offset) => {
      const grad = aCtx.createLinearGradient(cx + offset - 24, 0, cx + offset + 24, 0);
      grad.addColorStop(0, 'rgba(12, 14, 16, 0)');
      grad.addColorStop(0.5, 'rgba(12, 14, 16, 0.28)');
      grad.addColorStop(1, 'rgba(12, 14, 16, 0)');
      aCtx.fillStyle = grad;
      aCtx.fillRect(cx + offset - 24, 0, 48, size);

      // Polished lower roughness inside tire tracks
      const rGrad = rCtx.createLinearGradient(cx + offset - 22, 0, cx + offset + 22, 0);
      rGrad.addColorStop(0, 'rgba(145, 145, 145, 0)');
      rGrad.addColorStop(0.5, 'rgba(145, 145, 145, 0.55)');
      rGrad.addColorStop(1, 'rgba(145, 145, 145, 0)');
      rCtx.fillStyle = rGrad;
      rCtx.fillRect(cx + offset - 22, 0, 44, size);
    });
  });

  // Fine mineral aggregate stone grit
  for (let i = 0; i < 6500; i++) {
    const x = Math.floor(hash2(i, 1.3) * size);
    const y = Math.floor(hash2(i, 7.9) * size);
    const v = Math.floor(30 + hash2(i, 3.1) * 34);
    const sz = hash2(i, 5.7) > 0.85 ? 2 : 1;
    aCtx.fillStyle = `rgb(${v}, ${v + 1}, ${v + 3})`;
    aCtx.fillRect(x, y, sz, sz);

    const hv = Math.floor(90 + hash2(i, 2.7) * 90);
    hCtx.fillStyle = `rgb(${hv}, ${hv}, ${hv})`;
    hCtx.fillRect(x, y, sz, sz);
  }

  // Subtle sealed tar crack lines
  aCtx.strokeStyle = 'rgba(14, 15, 18, 0.65)';
  aCtx.lineWidth = 2;
  aCtx.beginPath();
  aCtx.moveTo(95, 0);
  aCtx.bezierCurveTo(105, 140, 88, 320, 95, 512);
  aCtx.stroke();

  // Crisp shoulder lines (reflective yellow-amber)
  aCtx.fillStyle = '#eab308';
  aCtx.fillRect(14, 0, 10, size);
  aCtx.fillRect(size - 24, 0, 10, size);

  // Dashed center highway line with subtle wear
  aCtx.fillStyle = '#f1f5f9';
  for (let y = 24; y < size; y += 128) {
    aCtx.fillRect(size / 2 - 5, y, 10, 68);
    // Paint sits slightly proud on roughness & height
    hCtx.fillStyle = '#a0a0a0';
    hCtx.fillRect(size / 2 - 5, y, 10, 68);
    rCtx.fillStyle = '#999999';
    rCtx.fillRect(size / 2 - 5, y, 10, 68);
  }

  const set: PBRTextureSet = {
    map: configureTexture(albedo, true, repeatX, repeatY),
    normalMap: createNormalMapFromHeight(height, 1.8, repeatX, repeatY),
    roughnessMap: configureTexture(rough, false, repeatX, repeatY)
  };
  pbrSetCache.set(key, set);
  return set;
}

/**
 * Natural Terrain Grass/Soil PBR Texture Set
 */
export function getTerrainPBR(repeat = 48): PBRTextureSet {
  const key = `terrain_${repeat}`;
  if (pbrSetCache.has(key)) return pbrSetCache.get(key)!;

  const size = 256;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const height = document.createElement('canvas');
  height.width = size;
  height.height = size;
  const hCtx = height.getContext('2d')!;

  aCtx.fillStyle = '#4a6130';
  aCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4500; i++) {
    const x = Math.floor(hash2(i, 11.1) * size);
    const y = Math.floor(hash2(i, 23.7) * size);
    const r = Math.floor(55 + hash2(i, 3.3) * 42);
    const g = Math.floor(78 + hash2(i, 4.9) * 46);
    const b = Math.floor(34 + hash2(i, 8.2) * 28);
    aCtx.fillStyle = `rgb(${r},${g},${b})`;
    aCtx.fillRect(x, y, 3, 3);

    const hv = Math.floor(80 + hash2(i, 9.4) * 110);
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.fillRect(x, y, 2, 2);
  }

  const set: PBRTextureSet = {
    map: configureTexture(albedo, true, repeat, repeat),
    normalMap: createNormalMapFromHeight(height, 1.4, repeat, repeat)
  };
  pbrSetCache.set(key, set);
  return set;
}

/**
 * Heavy-Duty Truck Tire Tread PBR Set
 */
export function getTireTreadPBR(): PBRTextureSet {
  const key = 'tire_tread';
  if (pbrSetCache.has(key)) return pbrSetCache.get(key)!;

  const size = 256;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const height = document.createElement('canvas');
  height.width = size;
  height.height = size;
  const hCtx = height.getContext('2d')!;

  aCtx.fillStyle = '#1b1d20';
  aCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#d0d0d0';
  hCtx.fillRect(0, 0, size, size);

  // Longitudinal circumferential rain grooves + aggressive shoulder lugs
  const grooveXs = [56, 108, 148, 200];
  grooveXs.forEach((gx) => {
    aCtx.fillStyle = '#0d0e10';
    aCtx.fillRect(gx, 0, 10, size);
    hCtx.fillStyle = '#303030';
    hCtx.fillRect(gx, 0, 10, size);
  });

  for (let y = 0; y < size; y += 24) {
    aCtx.fillStyle = '#0f1012';
    aCtx.fillRect(0, y, 52, 8);
    aCtx.fillRect(204, y + 12, 52, 8);
    aCtx.fillRect(68, y + 6, 38, 6);
    aCtx.fillRect(150, y + 18, 38, 6);

    hCtx.fillStyle = '#353535';
    hCtx.fillRect(0, y, 52, 8);
    hCtx.fillRect(204, y + 12, 52, 8);
    hCtx.fillRect(68, y + 6, 38, 6);
    hCtx.fillRect(150, y + 18, 38, 6);
  }

  const set: PBRTextureSet = {
    map: configureTexture(albedo, true, 1, 2),
    normalMap: createNormalMapFromHeight(height, 2.6, 1, 2)
  };
  pbrSetCache.set(key, set);
  return set;
}

/**
 * Corrugated Steel Container PBR Set
 */
export function getContainerPBR(colorHex = '#1e3a8a'): PBRTextureSet {
  const key = `container_${colorHex}`;
  if (pbrSetCache.has(key)) return pbrSetCache.get(key)!;

  const w = 512;
  const h = 256;
  const albedo = document.createElement('canvas');
  albedo.width = w;
  albedo.height = h;
  const aCtx = albedo.getContext('2d')!;

  const height = document.createElement('canvas');
  height.width = w;
  height.height = h;
  const hCtx = height.getContext('2d')!;

  aCtx.fillStyle = colorHex;
  aCtx.fillRect(0, 0, w, h);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, w, h);

  // Realistic trapezoid steel corrugation ribs
  for (let x = 0; x < w; x += 20) {
    aCtx.fillStyle = 'rgba(0,0,0,0.22)';
    aCtx.fillRect(x, 0, 7, h);
    aCtx.fillStyle = 'rgba(255,255,255,0.12)';
    aCtx.fillRect(x + 7, 0, 4, h);

    hCtx.fillStyle = '#404040';
    hCtx.fillRect(x, 0, 7, h);
    hCtx.fillStyle = '#e0e0e0';
    hCtx.fillRect(x + 10, 0, 6, h);
  }

  // Top & bottom frame rails
  aCtx.fillStyle = 'rgba(15,23,42,0.45)';
  aCtx.fillRect(0, 0, w, 14);
  aCtx.fillRect(0, h - 14, w, 14);

  // Logistics branding placard
  aCtx.fillStyle = 'rgba(255,255,255,0.92)';
  aCtx.fillRect(40, 72, 230, 86);
  aCtx.fillStyle = '#0f172a';
  aCtx.font = 'bold 28px monospace';
  aCtx.fillText('TRANS-GLOBAL', 54, 110);
  aCtx.fillStyle = '#dc2626';
  aCtx.font = 'bold 14px sans-serif';
  aCtx.fillText('40FT HIGH-CUBE · ISO FREIGHT', 54, 138);

  // Subtle grime & weathering speckles
  for (let i = 0; i < 600; i++) {
    const gx = hash2(i, 2.2) * w;
    const gy = hash2(i, 4.4) * h;
    aCtx.fillStyle = 'rgba(0,0,0,0.08)';
    aCtx.fillRect(gx, gy, 3, 2);
  }

  const set: PBRTextureSet = {
    map: configureTexture(albedo, true, 1, 1),
    normalMap: createNormalMapFromHeight(height, 2.2, 1, 1)
  };
  pbrSetCache.set(key, set);
  return set;
}

/**
 * Industrial Corrugated Warehouse Cladding PBR Set
 */
export function getWarehouseWallPBR(): PBRTextureSet {
  const key = 'warehouse_wall';
  if (pbrSetCache.has(key)) return pbrSetCache.get(key)!;

  const size = 256;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const height = document.createElement('canvas');
  height.width = size;
  height.height = size;
  const hCtx = height.getContext('2d')!;

  aCtx.fillStyle = '#475569';
  aCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 16) {
    aCtx.fillStyle = 'rgba(0,0,0,0.18)';
    aCtx.fillRect(x, 0, 5, size);
    aCtx.fillStyle = 'rgba(255,255,255,0.08)';
    aCtx.fillRect(x + 5, 0, 3, size);

    hCtx.fillStyle = '#444444';
    hCtx.fillRect(x, 0, 5, size);
    hCtx.fillStyle = '#d4d4d4';
    hCtx.fillRect(x + 8, 0, 5, size);
  }

  // Concrete plinth at bottom
  aCtx.fillStyle = '#64748b';
  aCtx.fillRect(0, size - 48, size, 48);

  const set: PBRTextureSet = {
    map: configureTexture(albedo, true, 4, 1),
    normalMap: createNormalMapFromHeight(height, 1.8, 4, 1)
  };
  pbrSetCache.set(key, set);
  return set;
}

/**
 * Timber Bark PBR Set
 */
export function getBarkPBR(): PBRTextureSet {
  const key = 'timber_bark';
  if (pbrSetCache.has(key)) return pbrSetCache.get(key)!;

  const size = 256;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const height = document.createElement('canvas');
  height.width = size;
  height.height = size;
  const hCtx = height.getContext('2d')!;

  aCtx.fillStyle = '#6b4423';
  aCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 160; i++) {
    const y = hash2(i, 1.1) * size;
    const h = 2 + hash2(i, 2.3) * 6;
    const x = hash2(i, 3.7) * size;
    const w = 30 + hash2(i, 4.9) * 140;
    const dark = hash2(i, 6.1) > 0.4;
    aCtx.fillStyle = dark ? '#3e2410' : '#855832';
    aCtx.fillRect(x, y, w, h);

    hCtx.fillStyle = dark ? '#3a3a3a' : '#d2d2d2';
    hCtx.fillRect(x, y, w, h);
  }

  const set: PBRTextureSet = {
    map: configureTexture(albedo, true, 1, 2),
    normalMap: createNormalMapFromHeight(height, 2.4, 1, 2)
  };
  pbrSetCache.set(key, set);
  return set;
}

/**
 * Grille Honeycomb / Slatted PBR Texture
 */
export function getGrillePBR(): PBRTextureSet {
  const key = 'truck_grille';
  if (pbrSetCache.has(key)) return pbrSetCache.get(key)!;

  const size = 256;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const height = document.createElement('canvas');
  height.width = size;
  height.height = size;
  const hCtx = height.getContext('2d')!;

  aCtx.fillStyle = '#090b0e';
  aCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#202020';
  hCtx.fillRect(0, 0, size, size);

  for (let y = 10; y < size; y += 22) {
    const grad = aCtx.createLinearGradient(0, y, 0, y + 10);
    grad.addColorStop(0, '#94a3b8');
    grad.addColorStop(0.4, '#e2e8f0');
    grad.addColorStop(1, '#334155');
    aCtx.fillStyle = grad;
    aCtx.fillRect(8, y, size - 16, 10);

    hCtx.fillStyle = '#f0f0f0';
    hCtx.fillRect(8, y, size - 16, 10);
  }

  const set: PBRTextureSet = {
    map: configureTexture(albedo, true, 1, 1),
    normalMap: createNormalMapFromHeight(height, 2.8, 1, 1)
  };
  pbrSetCache.set(key, set);
  return set;
}

/**
 * High-Detail Backlit Truck Dashboard Texture
 */
export function getRealisticDashboardTexture(): THREE.CanvasTexture {
  const key = 'dashboard_hd';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#111419';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle stitched leather dash top strip
  ctx.fillStyle = '#1c2028';
  ctx.fillRect(0, 0, 512, 34);
  ctx.strokeStyle = '#475569';
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(0, 32);
  ctx.lineTo(512, 32);
  ctx.stroke();
  ctx.setLineDash([]);

  const drawDial = (cx: number, cy: number, radius: number, accent: string, label: string) => {
    ctx.fillStyle = '#090d12';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Tick marks
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      ctx.strokeStyle = i >= 8 ? '#ef4444' : accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (radius - 14), cy + Math.sin(a) * (radius - 14));
      ctx.lineTo(cx + Math.cos(a) * (radius - 5), cy + Math.sin(a) * (radius - 5));
      ctx.stroke();
    }

    // Glowing needle
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - 28, cy + 20);
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy + 32);
  };

  drawDial(125, 138, 66, '#38bdf8', 'KM/H');
  drawDial(387, 138, 66, '#22c55e', 'RPM x100');

  // Center Infotainment & Trip Computer Display
  ctx.fillStyle = '#0c192c';
  ctx.fillRect(208, 68, 96, 136);
  ctx.strokeStyle = '#1e3a5f';
  ctx.lineWidth = 3;
  ctx.strokeRect(208, 68, 96, 136);

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('NAV ACTIVE', 256, 94);
  ctx.fillStyle = '#10b981';
  ctx.fillText('AIR 8.5 BAR', 256, 126);
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('DIESEL OK', 256, 158);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '11px monospace';
  ctx.fillText('12-SPD AMT', 256, 188);

  const tex = configureTexture(canvas, true, 1, 1);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Soft Radial Contact Shadow Texture (Grounds vehicles so they never float)
 */
export function getContactShadowTexture(): THREE.CanvasTexture {
  const key = 'contact_shadow';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.1,
    size / 2,
    size / 2,
    size * 0.5
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Soft Procedural Cumulus Cloud Alpha Texture
 */
export function getCloudTexture(): THREE.CanvasTexture {
  const key = 'cloud_puff';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  const puffs = [
    [128, 134, 72],
    [82, 144, 52],
    [176, 144, 54],
    [104, 108, 48],
    [152, 110, 46]
  ];

  puffs.forEach(([x, y, r]) => {
    const g = ctx.createRadialGradient(x, y, r * 0.15, x, y, r);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.75)');
    g.addColorStop(0.6, 'rgba(241, 245, 249, 0.38)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}
