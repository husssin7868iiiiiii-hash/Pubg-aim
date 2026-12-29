import * as THREE from 'three';
import type { CustomFaceSpec } from './constants';

export interface WorldTextures {
  grassDetail: THREE.CanvasTexture;
  terrainNormal: THREE.CanvasTexture;
  terrainRoughness: THREE.CanvasTexture;
  snowTerrain: THREE.CanvasTexture;
  snowNormal: THREE.CanvasTexture;
  mudRoad: THREE.CanvasTexture;
  mudRoadNormal: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  concreteWall: THREE.CanvasTexture;
  concreteNormal: THREE.CanvasTexture;
  brickWall: THREE.CanvasTexture;
  metalHangar: THREE.CanvasTexture;
  woodCrate: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  barkNormal: THREE.CanvasTexture;
  foliageAlpha: THREE.CanvasTexture;
  grassTuftAlpha: THREE.CanvasTexture;
  waterRipple: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  tacticalFabric: THREE.CanvasTexture;
  fabricNormal: THREE.CanvasTexture;
  casualStripedShirt: THREE.CanvasTexture;
  gunmetal: THREE.CanvasTexture;
  gunmetalNormal: THREE.CanvasTexture;
  walnutWood: THREE.CanvasTexture;
  fdeTan: THREE.CanvasTexture;
  humanFace: THREE.CanvasTexture;
  humanFaceMale: THREE.CanvasTexture;
  humanFaceFemale: THREE.CanvasTexture;
  humanJokerMask: THREE.CanvasTexture;
  glacierIce: THREE.CanvasTexture;
  humanSkin: THREE.CanvasTexture;
  humanSkinNormal: THREE.CanvasTexture;
  aircraftHull: THREE.CanvasTexture;
  woodFloor: THREE.CanvasTexture;
  doorPanel: THREE.CanvasTexture;
  dustParticle: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  uazBodyPaint: THREE.CanvasTexture;
  uazBodyNormal: THREE.CanvasTexture;
  uazMirrorGlass: THREE.CanvasTexture;
  uazHeadlight: THREE.CanvasTexture;
  houseMarble: THREE.CanvasTexture;
  houseMarbleNormal: THREE.CanvasTexture;
  houseTiles: THREE.CanvasTexture;
  houseTilesNormal: THREE.CanvasTexture;
}

const UE5_MALE_FACE_URL = '/src/assets/images/ue5_face_male_skin_1796185748975.jpg';
const UE5_FEMALE_FACE_URL = '/src/assets/images/ue5_face_female_skin_1796185749522.jpg';
const UE5_BODY_SKIN_URL = '/src/assets/images/ue5_human_body_skin_1796185750022.jpg';
const UE5_SHORT_GRASS_URL = '/src/assets/images/ue5_short_grass_tuft_1796185751635.jpg';
const UAZ_PAINT_URL = '/src/assets/images/uaz_military_paint_1796306792296.jpg';
const UAZ_MIRROR_URL = '/src/assets/images/uaz_mirror_reflection_1796306793641.jpg';
const UAZ_HEADLIGHT_URL = '/src/assets/images/uaz_headlight_lens_1796306793497.jpg';
const REAL_EARTH_TERRAIN_URL = '/src/assets/images/real_earth_terrain_1796351135245.jpg';
const REAL_HOUSE_MARBLE_URL = '/src/assets/images/real_house_marble_1796351133563.jpg';
const REAL_HOUSE_TILES_URL = '/src/assets/images/real_house_tiles_1796351134240.jpg';
const WEAPON_GUNMETAL_URL = '/src/assets/images/weapon_gunmetal_dark_1798518642216.jpg';
const WEAPON_WOOD_URL = '/src/assets/images/weapon_akm_wood_1798518642055.jpg';
const WEAPON_FDE_TAN_URL = '/src/assets/images/weapon_fde_tan_1798518641736.jpg';

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

// Derive a tangent-space PBR Normal Map from any height/luminance canvas via Sobel gradients
function heightCanvasToNormal(
  srcCanvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX: number,
  repeatY: number,
  strength = 2.6
): THREE.CanvasTexture {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const sctx = srcCanvas.getContext('2d')!;
  const srcData = sctx.getImageData(0, 0, w, h).data;

  const [nc, nctx] = makeCanvas(w);
  const outImg = nctx.createImageData(w, h);
  const dst = outImg.data;

  const lum = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    const idx = (wy * w + wx) * 4;
    return (srcData[idx] * 0.299 + srcData[idx + 1] * 0.587 + srcData[idx + 2] * 0.114) / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = lum(x - 1, y - 1);
      const t = lum(x, y - 1);
      const tr = lum(x + 1, y - 1);
      const l = lum(x - 1, y);
      const r = lum(x + 1, y);
      const bl = lum(x - 1, y + 1);
      const b = lum(x, y + 1);
      const br = lum(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + nz * nz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  nctx.putImageData(outImg, 0, 0);
  return finalizeTexture(nc, anisotropy, repeatX, repeatY, false);
}

// Loads an AI-generated UE5 face image, crops out outer border/grid, feathers edges onto
// a clean neutral skin-normalized 512x512 canvas so Three.js material.color tints any skin tone cleanly.
function hydrateAiFaceCanvas(
  url: string,
  targetCanvas: HTMLCanvasElement,
  targetTex: THREE.CanvasTexture,
  cropFrac: { x: number; y: number; w: number; h: number }
) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const [tmp, tctx] = makeCanvas(512);
    tctx.fillStyle = '#f5ede6';
    tctx.fillRect(0, 0, 512, 512);

    const sx = img.width * cropFrac.x;
    const sy = img.height * cropFrac.y;
    const sw = img.width * cropFrac.w;
    const sh = img.height * cropFrac.h;

    // Draw face centered in the UV front-facing region (u=0.32..0.68 -> x=164..348, v=0.2..0.8 -> y=102..410)
    const [faceBuf, fctx] = makeCanvas(512);
    fctx.drawImage(img, sx, sy, sw, sh, 154, 118, 204, 268);
    const idata = fctx.getImageData(0, 0, 512, 512);
    const d = idata.data;

    // Compute average bright skin tone in cheek sample to normalize white-point for clean skinColor tinting
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let n = 0;
    for (let py = 240; py < 280; py++) {
      for (let px = 195; px < 220; px++) {
        const idx = (py * 512 + px) * 4;
        rSum += d[idx];
        gSum += d[idx + 1];
        bSum += d[idx + 2];
        n++;
      }
    }
    const rScale = n > 0 ? 244 / Math.max(100, rSum / n) : 1.15;
    const gScale = n > 0 ? 236 / Math.max(100, gSum / n) : 1.2;
    const bScale = n > 0 ? 230 / Math.max(100, bSum / n) : 1.25;

    const out = targetCanvas.getContext('2d')!;
    out.fillStyle = '#f5ede6';
    out.fillRect(0, 0, 512, 512);
    const baseData = out.getImageData(0, 0, 512, 512);
    const bd = baseData.data;

    for (let py = 118; py < 386; py++) {
      for (let px = 154; px < 358; px++) {
        const idx = (py * 512 + px) * 4;
        const nx = (px - 256) / 96;
        const ny = (py - 252) / 128;
        const dist = Math.hypot(nx, ny);
        const alpha = THREE.MathUtils.clamp(1 - (dist - 0.58) / 0.38, 0, 1);
        if (alpha <= 0) continue;

        const nr = Math.min(255, d[idx] * rScale);
        const ng = Math.min(255, d[idx + 1] * gScale);
        const nb = Math.min(255, d[idx + 2] * bScale);
        bd[idx] = Math.round(bd[idx] * (1 - alpha) + nr * alpha);
        bd[idx + 1] = Math.round(bd[idx + 1] * (1 - alpha) + ng * alpha);
        bd[idx + 2] = Math.round(bd[idx + 2] * (1 - alpha) + nb * alpha);
      }
    }
    out.putImageData(baseData, 0, 0);
    tctx.clearRect(0, 0, 512, 512);
    targetTex.needsUpdate = true;
  };
  img.src = url;
}

