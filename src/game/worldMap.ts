import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAP_HALF, MAP_SIZE, POIS, WATER_LEVEL } from './constants';
import { createVehicleModel } from './models';
import { WorldTextures } from './textures';
import {
  BuildingCollider,
  LootItem,
  MapId,
  ScopeLevel,
  VehicleType,
  WalkableSurface,
  WeaponId,
} from './types';

export interface DoorObject {
  id: string;
  hingeGroup: THREE.Group;
  x: number;
  z: number;
  baseY: number;
  closedYaw: number;
  openYaw: number;
  currentAngle: number;
  isOpen: boolean;
  manualCooldown: number;
  collider: BuildingCollider;
}

export interface VehicleEntity {
  id: string;
  type: VehicleType;
  label: string;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  driverId: number | null;
  animTime: number;
}

function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// Smooth analytical 8000x8000 compact island heightmap
export function getTerrainHeight(x: number, z: number): number {
  const nx = x / MAP_HALF;
  const nz = z / MAP_HALF;
  const radial = Math.sqrt(nx * nx + nz * nz);

  let h =
    Math.sin(x * 0.001) * Math.cos(z * 0.0011) * 30 +
    Math.sin(x * 0.0028 + 1.4) * Math.sin(z * 0.0024 + 0.7) * 14 +
    Math.cos(x * 0.0068 - z * 0.0062) * 4.2 +
    19;

  if (z < -1500) {
    const factor = Math.min(1, (-z - 1500) / 1450);
    h += factor * (40 + Math.sin(x * 0.002) * 16);
  }

  // Towering Pahadi Mountain Ranges & Tactical Sniper Ridges
  const mountainPeaks: [number, number, number, number][] = [
    [900, -2300, 720, 128],     // Stalber Northern Mountain
    [-2350, -300, 680, 118],    // Western Gorge Mountain
    [1250, 80, 560, 98],        // Central-East Sniper Pahadi
    [-900, 2150, 650, 112],     // Southern Sosnovka Cliff Peak
    [-1950, -2350, 760, 136],   // North-West Alpine Range
  ];
  for (let m = 0; m < mountainPeaks.length; m++) {
    const [mx, mz, mRad, mHeight] = mountainPeaks[m];
    const md = Math.hypot(x - mx, z - mz);
    if (md < mRad) {
      const t = 1 - md / mRad;
      const ridgeNoise =
        0.78 +
        0.22 * Math.sin(x * 0.0085 + m * 1.7) * Math.cos(z * 0.0082 - m) +
        0.12 * Math.cos((x + z) * 0.014);
      h += Math.pow(t, 1.55) * mHeight * ridgeNoise;
    }
  }

  const flattenPoi = (px: number, pz: number, radius: number, targetY: number) => {
    const d = Math.hypot(x - px, z - pz);
    if (d < radius) {
      const t = Math.max(0, 1 - d / radius);
      h = THREE.MathUtils.lerp(h, targetY, t * t);
    }
  };

  flattenPoi(-60, -720, 180, 18);
  flattenPoi(-430, -210, 520, 14);
  flattenPoi(640, -650, 440, 18);
  flattenPoi(160, 2240, 540, 10);
  flattenPoi(-215, -1500, 390, 15);
  flattenPoi(1640, -1570, 470, 13);
  flattenPoi(-1570, 310, 490, 15);
  flattenPoi(1770, 320, 390, 14);

  const riverCenterZ = 1240 + Math.sin(x * 0.0011) * 160;
  const distRiver = Math.abs(z - riverCenterZ);
  if (distRiver < 190) {
    const riverBlend = Math.cos((distRiver / 190) * (Math.PI * 0.5));
    h -= riverBlend * riverBlend * 34;
  }

  if (radial > 0.84) {
    const coast = (radial - 0.84) / 0.16;
    h -= coast * coast * 62;
  }

  return h;
}

export function getWalkableHeight(x: number, z: number): number {
  const terrainH = getTerrainHeight(x, z);
  if (x >= 145 && x <= 175 && z >= 1040 && z <= 1440) {
    const t = (z - 1040) / 400;
    const arch = Math.sin(t * Math.PI) * 5.8;
    const deckY = 11.0 + arch;
    return Math.max(terrainH, deckY);
  }
  return terrainH;
}

export function isWaterAt(x: number, z: number): boolean {
  if (x >= 145 && x <= 175 && z >= 1040 && z <= 1440) return false;
  return getTerrainHeight(x, z) < WATER_LEVEL - 0.3;
}

export interface WorldBuildResult {
  worldGroup: THREE.Group;
  colliders: BuildingCollider[];
  surfaces: WalkableSurface[];
  doors: DoorObject[];
  lootItems: LootItem[];
  vehicles: VehicleEntity[];
  treePositions: THREE.Vector3[];
  grassAnchorMesh: THREE.InstancedMesh;
  updateGrassAround: (px: number, pz: number, time: number) => void;
  waterMesh: THREE.Mesh;
  blueZoneMesh: THREE.Mesh;
  airdropGroup: THREE.Group;
}