export function createWorldTextures(renderer: THREE.WebGLRenderer): WorldTextures {
  const isMobile =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const maxAniso = Math.min(isMobile ? 2 : 4, renderer.capabilities.getMaxAnisotropy());

  // 1. Realistic Sunlit Erangel Soil, Wild Grass & Pebble PBR Set (512x512 Albedo + Normal + Roughness)
  const [gc, gctx] = makeCanvas(512);
  gctx.fillStyle = '#c8c3ab';
  gctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 28000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const base = 158 + Math.floor(Math.random() * 68);
    const warm = i % 4 === 0 ? 16 : i % 7 === 0 ? -12 : 4;
    gctx.fillStyle = `rgb(${Math.min(255, base + warm)}, ${Math.min(255, base + 6)}, ${Math.max(0, base - 22)})`;
    gctx.fillRect(x, y, 1.4 + (i % 3), 1.4 + (i % 2));
  }
  // Organic dry grass blades & pebble speckles for close-up ground crispness
  for (let i = 0; i < 1800; i++) {
    const gx = Math.random() * 512;
    const gy = Math.random() * 512;
    const len = 3 + Math.random() * 7;
    const ang = Math.random() * Math.PI * 2;
    gctx.strokeStyle = i % 3 === 0 ? 'rgba(218, 210, 174, 0.42)' : 'rgba(116, 124, 78, 0.36)';
    gctx.lineWidth = 1.1;
    gctx.beginPath();
    gctx.moveTo(gx, gy);
    gctx.lineTo(gx + Math.cos(ang) * len, gy + Math.sin(ang) * len);
    gctx.stroke();
  }
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 6 + Math.random() * 24;
    const g = gctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(112,102,78,0.28)' : 'rgba(154,166,108,0.26)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    gctx.fillStyle = g;
    gctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const grassDetail = finalizeTexture(gc, maxAniso, 200, 200, true);

  const [thc, thctx] = makeCanvas(256);
  thctx.drawImage(gc, 0, 0, 256, 256);
  const terrainNormal = heightCanvasToNormal(thc, maxAniso, 200, 200, 3.0);

  // Hydrate with real aerial earth/meadow satellite terrain photograph + derived micro-relief normal map
  const earthImg = new Image();
  earthImg.crossOrigin = 'anonymous';
  earthImg.onload = () => {
    gctx.drawImage(earthImg, 0, 0, 512, 512);
    grassDetail.needsUpdate = true;

    thctx.drawImage(earthImg, 0, 0, 256, 256);
    const derived = heightCanvasToNormal(thc, maxAniso, 200, 200, 3.2);
    terrainNormal.image = derived.image;
    terrainNormal.needsUpdate = true;
  };
  earthImg.src = REAL_EARTH_TERRAIN_URL;

  // 1b. Vikendi Wind-Swept Snow & Slate Grit PBR Set (Map 2)
  const [snc, snctx] = makeCanvas(512);
  snctx.fillStyle = '#edf3f8';
  snctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 20000; i++) {
    const v = 220 + Math.floor(Math.random() * 35);
    snctx.fillStyle = `rgb(${v - 4},${v},${Math.min(255, v + 5)})`;
    snctx.fillRect(Math.random() * 512, Math.random() * 512, 2 + (i % 3), 2);
  }
  for (let i = 0; i < 180; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 12 + Math.random() * 34;
    const sg = snctx.createRadialGradient(x, y, 2, x, y, r);
    sg.addColorStop(0, 'rgba(176,196,214,0.26)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    snctx.fillStyle = sg;
    snctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const snowTerrain = finalizeTexture(snc, maxAniso, 150, 150, true);
  const [snhc, snhctx] = makeCanvas(256);
  snhctx.drawImage(snc, 0, 0, 256, 256);
  const snowNormal = heightCanvasToNormal(snhc, maxAniso, 150, 150, 2.5);

  const [trc, trctx] = makeCanvas(256);
  trctx.fillStyle = '#dcdcdc';
  trctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const v = 185 + Math.floor(Math.random() * 65);
    trctx.fillStyle = `rgb(${v},${v},${v})`;
    trctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  for (let i = 0; i < 24; i++) {
    const g = trctx.createRadialGradient(
      Math.random() * 256,
      Math.random() * 256,
      2,
      Math.random() * 256,
      Math.random() * 256,
      18
    );
    g.addColorStop(0, 'rgba(65,65,65,0.65)');
    g.addColorStop(1, 'rgba(220,220,220,0)');
    trctx.fillStyle = g;
    trctx.fillRect(0, 0, 256, 256);
  }
  const terrainRoughness = finalizeTexture(trc, maxAniso, 160, 160, false);

  // 2. Erangel Sunlit Dirt & Gravel Road + Tire Ruts (512x512 + Normal)
  const [mrc, mrctx] = makeCanvas(512);
  mrctx.fillStyle = '#8b775b';
  mrctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 18000; i++) {
    const v = 96 + Math.floor(Math.random() * 64);
    mrctx.fillStyle = `rgb(${v + 18},${v + 4},${v - 14})`;
    mrctx.fillRect(Math.random() * 512, Math.random() * 512, 2 + (i % 3), 2 + (i % 2));
  }
  // Gravel stones
  for (let i = 0; i < 360; i++) {
    const v = 110 + Math.floor(Math.random() * 75);
    mrctx.fillStyle = `rgba(${v},${v - 4},${v - 10},0.48)`;
    mrctx.beginPath();
    mrctx.arc(Math.random() * 512, Math.random() * 512, 1.5 + Math.random() * 2.5, 0, Math.PI * 2);
    mrctx.fill();
  }
  mrctx.fillStyle = 'rgba(48,38,28,0.44)';
  mrctx.fillRect(118, 0, 70, 512);
  mrctx.fillRect(324, 0, 70, 512);
  mrctx.fillStyle = 'rgba(138,128,104,0.42)';
  mrctx.fillRect(0, 0, 46, 512);
  mrctx.fillRect(466, 0, 46, 512);
  const mudRoad = finalizeTexture(mrc, maxAniso, 1, 36, true);
  const [mrnc, mrnctx] = makeCanvas(256);
  mrnctx.drawImage(mrc, 0, 0, 256, 256);
  const mudRoadNormal = heightCanvasToNormal(mrnc, maxAniso, 1, 36, 3.6);

  // 3. Cracked Weathered Asphalt Highway (512x512)
  const [ac, actx] = makeCanvas(512);
  actx.fillStyle = '#56595e';
  actx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 18000; i++) {
    const v = 64 + Math.floor(Math.random() * 52);
    actx.fillStyle = `rgb(${v},${v},${v + 2})`;
    actx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  actx.fillStyle = 'rgba(116,102,78,0.48)';
  actx.fillRect(0, 0, 34, 512);
  actx.fillRect(478, 0, 34, 512);
  actx.strokeStyle = 'rgba(22,23,25,0.62)';
  actx.lineWidth = 2;
  for (let c = 0; c < 18; c++) {
    let cx = Math.random() * 512;
    let cy = Math.random() * 512;
    actx.beginPath();
    actx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (Math.random() - 0.5) * 40;
      cy += 15 + Math.random() * 30;
      actx.lineTo(cx, cy);
    }
    actx.stroke();
  }
  actx.fillStyle = 'rgba(218,186,112,0.56)';
  actx.fillRect(251, 24, 10, 150);
  actx.fillRect(251, 290, 10, 150);
  const asphalt = finalizeTexture(ac, maxAniso, 1, 40, true);

  // 4. Sunlit Weathered Soviet Concrete Wall (512x512 + Normal)
  const [cc, cctx] = makeCanvas(512);
  cctx.fillStyle = '#99948b';
  cctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const v = 122 + Math.floor(Math.random() * 62);
    cctx.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
    cctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 2);
  }
  for (let i = 0; i < 48; i++) {
    const sx = Math.random() * 512;
    const grad = cctx.createLinearGradient(sx, 0, sx, 512);
    grad.addColorStop(0, i % 4 === 0 ? 'rgba(64,70,48,0.28)' : 'rgba(38,34,30,0.28)');
    grad.addColorStop(0.7, 'rgba(34,30,26,0.08)');
    grad.addColorStop(1, 'rgba(34,30,26,0)');
    cctx.fillStyle = grad;
    cctx.fillRect(sx, 0, 5 + Math.random() * 14, 512);
  }
  cctx.strokeStyle = 'rgba(42,38,34,0.48)';
  cctx.lineWidth = 2;
  for (let y = 128; y < 512; y += 128) {
    cctx.beginPath();
    cctx.moveTo(0, y);
    cctx.lineTo(512, y);
    cctx.stroke();
  }
  const concreteWall = finalizeTexture(cc, maxAniso, 2, 2, true);
  const [cnc, cnctx] = makeCanvas(256);
  cnctx.drawImage(cc, 0, 0, 256, 256);
  const concreteNormal = heightCanvasToNormal(cnc, maxAniso, 2, 2, 2.5);

  // 5. Realistic Sunlit Brick & Peeling Plaster (512x512)
  const [bc, bctx] = makeCanvas(512);
  bctx.fillStyle = '#8b8278';
  bctx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 32; row++) {
    const y = row * 16;
    const offset = row % 2 === 0 ? 0 : 20;
    for (let col = -1; col < 14; col++) {
      const x = col * 40 + offset;
      const shade = Math.floor((Math.random() - 0.5) * 30);
      bctx.fillStyle = `rgb(${144 + shade}, ${102 + shade}, ${82 + shade})`;
      bctx.fillRect(x + 2, y + 2, 36, 12);
    }
  }
  for (let i = 0; i < 32; i++) {
    const g = bctx.createRadialGradient(
      Math.random() * 512,
      Math.random() * 512,
      4,
      Math.random() * 512,
      Math.random() * 512,
      46
    );
    g.addColorStop(0, i % 2 === 0 ? 'rgba(176,168,152,0.48)' : 'rgba(54,48,44,0.34)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    bctx.fillStyle = g;
    bctx.fillRect(0, 0, 512, 512);
  }
  const brickWall = finalizeTexture(bc, maxAniso, 2, 2, true);

  // 6. Rusted Corrugated Military Steel (512x512)
  const [mc, mctx] = makeCanvas(512);
  mctx.fillStyle = '#3c423d';
  mctx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 24) {
    const grad = mctx.createLinearGradient(x, 0, x + 24, 0);
    grad.addColorStop(0, '#252926');
    grad.addColorStop(0.5, '#525954');
    grad.addColorStop(1, '#252926');
    mctx.fillStyle = grad;
    mctx.fillRect(x, 0, 24, 512);
  }
  for (let i = 0; i < 120; i++) {
    mctx.fillStyle = 'rgba(92,46,24,0.34)';
    mctx.fillRect(Math.random() * 512, Math.random() * 512, 18, 10);
  }
  const metalHangar = finalizeTexture(mc, maxAniso, 4, 2, true);

  // 7. Weathered Military Crate (256x256)
  const [wc, wctx] = makeCanvas(256);
  wctx.fillStyle = '#5e4730';
  wctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 64; i++) {
    wctx.fillStyle = i % 2 === 0 ? 'rgba(30,20,10,0.28)' : 'rgba(140,115,82,0.14)';
    wctx.fillRect(0, i * 4, 256, 2);
  }
  wctx.strokeStyle = '#332214';
  wctx.lineWidth = 14;
  wctx.strokeRect(7, 7, 242, 242);
  wctx.beginPath();
  wctx.moveTo(14, 14);
  wctx.lineTo(242, 242);
  wctx.stroke();
  const woodCrate = finalizeTexture(wc, maxAniso, 1, 1, true);

  // 8. Realistic Pine / Birch Bark + Normal Map (256x256)
  const [kc, kctx] = makeCanvas(256);
  kctx.fillStyle = '#352a20';
  kctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    kctx.fillStyle = Math.random() > 0.45 ? '#1f1812' : '#4a3c2e';
    kctx.fillRect(Math.random() * 256, Math.random() * 256, 2 + (i % 3), 18 + (i % 16));
  }
  const bark = finalizeTexture(kc, maxAniso, 1, 3, true);
  const barkNormal = heightCanvasToNormal(kc, maxAniso, 1, 3, 3.0);

  // 9. Photorealistic Alpha-Cutout Erangel Pine/Foliage Branch Card (512x512 RGBA)
  const [flc, flctx] = makeCanvas(512);
  flctx.clearRect(0, 0, 512, 512);
  flctx.strokeStyle = '#2d2219';
  flctx.lineWidth = 8;
  flctx.beginPath();
  flctx.moveTo(256, 500);
  flctx.quadraticCurveTo(248, 280, 258, 70);
  flctx.stroke();
  for (let b = 0; b < 14; b++) {
    const by = 440 - b * 27;
    const dir = b % 2 === 0 ? -1 : 1;
    const len = 180 - b * 7;
    flctx.strokeStyle = '#2c231a';
    flctx.lineWidth = 4.5;
    flctx.beginPath();
    flctx.moveTo(256, by);
    flctx.quadraticCurveTo(256 + dir * len * 0.5, by - 25, 256 + dir * len, by - 62);
    flctx.stroke();

    for (let n = 0; n < 42; n++) {
      const t = n / 42;
      const nx = 256 + dir * len * t + (Math.random() - 0.5) * 28;
      const ny = by - 58 * t + (Math.random() - 0.5) * 34;
      const ang = dir * (0.4 + Math.random() * 1.1) + (Math.random() - 0.5) * 0.6;
      const needleLen = 22 + Math.random() * 26;
      const tone = Math.random();
      flctx.strokeStyle =
        tone < 0.25
          ? '#2a3320'
          : tone < 0.65
            ? '#384528'
            : tone < 0.88
              ? '#49522e'
              : '#5e5534';
      flctx.lineWidth = 3.2;
      flctx.beginPath();
      flctx.moveTo(nx, ny);
      flctx.lineTo(nx + Math.cos(ang) * needleLen, ny - Math.abs(Math.sin(ang)) * needleLen);
      flctx.stroke();
    }
  }
  const foliageAlpha = new THREE.CanvasTexture(flc);
  foliageAlpha.colorSpace = THREE.SRGBColorSpace;
  foliageAlpha.anisotropy = maxAniso;
  foliageAlpha.needsUpdate = true;

  // 10. Short Crisp UE5 Wild Grass Tuft Texture (256x256 RGBA, hydrated with AI UE5 short grass cutout)
  const [gtc, gtctx] = makeCanvas(256);
  gtctx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 64; i++) {
    const bx = 22 + Math.random() * 212;
    const h = 65 + Math.random() * 115;
    const lean = (Math.random() - 0.5) * 56;
    const w = 3 + Math.random() * 3.5;
    const grad = gtctx.createLinearGradient(bx, 256, bx + lean, 256 - h);
    grad.addColorStop(0, '#242919');
    grad.addColorStop(0.55, i % 4 === 0 ? '#505630' : '#3d4827');
    grad.addColorStop(1, i % 3 === 0 ? '#797047' : '#585d35');
    gtctx.fillStyle = grad;
    gtctx.beginPath();
    gtctx.moveTo(bx - w * 0.5, 256);
    gtctx.quadraticCurveTo(bx + lean * 0.35, 256 - h * 0.6, bx + lean, 256 - h);
    gtctx.quadraticCurveTo(bx + lean * 0.35 + w * 0.5, 256 - h * 0.55, bx + w * 0.5, 256);
    gtctx.closePath();
    gtctx.fill();
  }
  const grassTuftAlpha = new THREE.CanvasTexture(gtc);
  grassTuftAlpha.colorSpace = THREE.SRGBColorSpace;
  grassTuftAlpha.anisotropy = maxAniso;
  grassTuftAlpha.needsUpdate = true;

  // Hydrate grassTuftAlpha with AI UE5 short grass tuft cutout (pure white keyed out cleanly)
  const grassImg = new Image();
  grassImg.crossOrigin = 'anonymous';
  grassImg.onload = () => {
    gtctx.clearRect(0, 0, 256, 256);
    // Crop tightly around the grass cluster (y: 35%..80%, x: 5%..95%) aligned flush to bottom (256)
    gtctx.drawImage(
      grassImg,
      grassImg.width * 0.05,
      grassImg.height * 0.36,
      grassImg.width * 0.9,
      grassImg.height * 0.44,
      0,
      54,
      256,
      202
    );
    const idata = gtctx.getImageData(0, 0, 256, 256);
    const d = idata.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      // Key out neutral bright white studio background cleanly while keeping blades crisp
      if (minC > 205 && maxC - minC < 26) {
        d[i + 3] = 0;
      } else if (minC > 175 && maxC - minC < 30) {
        d[i + 3] = Math.round(((205 - minC) / 30) * 255);
      }
    }
    gtctx.putImageData(idata, 0, 0);
    grassTuftAlpha.needsUpdate = true;
  };
  grassImg.src = UE5_SHORT_GRASS_URL;

  // 11. Water & Normal Map
  const [rc, rctx] = makeCanvas(256);
  rctx.fillStyle = '#182b33';
  rctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 180; i++) {
    rctx.strokeStyle = 'rgba(130, 155, 165, 0.16)';
    rctx.lineWidth = 1.8;
    rctx.beginPath();
    rctx.arc(Math.random() * 256, Math.random() * 256, 5 + Math.random() * 20, 0, Math.PI * 1.4);
    rctx.stroke();
  }
  const waterRipple = finalizeTexture(rc, maxAniso, 120, 120, true);

  const [wnc, wnctx] = makeCanvas(256);
  wnctx.fillStyle = '#808080';
  wnctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 280; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const g = wnctx.createRadialGradient(x, y, 1, x, y, 18);
    g.addColorStop(0, 'rgba(220,220,220,0.45)');
    g.addColorStop(1, 'rgba(128,128,128,0)');
    wnctx.fillStyle = g;
    wnctx.fillRect(0, 0, 256, 256);
  }
  const waterNormal = finalizeTexture(wnc, maxAniso, 120, 120, false);

  // 12. High-Detail Cordura Ripstop & Kevlar Military Fabric + Normal Map (512x512)
  const [fc, fctx] = makeCanvas(512);
  fctx.fillStyle = '#d4d6d8';
  fctx.fillRect(0, 0, 512, 512);
  // Fine woven yarn threads
  for (let p = 0; p < 512; p += 3) {
    fctx.strokeStyle = p % 12 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(0,0,0,0.09)';
    fctx.lineWidth = p % 12 === 0 ? 1.2 : 0.8;
    fctx.beginPath();
    fctx.moveTo(p, 0);
    fctx.lineTo(p, 512);
    fctx.stroke();
    fctx.beginPath();
    fctx.moveTo(0, p);
    fctx.lineTo(512, p);
    fctx.stroke();
  }
  // Tactical seam stitching & subtle wear folds
  fctx.strokeStyle = 'rgba(255,255,255,0.24)';
  fctx.setLineDash([5, 4]);
  fctx.lineWidth = 1.4;
  fctx.strokeRect(18, 18, 476, 476);
  fctx.setLineDash([]);
  for (let i = 0; i < 65; i++) {
    const g = fctx.createRadialGradient(
      Math.random() * 512,
      Math.random() * 512,
      2,
      Math.random() * 512,
      Math.random() * 512,
      34
    );
    g.addColorStop(0, i % 2 === 0 ? 'rgba(35,38,42,0.16)' : 'rgba(245,245,245,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    fctx.fillStyle = g;
    fctx.fillRect(0, 0, 512, 512);
  }
  const tacticalFabric = finalizeTexture(fc, maxAniso, 3, 3, true);
  const fabricNormal = heightCanvasToNormal(fc, maxAniso, 3, 3, 2.3);

  // 12b. Dirty Light Yellow-Green Cotton Knit T-Shirt with Dark Green Horizontal Stripes (512x512)
  const [csc, csctx] = makeCanvas(512);
  csctx.fillStyle = '#aeb372';
  csctx.fillRect(0, 0, 512, 512);
  // Fine vertical cotton knit ribbing
  for (let x = 0; x < 512; x += 3) {
    csctx.fillStyle = x % 6 === 0 ? 'rgba(255,255,235,0.08)' : 'rgba(42,46,28,0.09)';
    csctx.fillRect(x, 0, 1.5, 512);
  }
  for (let i = 0; i < 7500; i++) {
    const shade = Math.floor((Math.random() - 0.5) * 24);
    csctx.fillStyle = `rgb(${168 + shade},${174 + shade},${112 + Math.floor(shade * 0.7)})`;
    csctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  for (let i = 0; i < 48; i++) {
    const g = csctx.createRadialGradient(
      Math.random() * 512,
      Math.random() * 512,
      4,
      Math.random() * 512,
      Math.random() * 512,
      48
    );
    g.addColorStop(0, 'rgba(64,58,40,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    csctx.fillStyle = g;
    csctx.fillRect(0, 0, 512, 512);
  }
  // Weathered dark olive-green horizontal stripes
  const stripePositions = [56, 148, 240, 332, 424];
  stripePositions.forEach((sy) => {
    csctx.fillStyle = 'rgba(54, 78, 42, 0.92)';
    csctx.fillRect(0, sy, 512, 36);
    csctx.fillStyle = 'rgba(34, 52, 26, 0.55)';
    csctx.fillRect(0, sy + 30, 512, 6);
  });
  const casualStripedShirt = finalizeTexture(csc, maxAniso, 1, 1, true);

  // 13. Brushed Parkerized Gunmetal Texture + Normal Map (256x256)
  const [gmc, gmctx] = makeCanvas(256);
  gmctx.fillStyle = '#32363c';
  gmctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const v = 40 + Math.floor(Math.random() * 26);
    gmctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    gmctx.fillRect(0, y, 256, 1.5);
  }
  for (let i = 0; i < 90; i++) {
    gmctx.fillStyle = 'rgba(155,165,178,0.18)';
    gmctx.fillRect(Math.random() * 256, Math.random() * 256, 8 + Math.random() * 24, 1);
  }
  const gunmetal = finalizeTexture(gmc, maxAniso, 2, 2, true);
  const gunmetalNormal = heightCanvasToNormal(gmc, maxAniso, 2, 2, 1.4);

  const gmImg = new Image();
  gmImg.crossOrigin = 'anonymous';
  gmImg.onload = () => {
    gmctx.drawImage(gmImg, 0, 0, 256, 256);
    gunmetal.needsUpdate = true;
    const derived = heightCanvasToNormal(gmc, maxAniso, 2, 2, 1.8);
    gunmetalNormal.image = derived.image;
    gunmetalNormal.needsUpdate = true;
  };
  gmImg.src = WEAPON_GUNMETAL_URL;

  // 14. Oiled Walnut Wood Grain (256x256)
  const [wgc, wgctx] = makeCanvas(256);
  wgctx.fillStyle = '#532d18';
  wgctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 3) {
    const shade = Math.floor(Math.sin(y * 0.14) * 14 + (Math.random() - 0.5) * 12);
    wgctx.fillStyle = `rgb(${84 + shade},${44 + Math.floor(shade * 0.6)},${22 + Math.floor(shade * 0.4)})`;
    wgctx.fillRect(0, y, 256, 3);
  }
  const walnutWood = finalizeTexture(wgc, maxAniso, 1, 2, true);

  const woodImg = new Image();
  woodImg.crossOrigin = 'anonymous';
  woodImg.onload = () => {
    wgctx.drawImage(woodImg, 0, 0, 256, 256);
    walnutWood.needsUpdate = true;
  };
  woodImg.src = WEAPON_WOOD_URL;

  // 14b. SCAR-L Flat Dark Earth (FDE) Polymer Texture
  const [fdec, fdectx] = makeCanvas(256);
  fdectx.fillStyle = '#a48d68';
  fdectx.fillRect(0, 0, 256, 256);
  const fdeTan = finalizeTexture(fdec, maxAniso, 1, 1, true);
  const fdeImg = new Image();
  fdeImg.crossOrigin = 'anonymous';
  fdeImg.onload = () => {
    fdectx.drawImage(fdeImg, 0, 0, 256, 256);
    fdeTan.needsUpdate = true;
  };
  fdeImg.src = WEAPON_FDE_TAN_URL;

  // 15. AI UE5 MetaHuman Male & Female Faces + Body Skin PBR Set
  const buildFallbackFaceCanvas = (): HTMLCanvasElement => {
    const [hfc, hfctx] = makeCanvas(512);
    hfctx.fillStyle = '#f5ede6';
    hfctx.fillRect(0, 0, 512, 512);
    [214, 298].forEach((ex) => {
      hfctx.fillStyle = '#241b16';
      hfctx.beginPath();
      hfctx.ellipse(ex, 224, 22, 4.2, ex < 256 ? -0.06 : 0.06, 0, Math.PI * 2);
      hfctx.fill();
      hfctx.fillStyle = '#eef2f6';
      hfctx.beginPath();
      hfctx.ellipse(ex, 244, 15, 7.5, 0, 0, Math.PI * 2);
      hfctx.fill();
      hfctx.fillStyle = '#2e241b';
      hfctx.beginPath();
      hfctx.arc(ex, 244, 6.5, 0, Math.PI * 2);
      hfctx.fill();
    });
    hfctx.fillStyle = 'rgba(175,98,88,0.75)';
    hfctx.beginPath();
    hfctx.ellipse(256, 330, 20, 5.2, 0, 0, Math.PI * 2);
    hfctx.fill();
    return hfc;
  };

  const maleFaceCanvas = buildFallbackFaceCanvas();
  const femaleFaceCanvas = buildFallbackFaceCanvas();

  const humanFaceMale = new THREE.CanvasTexture(maleFaceCanvas);
  humanFaceMale.colorSpace = THREE.SRGBColorSpace;
  humanFaceMale.anisotropy = maxAniso;
  humanFaceMale.needsUpdate = true;

  const humanFaceFemale = new THREE.CanvasTexture(femaleFaceCanvas);
  humanFaceFemale.colorSpace = THREE.SRGBColorSpace;
  humanFaceFemale.anisotropy = maxAniso;
  humanFaceFemale.needsUpdate = true;

  hydrateAiFaceCanvas(UE5_MALE_FACE_URL, maleFaceCanvas, humanFaceMale, {
    x: 0.22,
    y: 0.2,
    w: 0.56,
    h: 0.64,
  });
  hydrateAiFaceCanvas(UE5_FEMALE_FACE_URL, femaleFaceCanvas, humanFaceFemale, {
    x: 0.2,
    y: 0.2,
    w: 0.6,
    h: 0.66,
  });

  // 15b. White Clown Joker Mask Texture (512x512)
  const [jmc, jmctx] = makeCanvas(512);
  jmctx.fillStyle = '#f4f7fb';
  jmctx.fillRect(0, 0, 512, 512);
  // Subtle porcelain shading & cheekbone depth
  const faceGlow = jmctx.createRadialGradient(256, 250, 30, 256, 260, 145);
  faceGlow.addColorStop(0, '#ffffff');
  faceGlow.addColorStop(0.75, '#eef2f7');
  faceGlow.addColorStop(1, '#cfd8e3');
  jmctx.fillStyle = faceGlow;
  jmctx.fillRect(140, 110, 232, 290);

  // Left eye (x=216, y=242): Blue diamond Joker paint
  jmctx.fillStyle = '#1d4ed8';
  jmctx.beginPath();
  jmctx.moveTo(216, 188);
  jmctx.lineTo(242, 240);
  jmctx.lineTo(216, 296);
  jmctx.lineTo(190, 240);
  jmctx.closePath();
  jmctx.fill();
  jmctx.strokeStyle = '#0f172a';
  jmctx.lineWidth = 2.5;
  jmctx.stroke();

  // Right eye (x=296, y=242): Black Joker paint
  jmctx.fillStyle = '#0a0b0e';
  jmctx.beginPath();
  jmctx.moveTo(296, 190);
  jmctx.lineTo(324, 238);
  jmctx.lineTo(296, 294);
  jmctx.lineTo(268, 242);
  jmctx.closePath();
  jmctx.fill();

  // Fierce eyes & arched brows inside mask sockets
  [216, 296].forEach((ex, idx) => {
    jmctx.fillStyle = '#090a0d';
    jmctx.beginPath();
    jmctx.ellipse(ex, 242, 16, 9, idx === 0 ? 0.08 : -0.08, 0, Math.PI * 2);
    jmctx.fill();
    jmctx.fillStyle = '#f8fafc';
    jmctx.beginPath();
    jmctx.ellipse(ex, 242, 11.5, 5.5, 0, 0, Math.PI * 2);
    jmctx.fill();
    jmctx.fillStyle = idx === 0 ? '#1e40af' : '#111827';
    jmctx.beginPath();
    jmctx.arc(ex, 242, 4.8, 0, Math.PI * 2);
    jmctx.fill();
    jmctx.fillStyle = '#020617';
    jmctx.beginPath();
    jmctx.arc(ex, 242, 2.3, 0, Math.PI * 2);
    jmctx.fill();
  });

  // Creepy wide smiling red Joker lips
  jmctx.fillStyle = '#b91c1c';
  jmctx.beginPath();
  jmctx.moveTo(198, 304);
  jmctx.quadraticCurveTo(256, 366, 314, 304);
  jmctx.quadraticCurveTo(256, 386, 198, 304);
  jmctx.closePath();
  jmctx.fill();

  jmctx.fillStyle = '#dc2626';
  jmctx.beginPath();
  jmctx.moveTo(208, 312);
  jmctx.quadraticCurveTo(256, 344, 304, 312);
  jmctx.quadraticCurveTo(256, 368, 208, 312);
  jmctx.closePath();
  jmctx.fill();

  // Creepy grin teeth line
  jmctx.fillStyle = '#f1f5f9';
  jmctx.beginPath();
  jmctx.moveTo(218, 322);
  jmctx.quadraticCurveTo(256, 352, 294, 322);
  jmctx.quadraticCurveTo(256, 336, 218, 322);
  jmctx.closePath();
  jmctx.fill();
  jmctx.strokeStyle = '#7f1d1d';
  jmctx.lineWidth = 2;
  jmctx.stroke();

  const humanJokerMask = new THREE.CanvasTexture(jmc);
  humanJokerMask.colorSpace = THREE.SRGBColorSpace;
  humanJokerMask.anisotropy = maxAniso;
  humanJokerMask.needsUpdate = true;

  // 15c. Glacier Crystal Ice Texture (256x256)
  const [gic, gictx] = makeCanvas(256);
  const iceGrad = gictx.createLinearGradient(0, 0, 256, 256);
  iceGrad.addColorStop(0, '#bae6fd');
  iceGrad.addColorStop(0.5, '#38bdf8');
  iceGrad.addColorStop(1, '#0284c7');
  gictx.fillStyle = iceGrad;
  gictx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 65; i++) {
    const x1 = Math.random() * 256;
    const y1 = Math.random() * 256;
    gictx.strokeStyle = i % 2 === 0 ? 'rgba(240,249,255,0.65)' : 'rgba(12,74,110,0.45)';
    gictx.lineWidth = 1 + (i % 2);
    gictx.beginPath();
    gictx.moveTo(x1, y1);
    gictx.lineTo(x1 + (Math.random() - 0.5) * 90, y1 + (Math.random() - 0.5) * 90);
    gictx.stroke();
  }
  const glacierIce = finalizeTexture(gic, maxAniso, 2, 2, true);

  // Seamless UE5 Human Body Skin Texture + Micro-Pore Normal Map (512x512)
  const [skc, skctx] = makeCanvas(512);
  skctx.fillStyle = '#f5ece4';
  skctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const v = 224 + Math.floor(Math.random() * 26);
    skctx.fillStyle = `rgb(${v},${v - 9},${v - 15})`;
    skctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  for (let i = 0; i < 45; i++) {
    const g = skctx.createRadialGradient(
      Math.random() * 512,
      Math.random() * 512,
      4,
      Math.random() * 512,
      Math.random() * 512,
      46
    );
    g.addColorStop(0, i % 2 === 0 ? 'rgba(214,164,146,0.16)' : 'rgba(255,244,236,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    skctx.fillStyle = g;
    skctx.fillRect(0, 0, 512, 512);
  }
  const humanSkin = finalizeTexture(skc, maxAniso, 2, 2, true);
  const humanSkinNormal = heightCanvasToNormal(skc, maxAniso, 2, 2, 1.4);

  const skinImg = new Image();
  skinImg.crossOrigin = 'anonymous';
  skinImg.onload = () => {
    skctx.drawImage(skinImg, 0, 0, 256, 256);
    const idata = skctx.getImageData(0, 0, 256, 256);
    const d = idata.data;
    // Normalize brightness toward pale neutral so skinColor tint produces exact Russian/Medium/Black tones
    for (let i = 0; i < d.length; i += 4) {
      d[i] = Math.min(255, Math.round(d[i] * 1.15));
      d[i + 1] = Math.min(255, Math.round(d[i + 1] * 1.24));
      d[i + 2] = Math.min(255, Math.round(d[i + 2] * 1.32));
    }
    skctx.putImageData(idata, 0, 0);
    humanSkin.needsUpdate = true;
  };
  skinImg.src = UE5_BODY_SKIN_URL;

  // 16. Military C-130 Aircraft Hull
  const [ahc, ahctx] = makeCanvas(512);
  ahctx.fillStyle = '#474f48';
  ahctx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 64) {
    for (let y = 0; y < 512; y += 64) {
      const shade = (x + y) % 128 === 0 ? 7 : -6;
      ahctx.fillStyle = `rgb(${71 + shade},${79 + shade},${72 + shade})`;
      ahctx.fillRect(x + 1, y + 1, 62, 62);
      ahctx.fillStyle = 'rgba(18,20,18,0.5)';
      for (let r = 8; r < 60; r += 12) {
        ahctx.fillRect(x + r, y + 4, 2, 2);
        ahctx.fillRect(x + r, y + 58, 2, 2);
      }
    }
  }
  ahctx.fillStyle = '#b45309';
  ahctx.fillRect(0, 240, 512, 14);
  ahctx.fillStyle = '#181a18';
  ahctx.fillRect(0, 254, 512, 6);
  const aircraftHull = finalizeTexture(ahc, maxAniso, 3, 2, true);

  // 17. Aged Interior Wood Floor (256x256)
  const [wfc, wfctx] = makeCanvas(256);
  wfctx.fillStyle = '#4f3a27';
  wfctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 64) {
      const ox = (y / 32) % 2 === 0 ? 0 : 32;
      const tone = Math.floor((Math.random() - 0.5) * 22);
      wfctx.fillStyle = `rgb(${78 + tone},${58 + tone},${38 + tone})`;
      wfctx.fillRect((x + ox) % 256, y + 1, 62, 30);
    }
  }
  const woodFloor = finalizeTexture(wfc, maxAniso, 4, 4, true);

  // 18. Old Weathered Wood Door Panel (256x256)
  const [dpc, dpctx] = makeCanvas(256);
  dpctx.fillStyle = '#47301e';
  dpctx.fillRect(0, 0, 256, 256);
  dpctx.strokeStyle = '#2d1c10';
  dpctx.lineWidth = 8;
  dpctx.strokeRect(24, 20, 208, 96);
  dpctx.strokeRect(24, 140, 208, 96);
  dpctx.fillStyle = '#9a7b38';
  dpctx.fillRect(204, 120, 18, 16);
  const doorPanel = finalizeTexture(dpc, maxAniso, 1, 1, true);

  // 19. Soft Dust / Snow Particle Sprite (64x64 RGBA)
  const [dc, dctx] = makeCanvas(64);
  const dgrad = dctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  dgrad.addColorStop(0, 'rgba(255,245,230,0.92)');
  dgrad.addColorStop(0.4, 'rgba(240,225,205,0.38)');
  dgrad.addColorStop(1, 'rgba(220,210,195,0)');
  dctx.fillStyle = dgrad;
  dctx.fillRect(0, 0, 64, 64);
  const dustParticle = new THREE.CanvasTexture(dc);
  dustParticle.colorSpace = THREE.SRGBColorSpace;
  dustParticle.needsUpdate = true;

  // 20. Soft Radial Contact Shadow
  const [sc, sctx] = makeCanvas(128);
  const grad = sctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.24)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = finalizeTexture(sc, 1, 1, 1, true);

  // 21. AI-Textured Military UAZ Body Paint + Derived Normal Map (512x512)
  const [upc, upctx] = makeCanvas(512);
  upctx.fillStyle = '#4b573b';
  upctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6000; i++) {
    const shade = Math.floor((Math.random() - 0.5) * 20);
    upctx.fillStyle = `rgb(${75 + shade},${87 + shade},${59 + shade})`;
    upctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  upctx.strokeStyle = 'rgba(20,24,16,0.55)';
  upctx.lineWidth = 3;
  upctx.strokeRect(4, 4, 504, 248);
  upctx.strokeRect(4, 260, 504, 248);
  const uazBodyPaint = finalizeTexture(upc, maxAniso, 2, 2, true);

  const [upnc, upnctx] = makeCanvas(256);
  upnctx.drawImage(upc, 0, 0, 256, 256);
  const uazBodyNormal = heightCanvasToNormal(upnc, maxAniso, 2, 2, 2.2);

  const uazPaintImg = new Image();
  uazPaintImg.crossOrigin = 'anonymous';
  uazPaintImg.onload = () => {
    upctx.drawImage(uazPaintImg, 0, 0, 512, 512);
    uazBodyPaint.needsUpdate = true;

    upnctx.drawImage(uazPaintImg, 0, 0, 256, 256);
    const derived = heightCanvasToNormal(upnc, maxAniso, 2, 2, 2.4);
    uazBodyNormal.image = derived.image;
    uazBodyNormal.needsUpdate = true;
  };
  uazPaintImg.src = UAZ_PAINT_URL;

  // 22. AI-Generated Car Mirror & Windshield Reflection Texture (512x512)
  const [umc, umctx] = makeCanvas(512);
  const mSky = umctx.createLinearGradient(0, 0, 0, 512);
  mSky.addColorStop(0, '#1d6ec9');
  mSky.addColorStop(0.55, '#8bc8f6');
  mSky.addColorStop(0.58, '#2d4726');
  mSky.addColorStop(1, '#7c6a4f');
  umctx.fillStyle = mSky;
  umctx.fillRect(0, 0, 512, 512);
  const uazMirrorGlass = finalizeTexture(umc, maxAniso, 1, 1, true);
  uazMirrorGlass.wrapS = THREE.ClampToEdgeWrapping;
  uazMirrorGlass.wrapT = THREE.ClampToEdgeWrapping;

  const uazMirrorImg = new Image();
  uazMirrorImg.crossOrigin = 'anonymous';
  uazMirrorImg.onload = () => {
    // Crop clean inner reflection without outer bezel edge
    umctx.drawImage(
      uazMirrorImg,
      uazMirrorImg.width * 0.08,
      uazMirrorImg.height * 0.08,
      uazMirrorImg.width * 0.84,
      uazMirrorImg.height * 0.84,
      0,
      0,
      512,
      512
    );
    uazMirrorGlass.needsUpdate = true;
  };
  uazMirrorImg.src = UAZ_MIRROR_URL;

  // 23. AI-Generated Car Headlight Crystal Lens Texture (512x512)
  const [uhc, uhctx] = makeCanvas(512);
  const hGlow = uhctx.createRadialGradient(256, 256, 18, 256, 256, 236);
  hGlow.addColorStop(0, '#ffffff');
  hGlow.addColorStop(0.45, '#fef3c7');
  hGlow.addColorStop(0.85, '#d4a652');
  hGlow.addColorStop(1, '#1f2326');
  uhctx.fillStyle = hGlow;
  uhctx.fillRect(0, 0, 512, 512);
  const uazHeadlight = finalizeTexture(uhc, maxAniso, 1, 1, true);
  uazHeadlight.wrapS = THREE.ClampToEdgeWrapping;
  uazHeadlight.wrapT = THREE.ClampToEdgeWrapping;

  const uazHeadImg = new Image();
  uazHeadImg.crossOrigin = 'anonymous';
  uazHeadImg.onload = () => {
    // Crop tightly onto the glowing circular headlight lens
    uhctx.drawImage(
      uazHeadImg,
      uazHeadImg.width * 0.1,
      uazHeadImg.height * 0.1,
      uazHeadImg.width * 0.8,
      uazHeadImg.height * 0.8,
      0,
      0,
      512,
      512
    );
    uazHeadlight.needsUpdate = true;
  };
  uazHeadImg.src = UAZ_HEADLIGHT_URL;

  // 24. Real Architectural House Marble & Stone Tiles PBR Sets (512x512 + Normals)
  const [hmc, hmctx] = makeCanvas(512);
  hmctx.fillStyle = '#f3efe9';
  hmctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 28; i++) {
    hmctx.strokeStyle = i % 3 === 0 ? 'rgba(130, 126, 120, 0.34)' : 'rgba(196, 178, 146, 0.25)';
    hmctx.lineWidth = 1.2 + (i % 3);
    hmctx.beginPath();
    let vx = Math.random() * 512;
    let vy = 0;
    hmctx.moveTo(vx, vy);
    for (let s = 0; s < 6; s++) {
      vx += (Math.random() - 0.5) * 90;
      vy += 88;
      hmctx.lineTo(vx, vy);
    }
    hmctx.stroke();
  }
  const houseMarble = finalizeTexture(hmc, maxAniso, 2, 2, true);
  const [hmnc, hmnctx] = makeCanvas(256);
  hmnctx.drawImage(hmc, 0, 0, 256, 256);
  const houseMarbleNormal = heightCanvasToNormal(hmnc, maxAniso, 2, 2, 1.4);

  const marbleImg = new Image();
  marbleImg.crossOrigin = 'anonymous';
  marbleImg.onload = () => {
    hmctx.drawImage(marbleImg, 0, 0, 512, 512);
    houseMarble.needsUpdate = true;
    hmnctx.drawImage(marbleImg, 0, 0, 256, 256);
    const derived = heightCanvasToNormal(hmnc, maxAniso, 2, 2, 1.5);
    houseMarbleNormal.image = derived.image;
    houseMarbleNormal.needsUpdate = true;
  };
  marbleImg.src = REAL_HOUSE_MARBLE_URL;

  const [htc, htctx] = makeCanvas(512);
  htctx.fillStyle = '#a89f93';
  htctx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++) {
    const y = row * 64;
    const offset = row % 2 === 0 ? 0 : 64;
    for (let col = -1; col < 5; col++) {
      const x = col * 128 + offset;
      const palette = ['#8f9498', '#b89674', '#a3917b', '#7f868c'];
      htctx.fillStyle = palette[(row + col + 8) % palette.length];
      htctx.fillRect(x + 3, y + 3, 122, 58);
    }
  }
  const houseTiles = finalizeTexture(htc, maxAniso, 3, 3, true);
  const [htnc, htnctx] = makeCanvas(256);
  htnctx.drawImage(htc, 0, 0, 256, 256);
  const houseTilesNormal = heightCanvasToNormal(htnc, maxAniso, 3, 3, 2.8);

  const tilesImg = new Image();
  tilesImg.crossOrigin = 'anonymous';
  tilesImg.onload = () => {
    htctx.drawImage(tilesImg, 0, 0, 512, 512);
    houseTiles.needsUpdate = true;
    htnctx.drawImage(tilesImg, 0, 0, 256, 256);
    const derived = heightCanvasToNormal(htnc, maxAniso, 3, 3, 2.9);
    houseTilesNormal.image = derived.image;
    houseTilesNormal.needsUpdate = true;
  };
  tilesImg.src = REAL_HOUSE_TILES_URL;

  return {
    grassDetail,
    terrainNormal,
    terrainRoughness,
    snowTerrain,
    snowNormal,
    mudRoad,
    mudRoadNormal,
    asphalt,
    concreteWall,
    concreteNormal,
    brickWall,
    metalHangar,
    woodCrate,
    bark,
    barkNormal,
    foliageAlpha,
    grassTuftAlpha,
    waterRipple,
    waterNormal,
    tacticalFabric,
    fabricNormal,
    casualStripedShirt,
    gunmetal,
    gunmetalNormal,
    walnutWood,
    fdeTan,
    humanFace: humanFaceMale,
    humanFaceMale,
    humanFaceFemale,
    humanJokerMask,
    glacierIce,
    humanSkin,
    humanSkinNormal,
    aircraftHull,
    woodFloor,
    doorPanel,
    dustParticle,
    contactShadow,
    uazBodyPaint,
    uazBodyNormal,
    uazMirrorGlass,
    uazHeadlight,
    houseMarble,
    houseMarbleNormal,
    houseTiles,
    houseTilesNormal,
  };
}