export function buildWorld(
  scene: THREE.Scene,
  textures: WorldTextures,
  isSoftwareGl: boolean,
  mapId: MapId = 'erangel'
): WorldBuildResult {
  const isSnow = mapId === 'snow';
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const colliders: BuildingCollider[] = [];
  const surfaces: WalkableSurface[] = [];
  const doors: DoorObject[] = [];
  const lootItems: LootItem[] = [];
  const vehicles: VehicleEntity[] = [];
  const treePositions: THREE.Vector3[] = [];
  const houseBounds: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];

  // 1. 8000x8000 Realistic Sunlit Daytime Terrain with Mountains (Erangel Green vs Vikendi Snow)
  const segs = isSoftwareGl ? 175 : 290;
  const terrainGeo = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cSand = new THREE.Color(isSnow ? 0xbdc9d6 : 0xdfd1b2);
  const cGrass = new THREE.Color(isSnow ? 0xf2f7fb : 0xdde8cc);
  const cForest = new THREE.Color(isSnow ? 0xd8e5f0 : 0xb3c79b);
  const cRock = new THREE.Color(isSnow ? 0x93a0ad : 0xb5afa6);
  const cPeakSnow = new THREE.Color(0xe6ecf2);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = getTerrainHeight(vx, vz);
    posAttr.setY(i, vy);

    if (vy < 2.8) {
      tmpColor.copy(cSand);
    } else if (vy < 38) {
      const forestMask = Math.hypot(vx + 2750, vz + 1750) < 1100 ? 0.62 : 0.14;
      tmpColor.copy(cGrass).lerp(cForest, forestMask + hash2(vx, vz) * 0.2);
    } else if (vy < 118) {
      const rockT = Math.min(1, (vy - 38) / 48);
      tmpColor.copy(cForest).lerp(cRock, rockT);
    } else {
      const peakT = Math.min(1, (vy - 118) / 44);
      tmpColor.copy(cRock).lerp(cPeakSnow, peakT * 0.75);
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: isSnow ? textures.snowTerrain : textures.grassDetail,
    normalMap: isSnow ? textures.snowNormal : textures.terrainNormal,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: textures.terrainRoughness,
    roughness: isSnow ? 0.78 : 0.88,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = !isSoftwareGl;
  worldGroup.add(terrainMesh);

  // 2. Daytime River & Ocean Water Plane
  const waterGeo = new THREE.PlaneGeometry(MAP_SIZE + 3800, MAP_SIZE + 3800, 1, 1);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshStandardMaterial({
    map: textures.waterRipple,
    normalMap: textures.waterNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    color: isSnow ? 0x4b7794 : 0x265c73,
    roughness: isSnow ? 0.14 : 0.08,
    metalness: 0.68,
    transparent: true,
    opacity: 0.92,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = WATER_LEVEL;
  worldGroup.add(waterMesh);

  // 3. Cracked Asphalt Highways & Mud / Snow-dusted Roads
  const roadMat = new THREE.MeshStandardMaterial({
    color: isSnow ? 0xb4bec7 : 0xffffff,
    map: textures.asphalt,
    roughness: 0.86,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const mudRoadMat = new THREE.MeshStandardMaterial({
    color: isSnow ? 0xcad5df : 0xffffff,
    map: textures.mudRoad,
    normalMap: textures.mudRoadNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.94,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const buildRoadStrip = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    width = 20,
    isMud = false
  ) => {
    const dist = Math.hypot(x2 - x1, z2 - z1);
    const steps = Math.max(10, Math.floor(dist / 36));
    const angle = Math.atan2(x2 - x1, z2 - z1);
    const mat = isMud ? mudRoadMat : roadMat;
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const mx = THREE.MathUtils.lerp(x1, x2, (t0 + t1) * 0.5);
      const mz = THREE.MathUtils.lerp(z1, z2, (t0 + t1) * 0.5);
      if (getTerrainHeight(mx, mz) < 1.2) continue;
      const segLen = dist / steps + 1.6;
      const seg = new THREE.Mesh(new THREE.BoxGeometry(width, 0.28, segLen), mat);
      seg.position.set(mx, getTerrainHeight(mx, mz) + 0.14, mz);
      seg.rotation.y = angle;
      seg.receiveShadow = !isSoftwareGl;
      worldGroup.add(seg);
    }
  };

  buildRoadStrip(-430, -210, 640, -650, 20, false);
  buildRoadStrip(-430, -210, 160, 1040, 20, false);
  buildRoadStrip(160, 1440, 160, 2240, 22, false);
  buildRoadStrip(-430, -210, -1570, 310, 16, true);
  buildRoadStrip(640, -650, 1770, 320, 16, true);
  buildRoadStrip(-430, -210, -215, -1500, 16, true);
  buildRoadStrip(-215, -1500, 1640, -1570, 16, true);
  buildRoadStrip(640, -650, 1640, -1570, 15, true);
  buildRoadStrip(-1570, 310, -1840, -1170, 15, true);

  // 4. Sosnovka Steel Truss Bridge
  const bridgeGroup = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x3b444d,
    map: textures.metalHangar,
    metalness: 0.72,
    roughness: 0.42,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: isSnow ? 0xe5ebf1 : 0xd4d0c8,
    map: textures.concreteWall,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.88,
    metalness: 0.05,
  });

  const bridgeSegs = 14;
  for (let i = 0; i < bridgeSegs; i++) {
    const z0 = 1040 + (i / bridgeSegs) * 400;
    const z1 = 1040 + ((i + 1) / bridgeSegs) * 400;
    const zm = (z0 + z1) * 0.5;
    const y0 = getWalkableHeight(160, z0);
    const y1 = getWalkableHeight(160, z1);
    const ym = (y0 + y1) * 0.5;
    const pitch = Math.atan2(y1 - y0, z1 - z0);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(30, 1.2, 32), roadMat);
    deck.position.set(160, ym - 0.6, zm);
    deck.rotation.x = -pitch;
    deck.receiveShadow = !isSoftwareGl;
    bridgeGroup.add(deck);

    [-14.3, 14.3].forEach((rx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.45, 32), steelMat);
      rail.position.set(160 + rx, ym + 0.72, zm);
      rail.rotation.x = -pitch;
      bridgeGroup.add(rail);
    });

    if (i % 3 === 1) {
      [-10.5, 10.5].forEach((px) => {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(2.8, 28, 2.8), concreteMat);
        pier.position.set(160 + px, ym - 14, zm);
        bridgeGroup.add(pier);
      });
    }

    if (i >= 2 && i <= 11) {
      [-14.1, 14.1].forEach((tx) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.95, 10.0, 0.95), steelMat);
        post.position.set(160 + tx, ym + 4.9, zm);
        bridgeGroup.add(post);
      });
      const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(29.2, 0.95, 0.95), steelMat);
      crossBeam.position.set(160, ym + 9.8, zm);
      bridgeGroup.add(crossBeam);
    }
  }
  [1140, 1240, 1340].forEach((cz, idx) => {
    const cx = idx % 2 === 0 ? 154 : 166;
    const cy = getWalkableHeight(cx, cz);
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 2.1, 4.8),
      new THREE.MeshStandardMaterial({ map: textures.woodCrate, roughness: 0.86 })
    );
    crate.position.set(cx, cy + 1.05, cz);
    crate.castShadow = !isSoftwareGl;
    crate.receiveShadow = !isSoftwareGl;
    bridgeGroup.add(crate);
    colliders.push({
      minX: cx - 1.6,
      maxX: cx + 1.6,
      minZ: cz - 2.4,
      maxZ: cz + 2.4,
      minY: cy,
      maxY: cy + 2.2,
    });
  });
  worldGroup.add(bridgeGroup);

  // 5. Large High-Detail Houses & Compounds (Bigger interiors, detailed doors, windows, stairs, furniture)
  const brickMat = new THREE.MeshStandardMaterial({
    color: isSnow ? 0xd2d8de : 0xffffff,
    map: textures.brickWall,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.88,
    metalness: 0.04,
  });
  const marbleMat = new THREE.MeshPhysicalMaterial({
    color: isSnow ? 0xedf2f7 : 0xffffff,
    map: textures.houseMarble,
    normalMap: textures.houseMarbleNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.22,
    metalness: 0.06,
    clearcoat: 0.52,
    clearcoatRoughness: 0.18,
  });
  const tileMat = new THREE.MeshStandardMaterial({
    color: isSnow ? 0xd8e2ec : 0xffffff,
    map: textures.houseTiles,
    normalMap: textures.houseTilesNormal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughness: 0.56,
    metalness: 0.08,
  });
  const roofWeatheredMat = new THREE.MeshStandardMaterial({
    color: isSnow ? 0xeef4f9 : 0xffffff,
    map: isSnow ? textures.snowTerrain : textures.houseTiles,
    normalMap: isSnow ? textures.snowNormal : textures.houseTilesNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: isSnow ? 0.82 : 0.62,
    metalness: isSnow ? 0.05 : 0.08,
  });
  const hangarMat = new THREE.MeshStandardMaterial({
    color: isSnow ? 0xcad6e0 : 0xffffff,
    map: textures.metalHangar,
    roughness: 0.54,
    metalness: 0.62,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodCrate,
    roughness: 0.86,
    metalness: 0.04,
  });
  const woodFloorMat = new THREE.MeshStandardMaterial({
    map: textures.houseTiles,
    normalMap: textures.houseTilesNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.52,
    metalness: 0.06,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    map: textures.doorPanel,
    roughness: 0.72,
    metalness: 0.08,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xa38547,
    roughness: 0.35,
    metalness: 0.84,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x2b2018,
    roughness: 0.84,
    metalness: 0.04,
  });
  const windowGlassMat = new THREE.MeshPhysicalMaterial({
    color: isSnow ? 0x9bd2f2 : 0x6285a1,
    roughness: 0.12,
    metalness: 0.72,
    transparent: true,
    opacity: 0.62,
  });

  let lootCounter = 0;
  let doorCounter = 0;

  type ForcedLootKind = 'weapon' | 'scope' | 'grip' | 'medkit' | 'backpack' | 'ammo';

  const addLootSpot = (
    x: number,
    y: number,
    z: number,
    tier: 'high' | 'medium' | 'low',
    forced?: ForcedLootKind | boolean
  ) => {
    const r = hash2(x * 0.37 + lootCounter, z * 0.73 - lootCounter);
    lootCounter++;
    const id = `loot_${lootCounter}`;
    const kind: ForcedLootKind | null = forced === true ? 'weapon' : forced || null;

    if (kind === 'weapon' || (!kind && r < 0.34)) {
      const pool: WeaponId[] =
        tier === 'high'
          ? ['m416', 'scarl', 'akm', 'awm', 'ump', 'pistol', 'grenade']
          : ['m416', 'scarl', 'akm', 'ump', 'pistol', 'pan', 'grenade'];
      const wId = pool[Math.floor(hash2(x + 3 + lootCounter, z + 7) * pool.length)];
      lootItems.push({
        id,
        x,
        y,
        z,
        category: 'weapon',
        weaponId: wId,
        label: wId === 'scarl' ? 'SCAR-L' : wId.toUpperCase(),
        pickedUp: false,
      });
      const ammoMap: Record<WeaponId, '556' | '762' | '300mag' | '45acp' | '9mm' | 'none'> = {
        m416: '556',
        scarl: '556',
        akm: '762',
        awm: '300mag',
        ump: '45acp',
        pistol: '9mm',
        pan: 'none',
        grenade: 'none',
      };
      const aType = ammoMap[wId];
      if (aType !== 'none') {
        lootCounter++;
        lootItems.push({
          id: `loot_${lootCounter}`,
          x: x + 0.95,
          y,
          z: z + 0.5,
          category: 'ammo',
          ammoType: aType,
          amount: aType === '300mag' ? 15 : 45,
          label: `${aType.toUpperCase()} Ammo`,
          pickedUp: false,
        });
      }
    } else if (kind === 'scope' || (!kind && r < 0.48)) {
      const scopes: ScopeLevel[] = tier === 'high' ? [2, 4, 8] : [2, 4];
      const sc = scopes[Math.floor(hash2(x + 5 + lootCounter, z + 11) * scopes.length)];
      lootItems.push({
        id,
        x,
        y,
        z,
        category: 'scope',
        scopeLevel: sc,
        label: `${sc}x Scope`,
        pickedUp: false,
      });
    } else if (kind === 'grip' || (!kind && r < 0.6)) {
      const gType = hash2(x + lootCounter, z + 3) > 0.45 ? 'vertical' : 'angled';
      lootItems.push({
        id,
        x,
        y,
        z,
        category: 'grip',
        gripType: gType,
        label: gType === 'vertical' ? 'Vertical Grip' : 'Angled Grip',
        pickedUp: false,
      });
    } else if (kind === 'medkit' || (!kind && r < 0.76)) {
      const mr = hash2(x * 1.1 + lootCounter, z * 1.7);
      if (kind === 'medkit' || mr < 0.34) {
        lootItems.push({ id, x, y, z, category: 'medkit', amount: 1, label: 'Medkit', pickedUp: false });
      } else if (mr < 0.62) {
        lootItems.push({ id, x, y, z, category: 'firstaid', amount: 1, label: 'First Aid Kit', pickedUp: false });
      } else if (mr < 0.82) {
        lootItems.push({ id, x, y, z, category: 'bandage', amount: 3, label: 'Bandages x3', pickedUp: false });
      } else {
        lootItems.push({ id, x, y, z, category: 'energy', amount: 1, label: 'Energy Drink', pickedUp: false });
      }
    } else if (kind === 'backpack' || (!kind && r < 0.91)) {
      const ar = hash2(x * 2.1 + lootCounter, z * 0.9);
      const lvlRand = hash2(x * 3.1 + lootCounter, z * 4.3);
      const level: 1 | 2 | 3 =
        tier === 'high'
          ? lvlRand > 0.56
            ? 3
            : lvlRand > 0.2
              ? 2
              : 1
          : lvlRand > 0.78
            ? 3
            : lvlRand > 0.38
              ? 2
              : 1;
      if (kind === 'backpack' || ar < 0.45) {
        lootItems.push({ id, x, y, z, category: 'backpack', level, label: `Backpack Lv.${level}`, pickedUp: false });
      } else if (ar < 0.73) {
        lootItems.push({ id, x, y, z, category: 'vest', level, label: `Vest Lv.${level}`, pickedUp: false });
      } else {
        lootItems.push({ id, x, y, z, category: 'helmet', level, label: `Helmet Lv.${level}`, pickedUp: false });
      }
    } else {
      const ammos: ('556' | '762' | '45acp' | '9mm' | '300mag')[] = ['556', '762', '45acp', '9mm', '300mag'];
      const aType = ammos[Math.floor(hash2(x + 9 + lootCounter, z + 2) * ammos.length)];
      lootItems.push({
        id,
        x,
        y,
        z,
        category: 'ammo',
        ammoType: aType,
        amount: aType === '300mag' ? 12 : 45,
        label: `${aType.toUpperCase()} Ammo`,
        pickedUp: false,
      });
    }
  };

  const createHouse = (
    cx: number,
    cz: number,
    baseW: number,
    baseD: number,
    baseH: number,
    rotY: number,
    style: 'brick' | 'concrete' | 'hangar',
    tier: 'high' | 'medium' | 'low'
  ) => {
    const baseY = getTerrainHeight(cx, cz);
    if (baseY < 1.5) return;

    const isTwoStory = style !== 'hangar';
    const w = isTwoStory ? Math.max(22, baseW * 1.38) : baseW;
    const d = isTwoStory ? Math.max(19, baseD * 1.38) : baseD;
    const h1 = isTwoStory ? 4.2 : baseH;
    const floor1Y = 0.58;
    const floor2Y = floor1Y + h1; // 4.78m above baseY
    const h2 = 4.2;
    const totalH = isTwoStory ? h1 + h2 : baseH;

    const bGroup = new THREE.Group();
    bGroup.position.set(cx, baseY, cz);
    bGroup.rotation.y = rotY;

    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const localToWorld = (lx: number, lz: number): [number, number] => [
      cx + lx * cos + lz * sin,
      cz - lx * sin + lz * cos,
    ];

    const addLocalSurface = (
      lx0: number,
      lx1: number,
      lz0: number,
      lz1: number,
      yStartLocal: number,
      yEndLocal: number,
      localSlopeAxis?: 'x' | 'z'
    ) => {
      const p00 = localToWorld(lx0, lz0);
      const p10 = localToWorld(lx1, lz0);
      const p01 = localToWorld(lx0, lz1);
      const p11 = localToWorld(lx1, lz1);
      const minX = Math.min(p00[0], p10[0], p01[0], p11[0]);
      const maxX = Math.max(p00[0], p10[0], p01[0], p11[0]);
      const minZ = Math.min(p00[1], p10[1], p01[1], p11[1]);
      const maxZ = Math.max(p00[1], p10[1], p01[1], p11[1]);

      if (!localSlopeAxis || Math.abs(yStartLocal - yEndLocal) < 0.001) {
        surfaces.push({
          minX,
          maxX,
          minZ,
          maxZ,
          yStart: baseY + yStartLocal,
          yEnd: baseY + yStartLocal,
        });
        return;
      }

      const midX = (lx0 + lx1) * 0.5;
      const midZ = (lz0 + lz1) * 0.5;
      const [wx0, wz0] = localSlopeAxis === 'z' ? localToWorld(midX, lz0) : localToWorld(lx0, midZ);
      const [wx1, wz1] = localSlopeAxis === 'z' ? localToWorld(midX, lz1) : localToWorld(lx1, midZ);

      if (Math.abs(wx1 - wx0) >= Math.abs(wz1 - wz0)) {
        const swap = wx1 < wx0;
        surfaces.push({
          minX,
          maxX,
          minZ,
          maxZ,
          yStart: baseY + (swap ? yEndLocal : yStartLocal),
          yEnd: baseY + (swap ? yStartLocal : yEndLocal),
          axis: 'x',
        });
      } else {
        const swap = wz1 < wz0;
        surfaces.push({
          minX,
          maxX,
          minZ,
          maxZ,
          yStart: baseY + (swap ? yEndLocal : yStartLocal),
          yEnd: baseY + (swap ? yStartLocal : yEndLocal),
          axis: 'z',
        });
      }
    };

    const useMarbleFacade = style === 'concrete' && Math.abs(Math.round(cx + cz)) % 2 === 0;
    const wallMat =
      style === 'brick'
        ? tileMat
        : style === 'hangar'
          ? hangarMat
          : useMarbleFacade
            ? marbleMat
            : tileMat;
    const interiorFloorMat = style === 'concrete' ? marbleMat : woodFloorMat;
    const wallT = 0.65;
    const doorW = 2.95;
    const doorH = 3.05;

    // Ground Foundation & Smooth Marble Porch Entry Ramp
    const foundation = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.55, d + 1.2), marbleMat);
    foundation.position.y = 0.275;
    foundation.receiveShadow = !isSoftwareGl;
    bGroup.add(foundation);

    const step = new THREE.Mesh(new THREE.BoxGeometry(doorW + 2.2, 0.34, 1.9), marbleMat);
    step.position.set(0, 0.17, d * 0.5 + 0.95);
    bGroup.add(step);

    if (isTwoStory) {
      const innerFloor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.8, 0.08, d - 0.8), interiorFloorMat);
      innerFloor.position.y = floor1Y - 0.03;
      innerFloor.receiveShadow = !isSoftwareGl;
      bGroup.add(innerFloor);

      // Ground floor walkable surface + porch entry ramp
      addLocalSurface(-w * 0.5 + 0.35, w * 0.5 - 0.35, -d * 0.5 + 0.35, d * 0.5 + 0.1, floor1Y, floor1Y);
      addLocalSurface(-doorW * 0.65, doorW * 0.65, d * 0.5 + 1.9, d * 0.5 + 0.1, 0.0, floor1Y, 'z');
    } else {
      addLocalSurface(-w * 0.5 + 0.35, w * 0.5 - 0.35, -d * 0.5 + 0.35, d * 0.5 + 0.1, 0.55, 0.55);
      addLocalSurface(-doorW * 0.65, doorW * 0.65, d * 0.5 + 1.9, d * 0.5 + 0.1, 0.0, 0.55, 'z');
    }

    const addWall = (lx: number, ly: number, lz: number, sx: number, sy: number, sz: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), wallMat);
      m.position.set(lx, ly, lz);
      m.castShadow = !isSoftwareGl;
      m.receiveShadow = !isSoftwareGl;
      bGroup.add(m);

      const [wx, wz] = localToWorld(lx, lz);
      const rx = Math.abs(sx * cos) + Math.abs(sz * sin);
      const rz = Math.abs(sx * sin) + Math.abs(sz * cos);
      colliders.push({
        minX: wx - rx * 0.5,
        maxX: wx + rx * 0.5,
        minZ: wz - rz * 0.5,
        maxZ: wz + rz * 0.5,
        minY: baseY + ly - sy * 0.5,
        maxY: baseY + ly + sy * 0.5,
      });
    };

    const addDoorwayWallSpan = (
      xStart: number,
      xEnd: number,
      lz: number,
      floorBaseY: number,
      wallH: number,
      addDoorLeaf: boolean,
      doorOpenInward = true
    ) => {
      const spanLen = xEnd - xStart;
      const center = (xStart + xEnd) * 0.5;
      const sideLen = (spanLen - doorW) * 0.5;
      if (sideLen > 0.35) {
        addWall(xStart + sideLen * 0.5, floorBaseY + wallH * 0.5, lz, sideLen, wallH, wallT);
        addWall(xEnd - sideLen * 0.5, floorBaseY + wallH * 0.5, lz, sideLen, wallH, wallT);
      }
      const lintelH = Math.max(0.45, wallH - doorH);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorW, lintelH, wallT), wallMat);
      lintel.position.set(center, floorBaseY + doorH + lintelH * 0.5, lz);
      lintel.castShadow = !isSoftwareGl;
      lintel.receiveShadow = !isSoftwareGl;
      bGroup.add(lintel);

      [-doorW * 0.5 + 0.09, doorW * 0.5 - 0.09].forEach((jx) => {
        const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.16, doorH, wallT + 0.1), trimMat);
        jamb.position.set(center + jx, floorBaseY + doorH * 0.5, lz);
        bGroup.add(jamb);
      });

      if (addDoorLeaf) {
        doorCounter++;
        const doorId = `door_${doorCounter}`;
        const hingeGroup = new THREE.Group();
        hingeGroup.position.set(center - doorW * 0.5 + 0.16, floorBaseY, lz);

        const leafW = doorW - 0.32;
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, doorH - 0.08, 0.14), doorMat);
        leaf.position.set(leafW * 0.5, (doorH - 0.08) * 0.5, 0);
        leaf.castShadow = !isSoftwareGl;
        leaf.receiveShadow = !isSoftwareGl;

        const handleBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.26), brassMat);
        handleBar.position.set(leafW - 0.26, 1.18, 0);
        hingeGroup.add(leaf, handleBar);
        bGroup.add(hingeGroup);

        const [dwx, dwz] = localToWorld(center, lz);
        const drx = Math.abs(doorW * cos) + Math.abs(wallT * sin);
        const drz = Math.abs(doorW * sin) + Math.abs(wallT * cos);

        const doorCollider: BuildingCollider = {
          minX: dwx - drx * 0.5,
          maxX: dwx + drx * 0.5,
          minZ: dwz - drz * 0.5,
          maxZ: dwz + drz * 0.5,
          minY: baseY + floorBaseY,
          maxY: baseY + floorBaseY + doorH,
          disabled: false,
        };
        colliders.push(doorCollider);

        doors.push({
          id: doorId,
          hingeGroup,
          x: dwx,
          z: dwz,
          baseY: baseY + floorBaseY,
          closedYaw: 0,
          openYaw: doorOpenInward ? -Math.PI * 0.48 : Math.PI * 0.48,
          currentAngle: 0,
          isOpen: false,
          manualCooldown: 0,
          collider: doorCollider,
        });
      }
    };

    // Exterior Perimeter Walls (full height for 2-story)
    addWall(0, floor1Y + totalH * 0.5, -d * 0.5 + wallT * 0.5, w, totalH, wallT);
    addWall(-w * 0.5 + wallT * 0.5, floor1Y + totalH * 0.5, 0, wallT, totalH, d - wallT * 2);
    addWall(w * 0.5 - wallT * 0.5, floor1Y + totalH * 0.5, 0, wallT, totalH, d - wallT * 2);

    if (isTwoStory) {
      // Front wall: doorway downstairs + solid wall upstairs above doorway
      addDoorwayWallSpan(-w * 0.5, w * 0.5, d * 0.5 - wallT * 0.5, floor1Y, h1, true, true);
      addWall(0, floor2Y + h2 * 0.5, d * 0.5 - wallT * 0.5, w, h2, wallT);

      // Interior Staircase along the left interior side leading to Upstairs Room
      const stairW = 2.9;
      const stairX0 = -w * 0.5 + wallT + 0.12;
      const stairX1 = stairX0 + stairW;
      const stairMidX = (stairX0 + stairX1) * 0.5;
      const stairZStart = d * 0.27;
      const stairZEnd = -d * 0.28;
      const stepCount = 14;

      for (let s = 0; s < stepCount; s++) {
        const t = (s + 0.5) / stepCount;
        const stepZ = THREE.MathUtils.lerp(stairZStart, stairZEnd, t);
        const stepTopY = THREE.MathUtils.lerp(floor1Y, floor2Y, (s + 1) / stepCount);
        const stepDepth = (stairZStart - stairZEnd) / stepCount + 0.08;
        const stepH = stepTopY - floor1Y;
        const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(stairW, stepH, stepDepth), marbleMat);
        stepMesh.position.set(stairMidX, floor1Y + stepH * 0.5, stepZ);
        stepMesh.castShadow = !isSoftwareGl;
        stepMesh.receiveShadow = !isSoftwareGl;
        bGroup.add(stepMesh);
      }

      // Staircase inclined handrail on inner side
      const runLen = stairZStart - stairZEnd;
      const riseLen = floor2Y - floor1Y;
      const railLen = Math.hypot(runLen, riseLen);
      const railPitch = Math.atan2(riseLen, runLen);
      const stairRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, railLen), trimMat);
      stairRail.position.set(stairX1 + 0.04, (floor1Y + floor2Y) * 0.5 + 0.95, (stairZStart + stairZEnd) * 0.5);
      stairRail.rotation.x = railPitch;
      bGroup.add(stairRail);

      // Walkable sloped ramp surface for the staircase
      addLocalSurface(stairX0, stairX1 + 0.15, stairZStart + 0.35, stairZEnd - 0.15, floor1Y, floor2Y, 'z');

      // 2nd Floor Slab split around the stairwell cutout
      const holeMinX = -w * 0.5 + wallT;
      const holeMaxX = stairX1 + 0.22;
      const holeMinZ = stairZEnd - 0.05;
      const holeMaxZ = stairZStart + 0.75;
      const slabT = 0.38;

      const addFloorSlab = (fx0: number, fx1: number, fz0: number, fz1: number) => {
        const sw = fx1 - fx0;
        const sd = fz1 - fz0;
        if (sw < 0.4 || sd < 0.4) return;
        const fcx = (fx0 + fx1) * 0.5;
        const fcz = (fz0 + fz1) * 0.5;
        const slabMesh = new THREE.Mesh(new THREE.BoxGeometry(sw, slabT, sd), marbleMat);
        slabMesh.position.set(fcx, floor2Y - slabT * 0.5, fcz);
        slabMesh.castShadow = !isSoftwareGl;
        slabMesh.receiveShadow = !isSoftwareGl;
        bGroup.add(slabMesh);

        const woodCap = new THREE.Mesh(new THREE.BoxGeometry(sw - 0.05, 0.04, sd - 0.05), interiorFloorMat);
        woodCap.position.set(fcx, floor2Y - 0.01, fcz);
        woodCap.receiveShadow = !isSoftwareGl;
        bGroup.add(woodCap);

        const [wx, wz] = localToWorld(fcx, fcz);
        const rx = Math.abs(sw * cos) + Math.abs(sd * sin);
        const rz = Math.abs(sw * sin) + Math.abs(sd * cos);
        colliders.push({
          minX: wx - rx * 0.5,
          maxX: wx + rx * 0.5,
          minZ: wz - rz * 0.5,
          maxZ: wz + rz * 0.5,
          minY: baseY + floor2Y - slabT,
          maxY: baseY + floor2Y,
          isFloor: true,
        });
        addLocalSurface(fx0, fx1, fz0, fz1, floor2Y, floor2Y);
      };

      // Right main 2nd-floor deck + Back stair landing + Front-left balcony area
      addFloorSlab(holeMaxX, w * 0.5 - wallT * 0.5, -d * 0.5 + wallT * 0.5, d * 0.5 - wallT * 0.5);
      addFloorSlab(holeMinX, holeMaxX, -d * 0.5 + wallT * 0.5, holeMinZ);
      addFloorSlab(holeMinX, holeMaxX, holeMaxZ, d * 0.5 - wallT * 0.5);

      // Safety railing around stairwell opening upstairs
      addWall(holeMaxX + 0.08, floor2Y + 0.52, (holeMinZ + holeMaxZ) * 0.5, 0.16, 1.04, holeMaxZ - holeMinZ);
      addWall((holeMinX + holeMaxX) * 0.5, floor2Y + 0.52, holeMaxZ + 0.08, holeMaxX - holeMinX, 1.04, 0.16);

      // Ground floor & Upstairs interior partition walls (leaving stair lane clear!)
      addDoorwayWallSpan(holeMaxX + 0.25, w * 0.5 - wallT, -0.6, floor1Y, h1 - slabT, true, false);
      addDoorwayWallSpan(holeMaxX + 0.25, w * 0.5 - wallT, -0.6, floor2Y, h2, true, false);
    } else {
      addDoorwayWallSpan(-w * 0.5, w * 0.5, d * 0.5 - wallT * 0.5, 0.52, baseH, false, true);
    }

    // High-Graphic Roof & Marble/Tile Architectural Trim
    const roofY = floor1Y + totalH;
    if (style === 'brick') {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 1.1, 0.55, d + 1.1), marbleMat);
      slab.position.y = roofY + 0.26;
      slab.castShadow = !isSoftwareGl;
      slab.receiveShadow = !isSoftwareGl;
      const pitched = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 3.2, 4), roofWeatheredMat);
      pitched.rotation.y = Math.PI / 4;
      pitched.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
      pitched.position.y = roofY + 2.05;
      pitched.castShadow = !isSoftwareGl;
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.6, 1.3), brickMat);
      chimney.position.set(w * 0.28, roofY + 2.4, -d * 0.22);
      chimney.castShadow = !isSoftwareGl;
      bGroup.add(slab, pitched, chimney);
    } else if (style === 'hangar') {
      const arch = new THREE.Mesh(
        new THREE.CylinderGeometry(w * 0.5, w * 0.5, d, 14, 1, false, 0, Math.PI),
        hangarMat
      );
      arch.rotation.z = Math.PI / 2;
      arch.rotation.y = Math.PI / 2;
      arch.position.y = roofY - 0.05;
      arch.castShadow = !isSoftwareGl;
      bGroup.add(arch);
    } else {
      const flatRoof = new THREE.Mesh(
        new THREE.BoxGeometry(w + 1.1, 0.65, d + 1.1),
        isSnow ? roofWeatheredMat : tileMat
      );
      flatRoof.position.y = roofY + 0.32;
      flatRoof.castShadow = !isSoftwareGl;
      flatRoof.receiveShadow = !isSoftwareGl;
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.65, 0.45), marbleMat);
      parapet.position.set(0, roofY + 0.9, d * 0.5 + 0.2);
      const vent = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.2, 1.9), steelMat);
      vent.position.set(-w * 0.22, roofY + 1.15, -d * 0.15);
      bGroup.add(flatRoof, parapet, vent);
    }

    // Ground Floor + Upstairs Interior Furniture
    const addFurnitureSet = (fy: number) => {
      const tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.16, 1.35), marbleMat);
      tableTop.position.set(w * 0.28, fy + 0.86, -d * 0.28);
      const tableLegL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.86, 1.1), trimMat);
      tableLegL.position.set(w * 0.28 - 1.1, fy + 0.43, -d * 0.28);
      const tableLegR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.86, 1.1), trimMat);
      tableLegR.position.set(w * 0.28 + 1.1, fy + 0.43, -d * 0.28);
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.25, 1.65), woodMat);
      crate.position.set(w * 0.3, fy + 0.625, d * 0.26);
      const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.52, 1.45), woodMat);
      bedFrame.position.set(w * 0.04, fy + 0.26, -d * 0.3);
      bGroup.add(tableTop, tableLegL, tableLegR, crate, bedFrame);
    };
    addFurnitureSet(floor1Y);
    if (isTwoStory) addFurnitureSet(floor2Y);

    // Architectural Windows on Ground Floor AND Upstairs
    if (isTwoStory) {
      const winLevels = [floor1Y + 2.2, floor2Y + 2.2];
      winLevels.forEach((wy) => {
        [-w * 0.26, w * 0.26].forEach((wx) => {
          const frame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.85, 0.2), trimMat);
          frame.position.set(wx, wy, -d * 0.5 - 0.02);
          const glass = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.45, 0.24), windowGlassMat);
          glass.position.set(wx, wy, -d * 0.5 - 0.02);
          const sill = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.18, 0.42), marbleMat);
          sill.position.set(wx, wy - 0.96, -d * 0.5 - 0.12);
          bGroup.add(frame, glass, sill);

          const fFrame = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.75, 0.2), trimMat);
          fFrame.position.set(wx, wy, d * 0.5 + 0.02);
          const fGlass = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.35, 0.24), windowGlassMat);
          fGlass.position.set(wx, wy, d * 0.5 + 0.02);
          bGroup.add(fFrame, fGlass);
        });
      });
    }

    worldGroup.add(bGroup);

    const bw = Math.abs(w * cos) + Math.abs(d * sin);
    const bd = Math.abs(w * sin) + Math.abs(d * cos);
    houseBounds.push({
      minX: cx - bw * 0.5 - 3,
      maxX: cx + bw * 0.5 + 3,
      minZ: cz - bd * 0.5 - 3,
      maxZ: cz + bd * 0.5 + 3,
    });

    // Ground Floor Guaranteed Loot: Gun + Ammo, Scope, Grip, Medkit, Backpack/Armor
    const groundBlueprint: [number, number, ForcedLootKind][] = [
      [w * 0.16, -d * 0.22, 'weapon'],
      [w * 0.24, d * 0.2, 'scope'],
      [-w * 0.08, -d * 0.26, 'grip'],
      [w * 0.04, d * 0.24, 'medkit'],
      [w * 0.28, -d * 0.02, 'backpack'],
      [-w * 0.22, d * 0.26, 'ammo'],
    ];
    const groundCount = tier === 'high' ? 6 : 5;
    for (let i = 0; i < groundCount; i++) {
      const [gx, gz, kind] = groundBlueprint[i];
      const [wx, wz] = localToWorld(gx, gz);
      addLootSpot(wx, baseY + floor1Y + 0.06, wz, tier, kind);
    }

    // Upstairs Room Loot (guaranteed Gun + Ammo, Backpack/Armor, Meds/Scope/Grip!)
    if (isTwoStory) {
      const upstairsSpots: [number, number, ForcedLootKind | undefined][] = [
        [w * 0.2, -d * 0.24, 'weapon'],
        [w * 0.18, d * 0.22, 'backpack'],
        [-w * 0.15, -d * 0.36, undefined],
      ];
      upstairsSpots.forEach(([ux, uz, forceKind]) => {
        const [wx, wz] = localToWorld(ux, uz);
        addLootSpot(wx, baseY + floor2Y + 0.06, wz, tier, forceKind);
      });
    }
  };

  // --- POCHINKI CITY (-430, -210): 18 Dense Clustered Houses ---
  const pochinkiLayout = [
    [-745, -420, 15, 13, 6.2, 0],
    [-700, -420, 15, 13, 6.4, 0],
    [-600, -420, 15, 13, 6.2, Math.PI],
    [-555, -420, 15, 13, 6.4, Math.PI],
    [-745, -365, 15, 13, 6.2, Math.PI / 2],
    [-700, -365, 15, 13, 6.4, -Math.PI / 2],
    [-600, -365, 15, 13, 6.8, Math.PI / 2],
    [-555, -365, 15, 13, 6.2, -Math.PI / 2],
    [-745, -275, 15, 13, 6.2, Math.PI / 2],
    [-700, -275, 15, 13, 6.5, -Math.PI / 2],
    [-600, -275, 15, 13, 6.4, Math.PI / 2],
    [-555, -275, 15, 13, 6.2, -Math.PI / 2],
    [-745, -220, 15, 13, 6.2, Math.PI],
    [-700, -220, 15, 13, 6.4, Math.PI],
    [-600, -220, 15, 13, 6.4, 0],
    [-555, -220, 15, 13, 6.2, 0],
    [-650, -485, 16, 13, 6.6, 0],
    [-650, -155, 16, 13, 6.6, Math.PI],
  ];
  pochinkiLayout.forEach(([x, z, w, d, h, rot]) => {
    createHouse(x + 220, z + 110, w, d, h, rot, 'brick', 'high');
  });

  // --- SCHOOL CAMPUS + APARTMENTS (640, -650): 11 Buildings ---
  createHouse(640, -730, 36, 17, 8.8, 0, 'concrete', 'high');
  createHouse(585, -650, 17, 30, 7.8, Math.PI / 2, 'concrete', 'high');
  createHouse(695, -650, 17, 30, 7.8, -Math.PI / 2, 'concrete', 'high');
  createHouse(640, -575, 26, 17, 7.4, Math.PI, 'concrete', 'high');
  [
    [890, -835, 0],
    [935, -835, 0],
    [980, -835, Math.PI],
    [1025, -835, Math.PI],
    [1090, -1030, -Math.PI / 2],
    [1090, -980, -Math.PI / 2],
    [1090, -930, -Math.PI / 2],
  ].forEach(([ax, az, rot]) => {
    createHouse(ax - 320, az + 330, 15, 13, 6.6, rot, 'brick', 'high');
  });

  // --- GEORGOPOL PORT & APARTMENTS (-1570, 310): 12 Dense Buildings ---
  [
    [-2440, 380, 'concrete', 0],
    [-2395, 380, 'brick', 0],
    [-2350, 380, 'concrete', 0],
    [-2305, 380, 'brick', 0],
    [-2440, 460, 'hangar', Math.PI / 2],
    [-2395, 460, 'brick', Math.PI],
    [-2305, 460, 'concrete', Math.PI],
    [-2260, 460, 'hangar', -Math.PI / 2],
    [-2440, 540, 'brick', Math.PI],
    [-2395, 540, 'concrete', Math.PI],
    [-2350, 540, 'brick', 0],
    [-2305, 540, 'concrete', 0],
  ].forEach(([gx, gz, style, rot]) => {
    createHouse((gx as number) + 780, (gz as number) - 150, 16, 13, 6.4, rot as number, style as 'brick' | 'concrete' | 'hangar', 'high');
  });

  // --- MILITARY BASE (160, 2240): Hangars & Barracks ---
  createHouse(85, 2190, 26, 36, 8.4, 0, 'hangar', 'high');
  createHouse(160, 2190, 26, 36, 8.4, 0, 'hangar', 'high');
  createHouse(235, 2190, 26, 36, 8.4, 0, 'hangar', 'high');
  createHouse(95, 2305, 18, 14, 6.4, Math.PI, 'concrete', 'high');
  createHouse(160, 2305, 18, 14, 6.4, Math.PI, 'concrete', 'high');
  createHouse(225, 2305, 18, 14, 6.4, Math.PI, 'concrete', 'high');
  createHouse(105, 2105, 20, 14, 6.6, 0, 'concrete', 'high');
  createHouse(215, 2105, 20, 14, 6.6, 0, 'concrete', 'high');

  const radarBaseY = getTerrainHeight(305, 2245);
  const radarTower = new THREE.Group();
  radarTower.position.set(305, radarBaseY, 2245);
  const towerPillar = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 3.4, 38, 8), steelMat);
  towerPillar.position.y = 19;
  const radarDish = new THREE.Mesh(
    new THREE.SphereGeometry(6.5, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45),
    concreteMat
  );
  radarDish.position.y = 39;
  radarDish.rotation.x = 0.6;
  radarTower.add(towerPillar, radarDish);
  worldGroup.add(radarTower);

  // --- YASNAYA, ROZHOK, EASTERN FARM & CLOSE ROADSIDE COMPOUND CLUSTERS ---
  const shiftedClusters: {
    dx: number;
    dz: number;
    items: readonly [number, number, 'brick' | 'concrete' | 'hangar', 'high' | 'medium' | 'low'][];
  }[] = [
    // Yasnaya Polyana (2450,-2350 -> 1640,-1570)
    {
      dx: -810,
      dz: 780,
      items: [
        [2375, -2420, 'brick', 'high'],
        [2425, -2420, 'concrete', 'high'],
        [2475, -2420, 'brick', 'high'],
        [2525, -2420, 'concrete', 'high'],
        [2375, -2350, 'concrete', 'high'],
        [2525, -2350, 'brick', 'high'],
        [2375, -2280, 'brick', 'high'],
        [2425, -2280, 'concrete', 'high'],
        [2475, -2280, 'brick', 'high'],
        [2525, -2280, 'concrete', 'high'],
      ],
    },
    // Rozhok (-320,-2250 -> -215,-1500)
    {
      dx: 105,
      dz: 750,
      items: [
        [-400, -2300, 'brick', 'medium'],
        [-350, -2300, 'concrete', 'medium'],
        [-300, -2300, 'brick', 'medium'],
        [-250, -2300, 'concrete', 'medium'],
        [-395, -2205, 'brick', 'medium'],
        [-345, -2205, 'concrete', 'medium'],
        [-295, -2205, 'brick', 'medium'],
        [-245, -2205, 'concrete', 'medium'],
        [-460, -2250, 'hangar', 'medium'],
        [-185, -2250, 'brick', 'medium'],
      ],
    },
    // Eastern Farm (2650,480 -> 1770,320)
    {
      dx: -880,
      dz: -160,
      items: [
        [2590, 420, 'brick', 'medium'],
        [2645, 420, 'hangar', 'medium'],
        [2700, 420, 'brick', 'medium'],
        [2590, 505, 'concrete', 'medium'],
        [2645, 505, 'brick', 'medium'],
        [2700, 505, 'concrete', 'medium'],
        [2550, 580, 'brick', 'medium'],
        [2645, 580, 'concrete', 'medium'],
        [2740, 580, 'brick', 'medium'],
      ],
    },
    // Compact valley & foothill roadside compound clusters
    {
      dx: 0,
      dz: 0,
      items: [
        [-1145, -975, 'brick', 'medium'],
        [-1095, -975, 'concrete', 'medium'],
        [-1120, -910, 'brick', 'medium'],
        [1085, -1110, 'brick', 'medium'],
        [1135, -1110, 'concrete', 'medium'],
        [1110, -1045, 'brick', 'medium'],
        [-1655, 1635, 'concrete', 'medium'],
        [-1605, 1635, 'brick', 'medium'],
        [-1630, 1705, 'concrete', 'medium'],
        [1435, 1910, 'brick', 'medium'],
        [1485, 1910, 'concrete', 'medium'],
        [1460, 1975, 'brick', 'medium'],
        [-750, 540, 'brick', 'medium'],
        [-700, 540, 'concrete', 'medium'],
        [-725, 605, 'brick', 'medium'],
        [735, 450, 'brick', 'medium'],
        [785, 450, 'concrete', 'medium'],
        [760, 515, 'brick', 'medium'],
        [-205, -905, 'concrete', 'medium'],
        [-155, -905, 'brick', 'medium'],
        [-180, -840, 'concrete', 'medium'],
        [830, -95, 'brick', 'medium'],
        [880, -95, 'concrete', 'medium'],
        [855, -30, 'brick', 'medium'],
        [-1315, -375, 'brick', 'medium'],
        [-1265, -375, 'concrete', 'medium'],
        [-1290, -310, 'brick', 'medium'],
        [-2450, -2075, 'brick', 'medium'],
        [-2400, -2075, 'concrete', 'medium'],
        [2370, -975, 'concrete', 'medium'],
        [2420, -975, 'brick', 'medium'],
        [-2185, 2175, 'brick', 'medium'],
        [-2135, 2175, 'concrete', 'medium'],
        [-635, -315, 'brick', 'high'],
        [-585, -315, 'concrete', 'high'],
        [-610, -250, 'brick', 'medium'],
        [-265, -80, 'concrete', 'high'],
        [-215, -80, 'brick', 'high'],
        [-975, -185, 'brick', 'medium'],
        [-925, -185, 'concrete', 'medium'],
        [-950, -120, 'brick', 'medium'],
        [145, -345, 'brick', 'high'],
        [195, -345, 'concrete', 'high'],
        [170, -280, 'brick', 'medium'],
        [750, -1930, 'brick', 'high'],
        [800, -1930, 'concrete', 'high'],
        [1045, -80, 'concrete', 'high'],
        [1095, -80, 'brick', 'medium'],
        [-2050, -160, 'brick', 'medium'],
        [-2000, -160, 'concrete', 'medium'],
        [-770, 1820, 'brick', 'high'],
        [-720, 1820, 'concrete', 'high'],
        [-750, -1910, 'brick', 'medium'],
        [-700, -1910, 'concrete', 'medium'],
        [415, -1975, 'concrete', 'medium'],
        [465, -1975, 'brick', 'medium'],
        [-560, 830, 'brick', 'medium'],
        [-510, 830, 'concrete', 'medium'],
        [990, 950, 'concrete', 'medium'],
        [1040, 950, 'brick', 'medium'],
        [2175, 1125, 'brick', 'medium'],
        [2225, 1125, 'concrete', 'medium'],
        [-1775, 770, 'concrete', 'medium'],
        [-1725, 770, 'brick', 'medium'],
      ],
    },
  ];

  let compIdx = 0;
  shiftedClusters.forEach((cluster) => {
    cluster.items.forEach(([x, z, style, tier]) => {
      const rot = (compIdx % 4) * (Math.PI / 2);
      compIdx++;
      createHouse(x + cluster.dx, z + cluster.dz, 15, 13, 6.0, rot, style, tier);
    });
  });

  // Open Lobby Clearing (-60, -720) kept clean with distant mountains & trees in view

  // 6. Photorealistic Branching Trees (Lush Dense Groves & Roadside Foliage)
  const maxTrees = isSoftwareGl ? 1350 : 2750;

  const mainTrunk = new THREE.CylinderGeometry(0.22, 0.52, 6.4, 7);
  mainTrunk.translate(0, 3.2, 0);
  const branchL = new THREE.CylinderGeometry(0.11, 0.22, 3.6, 6);
  branchL.rotateZ(0.55);
  branchL.translate(-1.1, 6.2, 0.25);
  const branchR = new THREE.CylinderGeometry(0.1, 0.2, 3.4, 6);
  branchR.rotateZ(-0.52);
  branchR.rotateY(0.9);
  branchR.translate(1.0, 6.5, -0.3);
  const trunkGeo = mergeGeometries([mainTrunk, branchL, branchR]);
  const trunkMat = new THREE.MeshStandardMaterial({
    map: textures.bark,
    normalMap: textures.barkNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.94,
    metalness: 0.02,
  });

  const boughCards: THREE.BufferGeometry[] = [];
  const cardSpecs: [number, number, number, number, number, number][] = [
    [7.2, 6.2, 0, 5.2, 0, 0],
    [7.2, 6.2, 0, 5.2, Math.PI / 3, 0],
    [7.2, 6.2, 0, 5.2, (2 * Math.PI) / 3, 0],
    [6.4, 5.4, -1.2, 7.6, 0.4, 0.2],
    [6.4, 5.4, 1.1, 8.2, 1.9, -0.18],
    [5.4, 4.8, 0, 9.5, 0.9, 0.1],
  ];
  cardSpecs.forEach(([cw, ch, ox, oy, ry, rx]) => {
    const p = new THREE.PlaneGeometry(cw, ch);
    p.rotateX(rx);
    p.rotateY(ry);
    p.translate(ox, oy, 0);
    boughCards.push(p);
  });
  const canopyGeo = mergeGeometries(boughCards);
  const foliageMat = new THREE.MeshStandardMaterial({
    color: isSnow ? 0xdbe9f2 : 0xffffff,
    map: textures.foliageAlpha,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.88,
    metalness: 0.0,
  });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, maxTrees);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, foliageMat, maxTrees);
  trunkInst.castShadow = !isSoftwareGl;
  canopyInst.castShadow = !isSoftwareGl;
  canopyInst.receiveShadow = !isSoftwareGl;

  const dummy = new THREE.Object3D();
  const fColor = new THREE.Color();
  let placedTrees = 0;

  const isInsideHouse = (px: number, pz: number, pad = 4): boolean => {
    for (let h = 0; h < houseBounds.length; h++) {
      const b = houseBounds[h];
      if (px > b.minX - pad && px < b.maxX + pad && pz > b.minZ - pad && pz < b.maxZ + pad) {
        return true;
      }
    }
    return false;
  };

  for (let i = 0; i < maxTrees * 4 && placedTrees < maxTrees; i++) {
    const isForestCluster = i < maxTrees * 1.4;
    let tx: number;
    let tz: number;
    if (isForestCluster) {
      const ang = hash2(i * 1.7, 9.1) * Math.PI * 2;
      const rad = Math.sqrt(hash2(3.3, i * 2.1)) * 840;
      tx = -1840 + Math.cos(ang) * rad;
      tz = -1170 + Math.sin(ang) * rad;
    } else {
      tx = (hash2(i * 0.71, 13.7) - 0.5) * 6600;
      tz = (hash2(19.3, i * 0.89) - 0.5) * 6600;
    }

    const ty = getTerrainHeight(tx, tz);
    if (ty < 2.2) continue;

    if (Math.hypot(tx + 60, tz + 720) < 55) continue;
    if (Math.hypot(tx + 430, tz + 210) < 250) continue;
    if (Math.hypot(tx - 640, tz + 650) < 210) continue;
    if (Math.hypot(tx - 160, tz - 2240) < 260) continue;
    if (Math.hypot(tx - 1640, tz + 1570) < 210) continue;
    if (Math.hypot(tx + 1570, tz - 310) < 220) continue;
    if (Math.hypot(tx + 215, tz + 1500) < 180) continue;
    if (Math.abs(tx - 160) < 42 && tz > 1010 && tz < 1470) continue;
    if (isInsideHouse(tx, tz, 4)) continue;

    const sc = 0.9 + hash2(tx, tz) * 0.55;
    dummy.position.set(tx, ty - 0.25, tz);
    dummy.rotation.set(0, hash2(tz, tx) * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.9 + hash2(tx + 1, tz) * 0.28), sc);
    dummy.updateMatrix();

    trunkInst.setMatrixAt(placedTrees, dummy.matrix);
    canopyInst.setMatrixAt(placedTrees, dummy.matrix);

    const tint = hash2(tx * 2, tz * 2);
    if (isSnow) {
      fColor.setRGB(0.72 + tint * 0.22, 0.8 + tint * 0.16, 0.86 + tint * 0.12);
    } else {
      fColor.setRGB(0.68 + tint * 0.2, 0.78 + tint * 0.18, 0.5 + tint * 0.14);
    }
    canopyInst.setColorAt(placedTrees, fColor);

    treePositions.push(new THREE.Vector3(tx, ty, tz));
    placedTrees++;
  }
  trunkInst.count = placedTrees;
  canopyInst.count = placedTrees;
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  worldGroup.add(trunkInst, canopyInst);

  // 7. Instanced Weathered Mountain Boulders & Cliff Outcrops
  const maxRocks = 520;
  const rockGeo = new THREE.DodecahedronGeometry(2.4, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: isSnow ? 0xc0cbd6 : 0x918c83,
    map: textures.concreteWall,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.88,
    metalness: 0.04,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, maxRocks);
  rockInst.castShadow = !isSoftwareGl;
  rockInst.receiveShadow = !isSoftwareGl;
  let placedRocks = 0;
  for (let i = 0; i < maxRocks * 3 && placedRocks < maxRocks; i++) {
    const rx = (hash2(i * 3.1, 2.7) - 0.5) * 6500;
    const rz = (hash2(5.9, i * 4.3) - 0.5) * 6500;
    const ry = getTerrainHeight(rx, rz);
    if (ry < 2.0) continue;
    if (isInsideHouse(rx, rz, 5)) continue;
    const isSlopeRock = ry > 44;
    const sc = (isSlopeRock ? 1.15 : 0.7) + hash2(rx, rz) * (isSlopeRock ? 2.4 : 1.5);
    dummy.position.set(rx, ry + sc * 0.42, rz);
    dummy.rotation.set(hash2(rx, 1), hash2(rz, 2) * Math.PI, 0);
    dummy.scale.set(sc * 1.35, sc * 0.85, sc);
    dummy.updateMatrix();
    rockInst.setMatrixAt(placedRocks, dummy.matrix);
    placedRocks++;
  }
  rockInst.count = placedRocks;
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  worldGroup.add(rockInst);

  // 8. Short Realistic UE5 Field Grass / Snow Tuft Ring Around Player ("grass chhota chhota ho")
  const grassCount = isSoftwareGl ? 540 : 1500;
  const gP1 = new THREE.PlaneGeometry(0.92, 0.36);
  gP1.translate(0, 0.17, 0);
  const gP2 = gP1.clone().rotateY(Math.PI / 3);
  const gP3 = gP1.clone().rotateY((2 * Math.PI) / 3);
  const bladeGeo = mergeGeometries([gP1, gP2, gP3]);
  const bladeMat = new THREE.MeshStandardMaterial({
    color: isSnow ? 0xd9e4ed : 0x8ea168,
    map: textures.grassTuftAlpha,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.9,
    metalness: 0.0,
  });
  const grassAnchorMesh = new THREE.InstancedMesh(bladeGeo, bladeMat, grassCount);
  grassAnchorMesh.frustumCulled = false;
  worldGroup.add(grassAnchorMesh);

  const grassOffsets = new Float32Array(grassCount * 2);
  for (let i = 0; i < grassCount; i++) {
    const a = hash2(i, 1.3) * Math.PI * 2;
    const r = 1.2 + Math.sqrt(hash2(2.7, i)) * 46;
    grassOffsets[i * 2] = Math.cos(a) * r;
    grassOffsets[i * 2 + 1] = Math.sin(a) * r;
  }

  const updateGrassAround = (px: number, pz: number, time: number) => {
    const snapX = Math.floor(px / 4) * 4;
    const snapZ = Math.floor(pz / 4) * 4;
    for (let i = 0; i < grassCount; i++) {
      const gx = snapX + grassOffsets[i * 2];
      const gz = snapZ + grassOffsets[i * 2 + 1];
      const gy = getTerrainHeight(gx, gz);
      if (gy < 1.2) {
        dummy.scale.set(0, 0, 0);
      } else {
        const sway = Math.sin(time * 2.2 + gx * 0.28 + gz * 0.24) * 0.08;
        dummy.position.set(gx, gy, gz);
        dummy.rotation.set(sway, (i % 7) * 0.9, sway * 0.45);
        const s = 0.64 + (i % 5) * 0.08;
        dummy.scale.set(s, s, s);
      }
      dummy.updateMatrix();
      grassAnchorMesh.setMatrixAt(i, dummy.matrix);
    }
    grassAnchorMesh.instanceMatrix.needsUpdate = true;
  };

  // 9. Vehicles (UAZ, Dacia, Motorbike) & Rideable Horses Everywhere on Compact 8x8 Map
  const vehicleSpawns: [number, number, VehicleType][] = [
    // Pochinki & Central Valley
    [-365, -210, 'uaz'],
    [-485, -170, 'dacia'],
    [-420, -35, 'bike'],
    [-475, -345, 'horse'],
    [-320, -380, 'uaz'],
    [-565, -255, 'horse'],
    [-265, -90, 'dacia'],
    [-645, -295, 'horse'],
    [-585, -260, 'uaz'],
    // Central Crossroads & Spawn Ridge
    [-175, -375, 'uaz'],
    [-125, -335, 'horse'],
    [-80, -550, 'dacia'],
    [120, -325, 'dacia'],
    [200, -305, 'horse'],
    // School & Apartments
    [590, -715, 'uaz'],
    [700, -585, 'dacia'],
    [575, -605, 'bike'],
    [535, -535, 'horse'],
    [810, -645, 'uaz'],
    [720, -755, 'horse'],
    // Sosnovka Bridge & Approaches
    [160, 1025, 'uaz'],
    [130, 1005, 'horse'],
    [160, 1465, 'dacia'],
    [200, 1510, 'uaz'],
    [100, 1500, 'horse'],
    // Military Base & Southern Island
    [105, 2120, 'uaz'],
    [225, 2120, 'bike'],
    [160, 2145, 'dacia'],
    [60, 2250, 'horse'],
    [265, 2270, 'uaz'],
    [-750, 1840, 'horse'],
    [-700, 1820, 'dacia'],
    // Georgopol Port & West Coast
    [-1530, 310, 'horse'],
    [-1615, 380, 'dacia'],
    [-1705, 270, 'uaz'],
    [-1445, 345, 'horse'],
    [-1740, 795, 'uaz'],
    [-1710, 755, 'horse'],
    // Eastern Farm & Coast
    [1720, 320, 'horse'],
    [1815, 375, 'uaz'],
    [1650, 355, 'dacia'],
    [1895, 280, 'horse'],
    [2150, 1105, 'uaz'],
    [2240, 1150, 'horse'],
    // Yasnaya Polyana
    [1600, -1565, 'dacia'],
    [1690, -1475, 'bike'],
    [1530, -1605, 'uaz'],
    [1755, -1585, 'horse'],
    // Rozhok & Foothills
    [-225, -1435, 'horse'],
    [-165, -1510, 'uaz'],
    [-320, -1510, 'dacia'],
    [-55, -1470, 'horse'],
    [400, -1950, 'uaz'],
    [735, -1905, 'horse'],
    [-735, -1890, 'dacia'],
    // Roadside Meadows, Forest & Valleys
    [-1085, -965, 'horse'],
    [-1135, -940, 'uaz'],
    [1085, -1080, 'bike'],
    [1130, -1090, 'dacia'],
    [-1620, 1625, 'uaz'],
    [-1670, 1665, 'horse'],
    [1455, 1890, 'dacia'],
    [1410, 1935, 'horse'],
    [-750, 530, 'horse'],
    [-700, 575, 'uaz'],
    [760, 440, 'horse'],
    [715, 475, 'dacia'],
    [-175, -890, 'bike'],
    [-220, -875, 'uaz'],
    [850, -80, 'dacia'],
    [810, -70, 'horse'],
    [1030, -60, 'uaz'],
    [-1290, -355, 'horse'],
    [-1260, -390, 'uaz'],
    [-1795, -1150, 'horse'],
    [-1840, -1120, 'uaz'],
    [-2030, -140, 'horse'],
    [2355, -955, 'uaz'],
    [2395, -995, 'horse'],
    [-2155, 2155, 'dacia'],
    [-2205, 2190, 'horse'],
    [-2420, -2060, 'bike'],
    [-2395, -2095, 'uaz'],
    [-545, 810, 'horse'],
    [975, 930, 'dacia'],
  ];

  const vehicleLabels: Record<VehicleType, string> = {
    uaz: 'UAZ Jeep',
    dacia: 'Dacia Sedan',
    bike: 'Motorbike',
    horse: 'War Horse',
  };

  vehicleSpawns.forEach(([vx, vz, vtype], idx) => {
    const vy = getWalkableHeight(vx, vz);
    if (vy < 0.8) return;
    const mesh = createVehicleModel(vtype, textures);
    const yaw = (idx * 1.1) % (Math.PI * 2);
    mesh.position.set(vx, vy, vz);
    mesh.rotation.y = yaw;
    worldGroup.add(mesh);
    vehicles.push({
      id: `veh_${idx}`,
      type: vtype,
      label: vehicleLabels[vtype],
      mesh,
      x: vx,
      y: vy,
      z: vz,
      yaw,
      speed: 0,
      driverId: null,
      animTime: 0,
    });
  });

  // 10. Blue Zone Energy Barrier
  const blueZoneGeo = new THREE.CylinderGeometry(1, 1, 1100, 72, 1, true);
  const blueZoneMat = new THREE.MeshBasicMaterial({
    color: 0x1d4ed8,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const blueZoneMesh = new THREE.Mesh(blueZoneGeo, blueZoneMat);
  blueZoneMesh.position.set(0, 400, 0);
  blueZoneMesh.scale.set(4200, 1, 4200);
  worldGroup.add(blueZoneMesh);

  // 11. Military Supply Airdrop Crate
  const airdropGroup = new THREE.Group();
  const crateBox = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 2.2, 2.4),
    new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.62, metalness: 0.35 })
  );
  crateBox.position.y = 1.1;
  const tarpTop = new THREE.Mesh(
    new THREE.BoxGeometry(2.55, 0.45, 2.55),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 })
  );
  tarpTop.position.y = 2.25;
  const smokeCol = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 1.5, 56, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xb91c1c,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  smokeCol.position.y = 28;
  airdropGroup.add(crateBox, tarpTop, smokeCol);
  const dropY = getTerrainHeight(POIS[0].x + 125, POIS[0].z + 115);
  airdropGroup.position.set(POIS[0].x + 125, dropY, POIS[0].z + 115);
  worldGroup.add(airdropGroup);

  addLootSpot(airdropGroup.position.x + 2, dropY + 0.2, airdropGroup.position.z, 'high', true);
  addLootSpot(airdropGroup.position.x - 2, dropY + 0.2, airdropGroup.position.z + 1, 'high');

  const milY = getTerrainHeight(160, 2190);
  lootItems.push({
    id: 'loot_mil_awm',
    x: 160,
    y: milY + 0.56,
    z: 2190,
    category: 'weapon',
    weaponId: 'awm',
    label: 'AWM',
    pickedUp: false,
  });
  lootItems.push({
    id: 'loot_mil_8x',
    x: 162,
    y: milY + 0.56,
    z: 2192,
    category: 'scope',
    scopeLevel: 8,
    label: '8x Scope',
    pickedUp: false,
  });
  lootItems.push({
    id: 'loot_mil_300',
    x: 158,
    y: milY + 0.56,
    z: 2192,
    category: 'ammo',
    ammoType: '300mag',
    amount: 20,
    label: '300MAG Ammo',
    pickedUp: false,
  });

  return {
    worldGroup,
    colliders,
    surfaces,
    doors,
    lootItems,
    vehicles,
    treePositions,
    grassAnchorMesh,
    updateGrassAround,
    waterMesh,
    blueZoneMesh,
    airdropGroup,
  };
}