const customFaceTexCache = new Map<string, THREE.CanvasTexture>();

export function getCustomFaceTexture(
  gender: 'male' | 'female',
  face: CustomFaceSpec,
  hairHex: string
): THREE.CanvasTexture {
  const key = `${gender}:${face.id}:${hairHex}`;
  const cached = customFaceTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(512);
  ctx.fillStyle = '#f5ebe3';
  ctx.fillRect(0, 0, 512, 512);

  // Realistic soft skin contouring, fine dermal pores & cheek/forehead depth
  const skinGrad = ctx.createRadialGradient(256, 248, 28, 256, 260, 150);
  skinGrad.addColorStop(0, '#fff7f2');
  skinGrad.addColorStop(0.68, '#eed8c9');
  skinGrad.addColorStop(1, '#d4b5a2');
  ctx.fillStyle = skinGrad;
  ctx.fillRect(130, 110, 252, 290);

  for (let i = 0; i < 2200; i++) {
    const px = 148 + Math.random() * 216;
    const py = 138 + Math.random() * 246;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(175,118,96,0.08)' : 'rgba(255,246,238,0.12)';
    ctx.fillRect(px, py, 1.5, 1.5);
  }

  // Cheekbone subtle shadow & brow tension lines
  ctx.fillStyle = 'rgba(130, 76, 56, 0.16)';
  ctx.beginPath();
  ctx.ellipse(202, 285, 24, 14, -0.3, 0, Math.PI * 2);
  ctx.ellipse(310, 285, 24, 14, 0.3, 0, Math.PI * 2);
  ctx.fill();

  // Intense angry/stern brow furrow crease between eyes
  if (face.expression === 'angry' || face.expression === 'stern') {
    ctx.strokeStyle = 'rgba(110, 62, 46, 0.48)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(249, 214);
    ctx.lineTo(251, 232);
    ctx.moveTo(263, 214);
    ctx.lineTo(261, 232);
    ctx.stroke();
  }

  // Eyebrows (angry V-tilt vs stern vs calm)
  const browColor = face.id === 'face_rugged' ? '#582918' : hairHex;
  ctx.fillStyle = browColor;
  [214, 298].forEach((ex, idx) => {
    const isLeft = idx === 0;
    const tilt =
      face.expression === 'angry'
        ? isLeft
          ? 0.24
          : -0.24
        : face.expression === 'stern'
          ? isLeft
            ? 0.12
            : -0.12
          : isLeft
            ? -0.05
            : 0.05;
    ctx.save();
    ctx.translate(ex, face.expression === 'angry' ? 223 : 220);
    ctx.rotate(tilt);
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, gender === 'female' ? 3.8 : 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Under-eye shadow + sharp realistic eyes
  [214, 298].forEach((ex, idx) => {
    ctx.fillStyle = 'rgba(72, 46, 38, 0.26)';
    ctx.beginPath();
    ctx.ellipse(ex, 244, 19, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(ex, 244, 14.5, gender === 'female' ? 7.4 : 6.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Iris + Pupil + Catchlight
    ctx.fillStyle = face.eyeColor;
    ctx.beginPath();
    ctx.arc(ex, 244, 6.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#090a0d';
    ctx.beginPath();
    ctx.arc(ex, 244, 3.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + 2, 242, 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Upper eyelid crease
    ctx.strokeStyle = '#1f1612';
    ctx.lineWidth = gender === 'female' ? 2.6 : 2.1;
    ctx.beginPath();
    ctx.arc(ex, 246, 14, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();

    if (face.warPaint) {
      ctx.fillStyle = 'rgba(18, 20, 24, 0.82)';
      ctx.fillRect(ex - 16, 257, 32, 8);
      if (idx === 0) ctx.fillRect(ex - 12, 267, 24, 4);
    }
  });

  // Battle scar across left brow & cheek
  if (face.scar) {
    ctx.strokeStyle = 'rgba(138, 56, 52, 0.85)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(202, 198);
    ctx.lineTo(222, 276);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 224, 210, 0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(204, 198);
    ctx.lineTo(224, 276);
    ctx.stroke();
  }

  // Subtle nose bridge shadow & nostrils
  ctx.fillStyle = 'rgba(120, 74, 54, 0.22)';
  ctx.beginPath();
  ctx.ellipse(256, 294, 11, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(72, 42, 34, 0.45)';
  ctx.beginPath();
  ctx.arc(249, 296, 2.8, 0, Math.PI * 2);
  ctx.arc(263, 296, 2.8, 0, Math.PI * 2);
  ctx.fill();

  // Facial hair options (only prominent on male or rugged look)
  const beardTone = face.id === 'face_rugged' ? '#4a2214' : '#261c17';
  if (gender === 'male' && face.facialHair === 'beard') {
    // Full thick tactical beard + mustache
    ctx.fillStyle = 'rgba(54, 26, 16, 0.86)';
    ctx.beginPath();
    ctx.moveTo(186, 286);
    ctx.quadraticCurveTo(188, 378, 256, 398);
    ctx.quadraticCurveTo(324, 378, 326, 286);
    ctx.lineTo(312, 298);
    ctx.quadraticCurveTo(298, 336, 256, 336);
    ctx.quadraticCurveTo(214, 336, 200, 298);
    ctx.closePath();
    ctx.fill();

    // Textured beard bristles
    ctx.fillStyle = beardTone;
    for (let i = 0; i < 420; i++) {
      const bx = 194 + Math.random() * 124;
      const by = 296 + Math.random() * 94;
      const dist = Math.hypot((bx - 256) / 62, (by - 332) / 56);
      if (dist < 1.0 && !(by > 316 && by < 340 && Math.abs(bx - 256) < 22)) {
        ctx.fillRect(bx, by, 1.5, 3);
      }
    }

    // Mustache
    ctx.fillStyle = beardTone;
    ctx.beginPath();
    ctx.moveTo(222, 322);
    ctx.quadraticCurveTo(256, 306, 290, 322);
    ctx.quadraticCurveTo(256, 329, 222, 322);
    ctx.fill();
  } else if (gender === 'male' && face.facialHair === 'stubble') {
    ctx.fillStyle = 'rgba(32, 26, 24, 0.34)';
    ctx.beginPath();
    ctx.ellipse(256, 344, 62, 46, 0, 0, Math.PI);
    ctx.fill();
    for (let i = 0; i < 240; i++) {
      const bx = 200 + Math.random() * 112;
      const by = 304 + Math.random() * 78;
      ctx.fillStyle = 'rgba(28, 22, 18, 0.45)';
      ctx.fillRect(bx, by, 1.4, 2);
    }
  } else if (gender === 'male' && face.facialHair === 'goatee') {
    ctx.fillStyle = 'rgba(36, 24, 18, 0.85)';
    ctx.beginPath();
    ctx.ellipse(256, 358, 26, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(228, 321);
    ctx.quadraticCurveTo(256, 308, 284, 321);
    ctx.quadraticCurveTo(256, 328, 228, 321);
    ctx.fill();
  } else if (gender === 'male' && face.facialHair === 'mustache') {
    ctx.fillStyle = '#3c302a';
    ctx.beginPath();
    ctx.moveTo(214, 325);
    ctx.quadraticCurveTo(256, 302, 298, 325);
    ctx.quadraticCurveTo(256, 333, 214, 325);
    ctx.fill();
  }

  // Mouth / Lips (stern set vs calm)
  ctx.fillStyle = gender === 'female' ? '#b85c5a' : '#9c5c52';
  ctx.beginPath();
  ctx.ellipse(256, 331, 18, gender === 'female' ? 5.6 : 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(65, 32, 28, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (face.expression === 'angry') {
    ctx.moveTo(238, 333);
    ctx.quadraticCurveTo(256, 328, 274, 333);
  } else {
    ctx.moveTo(238, 331);
    ctx.lineTo(274, 331);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  customFaceTexCache.set(key, tex);
  return tex;
}
