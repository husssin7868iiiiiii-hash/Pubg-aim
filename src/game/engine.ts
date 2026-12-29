import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { soundEngine } from './audio';
import { BOT_NAMES, CHARACTERS, MAP_HALF, POIS, SPAWN_ISLAND, TOTAL_PLAYERS, WATER_LEVEL, WEAPONS, WORLD_SCALE, ZONE_PHASES } from './constants';
import {
  CharacterRig,
  createCharacterRig,
  createLootMesh,
  createPlaneModel,
  createVehicleModel,
  createWeaponModel,
} from './models';
import { createCustomCharacterRigFromBuffer, loadBuiltInHumanModelRig } from './customModelLoader';
import { loadCustomModelData } from './customModelStore';
import { createWorldTextures, WorldTextures } from './textures';
import {
  AmmoType,
  BuildingCollider,
  CharacterId,
  CustomFaceId,
  CustomHairId,
  GamePhase,
  GripType,
  GunSkinId,
  HudSnapshot,
  KillFeedEntry,
  LootItem,
  MapId,
  MatchSummary,
  OutfitId,
  PlayerStance,
  RemotePlayerState,
  ScopeLevel,
  TeammateHud,
  WalkableSurface,
  WeaponId,
  WeaponInstance,
} from './types';
import { buildWorld, DoorObject, getTerrainHeight, getWalkableHeight, isWaterAt, VehicleEntity } from './worldMap';

interface BotEntity {
  id: number;
  name: string;
  charId: CharacterId;
  teamId: number; // 0 = player squadmate, >0 = enemy
  alive: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  hp: number;
  vest: 0 | 1 | 2 | 3;
  helmet: 0 | 1 | 2 | 3;
  weaponId: WeaponId;
  hasLootedWeapon: boolean;
  lootReadyDelay: number;
  state: 'plane' | 'parachute' | 'combat' | 'roam';
  dropDelay: number;
  targetX: number;
  targetZ: number;
  fireCooldown: number;
  thinkTimer: number;
  strafeDir: number;
  animTime: number;
}

interface BulletTracer {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  dir: THREE.Vector3;
  speed: number;
  traveled: number;
  maxDist: number;
  damage: number;
  headshotMult: number;
  ownerId: number;
  weaponName: string;
  active: boolean;
}

interface GrenadeProj {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuse: number;
  ownerId: number;
}

interface ParticleBurst {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const DAY_SUN_DIR = new THREE.Vector3(-0.54, 0.72, -0.43).normalize();

const DaylightGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, 1.04);
      col = smoothstep(0.01, 0.99, col);
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * 0.24;
      col *= clamp(vig, 0.78, 1.0);
      col += (rand(vUv + fract(uTime)) - 0.5) * 0.01;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

export class BattleRoyaleEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private isMobileLike: boolean;
  private textures: WorldTextures;

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private lobbyLight: THREE.PointLight;
  private skyDome: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private godRayGroup: THREE.Group;
  private dustPoints: THREE.Points;
  private dustMat: THREE.PointsMaterial;
  private dustPositions: Float32Array;
  private particleGeo = new THREE.BoxGeometry(1, 1, 1);
  private particleMatCache = new Map<number, THREE.MeshBasicMaterial>();
  private lastFov = 64;
  private lootVisTimer = 0;
  private lootMeshList: { item: LootItem; mesh: THREE.Group }[] = [];
  private visibleLootVisuals: { obj: THREE.Object3D; phase: number }[] = [];

  private worldGroup: THREE.Group;
  private colliders: BuildingCollider[] = [];
  private surfaces: WalkableSurface[] = [];
  private doors: DoorObject[] = [];
  private lootItems: LootItem[] = [];
  private vehicles: VehicleEntity[] = [];
  private lootMeshes = new Map<string, THREE.Group>();
  private updateGrassAround: (px: number, pz: number, t: number) => void;
  private waterMesh: THREE.Mesh;
  private blueZoneMesh: THREE.Mesh;
  private airdropGroup: THREE.Group;

  // Player customization & identity
  private playerRig: CharacterRig;
  private lobbyJeep: THREE.Group;
  private lobbyShadowFloor: THREE.Mesh;
  private viewportRotated = false;
  private playerCharId: CharacterId = 'tariq';
  private playerOutfitId: OutfitId = 'commander';
  private playerGunSkinId: GunSkinId = 'silver_blue';
  private customGender?: 'male' | 'female';
  private customFaceId?: CustomFaceId;
  private customHairId?: CustomHairId;
  private humanGlbEnabled = false;
  private customModelEnabled = false;
  private customModelScale = 1.0;
  private customModelFlip180 = false;
  private customModelRevision = 0;
  private customLoadSeq = 0;
  private renderPaused = false;
  private mapId: MapId = 'erangel';
  private sensitivity = 1.0;
  private playerName = 'TARIQ';
  private lobbyOrbitYaw = 0.14;

  // Plane
  private planeGroup: THREE.Group;
  private planePropellers: THREE.Object3D[] = [];
  private planeStart = new THREE.Vector3(-2000, 450, -1700);
  private planeEnd = new THREE.Vector3(2000, 450, 1700);
  private planeT = 0;
  private spawnTimer = 0;

  // Squadmates (3 dedicated rigs), Enemy Bot Pool (28 pooled rigs) & Live Multiplayer Friends
  private bots: BotEntity[] = [];
  private teammateRigs: CharacterRig[] = [];
  private botRigPool: CharacterRig[] = [];
  private botRigAssignment = new Map<number, CharacterRig>();
  private remotePlayers = new Map<
    string,
    {
      state: RemotePlayerState;
      rig: CharacterRig;
      label: THREE.Sprite;
      smoothPos: THREE.Vector3;
      smoothYaw: number;
    }
  >();

  // Projectiles & FX
  private tracers: BulletTracer[] = [];
  private grenades: GrenadeProj[] = [];
  private particles: ParticleBurst[] = [];
  private muzzleFlashGroup: THREE.Group;
  private muzzleLight: THREE.PointLight;
  private muzzleFlashTimer = 0;
  private weaponKick = 0;

  // Loop state
  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private disposed = false;
  private phase: GamePhase = 'intro';
  private isPaused = false;

  // Player Physics & Combat State
  private px = -60;
  private py = 18;
  private pz = -720;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private yaw = 0;
  private pitch = 0.04;
  private recoilPitch = 0;
  private recoilYaw = 0;
  private cameraShake = 0;
  private hitstopTimer = 0;

  private health = 100;
  private maxHealth = 100;
  private energy = 0;
  private vestLevel: 0 | 1 | 2 | 3 = 0;
  private vestDurability = 0;
  private helmetLevel: 0 | 1 | 2 | 3 = 0;
  private helmetDurability = 0;
  private backpackLevel: 0 | 1 | 2 | 3 = 0;

  private isGrounded = true;
  private isSwimming = false;
  private stance: PlayerStance = 'stand';
  private peek: -1 | 0 | 1 = 0;
  private autoRun = false;
  private drivingVehicle: VehicleEntity | null = null;
  private punchAnimTimer = 0;
  private parachuteOpen = false;
  private parachuteDelay = 0;
  private footstepTimer = 0;
  private stridePhase = 0;
  private landingCompress = 0;
  private landingVel = 0;
  private leanPitch = 0;
  private leanRoll = 0;

  private slots: (WeaponInstance | null)[] = [null, null, null, null, null];
  private activeSlot = 0;
  private availableScopes: ScopeLevel[] = [1];
  private availableGrips: GripType[] = [];
  private ammoReserve: Record<AmmoType, number> = {
    '556': 0,
    '762': 0,
    '45acp': 0,
    '9mm': 0,
    '300mag': 0,
    none: 0,
  };
  private medkits = 0;
  private firstAidKits = 0;
  private bandages = 0;
  private syringes = 0;
  private energyDrinks = 0;
  private grenadesCount = 0;

  private fireCooldown = 0;
  private isReloading = false;
  private reloadTimer = 0;
  private reloadDuration = 2.0;
  private isHealing = false;
  private healTimer = 0;
  private healDuration = 3.0;
  private healType: 'medkit' | 'firstaid' | 'bandage' | 'syringe' | 'energy' | null = null;
  private isAds = false;

  // Zone
  private zonePhase = 0;
  private zoneState: 'waiting' | 'shrinking' = 'waiting';
  private zoneTimer = ZONE_PHASES[0].waitSec;
  private blueCenter = new THREE.Vector2(0, 0);
  private blueRadius = 3100;
  private prevBlueCenter = new THREE.Vector2(0, 0);
  private prevBlueRadius = 3100;
  private safeCenter = new THREE.Vector2(-140, 160);
  private safeRadius = ZONE_PHASES[0].radius;
  private zoneDamageAccum = 0;

  // Stats
  private matchTime = 0;
  private kills = 0;
  private damageDealt = 0;
  private killFeed: KillFeedEntry[] = [];
  private killSeq = 1;
  private hitMarker = { active: false, headshot: false, kill: false, seq: 0 };
  private hitMarkerTimer = 0;
  private damageFlash = 0;
  private autoPickupTimer = 0;
  private hudEmitTimer = 0;
  private statusBanner = '';
  private statusBannerTimer = 0;
  private gunfirePings: { x: number; z: number; life: number }[] = [];

  // Input
  private keys: Record<string, boolean> = {};
  private mouseFireHeld = false;
  private touchFireHeld = false;
  private joyX = 0;
  private joyY = 0;
  private pointerLocked = false;

  private onHudUpdate: (hud: HudSnapshot) => void;
  private onMatchEnd: (summary: MatchSummary) => void;
  private onLoadProgress?: (pct: number) => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (hud: HudSnapshot) => void,
    onMatchEnd: (summary: MatchSummary) => void,
    onLoadProgress?: (pct: number) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onMatchEnd = onMatchEnd;
    this.onLoadProgress = onLoadProgress;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.isMobileLike =
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      (navigator.maxTouchPoints > 1 && Math.min(window.innerWidth, window.innerHeight) < 920);

    this.onLoadProgress?.(18);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isMobileLike,
      powerPreference: 'high-performance',
      alpha: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl
        ? 1
        : this.isMobileLike
          ? Math.min(window.devicePixelRatio || 1, 1.15)
          : Math.min(window.devicePixelRatio || 1, 1.5)
    );
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
      false
    );
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8bc3ef);
    this.scene.fog = new THREE.FogExp2(0xaad0ea, 0.00038);

    this.camera = new THREE.PerspectiveCamera(
      64,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.15,
      6800
    );

    // Bright Daytime Sky Dome with Sunlit Cumulus Clouds
    const skyGeo = new THREE.SphereGeometry(5900, 32, 20);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uSunDir: { value: DAY_SUN_DIR },
        uIsSnow: { value: 0.0 },
        uTime: { value: 0.0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vWorldDir;
        uniform vec3 uSunDir;
        uniform float uIsSnow;
        uniform float uTime;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 3; i++) {
            v += a * noise(p);
            p *= 2.05;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 zenith = mix(vec3(0.10, 0.38, 0.78), vec3(0.26, 0.46, 0.72), uIsSnow);
          vec3 midSky = mix(vec3(0.36, 0.66, 0.93), vec3(0.56, 0.74, 0.89), uIsSnow);
          vec3 horizon = mix(vec3(0.74, 0.88, 0.97), vec3(0.84, 0.91, 0.96), uIsSnow);
          vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.24, h));
          col = mix(col, zenith, smoothstep(0.18, 0.80, h));

          if (dir.y > 0.015) {
            vec2 cloudUv = dir.xz / (dir.y + 0.14) * 1.35 + vec2(uTime * 0.008, uTime * 0.004);
            float n = fbm(cloudUv);
            float cloudMask = smoothstep(0.49, 0.74, n) * smoothstep(0.015, 0.14, dir.y) * smoothstep(0.92, 0.35, dir.y);
            vec3 cloudLit = mix(vec3(0.95, 0.97, 1.0), vec3(0.84, 0.89, 0.95), smoothstep(0.52, 0.76, n));
            col = mix(col, cloudLit, cloudMask * 0.92);
          }

          float sunDot = max(dot(dir, uSunDir), 0.0);
          col += vec3(1.0, 0.95, 0.82) * pow(sunDot, 12.0) * 0.28;
          col += vec3(1.0, 0.98, 0.90) * smoothstep(0.9986, 0.9996, sunDot) * 2.2;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(this.skyDome);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.76;
    pmrem.dispose();

    this.onLoadProgress?.(35);

    // Bright Realistic Full-Map Daytime Sunlight Rig
    this.hemiLight = new THREE.HemisphereLight(0xb2dbff, 0x677052, 1.28);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff6e5, 2.65);
    this.sunLight.position.set(-140, 210, -115);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const shadowRes = 1024;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 520;
    const d = this.isMobileLike ? 95 : 120;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0xc2e4ff, 0.85);
    this.rimLight.position.set(160, 140, 150);
    this.scene.add(this.rimLight);

    this.lobbyLight = new THREE.PointLight(0xfff3df, 2.4, 16, 1.5);
    this.scene.add(this.lobbyLight);

    this.textures = createWorldTextures(this.renderer);
    this.onLoadProgress?.(58);

    // Subtle Daylight Sunbeams
    this.godRayGroup = new THREE.Group();
    const rayMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {},
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        void main() {
          float vert = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
          float edge = sin(vUv.x * 3.14159);
          float alpha = vert * edge * edge * 0.032;
          gl_FragColor = vec4(1.0, 0.96, 0.85, alpha);
        }
      `,
    });
    const rayGeo = new THREE.CylinderGeometry(1.6, 8.8, 72, 12, 1, true);
    [
      [-18, 12, -16],
      [-8, 14, 14],
      [14, 10, -22],
      [22, 16, 8],
    ].forEach(([ox, oy, oz]) => {
      const shaft = new THREE.Mesh(rayGeo, rayMat);
      shaft.position.set(ox, oy, oz);
      shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), DAY_SUN_DIR);
      this.godRayGroup.add(shaft);
    });
    this.scene.add(this.godRayGroup);

    // Daytime Air Dust / Falling Snow Particles
    const dustCount = this.isSoftwareGl ? 96 : this.isMobileLike ? 140 : 280;
    this.dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      this.dustPositions[i * 3] = (Math.random() - 0.5) * 56;
      this.dustPositions[i * 3 + 1] = Math.random() * 18;
      this.dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 56;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    this.dustMat = new THREE.PointsMaterial({
      map: this.textures.dustParticle,
      color: 0xffffff,
      size: 0.22,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
    this.dustPoints.frustumCulled = false;
    this.scene.add(this.dustPoints);

    const world = buildWorld(this.scene, this.textures, this.isSoftwareGl, this.mapId);
    this.worldGroup = world.worldGroup;
    this.colliders = world.colliders;
    this.surfaces = world.surfaces;
    this.doors = world.doors;
    this.lootItems = world.lootItems;
    this.vehicles = world.vehicles;
    this.updateGrassAround = world.updateGrassAround;
    this.waterMesh = world.waterMesh;
    this.blueZoneMesh = world.blueZoneMesh;
    this.airdropGroup = world.airdropGroup;
    this.spawnLootMeshes();

    this.onLoadProgress?.(78);

    const plane = createPlaneModel(this.textures.aircraftHull);
    this.planeGroup = plane.group;
    this.planePropellers = plane.propellers;
    this.planeGroup.visible = false;
    this.scene.add(this.planeGroup);

    this.playerRig = createCharacterRig(this.playerCharId, false, this.textures, this.playerOutfitId, false);
    this.scene.add(this.playerRig.group);

    this.lobbyJeep = createVehicleModel('uaz', this.textures);
    this.lobbyJeep.scale.setScalar(0.8);
    const jeepContactShadow = new THREE.Mesh(
      new THREE.CircleGeometry(2.35, 24),
      new THREE.MeshBasicMaterial({
        color: 0x090b0f,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      })
    );
    jeepContactShadow.rotation.x = -Math.PI / 2;
    jeepContactShadow.scale.set(1.0, 1.48, 1);
    jeepContactShadow.position.y = 0.03;
    this.lobbyJeep.add(jeepContactShadow);
    this.scene.add(this.lobbyJeep);

    this.lobbyShadowFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 26),
      new THREE.ShadowMaterial({ opacity: 0.0 })
    );
    this.lobbyShadowFloor.rotation.x = -Math.PI / 2;
    this.lobbyShadowFloor.receiveShadow = false;
    this.lobbyShadowFloor.visible = false;
    this.scene.add(this.lobbyShadowFloor);

    // 3 Dedicated Friendly Squadmate Rigs
    const squadChars: CharacterId[] = ['aleena', 'salman', 'aaira'];
    squadChars.forEach((cid) => {
      const rig = createCharacterRig(cid, true, this.textures, 'specops', true);
      rig.group.visible = false;
      this.scene.add(rig.group);
      this.teammateRigs.push(rig);
    });

    // Muzzle flash
    this.muzzleFlashGroup = new THREE.Group();
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffb84d,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (let f = 0; f < 3; f++) {
      const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.14), flashMat);
      fin.rotation.z = (f * Math.PI) / 3;
      this.muzzleFlashGroup.add(fin);
    }
    this.muzzleFlashGroup.visible = false;
    this.scene.add(this.muzzleFlashGroup);

    this.muzzleLight = new THREE.PointLight(0xffa438, 0, 12, 1.8);
    this.scene.add(this.muzzleLight);

    // Pooled Enemy Bot Rigs (tuned for smooth FPS across mobile & desktop)
    const botPoolCount = this.isSoftwareGl ? 14 : this.isMobileLike ? 14 : 20;
    for (let i = 0; i < botPoolCount; i++) {
      const charSpec = CHARACTERS[i % CHARACTERS.length];
      const rig = createCharacterRig(charSpec.id, true, this.textures, 'specops', false);
      rig.group.visible = false;
      this.scene.add(rig.group);
      this.botRigPool.push(rig);
    }

    // 48 Bullet tracers
    const tracerGeo = new THREE.BoxGeometry(0.055, 0.055, 2.6);
    const tracerMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    for (let i = 0; i < 48; i++) {
      const mesh = new THREE.Mesh(tracerGeo, tracerMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.tracers.push({
        mesh,
        start: new THREE.Vector3(),
        dir: new THREE.Vector3(),
        speed: 800,
        traveled: 0,
        maxDist: 500,
        damage: 40,
        headshotMult: 2,
        ownerId: -1,
        weaponName: 'M416',
        active: false,
      });
    }

    if (!this.isSoftwareGl && !this.isMobileLike) {
      const cw = container.clientWidth || window.innerWidth;
      const ch = container.clientHeight || window.innerHeight;
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      // Half-resolution bloom delivers the same glow at ~4x lower GPU fill-rate cost
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(cw * 0.5)), Math.max(1, Math.floor(ch * 0.5))),
        0.15,
        0.35,
        0.92
      );
      this.composer.addPass(this.bloomPass);
      this.gradePass = new ShaderPass(DaylightGradeShader);
      this.composer.addPass(this.gradePass);
    }

    this.applyMapAtmosphere();
    this.setupLobbyPose();
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.onLoadProgress?.(100);

    this.lastTime = performance.now();
    this.tick();
  }

  private spawnLootMeshes() {
    for (const m of this.lootMeshes.values()) {
      this.scene.remove(m);
    }
    this.lootMeshes.clear();
    this.lootMeshList = [];
    this.visibleLootVisuals = [];
    for (const item of this.lootItems) {
      const m = createLootMesh(item, this.textures);
      m.position.set(item.x, item.y, item.z);
      m.visible = false;
      this.scene.add(m);
      this.lootMeshes.set(item.id, m);
      this.lootMeshList.push({ item, mesh: m });
    }
  }

  private applyMapAtmosphere() {
    const isSnow = this.mapId === 'snow';
    this.skyMat.uniforms.uIsSnow.value = isSnow ? 1.0 : 0.0;
    const bgHex = isSnow ? 0xd2e1ee : 0x8bc3ef;
    if (this.phase !== 'intro' && this.phase !== 'lobby') {
      this.scene.background = new THREE.Color(bgHex);
      this.renderer.setClearColor(bgHex, 1);
    }
    this.scene.fog = new THREE.FogExp2(isSnow ? 0xd7e4ef : 0xaad0ea, isSnow ? 0.00048 : 0.00038);
    this.hemiLight.color.setHex(isSnow ? 0xd4e8f8 : 0xb2dbff);
    this.hemiLight.groundColor.setHex(isSnow ? 0x8794a2 : 0x677052);
    this.hemiLight.intensity = isSnow ? 1.22 : 1.28;
    this.sunLight.intensity = isSnow ? 2.3 : 2.68;
    this.dustMat.opacity = isSnow ? 0.72 : 0.28;
    this.dustMat.size = isSnow ? 0.34 : 0.2;
  }

  private getSurfaceY(x: number, z: number, refY: number): number {
    let bestY = getWalkableHeight(x, z);
    for (let i = 0; i < this.surfaces.length; i++) {
      const s = this.surfaces[i];
      if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
      let sy = s.yStart;
      if (s.axis === 'x') {
        const t = THREE.MathUtils.clamp((x - s.minX) / Math.max(0.01, s.maxX - s.minX), 0, 1);
        sy = THREE.MathUtils.lerp(s.yStart, s.yEnd, t);
      } else if (s.axis === 'z') {
        const t = THREE.MathUtils.clamp((z - s.minZ) / Math.max(0.01, s.maxZ - s.minZ), 0, 1);
        sy = THREE.MathUtils.lerp(s.yStart, s.yEnd, t);
      }
      if (sy <= refY + 1.45 && sy > bestY) {
        bestY = sy;
      }
    }
    return bestY;
  }

  private setupLobbyPose() {
    // Transparent WebGL stage over AI-generated Lobby Backdrop (Broken Airplane + Soldier Prone in Shield)
    this.worldGroup.visible = false;
    this.skyDome.visible = false;
    this.godRayGroup.visible = false;
    this.dustPoints.visible = false;
    this.scene.background = null;
    this.renderer.setClearColor(0x000000, 0);

    this.px = -60;
    this.pz = -720;
    this.py = getTerrainHeight(this.px, this.pz);
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.rotation.y = -0.18;
    this.playerRig.group.visible = true;
    this.playerRig.bodyPivot.rotation.set(0, 0, 0);
    this.playerRig.bodyPivot.position.set(0, 0, 0);
    this.playerRig.bodyPivot.scale.set(1, 1, 1);
    this.playerRig.torso.position.y = 0.88;
    this.playerRig.torso.rotation.set(0, 0, 0);
    if (!this.playerRig.isCustomModel) {
      this.playerRig.chest.rotation.set(0, 0, 0);
      this.playerRig.head.rotation.set(0, -0.05, 0);
      this.playerRig.leftLeg.rotation.set(0, 0, -0.03);
      this.playerRig.rightLeg.rotation.set(0, 0, 0.03);
      this.playerRig.leftKnee.rotation.set(0, 0, 0);
      this.playerRig.rightKnee.rotation.set(0, 0, 0);
      this.playerRig.leftFoot.rotation.set(0, 0, 0);
      this.playerRig.rightFoot.rotation.set(0, 0, 0);
      this.playerRig.leftElbow.rotation.set(0, 0, 0);
      this.playerRig.rightElbow.rotation.set(0, 0, 0);
      this.playerRig.leftHand.rotation.set(0, 0, 0);
      this.playerRig.rightHand.rotation.set(0, 0, 0);
    } else if (this.playerRig.actions?.idle && this.playerRig.activeAction !== 'idle') {
      const prev = this.playerRig.activeAction ? this.playerRig.actions[this.playerRig.activeAction] : null;
      prev?.fadeOut(0.15);
      this.playerRig.actions.idle.reset().fadeIn(0.15).play();
      this.playerRig.activeAction = 'idle';
    }
    this.playerRig.parachuteGroup.visible = false;

    const showGear =
      this.playerOutfitId !== 'underwear' &&
      this.playerOutfitId !== 'legendary' &&
      this.playerOutfitId !== 'commander';
    this.playerRig.vestMeshes.forEach((v, i) => (v.visible = showGear && i === 1));
    this.playerRig.helmetMeshes.forEach((h) => (h.visible = false));
    this.playerRig.backpackMeshes.forEach((b, i) => (b.visible = showGear && i === 1));
    this.playerRig.panOnBack.visible = showGear;

    // Position Military Jeep on the LEFT side of the open lobby foreground
    const jeepX = this.px - 2.35;
    const jeepZ = this.pz - 1.35;
    this.lobbyJeep.position.set(jeepX, this.py, jeepZ);
    this.lobbyJeep.rotation.y = 0.48;
    this.lobbyJeep.visible = true;

    this.lobbyShadowFloor.position.set(this.px, this.py + 0.01, this.pz);
    this.lobbyShadowFloor.visible = false;

    // Show selected gun skin on M416 in lobby preview
    this.attachWeaponToRig(
      this.playerRig,
      this.playerOutfitId === 'underwear' && this.playerGunSkinId === 'default' ? null : 'm416',
      1,
      this.playerGunSkinId
    );
    this.lobbyLight.color.setHex(this.playerCharId === 'tariq_legend' ? 0xbae6fd : 0xfff5e6);
    this.lobbyLight.intensity = this.playerCharId === 'tariq_legend' ? 3.1 : 2.5;
    this.lobbyLight.position.set(this.px + 1.6, this.py + 2.4, this.pz + 2.2);
    this.lobbyLight.visible = true;
    this.planeGroup.visible = false;
    this.blueZoneMesh.visible = false;
    this.teammateRigs.forEach((r) => (r.group.visible = false));
    this.botRigPool.forEach((r) => (r.group.visible = false));
  }

  private attachWeaponToRig(
    rig: CharacterRig,
    weaponId: WeaponId | null,
    scope: ScopeLevel = 1,
    gunSkinId: GunSkinId = 'default',
    hasGrip = false
  ) {
    while (rig.weaponMount.children.length > 0) {
      rig.weaponMount.remove(rig.weaponMount.children[0]);
    }
    if (!weaponId) return;
    const w = createWeaponModel(weaponId, scope, this.textures, gunSkinId, hasGrip);
    rig.weaponMount.add(w);
  }

  public setPhase(phase: GamePhase) {
    this.phase = phase;
    if (phase === 'lobby' || phase === 'intro') {
      soundEngine.stopAmbientLoops();
      this.exitPointerLock();
      this.drivingVehicle = null;
      this.setupLobbyPose();
    }
  }

  public addLobbyOrbit(dx: number) {
    this.lobbyOrbitYaw -= dx * 0.0085;
  }

  public setViewportRotated(rotated: boolean) {
    this.viewportRotated = rotated;
  }

  public handleResize() {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
    this.bloomPass?.resolution.set(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
  }

  public setRenderPaused(paused: boolean) {
    this.renderPaused = paused;
  }

  public setCustomization(opts: {
    name: string;
    characterId: CharacterId;
    outfitId: OutfitId;
    gunSkinId: GunSkinId;
    selectedMap: MapId;
    sensitivity: number;
    customGender?: 'male' | 'female';
    customFaceId?: CustomFaceId;
    customHairId?: CustomHairId;
    humanGlbEnabled?: boolean;
    customModelEnabled?: boolean;
    customModelScale?: number;
    customModelFlip180?: boolean;
    customModelRevision?: number;
  }) {
    this.playerName = opts.name || 'Tariq';
    this.sensitivity = opts.sensitivity || 1.0;

    const wantCustomModel = Boolean(opts.customModelEnabled);
    const wantHumanGlb = Boolean(opts.humanGlbEnabled) && !wantCustomModel;
    const nextCustomScale = opts.customModelScale ?? 1.0;
    const nextCustomFlip = Boolean(opts.customModelFlip180);
    const nextCustomRev = opts.customModelRevision ?? 0;

    const customChanged =
      wantCustomModel !== this.customModelEnabled ||
      (wantCustomModel &&
        (nextCustomScale !== this.customModelScale ||
          nextCustomFlip !== this.customModelFlip180 ||
          nextCustomRev !== this.customModelRevision));

    const humanGlbChanged =
      wantHumanGlb !== this.humanGlbEnabled ||
      (wantHumanGlb && nextCustomScale !== this.customModelScale);

    const builtinChanged =
      !wantCustomModel &&
      !wantHumanGlb &&
      (this.humanGlbEnabled ||
        this.customModelEnabled ||
        opts.characterId !== this.playerCharId ||
        opts.outfitId !== this.playerOutfitId ||
        opts.customGender !== this.customGender ||
        opts.customFaceId !== this.customFaceId ||
        opts.customHairId !== this.customHairId);

    const needRigRebuild = customChanged || humanGlbChanged || builtinChanged;
    const needSkinRefresh = opts.gunSkinId !== this.playerGunSkinId;
    const needMapRebuild = opts.selectedMap !== this.mapId;

    this.playerCharId = opts.characterId;
    this.playerOutfitId = opts.outfitId;
    this.playerGunSkinId = opts.gunSkinId;
    this.customGender = opts.customGender;
    this.customFaceId = opts.customFaceId;
    this.customHairId = opts.customHairId;
    this.humanGlbEnabled = wantHumanGlb;
    this.customModelEnabled = wantCustomModel;
    this.customModelScale = nextCustomScale;
    this.customModelFlip180 = nextCustomFlip;
    this.customModelRevision = nextCustomRev;

    if (needMapRebuild) {
      this.mapId = opts.selectedMap;
      this.scene.remove(this.worldGroup);
      const world = buildWorld(this.scene, this.textures, this.isSoftwareGl, this.mapId);
      this.worldGroup = world.worldGroup;
      this.colliders = world.colliders;
      this.surfaces = world.surfaces;
      this.doors = world.doors;
      this.lootItems = world.lootItems;
      this.vehicles = world.vehicles;
      this.updateGrassAround = world.updateGrassAround;
      this.waterMesh = world.waterMesh;
      this.blueZoneMesh = world.blueZoneMesh;
      this.airdropGroup = world.airdropGroup;
      this.spawnLootMeshes();
      this.applyMapAtmosphere();
    }

    if (needRigRebuild) {
      if (wantCustomModel) {
        const seq = ++this.customLoadSeq;
        void this.applyCustomUploadedRig(seq, nextCustomScale, nextCustomFlip);
      } else if (wantHumanGlb) {
        const seq = ++this.customLoadSeq;
        void this.applyBuiltInHumanRig(seq, nextCustomScale);
      } else {
        this.customLoadSeq++;
        this.swapPlayerRig(
          createCharacterRig(
            this.playerCharId,
            false,
            this.textures,
            this.playerOutfitId,
            false,
            this.playerCharId === 'tariq_legend'
              ? undefined
              : {
                  genderOverride: this.customGender,
                  faceId: this.customFaceId,
                  hairId: this.customHairId,
                }
          )
        );
      }
    }

    if ((this.phase === 'lobby' || this.phase === 'intro') && (needRigRebuild || needSkinRefresh || needMapRebuild)) {
      this.setupLobbyPose();
    } else if (needSkinRefresh || needRigRebuild) {
      this.syncPlayerEquipmentVisuals();
    }
  }

  private swapPlayerRig(nextRig: CharacterRig) {
    this.playerRig.mixer?.stopAllAction();
    this.scene.remove(this.playerRig.group);
    this.playerRig = nextRig;
    this.scene.add(this.playerRig.group);
    if (this.phase === 'lobby' || this.phase === 'intro') {
      this.setupLobbyPose();
    } else {
      this.syncPlayerEquipmentVisuals();
    }
  }

  private async applyBuiltInHumanRig(seq: number, scaleMultiplier: number) {
    try {
      const humanRig = await loadBuiltInHumanModelRig(
        { scaleMultiplier, flip180: true },
        this.textures
      );
      if (this.disposed || seq !== this.customLoadSeq) return;
      this.swapPlayerRig(humanRig);
    } catch {
      // Keep active fallback rig if Soldier.glb fails to load
    }
  }

  private async applyCustomUploadedRig(seq: number, scaleMultiplier: number, flip180: boolean) {
    try {
      const stored = await loadCustomModelData();
      if (this.disposed || seq !== this.customLoadSeq) return;
      if (!stored) {
        this.swapPlayerRig(
          createCharacterRig(
            this.playerCharId,
            false,
            this.textures,
            this.playerOutfitId,
            false,
            this.playerCharId === 'tariq_legend'
              ? undefined
              : {
                  genderOverride: this.customGender,
                  faceId: this.customFaceId,
                  hairId: this.customHairId,
                }
          )
        );
        return;
      }
      const customRig = await createCustomCharacterRigFromBuffer(
        stored.buffer,
        stored.fileName,
        { scaleMultiplier, flip180 },
        this.textures
      );
      if (this.disposed || seq !== this.customLoadSeq) return;
      this.swapPlayerRig(customRig);
    } catch {
      // Keep active rig if model parsing fails
    }
  }

  public startMatch() {
    soundEngine.unlock();
    this.isPaused = false;
    this.lobbyLight.visible = false;
    this.lobbyJeep.visible = false;
    this.lobbyShadowFloor.visible = false;
    this.worldGroup.visible = true;
    this.skyDome.visible = true;
    this.godRayGroup.visible = true;
    this.dustPoints.visible = true;
    this.blueZoneMesh.visible = true;
    this.drivingVehicle = null;
    this.autoRun = false;
    this.peek = 0;

    // Empty-handed drop! Everyone loots weapons & meds inside houses!
    this.health = 100;
    this.energy = 0;
    this.vestLevel = 0;
    this.vestDurability = 0;
    this.helmetLevel = 0;
    this.helmetDurability = 0;
    this.backpackLevel = 0;
    this.isSwimming = false;
    this.stance = 'stand';
    this.punchAnimTimer = 0;
    this.weaponKick = 0;
    this.isReloading = false;
    this.isHealing = false;
    this.isAds = false;
    this.kills = 0;
    this.damageDealt = 0;
    this.matchTime = 0;
    this.killFeed = [];
    this.damageFlash = 0;
    this.hitMarker = { active: false, headshot: false, kill: false, seq: 0 };

    this.slots = [null, null, null, null, null];
    this.activeSlot = 0;
    this.availableScopes = [1];
    this.availableGrips = [];
    this.ammoReserve = { '556': 0, '762': 0, '45acp': 0, '9mm': 0, '300mag': 0, none: 0 };
    this.medkits = 0;
    this.firstAidKits = 0;
    this.bandages = 0;
    this.syringes = 0;
    this.energyDrinks = 0;
    this.grenadesCount = 0;
    this.syncPlayerEquipmentVisuals();

    for (const item of this.lootItems) {
      item.pickedUp = false;
    }
    for (const d of this.doors) {
      d.isOpen = false;
      d.currentAngle = d.closedYaw;
      d.hingeGroup.rotation.y = d.closedYaw;
      d.collider.disabled = false;
      d.manualCooldown = 0;
    }
    for (const v of this.vehicles) {
      v.driverId = null;
      v.speed = 0;
    }

    const angle = Math.random() * Math.PI * 2;
    const dist = 2400;
    this.planeStart.set(Math.cos(angle) * dist, 450, Math.sin(angle) * dist);
    this.planeEnd.set(-Math.cos(angle) * dist, 450, -Math.sin(angle) * dist);
    this.planeT = 0;
    this.planeGroup.position.copy(this.planeStart);
    this.planeGroup.lookAt(this.planeEnd);
    this.planeGroup.visible = false;

    // Spawn player on dedicated offshore Spawn Island for 5 seconds (ZERO bots here; real players share this island!)
    const spawnAngle = Math.random() * Math.PI * 2;
    const spawnRad = 2 + Math.random() * 8;
    this.px = SPAWN_ISLAND.x + Math.cos(spawnAngle) * spawnRad;
    this.pz = SPAWN_ISLAND.z + Math.sin(spawnAngle) * spawnRad;
    this.py = getTerrainHeight(this.px, this.pz) + 0.1;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = Math.atan2(0 - this.px, 0 - this.pz) + Math.PI;
    this.pitch = 0.04;
    this.parachuteOpen = false;
    this.playerRig.group.visible = true;
    this.playerRig.parachuteGroup.visible = false;
    this.blueZoneMesh.visible = false;
    this.spawnTimer = SPAWN_ISLAND.waitSeconds;

    this.zonePhase = 0;
    this.zoneState = 'waiting';
    this.zoneTimer = ZONE_PHASES[0].waitSec;
    this.blueCenter.set(0, 0);
    this.blueRadius = 3100;
    this.prevBlueCenter.set(0, 0);
    this.prevBlueRadius = 3100;
    this.safeCenter.set((Math.random() - 0.5) * 680, (Math.random() - 0.5) * 680);
    this.safeRadius = ZONE_PHASES[0].radius;

    this.bots = [];
    this.botRigAssignment.clear();
    this.botRigPool.forEach((r) => (r.group.visible = false));
    this.teammateRigs.forEach((r) => (r.group.visible = false));

    const squadNames = ['Aleena', 'Salman', 'Aaira'];
    const squadChars: CharacterId[] = ['aleena', 'salman', 'aaira'];
    const botWeapons: WeaponId[] = ['m416', 'scarl', 'akm', 'kar98', 'dp28', 'p90', 'uzi'];

    for (let i = 0; i < TOTAL_PLAYERS - 1; i++) {
      const isMate = i < 3;
      const poi = POIS[i % POIS.length];
      const ang = Math.random() * Math.PI * 2;
      const rad = 35 + Math.random() * (poi.radius + 180);
      const tx = THREE.MathUtils.clamp(poi.x + Math.cos(ang) * rad, -MAP_HALF + 120, MAP_HALF - 120);
      const tz = THREE.MathUtils.clamp(poi.z + Math.sin(ang) * rad, -MAP_HALF + 120, MAP_HALF - 120);
      const dropDelay = isMate ? 6.5 + i * 0.4 : 2.0 + Math.random() * 28;

      this.bots.push({
        id: i,
        name: isMate ? squadNames[i] : `${BOT_NAMES[i % BOT_NAMES.length]}_${i + 1}`,
        charId: isMate ? squadChars[i] : CHARACTERS[i % CHARACTERS.length].id,
        teamId: isMate ? 0 : i + 1,
        alive: true,
        x: this.planeStart.x,
        y: 450,
        z: this.planeStart.z,
        vy: -14,
        yaw: Math.random() * Math.PI * 2,
        hp: 100,
        vest: 0,
        helmet: 0,
        weaponId: botWeapons[i % botWeapons.length],
        hasLootedWeapon: false,
        lootReadyDelay: isMate ? 4.5 : 6.0 + Math.random() * 6.0,
        state: 'plane',
        dropDelay,
        targetX: tx,
        targetZ: tz,
        fireCooldown: 0.5 + Math.random() * 1.1,
        thinkTimer: Math.random() * 0.5,
        strafeDir: Math.random() > 0.5 ? 1 : -1,
        animTime: Math.random() * 10,
      });
    }

    this.phase = 'spawn_island';
    this.applyMapAtmosphere();
    this.statusBanner = 'SPAWN ISLAND · MATCH STARTS IN 5s';
    this.statusBannerTimer = 5.0;
    soundEngine.setPlaneLoop(false);
    this.emitHud();
  }

  private launchPlaneFromSpawnIsland() {
    this.phase = 'plane';
    this.planeT = 0;
    this.planeGroup.position.copy(this.planeStart);
    this.planeGroup.lookAt(this.planeEnd);
    this.planeGroup.visible = true;
    this.blueZoneMesh.visible = true;
    this.playerRig.group.visible = false;
    this.px = this.planeStart.x;
    this.py = this.planeStart.y;
    this.pz = this.planeStart.z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = Math.atan2(this.planeEnd.x - this.planeStart.x, this.planeEnd.z - this.planeStart.z) + Math.PI;
    this.pitch = 0.04;
    this.statusBanner = 'BOARDED PLANE · JUMP & LOOT HOUSES';
    this.statusBannerTimer = 4.2;
    soundEngine.setPlaneLoop(true);
    this.emitHud();
  }

  public ejectFromPlane() {
    if (this.phase !== 'plane') return;
    this.phase = 'parachute';
    this.parachuteOpen = false;
    this.parachuteDelay = 0.6;
    this.px = this.planeGroup.position.x;
    this.py = this.planeGroup.position.y - 4;
    this.pz = this.planeGroup.position.z;
    this.vy = -12;
    this.playerRig.group.visible = true;
    this.playerRig.parachuteGroup.visible = false;

    // 3 Squad Teammates jump right beside the player!
    for (let i = 0; i < 3; i++) {
      const mate = this.bots[i];
      if (mate && mate.alive && mate.state === 'plane') {
        mate.state = 'parachute';
        mate.x = this.px + (i - 1) * 14;
        mate.y = this.py - 2;
        mate.z = this.pz + (i % 2 === 0 ? 12 : -12);
        mate.targetX = this.px + (i - 1) * 28;
        mate.targetZ = this.pz + 24;
      }
    }

    this.statusBanner = 'FREEFALLING · STEER WITH JOYSTICK & DEPLOY PARACHUTE';
    this.statusBannerTimer = 4.0;
    soundEngine.setPlaneLoop(false);
    soundEngine.setParachuteWind(true);
    this.emitHud();
  }

  public deployParachute() {
    if (this.phase !== 'parachute' || this.parachuteOpen) return;
    this.parachuteOpen = true;
    this.playerRig.parachuteGroup.visible = true;
    this.vy = -10;
    this.statusBanner = 'PARACHUTE DEPLOYED · LAND AT HOUSES FOR LOOT';
    this.statusBannerTimer = 3.0;
    soundEngine.playPickup();
    this.emitHud();
  }

  public setJoystick(x: number, y: number) {
    this.joyX = THREE.MathUtils.clamp(x, -1, 1);
    this.joyY = THREE.MathUtils.clamp(y, -1, 1);

    // Pushing joystick full forward on ground locks Auto-Run ON
    if (this.phase === 'playing') {
      if (this.joyY > 0.92 && Math.abs(this.joyX) < 0.45) {
        if (!this.autoRun) {
          this.autoRun = true;
          this.emitHud();
        }
      } else if (this.joyY < -0.25 && this.autoRun) {
        this.autoRun = false;
        this.emitHud();
      }
    }
  }

  public cancelAutoRun() {
    if (this.autoRun) {
      this.autoRun = false;
      this.emitHud();
    }
  }

  public addLookDelta(dx: number, dy: number) {
    if (this.isPaused || this.phase === 'intro' || this.phase === 'lobby' || this.phase === 'ended') return;
    const base = this.isAds ? 0.0022 / Math.max(1, this.getActiveScope() * 0.55) : 0.0032;
    const sens = base * this.sensitivity;
    const rdx = this.viewportRotated ? dy : dx;
    const rdy = this.viewportRotated ? -dx : dy;
    this.yaw -= rdx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - rdy * sens, -1.15, 1.15);
  }

  public setTouchFire(held: boolean) {
    this.touchFireHeld = held;
    if (held) {
      soundEngine.unlock();
      this.trySingleShot();
    }
  }

  public triggerJump() {
    soundEngine.unlock();
    if (this.phase === 'plane') {
      this.ejectFromPlane();
      return;
    }
    if (this.phase === 'parachute') {
      if (!this.parachuteOpen && this.parachuteDelay <= 0) {
        this.deployParachute();
      }
      return;
    }
    if (this.phase === 'playing' || this.phase === 'spawn_island') {
      if (this.drivingVehicle) {
        this.toggleVehicle();
        return;
      }
      if (this.isSwimming) return;
      if (this.isGrounded) {
        this.stance = 'stand';
        this.vy = 8.6;
        this.isGrounded = false;
        this.emitHud();
      }
    }
  }

  public toggleCrouch() {
    if (this.phase !== 'playing' || this.drivingVehicle || this.isSwimming) return;
    this.stance = this.stance === 'crouch' ? 'stand' : 'crouch';
    this.emitHud();
  }

  public toggleProne() {
    if (this.phase !== 'playing' || this.drivingVehicle || this.isSwimming) return;
    this.stance = this.stance === 'prone' ? 'stand' : 'prone';
    this.emitHud();
  }

  public togglePeek(dir: -1 | 1) {
    if (this.phase !== 'playing' || this.drivingVehicle || this.isSwimming) return;
    this.peek = this.peek === dir ? 0 : dir;
    this.emitHud();
  }

  public toggleVehicle() {
    if (this.phase !== 'playing') return;
    if (this.drivingVehicle) {
      this.drivingVehicle.driverId = null;
      this.drivingVehicle.speed = 0;
      const sideX = Math.cos(this.drivingVehicle.yaw) * 2.3;
      const sideZ = -Math.sin(this.drivingVehicle.yaw) * 2.3;
      this.px = this.drivingVehicle.x + sideX;
      this.pz = this.drivingVehicle.z + sideZ;
      this.py = this.getSurfaceY(this.px, this.pz, this.py);
      this.drivingVehicle = null;
      this.playerRig.bodyPivot.position.y = 0;
      this.playerRig.leftLeg.rotation.x = 0;
      this.playerRig.rightLeg.rotation.x = 0;
      this.playerRig.leftKnee.rotation.x = 0;
      this.playerRig.rightKnee.rotation.x = 0;
      this.playerRig.leftElbow.rotation.x = 0;
      this.playerRig.rightElbow.rotation.x = 0;
      soundEngine.playPickup();
      this.emitHud();
      return;
    }

    const v = this.getNearestVehicle();
    if (!v) return;
    this.drivingVehicle = v;
    v.driverId = -1;
    this.stance = 'stand';
    this.peek = 0;
    this.autoRun = false;
    this.isAds = false;
    this.isHealing = false;
    soundEngine.playPickup();
    this.statusBanner = v.type === 'horse' ? 'RIDING HORSE · W / JOYSTICK TO GALLOP' : `DRIVING ${v.label.toUpperCase()}`;
    this.statusBannerTimer = 2.6;
    this.emitHud();
  }

  private getNearestVehicle(): VehicleEntity | null {
    let best: VehicleEntity | null = null;
    let bestD = 5.4;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.driverId !== null) continue;
      const d = Math.hypot(v.x - this.px, v.z - this.pz);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  public toggleNearestDoor() {
    if (this.phase !== 'playing') return;
    const door = this.getNearestDoor();
    if (!door) return;
    door.isOpen = !door.isOpen;
    door.collider.disabled = door.isOpen;
    // Prevent auto-open from immediately snapping a manually closed door back open
    door.manualCooldown = 4.0;
    soundEngine.playPickup();
    this.emitHud();
  }

  public toggleAds() {
    if (this.phase !== 'playing' || this.drivingVehicle || this.isSwimming) return;
    const w = this.getActiveWeapon();
    if (!w) return;
    this.isAds = !this.isAds;
    this.emitHud();
  }

  public cycleScope(targetScope?: ScopeLevel) {
    const w = this.getActiveWeapon();
    if (!w || !WEAPONS[w.id].canScope) return;
    if (targetScope && this.availableScopes.includes(targetScope)) {
      w.attachedScope = targetScope;
    } else {
      const idx = this.availableScopes.indexOf(w.attachedScope);
      w.attachedScope = this.availableScopes[(idx + 1) % this.availableScopes.length];
    }
    this.syncPlayerEquipmentVisuals();
    soundEngine.playPickup();
    this.emitHud();
  }

  public cycleGrip(targetGrip?: GripType) {
    const w = this.getActiveWeapon();
    if (!w || !WEAPONS[w.id].canScope || this.availableGrips.length === 0) return;
    if (targetGrip && this.availableGrips.includes(targetGrip)) {
      w.attachedGrip = targetGrip;
    } else {
      const order: GripType[] = [...this.availableGrips, 'none'];
      const cur = w.attachedGrip ?? 'none';
      const idx = order.indexOf(cur);
      w.attachedGrip = order[(idx + 1) % order.length];
    }
    this.syncPlayerEquipmentVisuals();
    soundEngine.playPickup();
    this.emitHud();
  }

  public selectSlot(slotIndex: number) {
    if (this.phase !== 'playing') return;
    if (slotIndex < 0 || slotIndex > 4) return;
    if (slotIndex === 4 && this.grenadesCount <= 0) return;
    if (slotIndex < 4 && !this.slots[slotIndex]) return;
    if (this.activeSlot === slotIndex) return;
    this.activeSlot = slotIndex;
    this.isReloading = false;
    this.isAds = false;
    this.syncPlayerEquipmentVisuals();
    soundEngine.playPickup();
    this.emitHud();
  }

  public startReload() {
    if (this.phase !== 'playing' || this.isReloading || this.isSwimming) return;
    const w = this.getActiveWeapon();
    if (!w) return;
    const spec = WEAPONS[w.id];
    if (spec.magSize === 0 || w.ammoInMag >= spec.magSize) return;
    if (this.ammoReserve[spec.ammoType] <= 0) return;

    this.isReloading = true;
    this.isAds = false;
    this.reloadDuration = spec.reloadTime;
    this.reloadTimer = spec.reloadTime;
    soundEngine.playReload();
    this.emitHud();
  }

  public useHeal(type: 'medkit' | 'firstaid' | 'bandage' | 'syringe' | 'energy') {
    if (this.phase !== 'playing' || this.isHealing || this.drivingVehicle || this.isSwimming) return;
    if (type === 'medkit' && (this.medkits <= 0 || this.health >= 100)) return;
    if (type === 'firstaid' && (this.firstAidKits <= 0 || this.health >= 85)) return;
    if (type === 'bandage' && (this.bandages <= 0 || this.health >= 75)) return;
    if (type === 'syringe' && (this.syringes <= 0 || (this.energy >= 100 && this.health >= 100))) return;
    if (type === 'energy' && (this.energyDrinks <= 0 || this.energy >= 100)) return;

    this.isHealing = true;
    this.isAds = false;
    this.healType = type;
    this.healDuration =
      type === 'medkit'
        ? 3.5
        : type === 'firstaid'
          ? 2.8
          : type === 'syringe'
            ? 2.6
            : type === 'energy'
              ? 2.0
              : 1.7;
    this.healTimer = this.healDuration;
    soundEngine.playPickup();
    this.emitHud();
  }

  private getNearestDoor(): DoorObject | null {
    let best: DoorObject | null = null;
    let bestD = 4.2;
    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      if (Math.abs(d.baseY - this.py) > 3.5) continue;
      const dist = Math.hypot(d.x - this.px, d.z - this.pz);
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    return best;
  }

  public manualPickup(lootId?: string) {
    if (this.phase !== 'playing') return;
    if (lootId) {
      const target = this.getNearbyLoot().find((l) => l.id === lootId);
      if (target) this.collectLoot(target, true);
      return;
    }
    if (this.drivingVehicle) {
      this.toggleVehicle();
      return;
    }
    const veh = this.getNearestVehicle();
    const door = this.getNearestDoor();
    const nearby = this.getNearbyLoot();

    if (veh && (!nearby[0] || Math.hypot(veh.x - this.px, veh.z - this.pz) < 3.6)) {
      this.toggleVehicle();
      return;
    }
    if (door && (!nearby[0] || Math.hypot(door.x - this.px, door.z - this.pz) < Math.hypot(nearby[0].x - this.px, nearby[0].z - this.pz) + 0.5)) {
      this.toggleNearestDoor();
      return;
    }
    if (nearby[0]) {
      this.collectLoot(nearby[0], true);
    }
  }

  public togglePause(force?: boolean) {
    if (this.phase !== 'playing' && this.phase !== 'parachute' && this.phase !== 'plane') return;
    this.isPaused = force !== undefined ? force : !this.isPaused;
    if (this.isPaused) {
      this.exitPointerLock();
    }
    this.emitHud();
  }

  public requestPointerLock() {
    if (this.phase !== 'playing' && this.phase !== 'parachute' && this.phase !== 'plane') return;
    if (this.isPaused) return;
    try {
      const maybePromise = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {});
      }
    } catch {}
  }

  public exitPointerLock() {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {}
  }

  private getActiveWeapon(): WeaponInstance | null {
    if (this.activeSlot === 4) {
      return this.grenadesCount > 0 ? { id: 'grenade', ammoInMag: this.grenadesCount, attachedScope: 1 } : null;
    }
    return this.slots[this.activeSlot];
  }

  private getActiveScope(): ScopeLevel {
    const w = this.getActiveWeapon();
    if (!w || !WEAPONS[w.id].canScope) return 1;
    return w.attachedScope;
  }

  private syncPlayerEquipmentVisuals() {
    const hideArmorInLobbyUnderwear = this.phase === 'lobby' && this.playerOutfitId === 'underwear';
    this.playerRig.vestMeshes.forEach((m, idx) => (m.visible = !hideArmorInLobbyUnderwear && idx + 1 === this.vestLevel));
    this.playerRig.helmetMeshes.forEach((m, idx) => (m.visible = !hideArmorInLobbyUnderwear && idx + 1 === this.helmetLevel));
    this.playerRig.backpackMeshes.forEach((m, idx) => (m.visible = !hideArmorInLobbyUnderwear && idx + 1 === this.backpackLevel));
    this.playerRig.panOnBack.visible = !this.isSwimming && Boolean(this.slots[3]) && this.activeSlot !== 3;
    const w = this.isSwimming ? null : this.getActiveWeapon();
    const hasGrip = Boolean(w?.attachedGrip && w.attachedGrip !== 'none');
    this.attachWeaponToRig(
      this.playerRig,
      w ? w.id : null,
      w ? w.attachedScope : 1,
      this.playerGunSkinId,
      hasGrip
    );
  }

  private bindEvents() {
    const onResize = () => {
      this.handleResize();
    };
    window.addEventListener('resize', onResize);

    const onKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      this.keys[e.code] = true;

      if (e.code === 'KeyS' && this.autoRun) {
        this.cancelAutoRun();
      }

      if (e.code === 'Space') {
        if (this.phase === 'spawn_island' || this.phase === 'plane' || this.phase === 'parachute' || this.phase === 'playing') {
          e.preventDefault();
          this.triggerJump();
        }
      } else if (e.code === 'KeyF') {
        if (this.phase === 'plane') this.ejectFromPlane();
        else if (this.phase === 'parachute') this.deployParachute();
        else if (this.phase === 'playing') this.manualPickup();
      } else if (e.code === 'KeyC') {
        this.toggleCrouch();
      } else if (e.code === 'KeyZ') {
        this.toggleProne();
      } else if (e.code === 'KeyR') {
        this.startReload();
      } else if (e.code === 'KeyQ') {
        this.togglePeek(-1);
      } else if (e.code === 'KeyE') {
        this.togglePeek(1);
      } else if (e.code === 'KeyV') {
        this.toggleAds();
      } else if (e.code === 'Tab') {
        e.preventDefault();
        this.cycleScope();
      } else if (e.code === 'Digit1') this.selectSlot(0);
      else if (e.code === 'Digit2') this.selectSlot(1);
      else if (e.code === 'Digit3') this.selectSlot(2);
      else if (e.code === 'Digit4') this.selectSlot(3);
      else if (e.code === 'Digit5') this.selectSlot(4);
      else if (e.code === 'KeyH') this.useHeal('medkit');
      else if (e.code === 'KeyJ') this.useHeal('firstaid');
      else if (e.code === 'KeyK') this.useHeal('syringe');
      else if (e.code === 'KeyB') this.useHeal('bandage');
      else if (e.code === 'KeyG') this.useHeal('energy');
      else if (e.code === 'KeyP') this.togglePause();
    };
    window.addEventListener('keydown', onKeyDown);

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys[e.code] = false;
    };
    window.addEventListener('keyup', onKeyUp);

    const onBlur = () => {
      this.keys = {};
      this.mouseFireHeld = false;
      this.touchFireHeld = false;
    };
    window.addEventListener('blur', onBlur);

    const dom = this.renderer.domElement;
    let draggingLook = false;
    let lastMouseX = 0;
    let lastMouseY = 0;

    const onMouseDown = (e: MouseEvent) => {
      soundEngine.unlock();
      if (this.phase !== 'playing' && this.phase !== 'parachute' && this.phase !== 'plane' && this.phase !== 'spawn_island') return;
      if (this.isPaused) return;
      if (e.button === 0) {
        if (!this.pointerLocked) {
          this.requestPointerLock();
          draggingLook = true;
          lastMouseX = e.clientX;
          lastMouseY = e.clientY;
        }
        if (this.phase === 'playing' && !this.drivingVehicle) {
          this.mouseFireHeld = true;
          this.trySingleShot();
        }
      } else if (e.button === 2) {
        this.toggleAds();
      }
    };
    dom.addEventListener('mousedown', onMouseDown);

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) {
        this.mouseFireHeld = false;
        draggingLook = false;
      }
    };
    window.addEventListener('mouseup', onMouseUp);

    const onMouseMove = (e: MouseEvent) => {
      if (this.pointerLocked) {
        this.addLookDelta(e.movementX, e.movementY);
      } else if (draggingLook) {
        const dx = e.clientX - lastMouseX;
        const dy = e.clientY - lastMouseY;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        this.addLookDelta(dx, dy);
      }
    };
    window.addEventListener('mousemove', onMouseMove);

    const onWheel = (e: WheelEvent) => {
      if (this.phase !== 'playing') return;
      if (this.isAds) {
        this.cycleScope();
      } else {
        const dir = e.deltaY > 0 ? 1 : -1;
        for (let step = 1; step <= 5; step++) {
          const cand = (this.activeSlot + dir * step + 5) % 5;
          if ((cand < 4 && this.slots[cand]) || (cand === 4 && this.grenadesCount > 0)) {
            this.selectSlot(cand);
            break;
          }
        }
      }
    };
    dom.addEventListener('wheel', onWheel, { passive: true });

    const onContext = (e: MouseEvent) => e.preventDefault();
    dom.addEventListener('contextmenu', onContext);

    const onLockChange = () => {
      this.pointerLocked = document.pointerLockElement === dom;
      this.emitHud();
    };
    document.addEventListener('pointerlockchange', onLockChange);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    dom.addEventListener('webglcontextlost', onContextLost);

    this.cleanupListeners = () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      dom.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('contextmenu', onContext);
      dom.removeEventListener('webglcontextlost', onContextLost);
      document.removeEventListener('pointerlockchange', onLockChange);
    };
  }

  private cleanupListeners: () => void = () => {};

  private getPlayerEyeHeight(): number {
    if (this.isSwimming) return 1.38;
    return this.stance === 'prone' ? 0.48 : this.stance === 'crouch' ? 1.12 : 1.62;
  }

  private trySingleShot() {
    if (this.phase !== 'playing' || this.isPaused || this.drivingVehicle || this.isSwimming) return;
    if (this.fireCooldown > 0) return;
    const w = this.getActiveWeapon();
    if (!w) {
      this.executeWeaponAction();
      return;
    }
    const spec = WEAPONS[w.id];
    if (!spec.auto) {
      this.executeWeaponAction();
    }
  }

  private executeWeaponAction() {
    if (this.fireCooldown > 0 || this.drivingVehicle || this.isSwimming) return;
    const w = this.getActiveWeapon();

    if (this.isHealing) {
      this.isHealing = false;
      this.healType = null;
    }

    if (!w) {
      this.fireCooldown = 0.48;
      this.punchAnimTimer = 0.25;
      soundEngine.playPanClang(0.35);
      this.performMeleeHit(24, 'FISTS', 2.7);
      return;
    }

    const spec = WEAPONS[w.id];

    if (w.id === 'grenade') {
      if (this.grenadesCount <= 0) return;
      this.grenadesCount--;
      this.fireCooldown = 1.0 / spec.fireRate;
      this.throwGrenade();
      if (this.grenadesCount === 0) {
        const nextIdx = this.slots.findIndex((s) => s !== null);
        this.selectSlot(nextIdx >= 0 ? nextIdx : 0);
      }
      this.emitHud();
      return;
    }

    if (w.id === 'pan') {
      this.fireCooldown = 1.0 / spec.fireRate;
      this.punchAnimTimer = 0.28;
      soundEngine.playPanClang(0.8);
      this.performMeleeHit(80, 'PAN', 3.6);
      return;
    }

    if (this.isReloading) return;
    if (w.ammoInMag <= 0) {
      this.startReload();
      return;
    }

    w.ammoInMag--;
    this.fireCooldown = 1.0 / spec.fireRate;

    soundEngine.playGunshot(w.id, 0);
    this.gunfirePings.push({ x: this.px, z: this.pz, life: 1.5 });

    const eyeY = this.py + this.getPlayerEyeHeight();
    _v1.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)).normalize();

    this.muzzleFlashGroup.position.set(this.px, eyeY - 0.14, this.pz).addScaledVector(_v1, 1.18);
    this.muzzleFlashGroup.lookAt(
      this.muzzleFlashGroup.position.x + _v1.x,
      this.muzzleFlashGroup.position.y + _v1.y,
      this.muzzleFlashGroup.position.z + _v1.z
    );
    this.muzzleFlashGroup.rotation.z = Math.random() * Math.PI;
    this.muzzleFlashGroup.scale.setScalar(w.id === 'awm' ? 1.7 : w.id === 'akm' ? 1.25 : 1.0);
    this.muzzleFlashGroup.visible = true;
    this.muzzleLight.position.copy(this.muzzleFlashGroup.position);
    this.muzzleLight.intensity = w.id === 'awm' ? 8.5 : 5.5;
    this.muzzleFlashTimer = 0.045;

    const baseSpread = this.isAds ? spec.spreadAds : spec.spreadHip;
    const stanceMult = this.stance === 'prone' ? 0.45 : this.stance === 'crouch' ? 0.68 : 1.0;
    const gripSpreadMult = w.attachedGrip === 'angled' ? 0.72 : w.attachedGrip === 'vertical' ? 0.84 : 1.0;
    const spread = baseSpread * stanceMult * gripSpreadMult;
    _v1.x += (Math.random() - 0.5) * spread * 2;
    _v1.y += (Math.random() - 0.5) * spread * 2;
    _v1.z += (Math.random() - 0.5) * spread * 2;
    _v1.normalize();

    this.spawnTracer(
      new THREE.Vector3(this.px, eyeY - 0.08, this.pz).addScaledVector(_v1, 0.9),
      _v1.clone(),
      spec.bulletSpeed,
      spec.range,
      spec.damage,
      spec.headshotMult,
      -1,
      spec.name
    );

    const gripRecoilMult = w.attachedGrip === 'vertical' ? 0.66 : w.attachedGrip === 'angled' ? 0.80 : 1.0;
    const recScale = (this.stance === 'prone' ? 0.48 : this.stance === 'crouch' ? 0.72 : 1.0) * gripRecoilMult;
    this.recoilPitch += spec.recoilPitch * recScale;
    this.recoilYaw += (Math.random() - 0.5) * spec.recoilYaw * 2 * recScale;
    this.weaponKick = Math.min(0.14, this.weaponKick + (w.id === 'awm' ? 0.12 : w.id === 'akm' ? 0.068 : 0.045) * gripRecoilMult);
    this.cameraShake = Math.min(0.3, this.cameraShake + (w.id === 'awm' ? 0.22 : 0.06));

    if (w.ammoInMag === 0 && this.ammoReserve[spec.ammoType] > 0) {
      this.startReload();
    }
    this.emitHud();
  }

  private performMeleeHit(dmg = 80, label = 'PAN', reach = 3.6) {
    const dirX = -Math.sin(this.yaw);
    const dirZ = -Math.cos(this.yaw);
    for (const bot of this.bots) {
      if (!bot.alive || bot.teamId === 0) continue;
      const dx = bot.x - this.px;
      const dz = bot.z - this.pz;
      const dist = Math.hypot(dx, dz);
      if (dist < reach) {
        const dot = (dx * dirX + dz * dirZ) / Math.max(0.01, dist);
        if (dot > 0.35) {
          this.damageBot(bot, dmg, false, -1, label);
          soundEngine.playPanClang(label === 'PAN' ? 1.0 : 0.45);
          break;
        }
      }
    }
  }

  private throwGrenade() {
    const eyeY = this.py + this.getPlayerEyeHeight();
    const dir = new THREE.Vector3(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch) + 0.28,
      -Math.cos(this.yaw) * Math.cos(this.pitch)
    ).normalize();

    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x4d6138, metalness: 0.4, roughness: 0.5 })
    );
    mesh.position.set(this.px, eyeY, this.pz).addScaledVector(dir, 1.0);
    this.scene.add(mesh);

    this.grenades.push({
      mesh,
      pos: mesh.position.clone(),
      vel: dir.multiplyScalar(32),
      fuse: 2.5,
      ownerId: -1,
    });
  }

  private spawnTracer(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    speed: number,
    maxDist: number,
    damage: number,
    headshotMult: number,
    ownerId: number,
    weaponName: string
  ) {
    const slot = this.tracers.find((t) => !t.active);
    if (!slot) return;
    slot.active = true;
    slot.start.copy(origin);
    slot.dir.copy(dir);
    slot.speed = speed;
    slot.traveled = 0;
    slot.maxDist = maxDist;
    slot.damage = damage;
    slot.headshotMult = headshotMult;
    slot.ownerId = ownerId;
    slot.weaponName = weaponName;
    slot.mesh.position.copy(origin);
    slot.mesh.lookAt(origin.x + dir.x * 5, origin.y + dir.y * 5, origin.z + dir.z * 5);
    slot.mesh.visible = true;
  }

  private spawnBurst(x: number, y: number, z: number, color: number, count: number, scale = 0.22) {
    let mat = this.particleMatCache.get(color);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color });
      this.particleMatCache.set(color, mat);
    }
    const maxParticles = this.isMobileLike ? 40 : 64;
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= maxParticles) break;
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.scale.setScalar(scale);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          2 + Math.random() * 10,
          (Math.random() - 0.5) * 14
        ),
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
      });
    }
  }

  private damageBot(bot: BotEntity, baseDamage: number, headshot: boolean, attackerId: number, weaponName: string) {
    if (!bot.alive) return;
    if (bot.teamId === 0 && attackerId === -1) return; // no friendly fire on squadmates
    let dmg = baseDamage;
    if (headshot) {
      const helmMult = bot.helmet === 3 ? 0.45 : bot.helmet === 2 ? 0.6 : bot.helmet === 1 ? 0.72 : 1.0;
      dmg *= helmMult;
    } else {
      const vestMult = bot.vest === 3 ? 0.45 : bot.vest === 2 ? 0.6 : bot.vest === 1 ? 0.72 : 1.0;
      dmg *= vestMult;
    }

    bot.hp -= dmg;

    if (attackerId === -1) {
      this.damageDealt += Math.round(dmg);
      this.hitMarker = { active: true, headshot, kill: bot.hp <= 0, seq: this.hitMarker.seq + 1 };
      this.hitMarkerTimer = 0.24;
      soundEngine.playHitmarker(headshot);
      if (headshot) this.hitstopTimer = 0.035;
    }

    if (bot.hp <= 0) {
      bot.alive = false;
      const killerName =
        attackerId === -1 ? this.playerName : this.bots[attackerId]?.name || 'Zone';
      if (attackerId === -1) {
        this.kills++;
        soundEngine.playKillConfirm();
        this.statusBanner = `ELIMINATED ${bot.name} (${this.kills} KILLS)`;
        this.statusBannerTimer = 2.6;
      }
      this.pushKillFeed(killerName, bot.name, weaponName, headshot, attackerId === -1 || bot.teamId === 0);
      this.spawnBurst(bot.x, bot.y + 1.0, bot.z, 0xdc2626, 8, 0.22);

      const dropId = `bot_drop_${bot.id}`;
      if (!this.lootMeshes.has(dropId)) {
        const dropItem: LootItem = {
          id: dropId,
          x: bot.x,
          y: this.getSurfaceY(bot.x, bot.z, bot.y) + 0.1,
          z: bot.z,
          category: 'weapon',
          weaponId: bot.weaponId,
          label: `${bot.weaponId.toUpperCase()} + Meds`,
          pickedUp: false,
        };
        this.lootItems.push(dropItem);
        const m = createLootMesh(dropItem, this.textures);
        m.position.set(dropItem.x, dropItem.y, dropItem.z);
        this.scene.add(m);
        this.lootMeshes.set(dropId, m);
      }

      if (this.getEnemyAliveCount() <= 0 && this.health > 0 && this.phase === 'playing') {
        this.endMatch(true);
      }
    } else if (attackerId === -1) {
      bot.state = 'combat';
      bot.targetX = this.px;
      bot.targetZ = this.pz;
    }
  }

  private damagePlayer(amount: number, headshot: boolean, attackerName: string, weaponName: string) {
    if (this.phase !== 'playing' || this.health <= 0) return;
    let dmg = amount;
    if (headshot && this.helmetLevel > 0) {
      const absorb = this.helmetLevel === 3 ? 0.55 : this.helmetLevel === 2 ? 0.4 : 0.28;
      this.helmetDurability = Math.max(0, this.helmetDurability - dmg * absorb);
      dmg *= 1 - absorb;
      if (this.helmetDurability <= 0) this.helmetLevel = 0;
    } else if (!headshot && this.vestLevel > 0) {
      const absorb = this.vestLevel === 3 ? 0.55 : this.vestLevel === 2 ? 0.4 : 0.28;
      this.vestDurability = Math.max(0, this.vestDurability - dmg * absorb);
      dmg *= 1 - absorb;
      if (this.vestDurability <= 0) this.vestLevel = 0;
    }

    this.health = Math.max(0, this.health - dmg);
    this.damageFlash = 0.65;
    this.cameraShake = Math.min(0.35, this.cameraShake + 0.16);
    this.syncPlayerEquipmentVisuals();

    if (this.health <= 0) {
      this.pushKillFeed(attackerName, this.playerName, weaponName, headshot, true);
      this.endMatch(false, attackerName);
    }
  }

  private pushKillFeed(
    killer: string,
    victim: string,
    weapon: string,
    isHeadshot: boolean,
    isPlayerInvolved: boolean
  ) {
    this.killFeed.unshift({
      id: this.killSeq++,
      killer,
      victim,
      weapon,
      isHeadshot,
      isPlayerInvolved,
      timestamp: performance.now(),
    });
    if (this.killFeed.length > 5) this.killFeed.pop();
  }

  private endMatch(won: boolean, killedBy?: string) {
    if (this.phase === 'ended') return;
    this.phase = 'ended';
    soundEngine.stopAmbientLoops();
    this.exitPointerLock();

    const aliveNow = this.getAliveCount();
    const rank = won ? 1 : Math.max(2, aliveNow);
    const placementScore = Math.max(0, 100 - rank);
    const coinsEarned = (won ? 800 : 40 + placementScore * 3) + this.kills * 55;
    const rpEarned = (won ? 65 : Math.round((50 - rank) * 0.6)) + this.kills * 12;
    const xpEarned = 80 + placementScore * 4 + this.kills * 65;

    if (won) soundEngine.playVictoryFanfare();
    else soundEngine.playDefeatTone();

    this.emitHud();
    this.onMatchEnd({
      won,
      rank,
      totalPlayers: TOTAL_PLAYERS,
      kills: this.kills,
      damage: this.damageDealt,
      survivalSeconds: Math.round(this.matchTime),
      coinsEarned,
      rpEarned,
      xpEarned,
      killedBy,
    });
  }

  private getAliveCount(): number {
    let count = this.health > 0 ? 1 : 0;
    for (let i = 0; i < this.bots.length; i++) {
      if (this.bots[i].alive) count++;
    }
    return count;
  }

  private getEnemyAliveCount(): number {
    let count = 0;
    for (let i = 0; i < this.bots.length; i++) {
      if (this.bots[i].alive && this.bots[i].teamId !== 0) count++;
    }
    return count;
  }

  private getNearbyLoot(): LootItem[] {
    const res: LootItem[] = [];
    for (let i = 0; i < this.lootItems.length; i++) {
      const item = this.lootItems[i];
      if (item.pickedUp) continue;
      const d = Math.hypot(item.x - this.px, item.z - this.pz);
      if (d < 4.0 && Math.abs(item.y - this.py) < 3.5) {
        res.push(item);
      }
    }
    return res;
  }

  private getBackpackMaxCap(): number {
    return this.backpackLevel === 3 ? 380 : this.backpackLevel === 2 ? 270 : this.backpackLevel === 1 ? 175 : 90;
  }

  private getCurrentBackpackLoad(): number {
    return (
      this.ammoReserve['556'] +
      this.ammoReserve['762'] +
      this.ammoReserve['45acp'] +
      this.ammoReserve['9mm'] +
      this.ammoReserve['300mag'] * 2 +
      this.medkits * 15 +
      this.firstAidKits * 10 +
      this.syringes * 12 +
      this.bandages * 5 +
      this.energyDrinks * 8 +
      this.grenadesCount * 12
    );
  }

  private collectLoot(item: LootItem, manual: boolean): boolean {
    if (item.pickedUp) return false;
    const maxCap = this.getBackpackMaxCap();
    const currentLoad = this.getCurrentBackpackLoad();

    const failCapacity = () => {
      if (manual) {
        this.statusBanner = `BACKPACK FULL (${currentLoad}/${maxCap}) · FIND LV.1/2/3 BACKPACK`;
        this.statusBannerTimer = 2.4;
        this.emitHud();
      }
      return false;
    };

    if (item.category === 'vest' && item.level) {
      if (item.level <= this.vestLevel && !manual) return false;
      this.vestLevel = item.level;
      this.vestDurability = item.level * 100;
      item.pickedUp = true;
    } else if (item.category === 'helmet' && item.level) {
      if (item.level <= this.helmetLevel && !manual) return false;
      this.helmetLevel = item.level;
      this.helmetDurability = item.level * 90;
      item.pickedUp = true;
    } else if (item.category === 'backpack' && item.level) {
      if (item.level <= this.backpackLevel && !manual) return false;
      if (item.level < this.backpackLevel) return false;
      this.backpackLevel = item.level;
      item.pickedUp = true;
      this.statusBanner = `BACKPACK LV.${item.level} EQUIPPED · CAPACITY ${this.getBackpackMaxCap()}`;
      this.statusBannerTimer = 2.5;
    } else if (item.category === 'medkit') {
      if (currentLoad + 15 > maxCap) return failCapacity();
      this.medkits++;
      item.pickedUp = true;
    } else if (item.category === 'firstaid') {
      if (currentLoad + 10 > maxCap) return failCapacity();
      this.firstAidKits++;
      item.pickedUp = true;
    } else if (item.category === 'bandage') {
      const addAmt = item.amount || 3;
      if (this.bandages >= (this.backpackLevel >= 2 ? 15 : 10) || currentLoad + addAmt * 5 > maxCap) {
        return failCapacity();
      }
      this.bandages += addAmt;
      item.pickedUp = true;
    } else if (item.category === 'syringe') {
      if (currentLoad + 12 > maxCap) return failCapacity();
      this.syringes++;
      item.pickedUp = true;
    } else if (item.category === 'energy') {
      if (this.energyDrinks >= (this.backpackLevel >= 2 ? 8 : 5) || currentLoad + 8 > maxCap) {
        return failCapacity();
      }
      this.energyDrinks++;
      item.pickedUp = true;
    } else if (item.category === 'ammo' && item.ammoType) {
      const addAmt = item.amount || 30;
      const weight = item.ammoType === '300mag' ? addAmt * 2 : addAmt;
      if (currentLoad + weight > maxCap) return failCapacity();
      this.ammoReserve[item.ammoType] += addAmt;
      item.pickedUp = true;
    } else if (item.category === 'scope' && item.scopeLevel) {
      if (!this.availableScopes.includes(item.scopeLevel)) {
        this.availableScopes.push(item.scopeLevel);
        this.availableScopes.sort((a, b) => a - b);
      }
      const active = this.getActiveWeapon();
      if (active && WEAPONS[active.id].canScope && item.scopeLevel > active.attachedScope) {
        active.attachedScope = item.scopeLevel;
      } else {
        for (const s of [this.slots[0], this.slots[1], this.slots[2]]) {
          if (s && WEAPONS[s.id].canScope && item.scopeLevel > s.attachedScope) {
            s.attachedScope = item.scopeLevel;
          }
        }
      }
      item.pickedUp = true;
    } else if (item.category === 'grip' && item.gripType && item.gripType !== 'none') {
      if (!this.availableGrips.includes(item.gripType)) {
        this.availableGrips.push(item.gripType);
      }
      const active = this.getActiveWeapon();
      if (active && WEAPONS[active.id].canScope && (!active.attachedGrip || active.attachedGrip === 'none')) {
        active.attachedGrip = item.gripType;
      } else {
        for (const s of [this.slots[0], this.slots[1], this.slots[2]]) {
          if (s && WEAPONS[s.id].canScope && (!s.attachedGrip || s.attachedGrip === 'none')) {
            s.attachedGrip = item.gripType;
            break;
          }
        }
      }
      item.pickedUp = true;
    } else if (item.category === 'weapon' && item.weaponId) {
      const spec = WEAPONS[item.weaponId];
      if (item.weaponId === 'grenade') {
        const maxGrenades = this.backpackLevel === 3 ? 6 : this.backpackLevel === 2 ? 4 : this.backpackLevel === 1 ? 3 : 2;
        if (this.grenadesCount >= maxGrenades || currentLoad + 12 > maxCap) return failCapacity();
        this.grenadesCount++;
        item.pickedUp = true;
      } else if (item.weaponId === 'pan') {
        if (this.slots[3] && !manual) return false;
        this.slots[3] = { id: 'pan', ammoInMag: 0, attachedScope: 1 };
        item.pickedUp = true;
      } else if (item.weaponId === 'pistol') {
        if (this.slots[2] && !manual) return false;
        const bestScope = this.availableScopes[this.availableScopes.length - 1] || 1;
        const bestGrip = this.availableGrips[0] || 'none';
        this.slots[2] = { id: 'pistol', ammoInMag: spec.magSize, attachedScope: bestScope, attachedGrip: bestGrip };
        if (!this.slots[0] && !this.slots[1]) {
          this.activeSlot = 2;
        }
        item.pickedUp = true;
      } else {
        const bestScope = this.availableScopes[this.availableScopes.length - 1] || 1;
        const bestGrip = this.availableGrips[0] || 'none';
        const newWeapon: WeaponInstance = {
          id: item.weaponId,
          ammoInMag: spec.magSize,
          attachedScope: item.weaponId === 'awm' ? (Math.max(4, bestScope) as ScopeLevel) : bestScope,
          attachedGrip: bestGrip,
        };
        if (!this.slots[0]) {
          this.slots[0] = newWeapon;
          this.activeSlot = 0;
          item.pickedUp = true;
        } else if (!this.slots[1]) {
          this.slots[1] = newWeapon;
          if (this.activeSlot === 2 || this.activeSlot === 3) this.activeSlot = 1;
          item.pickedUp = true;
        } else if (manual) {
          const targetSlot = this.activeSlot <= 1 ? this.activeSlot : 0;
          this.slots[targetSlot] = newWeapon;
          this.activeSlot = targetSlot;
          item.pickedUp = true;
        } else {
          return false;
        }
      }
    }

    if (item.pickedUp) {
      const m = this.lootMeshes.get(item.id);
      if (m) m.visible = false;
      this.syncPlayerEquipmentVisuals();
      soundEngine.playPickup();
      if (item.id.startsWith('bot_drop_')) {
        this.ammoReserve['556'] += 25;
        this.ammoReserve['762'] += 25;
        this.firstAidKits += 1;
      }
      this.emitHud();
      return true;
    }
    return false;
  }

  private resolveCollisions(nx: number, nz: number, y: number, radius: number): [number, number] {
    let x = nx;
    let z = nz;
    if (this.phase === 'spawn_island') {
      // Keep players on dry land on the offshore Spawn Island
      const dx = x - SPAWN_ISLAND.x;
      const dz = z - SPAWN_ISLAND.z;
      const dist = Math.hypot(dx, dz);
      const maxR = SPAWN_ISLAND.radius * 0.7;
      if (dist > maxR) {
        const inv = maxR / dist;
        x = SPAWN_ISLAND.x + dx * inv;
        z = SPAWN_ISLAND.z + dz * inv;
      }
    } else {
      x = THREE.MathUtils.clamp(nx, -MAP_HALF + 80, MAP_HALF - 80);
      z = THREE.MathUtils.clamp(nz, -MAP_HALF + 80, MAP_HALF - 80);
    }

    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (c.disabled) continue;
      if (y + 1.7 < c.minY || y + 0.35 > c.maxY) continue;
      if (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ) {
        const penLeft = x + radius - c.minX;
        const penRight = c.maxX - (x - radius);
        const penTop = z + radius - c.minZ;
        const penBot = c.maxZ - (z - radius);
        const minPen = Math.min(penLeft, penRight, penTop, penBot);
        if (minPen === penLeft) x = c.minX - radius;
        else if (minPen === penRight) x = c.maxX + radius;
        else if (minPen === penTop) z = c.minZ - radius;
        else z = c.maxZ + radius;
      }
    }
    return [x, z];
  }

  private updateDoors(dt: number) {
    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      if (d.manualCooldown > 0) {
        d.manualCooldown = Math.max(0, d.manualCooldown - dt);
      }

      // Auto-open door when player approaches on same floor (unless recently manually closed)
      if (
        this.phase === 'playing' &&
        !this.drivingVehicle &&
        !d.isOpen &&
        d.manualCooldown <= 0 &&
        Math.abs(d.baseY - this.py) < 3.2
      ) {
        const dist = Math.hypot(d.x - this.px, d.z - this.pz);
        if (dist < 3.1) {
          d.isOpen = true;
          d.collider.disabled = true;
          soundEngine.playPickup();
        }
      }

      const target = d.isOpen ? d.openYaw : d.closedYaw;
      if (Math.abs(d.currentAngle - target) > 0.002) {
        d.currentAngle = THREE.MathUtils.damp(d.currentAngle, target, 12, dt);
        d.hingeGroup.rotation.y = d.currentAngle;
      }
    }
  }

  private tick = () => {
    if (this.disposed) return;
    if (this.renderPaused) {
      this.lastTime = performance.now();
      this.scheduleNextTick();
      return;
    }

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsed += dt;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      if (this.composer) this.composer.render();
      else this.renderer.render(this.scene, this.camera);
      this.scheduleNextTick();
      return;
    }

    const inLobby = this.phase === 'intro' || this.phase === 'lobby';
    if (inLobby) {
      this.updateLobbyCamera(dt);
    } else if (!this.isPaused && this.phase !== 'ended') {
      this.textures.waterRipple.offset.x = (this.elapsed * 0.015) % 1;
      this.textures.waterRipple.offset.y = (this.elapsed * 0.01) % 1;
      this.textures.waterNormal.offset.x = -(this.elapsed * 0.012) % 1;
      this.textures.waterNormal.offset.y = (this.elapsed * 0.016) % 1;

      const isSnow = this.mapId === 'snow';
      const dustAttr = this.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < dustAttr.count; i++) {
        let dx = this.dustPositions[i * 3] + dt * (isSnow ? 1.1 : 0.45);
        let dy = this.dustPositions[i * 3 + 1] + (isSnow ? -dt * 3.8 : Math.sin(this.elapsed * 0.9 + i) * dt * 0.14);
        let dz = this.dustPositions[i * 3 + 2] + dt * (isSnow ? 0.6 : 0.25);
        if (dx > 28) dx -= 56;
        if (dz > 28) dz -= 56;
        if (dy > 18) dy = 0.2;
        if (dy < 0.2) dy = 17.5;
        this.dustPositions[i * 3] = dx;
        this.dustPositions[i * 3 + 1] = dy;
        this.dustPositions[i * 3 + 2] = dz;
      }
      dustAttr.needsUpdate = true;
      this.dustPoints.position.set(this.px, this.py, this.pz);
      this.godRayGroup.position.set(this.px, this.py, this.pz);

      if (this.phase === 'spawn_island') {
        this.spawnTimer -= dt;
        this.updatePlayer(dt);
        this.updateRemotePlayers(dt);
        if (this.spawnTimer <= 0) {
          this.launchPlaneFromSpawnIsland();
        }
      } else {
        this.matchTime += dt;
        this.updatePlane(dt);
        this.updateDoors(dt);
        this.updatePlayer(dt);
        this.updateBots(dt);
        this.updateRemotePlayers(dt);
        this.updateTracers(dt);
        this.updateGrenades(dt);
        this.updateParticles(dt);
        this.updateBlueZone(dt);
        this.updateLootVisuals(dt);
      }
      this.updateCamera(dt);

      this.hudEmitTimer += dt;
      if (this.hudEmitTimer >= 0.1) {
        this.hudEmitTimer = 0;
        this.emitHud();
      }
    }

    this.skyDome.position.copy(this.camera.position);
    this.skyMat.uniforms.uTime.value = this.elapsed;
    this.sunLight.position.set(this.px - 140, this.py + 210, this.pz - 115);
    this.sunLight.target.position.set(this.px, this.py, this.pz);
    if (this.gradePass) {
      this.gradePass.uniforms.uTime.value = this.elapsed;
    }
    if (this.composer && !inLobby) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.scheduleNextTick();
  };

  private scheduleNextTick() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateLobbyCamera(dt: number) {
    const t = this.elapsed * 0.42;
    if (this.playerRig.isCustomModel) {
      this.playerRig.mixer?.update(dt);
      this.playerRig.bodyPivot.rotation.y = Math.sin(t * 0.7) * 0.04;
    } else {
      this.playerRig.chest.rotation.y = Math.sin(t * 0.7) * 0.04;
      if (this.playerRig.cape) {
        this.playerRig.cape.rotation.x = 0.08 + Math.sin(this.elapsed * 2.1) * 0.05;
      }
      const armedInLobby = !(this.playerOutfitId === 'underwear' && this.playerGunSkinId === 'default');
      if (armedInLobby) {
        // Tactical Ready / Aim stance holding Blue-Silver M416 in both hands
        this.playerRig.rightArm.rotation.set(-0.98, -0.14, 0.14);
        this.playerRig.rightElbow.rotation.x = -0.78;
        this.playerRig.rightHand.rotation.set(0.08, 0.24, 0);
        this.playerRig.leftArm.rotation.set(-0.95, 0.34, -0.28);
        this.playerRig.leftElbow.rotation.x = -0.88;
        this.playerRig.leftHand.rotation.set(0.08, -0.22, 0);
      } else {
        this.playerRig.rightArm.rotation.set(0.04, 0, 0);
        this.playerRig.rightElbow.rotation.x = -0.14;
        this.playerRig.rightHand.rotation.set(0, 0, 0);
        this.playerRig.leftArm.rotation.set(-0.04, 0, 0);
        this.playerRig.leftElbow.rotation.x = -0.14;
        this.playerRig.leftHand.rotation.set(0, 0, 0);
      }
      this.playerRig.leftKnee.rotation.x = 0.05;
      this.playerRig.rightKnee.rotation.x = 0.05;
    }

    // Frame Jeep on Left + Character slightly Right-of-Center so Broken Airplane & Prone Shield Soldier stay visible behind them
    const orbitRadius = 3.7;
    const pivotX = this.px - 0.52;
    const pivotZ = this.pz - 0.15;
    const camX = pivotX + Math.sin(this.lobbyOrbitYaw) * orbitRadius;
    const camY = this.py + 1.4;
    const camZ = pivotZ + Math.cos(this.lobbyOrbitYaw) * orbitRadius;
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(pivotX, this.py + 1.22, pivotZ - 1.2);
  }

  private updatePlane(dt: number) {
    if (!this.planeGroup.visible) return;
    this.planeT += dt / 48;
    for (const prop of this.planePropellers) {
      prop.rotation.z += dt * 30;
    }

    if (this.planeT >= 1) {
      this.planeGroup.visible = false;
      if (this.phase === 'plane') {
        this.ejectFromPlane();
      }
      return;
    }

    this.planeGroup.position.lerpVectors(this.planeStart, this.planeEnd, this.planeT);
    if (this.phase === 'plane') {
      this.px = this.planeGroup.position.x;
      this.py = this.planeGroup.position.y;
      this.pz = this.planeGroup.position.z;
    }
  }

  private updatePlayer(dt: number) {
    if (this.statusBannerTimer > 0) this.statusBannerTimer -= dt;
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) this.hitMarker.active = false;
    }
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 1.8);
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        this.muzzleFlashGroup.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    for (let i = this.gunfirePings.length - 1; i >= 0; i--) {
      this.gunfirePings[i].life -= dt;
      if (this.gunfirePings[i].life <= 0) this.gunfirePings.splice(i, 1);
    }

    if (this.phase === 'plane') {
      return;
    }

    let moveF = 0;
    let moveR = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) moveF += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) moveF -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) moveR += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) moveR -= 1;

    moveF += this.joyY;
    moveR += this.joyX;

    if (this.phase === 'playing' && this.autoRun && moveF < 0.95) {
      moveF = 1;
    }

    const len = Math.hypot(moveF, moveR);
    if (len > 1) {
      moveF /= len;
      moveR /= len;
    }

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const wishX = -sinY * moveF + cosY * moveR;
    const wishZ = -cosY * moveF - sinY * moveR;

    if (this.phase === 'parachute') {
      if (this.parachuteDelay > 0) this.parachuteDelay -= dt;
      const groundY = getWalkableHeight(this.px, this.pz);
      const alt = this.py - groundY;

      if (!this.parachuteOpen && alt < 85) {
        this.deployParachute();
      }

      const hSpeed = this.parachuteOpen ? 30 : 42;
      const targetVy = this.parachuteOpen ? -13 : -36;
      this.vy = THREE.MathUtils.damp(this.vy, targetVy, 3.5, dt);
      this.vx = THREE.MathUtils.damp(this.vx, wishX * hSpeed, 4.0, dt);
      this.vz = THREE.MathUtils.damp(this.vz, wishZ * hSpeed, 4.0, dt);

      this.px = THREE.MathUtils.clamp(this.px + this.vx * dt, -MAP_HALF + 100, MAP_HALF - 100);
      this.pz = THREE.MathUtils.clamp(this.pz + this.vz * dt, -MAP_HALF + 100, MAP_HALF - 100);
      this.py += this.vy * dt;

      const landedY = getWalkableHeight(this.px, this.pz);
      if (this.py <= landedY + 0.05) {
        this.py = landedY;
        this.vy = 0;
        this.isGrounded = true;
        this.parachuteOpen = false;
        this.playerRig.parachuteGroup.visible = false;
        this.phase = 'playing';
        soundEngine.setParachuteWind(false);
        this.syncPlayerEquipmentVisuals();
        this.statusBanner = 'LANDED UNARMED · ENTER HOUSES FOR GUNS & GEAR';
        this.statusBannerTimer = 4.5;
        this.emitHud();
      }

      this.playerRig.group.position.set(this.px, this.py, this.pz);
      this.playerRig.group.rotation.y = this.yaw + Math.PI;
      this.playerRig.bodyPivot.rotation.x = this.parachuteOpen ? 0.15 : 0.85;
      this.updateGrassAround(this.px, this.pz, this.elapsed);
      return;
    }

    // Driving Vehicle OR Riding Horse
    if (this.drivingVehicle) {
      const v = this.drivingVehicle;
      const topSpeed = v.type === 'bike' ? 37 : v.type === 'dacia' ? 32 : v.type === 'uaz' ? 27 : 22;
      const targetSpd = moveF * topSpeed;
      v.speed = THREE.MathUtils.damp(v.speed, targetSpd, 4.2, dt);

      const steerRate = v.type === 'horse' || v.type === 'bike' ? 2.4 : 1.75;
      if (Math.abs(v.speed) > 0.6 || Math.abs(moveR) > 0.1) {
        const turnSign = v.speed >= -0.2 ? 1 : -1;
        v.yaw -= moveR * steerRate * dt * turnSign;
      }

      const fwdX = Math.sin(v.yaw);
      const fwdZ = Math.cos(v.yaw);
      const nextX = v.x + fwdX * v.speed * dt;
      const nextZ = v.z + fwdZ * v.speed * dt;
      const [rx, rz] = this.resolveCollisions(nextX, nextZ, v.y, v.type === 'horse' || v.type === 'bike' ? 0.9 : 1.65);
      v.x = rx;
      v.z = rz;
      v.y = Math.max(WATER_LEVEL - 0.1, getWalkableHeight(v.x, v.z));
      v.mesh.position.set(v.x, v.y, v.z);
      v.mesh.rotation.y = v.yaw;

      // Animate galloping horse legs
      if (v.type === 'horse' && Array.isArray(v.mesh.userData.legs)) {
        const legs = v.mesh.userData.legs as THREE.Group[];
        v.animTime += dt * Math.abs(v.speed) * 0.75;
        const amp = Math.min(0.75, Math.abs(v.speed) * 0.05);
        legs.forEach((leg, idx) => {
          const phase = idx < 2 ? 0 : Math.PI * 0.85;
          const side = idx % 2 === 0 ? 0 : 0.35;
          leg.rotation.x = Math.sin(v.animTime + phase + side) * amp;
        });
      }

      this.px = v.x;
      this.py = v.y;
      this.pz = v.z;
      this.vx = fwdX * v.speed;
      this.vz = fwdZ * v.speed;
      const seatY = v.type === 'horse' ? 1.52 : v.type === 'bike' ? 0.82 : 0.72;
      this.playerRig.group.position.set(v.x, v.y + seatY, v.z);
      this.playerRig.group.rotation.y = v.yaw;
      this.playerRig.group.visible = true;
      this.playerRig.bodyPivot.rotation.set(v.type === 'bike' ? 0.25 : 0.05, 0, 0);
      this.playerRig.torso.rotation.set(0, 0, 0);
      this.playerRig.chest.rotation.set(0, 0, 0);
      this.playerRig.leftLeg.rotation.x = -1.1;
      this.playerRig.rightLeg.rotation.x = -1.1;
      this.playerRig.leftKnee.rotation.x = 1.18;
      this.playerRig.rightKnee.rotation.x = 1.18;
      this.playerRig.rightArm.rotation.x = -0.75;
      this.playerRig.leftArm.rotation.x = -0.75;
      this.playerRig.rightElbow.rotation.x = -0.45;
      this.playerRig.leftElbow.rotation.x = -0.45;

      this.sunLight.position.set(this.px - 140, this.py + 210, this.pz - 115);
      this.sunLight.target.position.set(this.px, this.py, this.pz);
      this.updateGrassAround(this.px, this.pz, this.elapsed);
      return;
    }

    // Ground & Swimming Movement (Faster Athletic Run Speed + Auto-Swim in Water)
    if (this.punchAnimTimer > 0) this.punchAnimTimer = Math.max(0, this.punchAnimTimer - dt);
    const prevSwimming = this.isSwimming;
    const rawSurfaceY = this.getSurfaceY(this.px, this.pz, this.py);
    const inDeepWater = isWaterAt(this.px, this.pz) && rawSurfaceY < WATER_LEVEL - 0.52;
    this.isSwimming = inDeepWater;

    if (this.isSwimming && !prevSwimming) {
      this.stance = 'stand';
      this.peek = 0;
      this.isAds = false;
      this.isReloading = false;
      this.isHealing = false;
      this.mouseFireHeld = false;
      this.touchFireHeld = false;
      this.syncPlayerEquipmentVisuals();
      this.statusBanner = 'SWIMMING · WEAPONS DISABLED IN WATER';
      this.statusBannerTimer = 2.6;
      this.emitHud();
    } else if (!this.isSwimming && prevSwimming) {
      this.syncPlayerEquipmentVisuals();
      this.emitHud();
    }

    const boostMult = this.energy > 50 ? 1.09 : 1.0;
    const baseStanceSpeed = this.isSwimming
      ? 6.6
      : this.stance === 'prone'
        ? 4.0
        : this.stance === 'crouch'
          ? 7.4
          : 14.2;
    const maxSpeed = (this.isAds ? Math.min(baseStanceSpeed, 5.4) : baseStanceSpeed) * boostMult;

    this.vx = THREE.MathUtils.damp(this.vx, wishX * maxSpeed, 15, dt);
    this.vz = THREE.MathUtils.damp(this.vz, wishZ * maxSpeed, 15, dt);

    const nextX = this.px + this.vx * dt;
    const nextZ = this.pz + this.vz * dt;
    const [rx, rz] = this.resolveCollisions(nextX, nextZ, this.py, 0.45);
    this.px = rx;
    this.pz = rz;

    const wasGrounded = this.isGrounded;
    const preVy = this.vy;

    if (this.isSwimming) {
      const swimFloatY = WATER_LEVEL - 0.92;
      this.py = THREE.MathUtils.damp(this.py, swimFloatY, 8, dt);
      this.vy = 0;
      this.isGrounded = true;
    } else {
      this.vy -= 24.0 * dt;
      this.py += this.vy * dt;
      const groundY = Math.max(WATER_LEVEL - 0.6, this.getSurfaceY(this.px, this.pz, this.py));

      if (this.py <= groundY) {
        if (!wasGrounded && preVy < -3.0) {
          this.landingVel -= Math.min(3.0, -preVy * 0.2);
        }
        this.py = groundY;
        this.vy = 0;
        this.isGrounded = true;
      } else if (wasGrounded && this.vy <= 0 && this.py - groundY <= 0.48) {
        // Smoothly step down interior stairs & porch ramps without micro-bounces
        this.py = groundY;
        this.vy = 0;
        this.isGrounded = true;
      } else {
        this.isGrounded = false;
      }
    }

    // Spring-damper landing compression physics
    this.landingVel += (-140 * this.landingCompress - 16 * this.landingVel) * dt;
    this.landingCompress = THREE.MathUtils.clamp(this.landingCompress + this.landingVel * dt, -0.34, 0.14);

    if (this.energy > 0) {
      this.energy = Math.max(0, this.energy - dt * 1.1);
      if (this.health < 100) {
        this.health = Math.min(100, this.health + dt * 2.2);
      }
    }

    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (!this.isSwimming && (this.mouseFireHeld || this.touchFireHeld)) {
      const w = this.getActiveWeapon();
      if (w && WEAPONS[w.id].auto) {
        this.executeWeaponAction();
      }
    }

    if (this.isReloading && !this.isSwimming) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        const w = this.getActiveWeapon();
        if (w) {
          const spec = WEAPONS[w.id];
          const needed = spec.magSize - w.ammoInMag;
          const take = Math.min(needed, this.ammoReserve[spec.ammoType]);
          w.ammoInMag += take;
          this.ammoReserve[spec.ammoType] -= take;
        }
        this.emitHud();
      }
    }

    if (this.isHealing && !this.isSwimming) {
      this.healTimer -= dt;
      if (this.healTimer <= 0) {
        this.isHealing = false;
        if (this.healType === 'medkit' && this.medkits > 0) {
          this.medkits--;
          this.health = 100;
        } else if (this.healType === 'firstaid' && this.firstAidKits > 0) {
          this.firstAidKits--;
          this.health = Math.min(85, this.health + 75);
        } else if (this.healType === 'bandage' && this.bandages > 0) {
          this.bandages--;
          this.health = Math.min(75, this.health + 15);
        } else if (this.healType === 'syringe' && this.syringes > 0) {
          this.syringes--;
          this.energy = 100;
          this.health = Math.min(100, this.health + 25);
        } else if (this.healType === 'energy' && this.energyDrinks > 0) {
          this.energyDrinks--;
          this.energy = Math.min(100, this.energy + 45);
        }
        this.healType = null;
        soundEngine.playPickup();
        this.emitHud();
      }
    }

    this.autoPickupTimer += dt;
    if (this.autoPickupTimer >= 0.22) {
      this.autoPickupTimer = 0;
      const nearby = this.getNearbyLoot();
      for (const item of nearby) {
        if (Math.hypot(item.x - this.px, item.z - this.pz) < 2.9) {
          this.collectLoot(item, false);
        }
      }
    }

    const hSpeed = Math.hypot(this.vx, this.vz);
    if (this.isSwimming) {
      this.stridePhase += dt * (1.8 + hSpeed * 0.45);
      this.footstepTimer -= dt;
      if (hSpeed > 0.6 && this.footstepTimer <= 0) {
        this.footstepTimer = 0.46;
        soundEngine.playFootstep('water');
      }
    } else if (this.isGrounded && hSpeed > 0.6) {
      // Distance-locked stride cycle prevents foot sliding & drives realistic gait kinematics
      const strideLen = this.stance === 'prone' ? 0.55 : this.stance === 'crouch' ? 0.72 : 0.92;
      this.stridePhase += (hSpeed * dt) / strideLen;
      this.footstepTimer -= dt * (hSpeed / 7.2);
      if (this.footstepTimer <= 0) {
        this.footstepTimer = this.stance === 'prone' ? 0.52 : 0.34;
        soundEngine.playFootstep(isWaterAt(this.px, this.pz) ? 'water' : Math.abs(this.px + 430) < 180 ? 'concrete' : 'grass');
      }
    }

    const hasWeapon = !this.isSwimming && Boolean(this.getActiveWeapon());
    const fwdDot = -Math.sin(this.yaw) * this.vx + -Math.cos(this.yaw) * this.vz;
    const rightDot = Math.cos(this.yaw) * this.vx - Math.sin(this.yaw) * this.vz;
    this.leanPitch = THREE.MathUtils.damp(
      this.leanPitch,
      this.stance === 'prone' || this.isSwimming ? 0 : THREE.MathUtils.clamp(fwdDot * 0.016, -0.12, 0.24),
      12,
      dt
    );
    this.leanRoll = THREE.MathUtils.damp(
      this.leanRoll,
      this.stance === 'prone' || this.isSwimming ? 0 : THREE.MathUtils.clamp(-rightDot * 0.014, -0.15, 0.15),
      12,
      dt
    );

    this.animateCharacterRig(this.playerRig, dt, {
      stance: this.stance,
      speed: hSpeed,
      maxSpeed: 14.2,
      phase: this.stridePhase * Math.PI,
      isGrounded: this.isGrounded,
      isParachute: false,
      isSwimming: this.isSwimming,
      isAutoRun: this.autoRun && this.phase === 'playing',
      hasWeapon,
      isAds: this.isAds,
      peek: this.peek,
      punchTimer: this.punchAnimTimer,
      landingCompress: this.landingCompress,
      leanPitch: this.leanPitch,
      leanRoll: this.leanRoll,
      weaponKick: this.weaponKick,
    });

    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.rotation.y = this.yaw + Math.PI;
    this.playerRig.group.visible = !(this.isAds && this.getActiveScope() > 1);

    this.weaponKick = THREE.MathUtils.damp(this.weaponKick, 0, 18, dt);
    if (!this.playerRig.isCustomModel) {
      this.playerRig.weaponMount.position.z = 0.07 - this.weaponKick;
    }
    this.playerRig.weaponMount.rotation.x = -this.weaponKick * 1.35;
    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 12, dt);
    this.recoilYaw = THREE.MathUtils.damp(this.recoilYaw, 0, 12, dt);
    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.2);

    this.sunLight.position.set(this.px - 140, this.py + 210, this.pz - 115);
    this.sunLight.target.position.set(this.px, this.py, this.pz);
    this.updateGrassAround(this.px, this.pz, this.elapsed);
  }

  private animateCharacterRig(
    rig: CharacterRig,
    dt: number,
    opts: {
      stance: PlayerStance;
      speed: number;
      maxSpeed: number;
      phase: number;
      isGrounded: boolean;
      isParachute: boolean;
      isSwimming?: boolean;
      isAutoRun?: boolean;
      hasWeapon: boolean;
      isAds: boolean;
      peek: -1 | 0 | 1;
      punchTimer: number;
      landingCompress: number;
      leanPitch: number;
      leanRoll: number;
      weaponKick: number;
    }
  ) {
    if (rig.isCustomModel) {
      this.animateCustomRig(rig, dt, opts);
      return;
    }

    if (opts.isParachute) {
      rig.bodyPivot.rotation.set(0.16, 0, 0);
      rig.bodyPivot.position.y = 0;
      rig.torso.position.y = 0.88;
      rig.torso.rotation.set(0, 0, 0);
      rig.chest.rotation.set(0, 0, 0);
      rig.head.rotation.set(-0.15, 0, 0);
      rig.leftLeg.rotation.x = 0.22;
      rig.rightLeg.rotation.x = -0.18;
      rig.leftKnee.rotation.x = 0.32;
      rig.rightKnee.rotation.x = 0.28;
      rig.leftArm.rotation.x = -2.45;
      rig.rightArm.rotation.x = -2.45;
      rig.leftElbow.rotation.x = -0.45;
      rig.rightElbow.rotation.x = -0.45;
      return;
    }

    if (opts.isSwimming) {
      const swimMove = opts.speed > 0.5;
      const stroke = swimMove ? Math.sin(opts.phase) : Math.sin(opts.phase * 0.45) * 0.35;
      const flutter = Math.sin(opts.phase * 1.6);
      rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, swimMove ? Math.PI * 0.41 : 0.28, 10, dt);
      rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, 0.55 + Math.sin(opts.phase * 0.5) * 0.04, 10, dt);
      rig.torso.position.y = THREE.MathUtils.damp(rig.torso.position.y, 0.88, 10, dt);
      rig.torso.rotation.set(0, 0, Math.cos(opts.phase) * (swimMove ? 0.18 : 0.04));
      rig.chest.rotation.y = THREE.MathUtils.damp(rig.chest.rotation.y, stroke * (swimMove ? 0.24 : 0.05), 10, dt);
      rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, swimMove ? -0.62 : -0.22, 10, dt);

      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, flutter * (swimMove ? 0.42 : 0.16), 12, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -flutter * (swimMove ? 0.42 : 0.16), 12, dt);
      rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, 0.3 + Math.max(0, flutter) * 0.35, 12, dt);
      rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, 0.3 + Math.max(0, -flutter) * 0.35, 12, dt);
      rig.leftFoot.rotation.x = THREE.MathUtils.damp(rig.leftFoot.rotation.x, 0.45, 12, dt);
      rig.rightFoot.rotation.x = THREE.MathUtils.damp(rig.rightFoot.rotation.x, 0.45, 12, dt);

      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, swimMove ? -1.45 + stroke * 1.15 : -0.8 + stroke * 0.4, 12, dt);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, swimMove ? -1.45 - stroke * 1.15 : -0.8 - stroke * 0.4, 12, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, swimMove ? 0.25 : 0.55, 12, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, swimMove ? -0.25 : -0.55, 12, dt);
      rig.rightElbow.rotation.x = THREE.MathUtils.damp(rig.rightElbow.rotation.x, -0.55, 12, dt);
      rig.leftElbow.rotation.x = THREE.MathUtils.damp(rig.leftElbow.rotation.x, -0.55, 12, dt);
      return;
    }

    const isMoving = opts.speed > 0.55;
    const moveRatio = THREE.MathUtils.clamp(opts.speed / Math.max(1, opts.maxSpeed), 0, 1.15);
    const amp = isMoving ? THREE.MathUtils.clamp(0.28 + moveRatio * 0.72, 0, 1.0) : 0;
    const s = Math.sin(opts.phase);
    const c = Math.cos(opts.phase);

    // PRONE POSTURE: +Math.PI * 0.475 tilts head (+Y) FORWARD (+Z) and legs (-Y) BACKWARD (-Z)!
    const isProne = opts.stance === 'prone';
    const isCrouch = opts.stance === 'crouch';
    const isSprintForward = Boolean(opts.isAutoRun) && isMoving && !isProne && !isCrouch && !opts.isAds;

    const targetBodyPitch = isProne ? Math.PI * 0.475 : 0;
    const bounceY = !isProne && isMoving && opts.isGrounded ? Math.abs(c) * -0.055 * amp : 0;
    const targetBodyY = isProne ? 0.22 : Math.max(-0.28, opts.landingCompress + bounceY);
    const targetTorsoY = isCrouch ? 0.59 : 0.88;
    const targetTorsoPitch = isProne
      ? 0
      : isCrouch
        ? 0.24
        : isSprintForward
          ? Math.max(0.24, opts.leanPitch)
          : opts.leanPitch;
    const targetTorsoRoll = isProne ? 0 : -opts.peek * 0.34 + opts.leanRoll;
    // +X rotates head forward (+Z) so head leans clearly ahead while auto-running
    const targetHeadPitch = isProne
      ? -0.68
      : isCrouch
        ? -0.16
        : isSprintForward
          ? 0.24
          : Math.max(0, opts.leanPitch * 0.45);
    const chestTwist = !isProne && isMoving ? s * (opts.hasWeapon && !isSprintForward ? 0.08 : 0.16) * amp : 0;

    rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, targetBodyPitch, 14, dt);
    rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, targetBodyY, 18, dt);
    rig.torso.position.y = THREE.MathUtils.damp(rig.torso.position.y, targetTorsoY, 14, dt);
    rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, targetTorsoPitch, 12, dt);
    rig.torso.rotation.z = THREE.MathUtils.damp(rig.torso.rotation.z, targetTorsoRoll, 14, dt);
    rig.chest.rotation.y = THREE.MathUtils.damp(rig.chest.rotation.y, chestTwist, 14, dt);
    rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, targetHeadPitch, 14, dt);

    // Articulated Legs: Hip -> Knee -> Foot
    if (isProne) {
      const crawl = isMoving ? s * 0.24 : 0;
      const crawlOpp = isMoving ? -s * 0.24 : 0;
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -0.05 + crawl, 12, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -0.05 + crawlOpp, 12, dt);
      rig.leftLeg.rotation.z = THREE.MathUtils.damp(rig.leftLeg.rotation.z, -0.14 - Math.max(0, crawl) * 0.4, 12, dt);
      rig.rightLeg.rotation.z = THREE.MathUtils.damp(rig.rightLeg.rotation.z, 0.14 + Math.max(0, crawlOpp) * 0.4, 12, dt);
      rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, 0.26 + Math.max(0, crawl) * 1.1, 12, dt);
      rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, 0.26 + Math.max(0, crawlOpp) * 1.1, 12, dt);
      rig.leftFoot.rotation.x = THREE.MathUtils.damp(rig.leftFoot.rotation.x, 0.55, 12, dt);
      rig.rightFoot.rotation.x = THREE.MathUtils.damp(rig.rightFoot.rotation.x, 0.55, 12, dt);
    } else if (!opts.isGrounded) {
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -0.45, 10, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0.28, 10, dt);
      rig.leftLeg.rotation.z = THREE.MathUtils.damp(rig.leftLeg.rotation.z, 0, 10, dt);
      rig.rightLeg.rotation.z = THREE.MathUtils.damp(rig.rightLeg.rotation.z, 0, 10, dt);
      rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, 0.85, 10, dt);
      rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, 0.55, 10, dt);
      rig.leftFoot.rotation.x = THREE.MathUtils.damp(rig.leftFoot.rotation.x, 0.25, 10, dt);
      rig.rightFoot.rotation.x = THREE.MathUtils.damp(rig.rightFoot.rotation.x, 0.25, 10, dt);
    } else if (isMoving) {
      // Positive hip bias keeps stride driving cleanly behind body (-Z) on auto-run sprint
      const crouchHipBias = isCrouch ? -0.68 : isSprintForward ? 0.22 : 0.06;
      const crouchKneeBias = isCrouch ? 1.12 : isSprintForward ? 0.24 : 0.16;
      const strideAmp = (isCrouch ? 0.52 : isSprintForward ? 0.88 : 0.84) * amp;

      // s > 0 -> lHip negative (+Z Left leg FORWARD), rHip positive (-Z Right leg BACKWARD)
      const lHip = crouchHipBias - s * strideAmp;
      const rHip = crouchHipBias + s * strideAmp;
      const lKnee = crouchKneeBias + Math.max(0, -s * 0.96 * amp) - opts.landingCompress * 1.9;
      const rKnee = crouchKneeBias + Math.max(0, s * 0.96 * amp) - opts.landingCompress * 1.9;
      const lFoot = Math.max(-0.35, Math.min(0.45, -lHip * 0.35 - 0.12));
      const rFoot = Math.max(-0.35, Math.min(0.45, -rHip * 0.35 - 0.12));

      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, lHip, 18, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, rHip, 18, dt);
      rig.leftLeg.rotation.z = THREE.MathUtils.damp(rig.leftLeg.rotation.z, 0, 14, dt);
      rig.rightLeg.rotation.z = THREE.MathUtils.damp(rig.rightLeg.rotation.z, 0, 14, dt);
      rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, lKnee, 18, dt);
      rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, rKnee, 18, dt);
      rig.leftFoot.rotation.x = THREE.MathUtils.damp(rig.leftFoot.rotation.x, lFoot, 18, dt);
      rig.rightFoot.rotation.x = THREE.MathUtils.damp(rig.rightFoot.rotation.x, rFoot, 18, dt);
    } else {
      const idleKnee = isCrouch ? 1.15 : Math.max(0.05, -opts.landingCompress * 2.1);
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, isCrouch ? -0.68 : 0, 12, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, isCrouch ? -0.42 : 0, 12, dt);
      rig.leftLeg.rotation.z = THREE.MathUtils.damp(rig.leftLeg.rotation.z, 0, 12, dt);
      rig.rightLeg.rotation.z = THREE.MathUtils.damp(rig.rightLeg.rotation.z, 0, 12, dt);
      rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, idleKnee, 12, dt);
      rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, isCrouch ? 0.92 : idleKnee, 12, dt);
      rig.leftFoot.rotation.x = THREE.MathUtils.damp(rig.leftFoot.rotation.x, 0, 12, dt);
      rig.rightFoot.rotation.x = THREE.MathUtils.damp(rig.rightFoot.rotation.x, 0, 12, dt);
    }

    // Articulated Arms + Elbows + Hands
    if (opts.punchTimer > 0) {
      rig.rightArm.rotation.x = -1.58;
      rig.rightElbow.rotation.x = -0.22;
      rig.rightHand.rotation.x = -0.15;
      rig.leftArm.rotation.x = -0.52;
      rig.leftElbow.rotation.x = -1.1;
      rig.leftHand.rotation.x = 0.1;
    } else if (isProne) {
      const crawlArm = isMoving ? s * 0.36 : 0;
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -2.42 + crawlArm, 14, dt);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -2.42 - crawlArm, 14, dt);
      rig.rightElbow.rotation.x = THREE.MathUtils.damp(rig.rightElbow.rotation.x, -1.05 - Math.abs(crawlArm) * 0.3, 14, dt);
      rig.leftElbow.rotation.x = THREE.MathUtils.damp(rig.leftElbow.rotation.x, -1.05 - Math.abs(crawlArm) * 0.3, 14, dt);
      rig.rightHand.rotation.x = THREE.MathUtils.damp(rig.rightHand.rotation.x, 0.25, 14, dt);
      rig.leftHand.rotation.x = THREE.MathUtils.damp(rig.leftHand.rotation.x, 0.25, 14, dt);
    } else if (opts.hasWeapon && !isSprintForward) {
      // Opposite-arm rhythm synced to legs: s > 0 (left leg forward) -> right arm forward (-), left arm back (+)
      const runBob = isMoving ? s * 0.18 * amp : 0;
      const targetRArm = (opts.isAds ? -1.36 : -0.66) - runBob * 0.65 - opts.weaponKick * 1.4;
      const targetLArm = (opts.isAds ? -1.08 : -0.46) + runBob * 0.85;
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, targetRArm, 16, dt);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, targetLArm, 16, dt);
      rig.rightElbow.rotation.x = THREE.MathUtils.damp(
        rig.rightElbow.rotation.x,
        opts.isAds ? -0.35 : -0.56 - Math.max(0, runBob) * 0.4,
        16,
        dt
      );
      rig.leftElbow.rotation.x = THREE.MathUtils.damp(
        rig.leftElbow.rotation.x,
        opts.isAds ? -0.58 : -0.78 - Math.max(0, -runBob) * 0.45,
        16,
        dt
      );
      rig.rightHand.rotation.x = THREE.MathUtils.damp(rig.rightHand.rotation.x, -opts.weaponKick * 0.8, 16, dt);
      rig.leftHand.rotation.x = THREE.MathUtils.damp(rig.leftHand.rotation.x, runBob * 0.35, 16, dt);
    } else {
      // Athletic / Auto-Run sprint: strict opposite arm-leg swing (Left leg forward -> Right arm forward; Right leg forward -> Left arm forward)
      const armSwing = isMoving ? s * (isSprintForward ? 0.88 : 0.86) * amp : 0;
      const baseRightArm = isSprintForward && opts.hasWeapon ? -0.28 : -0.14;
      const rArm = baseRightArm - armSwing - opts.weaponKick * 0.8;
      const lArm = -0.14 + armSwing;
      const rElbow = isMoving ? -0.78 - Math.max(0, armSwing) * 0.52 : -0.18;
      const lElbow = isMoving ? -0.78 - Math.max(0, -armSwing) * 0.52 : -0.18;
      const rHand = isMoving ? -0.22 - armSwing * 0.32 : 0;
      const lHand = isMoving ? -0.22 + armSwing * 0.32 : 0;

      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, rArm, 16, dt);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, lArm, 16, dt);
      rig.rightElbow.rotation.x = THREE.MathUtils.damp(rig.rightElbow.rotation.x, rElbow, 16, dt);
      rig.leftElbow.rotation.x = THREE.MathUtils.damp(rig.leftElbow.rotation.x, lElbow, 16, dt);
      rig.rightHand.rotation.x = THREE.MathUtils.damp(rig.rightHand.rotation.x, rHand, 16, dt);
      rig.leftHand.rotation.x = THREE.MathUtils.damp(rig.leftHand.rotation.x, lHand, 16, dt);
    }

    // Ensure lobby showcase Y/Z arm twists smoothly zero out during gameplay
    rig.rightArm.rotation.y = THREE.MathUtils.damp(rig.rightArm.rotation.y, 0, 14, dt);
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, 0, 14, dt);
    rig.leftArm.rotation.y = THREE.MathUtils.damp(rig.leftArm.rotation.y, 0, 14, dt);
    rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0, 14, dt);
    rig.rightHand.rotation.y = THREE.MathUtils.damp(rig.rightHand.rotation.y, 0, 14, dt);
    rig.leftHand.rotation.y = THREE.MathUtils.damp(rig.leftHand.rotation.y, 0, 14, dt);
  }

  private animateCustomRig(
    rig: CharacterRig,
    dt: number,
    opts: {
      stance: PlayerStance;
      speed: number;
      maxSpeed: number;
      phase: number;
      isGrounded: boolean;
      isParachute: boolean;
      isSwimming?: boolean;
      isAutoRun?: boolean;
      hasWeapon: boolean;
      isAds: boolean;
      peek: -1 | 0 | 1;
      punchTimer: number;
      landingCompress: number;
      leanPitch: number;
      leanRoll: number;
      weaponKick: number;
    }
  ) {
    const isMoving = opts.speed > 0.55;
    const isProne = opts.stance === 'prone';
    const isCrouch = opts.stance === 'crouch';
    const isSprintForward = Boolean(opts.isAutoRun) && isMoving && !isProne && !isCrouch && !opts.isAds;
    const moveRatio = THREE.MathUtils.clamp(opts.speed / Math.max(1, opts.maxSpeed), 0, 1.15);
    const amp = isMoving ? THREE.MathUtils.clamp(0.32 + moveRatio * 0.68, 0, 1.0) : 0;
    const s = Math.sin(opts.phase);
    const c = Math.cos(opts.phase);

    // Overall body posture (prone tilt, crouch compress, auto-run forward lean, peek roll)
    const targetPitch = opts.isParachute
      ? 0.16
      : opts.isSwimming
        ? Math.PI * 0.36
        : isProne
          ? Math.PI * 0.475
          : isSprintForward
            ? Math.max(0.18, opts.leanPitch)
            : opts.leanPitch * 0.7;
    const targetBodyY = opts.isSwimming
      ? 0.48
      : isProne
        ? 0.22
        : !isProne && isMoving && opts.isGrounded && !rig.mixer
          ? Math.max(-0.28, opts.landingCompress + Math.abs(c) * 0.05 * amp)
          : Math.max(-0.28, opts.landingCompress);
    const targetScaleY = isCrouch && !rig.actions?.crouch ? 0.72 : 1.0;

    rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, targetPitch, 14, dt);
    rig.bodyPivot.rotation.z = THREE.MathUtils.damp(
      rig.bodyPivot.rotation.z,
      isProne ? 0 : -opts.peek * 0.3 + opts.leanRoll,
      14,
      dt
    );
    rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, targetBodyY, 16, dt);
    rig.bodyPivot.scale.y = THREE.MathUtils.damp(rig.bodyPivot.scale.y, targetScaleY, 14, dt);

    if (rig.mixer && rig.actions) {
      let desired: 'idle' | 'walk' | 'run' | 'jump' | 'crouch' | 'prone' = 'idle';
      if (isProne && rig.actions.prone) {
        desired = 'prone';
      } else if (isCrouch && rig.actions.crouch) {
        desired = 'crouch';
      } else if (!opts.isGrounded && !opts.isParachute && rig.actions.jump) {
        desired = 'jump';
      } else if (isMoving) {
        if (opts.speed > 7.5 && rig.actions.run) desired = 'run';
        else if (rig.actions.walk) desired = 'walk';
        else if (rig.actions.run) desired = 'run';
      }

      if (desired !== rig.activeAction && rig.actions[desired]) {
        const prev = rig.activeAction ? rig.actions[rig.activeAction] : null;
        prev?.fadeOut(0.18);
        rig.actions[desired]!.reset().fadeIn(0.18).play();
        rig.activeAction = desired;
      }

      if (rig.activeAction === 'run' || rig.activeAction === 'walk') {
        rig.actions[rig.activeAction]!.timeScale = THREE.MathUtils.clamp(0.75 + moveRatio * 0.65, 0.7, 1.5);
      }
      rig.mixer.update(dt);
    } else if (rig.customHasHumanoidBones && rig.customBoneRest) {
      const addBoneRot = (bone: THREE.Object3D, dx: number, dy = 0, dz = 0) => {
        const rest = rig.customBoneRest?.get(bone);
        if (!rest) return;
        bone.rotation.x = THREE.MathUtils.damp(bone.rotation.x, rest.x + dx, 16, dt);
        bone.rotation.y = THREE.MathUtils.damp(bone.rotation.y, rest.y + dy, 16, dt);
        bone.rotation.z = THREE.MathUtils.damp(bone.rotation.z, rest.z + dz, 16, dt);
      };

      const hipBias = isCrouch ? -0.52 : isSprintForward ? 0.16 : 0.04;
      const strideAmp = (isMoving ? (isCrouch ? 0.45 : 0.72) * amp : 0);
      const lHip = hipBias - s * strideAmp;
      const rHip = hipBias + s * strideAmp;
      const armSwing = isMoving ? s * 0.74 * amp : 0;

      addBoneRot(rig.leftLeg, lHip);
      addBoneRot(rig.rightLeg, rHip);
      addBoneRot(rig.leftKnee, isMoving ? 0.18 + Math.max(0, -s * 0.65 * amp) : isCrouch ? 0.95 : 0.04);
      addBoneRot(rig.rightKnee, isMoving ? 0.18 + Math.max(0, s * 0.65 * amp) : isCrouch ? 0.95 : 0.04);
      addBoneRot(rig.rightArm, opts.hasWeapon && !isSprintForward ? -0.58 - armSwing * 0.4 : -armSwing);
      addBoneRot(rig.leftArm, opts.hasWeapon && !isSprintForward ? -0.45 + armSwing * 0.4 : armSwing);
      addBoneRot(rig.head, isSprintForward ? 0.18 : 0, isMoving ? s * 0.03 : 0);
      addBoneRot(rig.chest, isSprintForward ? 0.14 : 0, isMoving ? s * 0.08 * amp : 0);
    } else {
      // Unrigged static mesh fallback: smooth athletic lean and subtle step sway
      rig.bodyPivot.rotation.y = THREE.MathUtils.damp(
        rig.bodyPivot.rotation.y,
        isMoving && !isProne ? s * 0.07 * amp : 0,
        12,
        dt
      );
    }
  }

  private updateBots(dt: number) {
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.alive) continue;

      if (b.state === 'plane') {
        if (this.matchTime >= b.dropDelay) {
          b.state = 'parachute';
          b.x = THREE.MathUtils.lerp(this.planeStart.x, this.planeEnd.x, Math.min(0.92, this.planeT));
          b.z = THREE.MathUtils.lerp(this.planeStart.z, this.planeEnd.z, Math.min(0.92, this.planeT));
          b.y = 400;
        }
        continue;
      }

      if (b.state === 'parachute') {
        const dx = b.targetX - b.x;
        const dz = b.targetZ - b.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 8) {
          b.x += (dx / dist) * 32 * dt;
          b.z += (dz / dist) * 32 * dt;
          b.yaw = Math.atan2(-dx, -dz);
        }
        b.y -= 26 * dt;
        const groundY = getWalkableHeight(b.x, b.z);
        if (b.y <= groundY) {
          b.y = groundY;
          b.state = 'roam';
        }
        continue;
      }

      // After landing, bots loot weapons after brief search inside compounds
      if (!b.hasLootedWeapon) {
        b.lootReadyDelay -= dt;
        if (b.lootReadyDelay <= 0) {
          b.hasLootedWeapon = true;
          b.vest = Math.random() > 0.65 ? 2 : Math.random() > 0.35 ? 1 : 0;
          b.helmet = Math.random() > 0.7 ? 2 : Math.random() > 0.4 ? 1 : 0;
        }
      }

      const distFromZone = Math.hypot(b.x - this.blueCenter.x, b.z - this.blueCenter.y);
      if (distFromZone > this.blueRadius) {
        b.hp -= ZONE_PHASES[this.zonePhase].dps * (b.teamId === 0 ? 0.35 : 0.7) * dt;
        if (b.hp <= 0) {
          b.alive = false;
          this.pushKillFeed('Blue Zone', b.name, 'Zone', false, b.teamId === 0);
          continue;
        }
      }

      b.thinkTimer -= dt;
      b.fireCooldown -= dt;

      let enemyX = 0;
      let enemyY = 0;
      let enemyZ = 0;
      let enemyIsPlayer = false;
      let enemyBot: BotEntity | null = null;
      let bestDist = 180;

      // Enemy bots consider attacking player (teammates NEVER attack player!)
      if (b.teamId !== 0 && b.hasLootedWeapon && this.phase === 'playing' && this.health > 0) {
        const pd = Math.hypot(this.px - b.x, this.pz - b.z);
        if (pd < bestDist) {
          bestDist = pd;
          enemyX = this.px;
          enemyY = this.py;
          enemyZ = this.pz;
          enemyIsPlayer = true;
        }
      }

      if (b.thinkTimer <= 0) {
        b.thinkTimer = 0.45 + Math.random() * 0.4;
        for (let k = 0; k < 6; k++) {
          const other = this.bots[(i + 7 + k * 13) % this.bots.length];
          if (!other.alive || other.teamId === b.teamId || other.state === 'plane' || other.state === 'parachute') continue;
          const od = Math.hypot(other.x - b.x, other.z - b.z);
          if (od < bestDist) {
            bestDist = od;
            enemyX = other.x;
            enemyY = other.y;
            enemyZ = other.z;
            enemyIsPlayer = false;
            enemyBot = other;
          }
        }

        if (b.teamId === 0 && this.phase === 'playing') {
          // Teammates escort player smoothly
          const formAngle = i * 2.1;
          b.targetX = this.px + Math.cos(formAngle) * 14;
          b.targetZ = this.pz + Math.sin(formAngle) * 14;
        } else if (distFromZone > this.safeRadius * 0.85 || Math.hypot(b.targetX - b.x, b.targetZ - b.z) < 12) {
          const ang = Math.random() * Math.PI * 2;
          const rad = Math.random() * this.safeRadius * 0.7;
          b.targetX = this.safeCenter.x + Math.cos(ang) * rad;
          b.targetZ = this.safeCenter.y + Math.sin(ang) * rad;
        }
        if (Math.random() < 0.25) b.strafeDir *= -1;
      }

      if (b.hasLootedWeapon && bestDist < 145 && (enemyIsPlayer || enemyBot)) {
        const dx = enemyX - b.x;
        const dz = enemyZ - b.z;
        b.yaw = Math.atan2(-dx, -dz);

        const speed = bestDist > 38 ? 5.6 : 3.2;
        const perpX = -dz / Math.max(1, bestDist);
        const perpZ = dx / Math.max(1, bestDist);
        const approach = bestDist > 40 ? 0.65 : bestDist < 16 ? -0.4 : 0;
        const mx = (dx / Math.max(1, bestDist)) * approach + perpX * b.strafeDir * 0.7;
        const mz = (dz / Math.max(1, bestDist)) * approach + perpZ * b.strafeDir * 0.7;

        const nearPlayerForCol = (b.x - this.px) ** 2 + (b.z - this.pz) ** 2 < 200 * 200;
        if (nearPlayerForCol) {
          const [nx, nz] = this.resolveCollisions(b.x + mx * speed * dt, b.z + mz * speed * dt, b.y, 0.45);
          b.x = nx;
          b.z = nz;
          b.y = Math.max(WATER_LEVEL - 0.5, this.getSurfaceY(b.x, b.z, b.y));
        } else {
          b.x += mx * speed * dt;
          b.z += mz * speed * dt;
          b.y = Math.max(WATER_LEVEL - 0.5, getTerrainHeight(b.x, b.z));
        }
        b.animTime += dt * speed;

        if (b.fireCooldown <= 0) {
          const spec = WEAPONS[b.weaponId];
          b.fireCooldown = 0.28 + Math.random() * 0.45;
          const distToPlayer = Math.hypot(b.x - this.px, b.z - this.pz);
          if (distToPlayer < 260) {
            soundEngine.playGunshot(b.weaponId, distToPlayer);
          }

          if (enemyIsPlayer) {
            _v1.set(b.x, b.y + 1.48, b.z);
            _v2.set(
              this.px + (Math.random() - 0.5) * 2.1,
              this.py + 1.0 + (Math.random() - 0.5) * 1.1,
              this.pz + (Math.random() - 0.5) * 2.1
            );
            _v2.sub(_v1).normalize();
            this.spawnTracer(_v1, _v2, spec.bulletSpeed * 0.75, 220, spec.damage * 0.36, 1.3, b.id, spec.name);
          } else if (enemyBot && Math.random() < 0.32) {
            this.damageBot(enemyBot, spec.damage * 0.65, Math.random() < 0.2, b.id, spec.name);
          }
        }
      } else {
        const dx = b.targetX - b.x;
        const dz = b.targetZ - b.z;
        const d = Math.hypot(dx, dz);
        if (d > 4) {
          b.yaw = Math.atan2(-dx, -dz);
          const speed = b.teamId === 0 && d > 30 ? 11.4 : 7.8;
          const nearPlayerForCol = (b.x - this.px) ** 2 + (b.z - this.pz) ** 2 < 200 * 200;
          if (nearPlayerForCol) {
            const [nx, nz] = this.resolveCollisions(b.x + (dx / d) * speed * dt, b.z + (dz / d) * speed * dt, b.y, 0.45);
            b.x = nx;
            b.z = nz;
            b.y = Math.max(WATER_LEVEL - 0.5, this.getSurfaceY(b.x, b.z, b.y));
          } else {
            b.x += (dx / d) * speed * dt;
            b.z += (dz / d) * speed * dt;
            b.y = Math.max(WATER_LEVEL - 0.5, getTerrainHeight(b.x, b.z));
          }
          b.animTime += dt * speed;
        }
      }
    }

    // Update 3 Squadmate 3D Rigs with Full Articulated Physics
    for (let i = 0; i < 3; i++) {
      const mate = this.bots[i];
      const rig = this.teammateRigs[i];
      if (!mate || !rig || !mate.alive || mate.state === 'plane') {
        if (rig) rig.group.visible = false;
        continue;
      }
      rig.group.visible = true;
      rig.group.position.set(mate.x, mate.y, mate.z);
      rig.group.rotation.y = mate.yaw + Math.PI;
      rig.parachuteGroup.visible = mate.state === 'parachute';
      if (mate.hasLootedWeapon && rig.weaponMount.children.length === 0) {
        this.attachWeaponToRig(rig, mate.weaponId, 1, 'default');
      }
      this.animateCharacterRig(rig, dt, {
        stance: 'stand',
        speed: mate.state === 'parachute' ? 0 : 8.5,
        maxSpeed: 12.0,
        phase: mate.animTime * 3.1,
        isGrounded: mate.state !== 'parachute',
        isParachute: mate.state === 'parachute',
        hasWeapon: mate.hasLootedWeapon,
        isAds: false,
        peek: 0,
        punchTimer: 0,
        landingCompress: 0,
        leanPitch: 0.08,
        leanRoll: 0,
        weaponKick: 0,
      });
    }

    // Assign pooled 3D rigs to closest 28 enemy bots
    const candidates: { bot: BotEntity; dSq: number }[] = [];
    for (let i = 3; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.alive || b.state === 'plane') continue;
      const dSq = (b.x - this.px) ** 2 + (b.z - this.pz) ** 2;
      if (dSq < 250 * 250) {
        candidates.push({ bot: b, dSq });
      }
    }
    candidates.sort((a, b) => a.dSq - b.dSq);
    const activeSet = new Set<number>();
    const visibleCount = Math.min(this.botRigPool.length, candidates.length);
    for (let i = 0; i < visibleCount; i++) {
      activeSet.add(candidates[i].bot.id);
    }

    const freeRigs: CharacterRig[] = [];
    for (const [botId, rig] of this.botRigAssignment.entries()) {
      if (!activeSet.has(botId)) {
        rig.group.visible = false;
        this.botRigAssignment.delete(botId);
      }
    }
    const usedRigs = new Set(this.botRigAssignment.values());
    for (const r of this.botRigPool) {
      if (!usedRigs.has(r)) freeRigs.push(r);
    }

    for (let i = 0; i < visibleCount; i++) {
      const b = candidates[i].bot;
      let rig = this.botRigAssignment.get(b.id);
      if (!rig && freeRigs.length > 0) {
        rig = freeRigs.pop()!;
        this.botRigAssignment.set(b.id, rig);
        this.attachWeaponToRig(rig, b.hasLootedWeapon ? b.weaponId : null, 1);
        rig.vestMeshes.forEach((m, idx) => (m.visible = idx + 1 === b.vest));
        rig.helmetMeshes.forEach((m, idx) => (m.visible = idx + 1 === b.helmet));
      }
      if (!rig) continue;

      if (b.hasLootedWeapon && rig.weaponMount.children.length === 0) {
        this.attachWeaponToRig(rig, b.weaponId, 1);
      }
      rig.group.visible = true;
      rig.group.position.set(b.x, b.y, b.z);
      rig.group.rotation.y = b.yaw + Math.PI;
      rig.parachuteGroup.visible = b.state === 'parachute';
      this.animateCharacterRig(rig, dt, {
        stance: 'stand',
        speed: b.state === 'parachute' ? 0 : 7.8,
        maxSpeed: 12.0,
        phase: b.animTime * 3.1,
        isGrounded: b.state !== 'parachute',
        isParachute: b.state === 'parachute',
        hasWeapon: b.hasLootedWeapon,
        isAds: b.state === 'combat',
        peek: 0,
        punchTimer: 0,
        landingCompress: 0,
        leanPitch: 0.06,
        leanRoll: 0,
        weaponKick: 0,
      });
    }

    if (this.phase === 'playing' && this.health > 0 && this.getEnemyAliveCount() <= 0) {
      this.endMatch(true);
    }
  }

  private updateTracers(dt: number) {
    for (let i = 0; i < this.tracers.length; i++) {
      const t = this.tracers[i];
      if (!t.active) continue;

      const step = t.speed * dt;
      _v2.copy(t.mesh.position);
      t.mesh.position.addScaledVector(t.dir, step);
      t.traveled += step;

      const gy = getWalkableHeight(t.mesh.position.x, t.mesh.position.z);
      if (t.mesh.position.y <= gy || t.traveled >= t.maxDist) {
        if (t.mesh.position.y <= gy) {
          this.spawnBurst(t.mesh.position.x, gy + 0.1, t.mesh.position.z, 0xa8a29e, 3, 0.12);
        }
        t.active = false;
        t.mesh.visible = false;
        continue;
      }

      let hitWall = false;
      for (let c = 0; c < this.colliders.length; c++) {
        const col = this.colliders[c];
        if (col.disabled) continue;
        if (
          t.mesh.position.x >= col.minX &&
          t.mesh.position.x <= col.maxX &&
          t.mesh.position.z >= col.minZ &&
          t.mesh.position.z <= col.maxZ &&
          t.mesh.position.y >= col.minY &&
          t.mesh.position.y <= col.maxY
        ) {
          this.spawnBurst(t.mesh.position.x, t.mesh.position.y, t.mesh.position.z, 0xfbbf24, 3, 0.1);
          hitWall = true;
          break;
        }
      }
      if (hitWall) {
        t.active = false;
        t.mesh.visible = false;
        continue;
      }

      if (t.ownerId === -1) {
        for (let bIdx = 0; bIdx < this.bots.length; bIdx++) {
          const bot = this.bots[bIdx];
          if (!bot.alive || bot.state === 'plane' || bot.teamId === 0) continue;
          const distToRay = this.segmentPointDistSq(_v2, t.mesh.position, bot.x, bot.y + 1.0, bot.z);
          if (distToRay < 0.72 * 0.72) {
            const isHead = t.mesh.position.y > bot.y + 1.38;
            this.damageBot(bot, t.damage * (isHead ? t.headshotMult : 1), isHead, -1, t.weaponName);
            this.spawnBurst(t.mesh.position.x, t.mesh.position.y, t.mesh.position.z, 0xef4444, 4, 0.14);
            t.active = false;
            t.mesh.visible = false;
            break;
          }
        }
      } else if (this.phase === 'playing' && this.health > 0) {
        const pCenterY = this.py + (this.stance === 'prone' ? 0.28 : this.stance === 'crouch' ? 0.65 : 1.0);
        const hitRadius = this.stance === 'prone' ? 0.44 : 0.62;
        const distSq = this.segmentPointDistSq(_v2, t.mesh.position, this.px, pCenterY, this.pz);
        if (distSq < hitRadius * hitRadius) {
          const dotFront = t.dir.x * -Math.sin(this.yaw) + t.dir.z * -Math.cos(this.yaw);
          if (this.slots[3] && this.activeSlot !== 3 && dotFront > 0.55) {
            soundEngine.playPanClang(0.9);
            this.spawnBurst(this.px, this.py + 1.1, this.pz, 0xfef08a, 5, 0.12);
            this.damagePlayer(t.damage * 0.2, false, this.bots[t.ownerId]?.name || 'Bot', t.weaponName);
          } else {
            const isHead = t.mesh.position.y > this.py + (this.stance === 'prone' ? 0.42 : this.stance === 'crouch' ? 0.98 : 1.45);
            this.damagePlayer(
              t.damage * (isHead ? t.headshotMult : 1),
              isHead,
              this.bots[t.ownerId]?.name || 'Bot',
              t.weaponName
            );
          }
          t.active = false;
          t.mesh.visible = false;
        }
      }
    }
  }

  private segmentPointDistSq(a: THREE.Vector3, b: THREE.Vector3, px: number, py: number, pz: number): number {
    _v3.subVectors(b, a);
    const lenSq = _v3.lengthSq();
    if (lenSq < 0.0001) return (px - a.x) ** 2 + (py - a.y) ** 2 + (pz - a.z) ** 2;
    let t = ((px - a.x) * _v3.x + (py - a.y) * _v3.y + (pz - a.z) * _v3.z) / lenSq;
    t = THREE.MathUtils.clamp(t, 0, 1);
    const cx = a.x + _v3.x * t;
    const cy = a.y + _v3.y * t;
    const cz = a.z + _v3.z * t;
    return (px - cx) ** 2 + (py - cy) ** 2 + (pz - cz) ** 2;
  }

  private updateGrenades(dt: number) {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      g.vel.y -= 20 * dt;
      g.pos.addScaledVector(g.vel, dt);
      const gy = this.getSurfaceY(g.pos.x, g.pos.z, g.pos.y) + 0.14;
      if (g.pos.y <= gy) {
        g.pos.y = gy;
        g.vel.y = Math.abs(g.vel.y) * 0.42;
        g.vel.x *= 0.65;
        g.vel.z *= 0.65;
      }
      g.mesh.position.copy(g.pos);

      if (g.fuse <= 0) {
        const distToPlayer = Math.hypot(g.pos.x - this.px, g.pos.z - this.pz);
        soundEngine.playExplosion(distToPlayer);
        this.spawnBurst(g.pos.x, g.pos.y + 0.5, g.pos.z, 0xf97316, 18, 0.45);
        this.spawnBurst(g.pos.x, g.pos.y + 1.0, g.pos.z, 0xfef08a, 10, 0.35);
        this.cameraShake = Math.min(0.55, this.cameraShake + Math.max(0, 0.45 - distToPlayer * 0.01));

        for (const bot of this.bots) {
          if (!bot.alive || bot.teamId === 0) continue;
          const bd = Math.hypot(bot.x - g.pos.x, bot.z - g.pos.z);
          if (bd < 16) {
            this.damageBot(bot, 140 * (1 - bd / 16), false, g.ownerId, 'FRAG');
          }
        }
        if (distToPlayer < 16) {
          this.damagePlayer(125 * (1 - distToPlayer / 16), false, 'Grenade', 'FRAG');
        }

        this.scene.remove(g.mesh);
        this.grenades.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= 18 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const s = Math.max(0.01, p.life / p.maxLife);
      p.mesh.scale.setScalar(s);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  private updateBlueZone(dt: number) {
    const phaseSpec = ZONE_PHASES[this.zonePhase];
    this.zoneTimer -= dt;

    if (this.zoneState === 'waiting') {
      if (this.zoneTimer <= 0) {
        this.zoneState = 'shrinking';
        this.zoneTimer = phaseSpec.shrinkSec;
        this.prevBlueCenter.copy(this.blueCenter);
        this.prevBlueRadius = this.blueRadius;
        this.statusBanner = `BLUE ZONE PHASE ${this.zonePhase + 1} SHRINKING!`;
        this.statusBannerTimer = 3.5;
      }
    } else {
      const progress = 1 - Math.max(0, this.zoneTimer) / phaseSpec.shrinkSec;
      this.blueCenter.lerpVectors(this.prevBlueCenter, this.safeCenter, progress);
      this.blueRadius = THREE.MathUtils.lerp(this.prevBlueRadius, this.safeRadius, progress);

      if (this.zoneTimer <= 0) {
        if (this.zonePhase < ZONE_PHASES.length - 1) {
          this.zonePhase++;
          this.zoneState = 'waiting';
          this.zoneTimer = ZONE_PHASES[this.zonePhase].waitSec;
          const nextR = ZONE_PHASES[this.zonePhase].radius;
          const offsetMax = Math.max(0, this.safeRadius - nextR) * 0.65;
          const ang = Math.random() * Math.PI * 2;
          this.safeCenter.set(
            this.blueCenter.x + Math.cos(ang) * offsetMax,
            this.blueCenter.y + Math.sin(ang) * offsetMax
          );
          this.safeRadius = nextR;
        } else {
          this.zoneTimer = 0;
        }
      }
    }

    this.blueZoneMesh.position.set(this.blueCenter.x, 350, this.blueCenter.y);
    this.blueZoneMesh.scale.set(this.blueRadius, 1, this.blueRadius);

    if (this.phase === 'playing') {
      const dist = Math.hypot(this.px - this.blueCenter.x, this.pz - this.blueCenter.y);
      if (dist > this.blueRadius) {
        soundEngine.playZoneWarning();
        this.zoneDamageAccum += phaseSpec.dps * dt;
        if (this.zoneDamageAccum >= 1) {
          const tickDmg = Math.floor(this.zoneDamageAccum);
          this.zoneDamageAccum -= tickDmg;
          this.health = Math.max(0, this.health - tickDmg);
          if (this.health <= 0) {
            this.pushKillFeed('Blue Zone', this.playerName, 'Zone', false, true);
            this.endMatch(false, 'Blue Zone');
          }
        }
      }
    }
  }

  private updateLootVisuals(dt: number) {
    this.lootVisTimer -= dt;
    if (this.lootVisTimer <= 0) {
      this.lootVisTimer = 0.16;
      this.visibleLootVisuals.length = 0;
      const maxDistSq = (this.isMobileLike ? 68 : 82) ** 2;
      for (let i = 0; i < this.lootMeshList.length; i++) {
        const { item, mesh } = this.lootMeshList[i];
        if (item.pickedUp) {
          if (mesh.visible) mesh.visible = false;
          continue;
        }
        const dSq = (item.x - this.px) ** 2 + (item.z - this.pz) ** 2;
        const show = dSq < maxDistSq;
        if (mesh.visible !== show) mesh.visible = show;
        if (show) {
          const visual = mesh.userData.visual as THREE.Object3D | undefined;
          if (visual) {
            this.visibleLootVisuals.push({ obj: visual, phase: i });
          }
        }
      }
    }
    const t = this.elapsed * 2.5;
    for (let i = 0; i < this.visibleLootVisuals.length; i++) {
      const entry = this.visibleLootVisuals[i];
      entry.obj.rotation.y += dt * 1.4;
      entry.obj.position.y = 0.24 + Math.sin(t + entry.phase) * 0.05;
    }
  }

  private updateCamera(dt: number) {
    const totalPitch = THREE.MathUtils.clamp(this.pitch + this.recoilPitch, -1.2, 1.2);
    const totalYaw = this.yaw + this.recoilYaw;

    if (this.phase === 'plane') {
      const planePos = this.planeGroup.position;
      const dist = 38;
      _camTarget.set(
        planePos.x + Math.sin(totalYaw) * dist,
        planePos.y + 12 + Math.sin(totalPitch) * 18,
        planePos.z + Math.cos(totalYaw) * dist
      );
      this.camera.position.lerp(_camTarget, 1 - Math.exp(-8 * dt));
      this.camera.lookAt(planePos);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 76, 8, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.phase === 'parachute') {
      const dist = this.parachuteOpen ? 10.5 : 8.5;
      _camTarget.set(
        this.px + Math.sin(totalYaw) * Math.cos(totalPitch) * dist,
        this.py + 2.8 + Math.sin(totalPitch) * dist,
        this.pz + Math.cos(totalYaw) * Math.cos(totalPitch) * dist
      );
      this.camera.position.lerp(_camTarget, 1 - Math.exp(-12 * dt));
      this.camera.lookAt(this.px, this.py + 1.4, this.pz);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.parachuteOpen ? 76 : 84, 8, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.drivingVehicle) {
      const dist = this.drivingVehicle.type === 'horse' || this.drivingVehicle.type === 'bike' ? 4.8 : 6.4;
      _camTarget.set(
        this.px + Math.sin(totalYaw) * Math.cos(totalPitch) * dist,
        this.py + 2.6 + Math.sin(totalPitch) * dist * 0.5,
        this.pz + Math.cos(totalYaw) * Math.cos(totalPitch) * dist
      );
      const camGround = getWalkableHeight(_camTarget.x, _camTarget.z) + 0.45;
      if (_camTarget.y < camGround) _camTarget.y = camGround;
      this.camera.position.lerp(_camTarget, 1 - Math.exp(-14 * dt));
      this.camera.lookAt(this.px, this.py + 1.5, this.pz);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 72, 10, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    const scope = this.getActiveScope();
    const sprintFovBoost = !this.isAds ? Math.min(5.5, Math.max(0, Math.hypot(this.vx, this.vz) - 8) * 0.85) : 0;
    const targetFov = !this.isAds
      ? 64 + sprintFovBoost
      : scope === 8
        ? 9.5
        : scope === 4
          ? 18
          : scope === 2
            ? 34
            : 48;

    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 16, dt);
    if (Math.abs(this.camera.fov - this.lastFov) > 0.05) {
      this.lastFov = this.camera.fov;
      this.camera.updateProjectionMatrix();
    }

    const eyeY = this.py + this.getPlayerEyeHeight();
    const forwardX = -Math.sin(totalYaw) * Math.cos(totalPitch);
    const forwardY = Math.sin(totalPitch);
    const forwardZ = -Math.cos(totalYaw) * Math.cos(totalPitch);
    const rightX = Math.cos(totalYaw);
    const rightZ = -Math.sin(totalYaw);
    const peekShift = this.peek * 0.72;

    const shakeX = (Math.random() - 0.5) * this.cameraShake * 0.22;
    const shakeY = (Math.random() - 0.5) * this.cameraShake * 0.22;

    if (this.isAds && scope > 1) {
      this.camera.position.set(this.px + rightX * peekShift + shakeX, eyeY + shakeY, this.pz + rightZ * peekShift);
      _camLook.set(
        this.px + rightX * peekShift + forwardX * 50,
        eyeY + forwardY * 50,
        this.pz + rightZ * peekShift + forwardZ * 50
      );
      this.camera.lookAt(_camLook);
    } else {
      const camDist = this.isAds ? 1.45 : this.stance === 'prone' ? 2.15 : 2.55;
      const shoulderOffset = (this.isAds ? 0.44 : 0.56) + peekShift;

      _camTarget.set(
        this.px - forwardX * camDist + rightX * shoulderOffset + shakeX,
        eyeY + (this.stance === 'prone' ? 0.34 : 0.14) - forwardY * camDist * 0.55 + shakeY,
        this.pz - forwardZ * camDist + rightZ * shoulderOffset
      );

      const camGround = getWalkableHeight(_camTarget.x, _camTarget.z) + 0.38;
      if (_camTarget.y < camGround) _camTarget.y = camGround;

      // Prevent camera clipping behind walls or above ceilings inside 2/3-story houses
      const originX = this.px;
      const originY = eyeY + 0.08;
      const originZ = this.pz;
      const dx = _camTarget.x - originX;
      const dy = _camTarget.y - originY;
      const dz = _camTarget.z - originZ;
      const fullLen = Math.hypot(dx, dy, dz);
      let bestFrac = 1.0;

      if (fullLen > 0.25) {
        const invDx = Math.abs(dx) > 1e-4 ? 1 / dx : 0;
        const invDy = Math.abs(dy) > 1e-4 ? 1 / dy : 0;
        const invDz = Math.abs(dz) > 1e-4 ? 1 / dz : 0;
        const minRayX = Math.min(originX, _camTarget.x) - 0.25;
        const maxRayX = Math.max(originX, _camTarget.x) + 0.25;
        const minRayY = Math.min(originY, _camTarget.y) - 0.25;
        const maxRayY = Math.max(originY, _camTarget.y) + 0.25;
        const minRayZ = Math.min(originZ, _camTarget.z) - 0.25;
        const maxRayZ = Math.max(originZ, _camTarget.z) + 0.25;

        for (let i = 0; i < this.colliders.length; i++) {
          const c = this.colliders[i];
          if (c.disabled) continue;
          if (c.maxX < minRayX || c.minX > maxRayX || c.maxZ < minRayZ || c.minZ > maxRayZ || c.maxY < minRayY || c.minY > maxRayY) {
            continue;
          }
          // Skip floor slab directly under the player's feet
          if (c.isFloor && c.maxY <= originY - 0.2) continue;

          // Slab AABB ray test against [origin, target]
          let tmin = 0;
          let tmax = bestFrac;

          if (invDx !== 0) {
            const tx1 = (c.minX - originX) * invDx;
            const tx2 = (c.maxX - originX) * invDx;
            tmin = Math.max(tmin, Math.min(tx1, tx2));
            tmax = Math.min(tmax, Math.max(tx1, tx2));
          } else if (originX < c.minX || originX > c.maxX) {
            continue;
          }
          if (invDy !== 0) {
            const ty1 = (c.minY - originY) * invDy;
            const ty2 = (c.maxY - originY) * invDy;
            tmin = Math.max(tmin, Math.min(ty1, ty2));
            tmax = Math.min(tmax, Math.max(ty1, ty2));
          } else if (originY < c.minY || originY > c.maxY) {
            continue;
          }
          if (invDz !== 0) {
            const tz1 = (c.minZ - originZ) * invDz;
            const tz2 = (c.maxZ - originZ) * invDz;
            tmin = Math.max(tmin, Math.min(tz1, tz2));
            tmax = Math.min(tmax, Math.max(tz1, tz2));
          } else if (originZ < c.minZ || originZ > c.maxZ) {
            continue;
          }

          if (tmax >= tmin && tmin > 0.04 && tmin < bestFrac) {
            bestFrac = tmin;
          }
        }

        if (bestFrac < 1.0) {
          const safeDist = Math.max(0.45, fullLen * bestFrac - 0.28);
          const safeFrac = safeDist / fullLen;
          _camTarget.set(
            originX + dx * safeFrac,
            originY + dy * safeFrac,
            originZ + dz * safeFrac
          );
        }
      }

      this.camera.position.copy(_camTarget);
      _camLook.set(
        this.px + forwardX * 45 + rightX * (0.28 + peekShift * 0.65),
        eyeY + 0.04 + forwardY * 45,
        this.pz + forwardZ * 45 + rightZ * (0.28 + peekShift * 0.65)
      );
      this.camera.lookAt(_camLook);
    }
  }

  public renderMapCanvas(canvas: HTMLCanvasElement, isFullMap: boolean) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const isSnow = this.mapId === 'snow';
    ctx.fillStyle = isSnow ? '#1a425e' : '#0f364b';
    ctx.fillRect(0, 0, w, h);

    const viewRange = isFullMap ? MAP_HALF + 680 : 680;
    const centerX = isFullMap ? 0 : this.px;
    const centerZ = isFullMap ? -220 : this.pz;

    const toScreenX = (wx: number) => ((wx - centerX) / (viewRange * 2) + 0.5) * w;
    const toScreenY = (wz: number) => ((wz - centerZ) / (viewRange * 2) + 0.5) * h;
    const scale = w / (viewRange * 2);

    ctx.fillStyle = isSnow ? '#dce8f2' : '#4d6b38';
    ctx.beginPath();
    ctx.arc(toScreenX(0), toScreenY(0), 2900 * WORLD_SCALE * scale, 0, Math.PI * 2);
    ctx.fill();

    // Offshore Spawn Island on tactical map
    ctx.fillStyle = isSnow ? '#cbd5e1' : '#c8b482';
    ctx.beginPath();
    ctx.arc(toScreenX(SPAWN_ISLAND.x), toScreenY(SPAWN_ISLAND.z), (SPAWN_ISLAND.radius + 14) * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isSnow ? '#edf4f9' : '#658547';
    ctx.beginPath();
    ctx.arc(toScreenX(SPAWN_ISLAND.x), toScreenY(SPAWN_ISLAND.z), SPAWN_ISLAND.radius * 0.72 * scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isSnow ? '#b8ccd9' : '#314c25';
    ctx.beginPath();
    ctx.arc(toScreenX(-1840 * WORLD_SCALE), toScreenY(-1170 * WORLD_SCALE), 760 * WORLD_SCALE * scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isSnow ? '#38749c' : '#155e7a';
    ctx.lineWidth = Math.max(4, 150 * scale);
    ctx.beginPath();
    for (let rx = -2400; rx <= 2400; rx += 160) {
      const ox = rx / WORLD_SCALE;
      const rz = (1240 + Math.sin(ox * 0.0011) * 160) * WORLD_SCALE;
      if (rx === -2400) ctx.moveTo(toScreenX(rx), toScreenY(rz));
      else ctx.lineTo(toScreenX(rx), toScreenY(rz));
    }
    ctx.stroke();

    ctx.strokeStyle = '#6b7280';
    ctx.lineWidth = Math.max(1.5, 22 * scale);
    const drawRoad = (ox1: number, oz1: number, ox2: number, oz2: number) => {
      ctx.beginPath();
      ctx.moveTo(toScreenX(ox1 * WORLD_SCALE), toScreenY(oz1 * WORLD_SCALE));
      ctx.lineTo(toScreenX(ox2 * WORLD_SCALE), toScreenY(oz2 * WORLD_SCALE));
      ctx.stroke();
    };
    drawRoad(-430, -210, 640, -650);
    drawRoad(-430, -210, 160, 1040);
    drawRoad(160, 1440, 160, 2240);
    drawRoad(-430, -210, -1570, 310);
    drawRoad(640, -650, 1770, 320);
    drawRoad(-430, -210, -215, -1500);
    drawRoad(-215, -1500, 1640, -1570);

    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = Math.max(2.5, 36 * scale);
    drawRoad(160, 1040, 160, 1440);

    ctx.fillStyle = isSnow ? 'rgba(15,23,42,0.88)' : 'rgba(255,255,255,0.88)';
    ctx.font = `${isFullMap ? 11 : 9}px "Chakra Petch", sans-serif`;
    ctx.textAlign = 'center';
    for (const poi of POIS) {
      const sx = toScreenX(poi.x);
      const sy = toScreenY(poi.z);
      if (sx > -30 && sx < w + 30 && sy > -15 && sy < h + 15) {
        ctx.fillText(poi.name.toUpperCase(), sx, sy);
      }
    }

    if (this.phase === 'plane' || this.phase === 'parachute') {
      ctx.strokeStyle = isSnow ? 'rgba(15,23,42,0.65)' : 'rgba(255,255,255,0.6)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(toScreenX(this.planeStart.x), toScreenY(this.planeStart.z));
      ctx.lineTo(toScreenX(this.planeEnd.x), toScreenY(this.planeEnd.z));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.fillStyle = '#ef4444';
    ctx.fillRect(toScreenX(this.airdropGroup.position.x) - 3, toScreenY(this.airdropGroup.position.z) - 3, 6, 6);

    for (const ping of this.gunfirePings) {
      ctx.fillStyle = `rgba(239, 68, 68, ${Math.min(1, ping.life)})`;
      ctx.beginPath();
      ctx.arc(toScreenX(ping.x), toScreenY(ping.z), 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = isSnow ? '#0f172a' : '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(toScreenX(this.safeCenter.x), toScreenY(this.safeCenter.y), this.safeRadius * scale, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(toScreenX(this.blueCenter.x), toScreenY(this.blueCenter.y), this.blueRadius * scale, 0, Math.PI * 2);
    ctx.stroke();

    // 3 Squad Teammate green markers
    for (let i = 0; i < 3; i++) {
      const m = this.bots[i];
      if (!m || !m.alive) continue;
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(toScreenX(m.x), toScreenY(m.z), isFullMap ? 4.5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const pScreenX = toScreenX(this.px);
    const pScreenY = toScreenY(this.pz);
    ctx.save();
    ctx.translate(pScreenX, pScreenY);
    ctx.rotate(-this.yaw);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-10, -24);
    ctx.lineTo(10, -24);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(5, 5);
    ctx.lineTo(0, 2);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private getCurrentPoiName(): string {
    if (this.phase === 'spawn_island') return 'Spawn Island';
    let best = 'Wilderness';
    let bestD = 99999;
    for (const p of POIS) {
      const d = Math.hypot(this.px - p.x, this.pz - p.z);
      if (d < p.radius + 140 && d < bestD) {
        bestD = d;
        best = p.name;
      }
    }
    return best;
  }

  private emitHud() {
    const yawDeg = (((-this.yaw * 180) / Math.PI) % 360 + 360) % 360;
    const distFromZone = Math.hypot(this.px - this.blueCenter.x, this.pz - this.blueCenter.y);
    const groundY = this.getSurfaceY(this.px, this.pz, this.py);
    const nearVeh = this.phase === 'playing' && !this.drivingVehicle ? this.getNearestVehicle() : null;

    const teammates: TeammateHud[] = [];
    for (let i = 0; i < 3; i++) {
      const m = this.bots[i];
      if (m) {
        teammates.push({
          id: m.id,
          name: m.name,
          hp: Math.max(0, Math.round(m.hp)),
          alive: m.alive,
          distance: Math.round(Math.hypot(m.x - this.px, m.z - this.pz)),
        });
      }
    }

    this.onHudUpdate({
      phase: this.phase,
      mapId: this.mapId,
      alive: this.getAliveCount(),
      totalPlayers: TOTAL_PLAYERS,
      kills: this.kills,
      damage: this.damageDealt,
      health: Math.ceil(this.health),
      maxHealth: this.maxHealth,
      energy: Math.round(this.energy),
      vestLevel: this.vestLevel,
      vestDurability: Math.round(this.vestDurability),
      helmetLevel: this.helmetLevel,
      helmetDurability: Math.round(this.helmetDurability),
      backpackLevel: this.backpackLevel,
      backpackUsed: this.getCurrentBackpackLoad(),
      backpackMax: this.getBackpackMaxCap(),
      isSwimming: this.isSwimming,
      stance: this.stance,
      isCrouching: this.stance === 'crouch',
      isProne: this.stance === 'prone',
      peek: this.peek,
      autoRun: this.autoRun,
      isReloading: this.isReloading,
      reloadProgress: this.isReloading ? 1 - this.reloadTimer / this.reloadDuration : 0,
      isHealing: this.isHealing,
      healLabel:
        this.healType === 'medkit'
          ? 'Using Med Kit'
          : this.healType === 'firstaid'
            ? 'Applying First Aid'
            : this.healType === 'syringe'
              ? 'Injecting Syringe'
              : this.healType === 'energy'
                ? 'Drinking Energy'
                : 'Applying Bandage',
      healProgress: this.isHealing ? 1 - this.healTimer / this.healDuration : 0,
      isAds: this.isAds,
      activeScope: this.getActiveScope(),
      availableScopes: [...this.availableScopes],
      activeGrip: this.getActiveWeapon()?.attachedGrip ?? 'none',
      availableGrips: [...this.availableGrips],
      activeSlot: this.activeSlot,
      slots: this.slots.map((s) => (s ? { ...s } : null)),
      ammoReserve: { ...this.ammoReserve },
      medkits: this.medkits,
      firstAidKits: this.firstAidKits,
      bandages: this.bandages,
      syringes: this.syringes,
      energyDrinks: this.energyDrinks,
      grenades: this.grenadesCount,
      spawnCountdown: this.phase === 'spawn_island' ? Math.max(1, Math.ceil(this.spawnTimer)) : 0,
      spawnIslandPlayers: this.phase === 'spawn_island' ? 1 + this.remotePlayers.size : 0,
      yawDeg,
      speed: Math.round(Math.hypot(this.vx, this.vz) * 3.6),
      altitude: Math.max(0, Math.round(this.py - groundY)),
      parachuteOpen: this.parachuteOpen,
      canEject: this.phase === 'plane' && this.planeT > 0.04,
      inBlueZone: this.phase === 'playing' && distFromZone > this.blueRadius,
      zonePhase: this.zonePhase + 1,
      zoneState: this.zoneState,
      zoneTimer: Math.max(0, Math.ceil(this.zoneTimer)),
      zoneDistance: Math.max(0, Math.round(distFromZone - this.safeRadius)),
      hitMarker: { ...this.hitMarker },
      damageFlash: this.damageFlash,
      nearbyLoot: this.phase === 'playing' ? this.getNearbyLoot().slice(0, 4) : [],
      nearbyDoor:
        this.phase === 'playing'
          ? (() => {
              const d = this.getNearestDoor();
              return d ? { id: d.id, isOpen: d.isOpen } : null;
            })()
          : null,
      nearbyVehicle: nearVeh ? { id: nearVeh.id, type: nearVeh.type, label: nearVeh.label } : null,
      drivingVehicle: this.drivingVehicle
        ? { id: this.drivingVehicle.id, type: this.drivingVehicle.type, label: this.drivingVehicle.label }
        : null,
      teammates,
      killFeed: [...this.killFeed],
      planeProgress: this.planeT,
      isPaused: this.isPaused,
      pointerLocked: this.pointerLocked,
      currentPoi: this.getCurrentPoiName(),
      statusBanner: this.statusBannerTimer > 0 ? this.statusBanner : '',
    });
  }

  private createNameSprite(name: string): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(10, 12, 16, 0.78)';
      ctx.beginPath();
      ctx.roundRect(12, 12, 232, 40, 10);
      ctx.fill();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.font = 'bold 26px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(name.slice(0, 14), 128, 33);
    }
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.4, 0.6, 1);
    sprite.position.set(0, 2.35, 0);
    return sprite;
  }

  public updateRemotePlayer(state: RemotePlayerState) {
    if (this.disposed) return;
    let entry = this.remotePlayers.get(state.uid);
    if (!entry) {
      const rig = createCharacterRig(state.characterId, true, this.textures, state.outfitId, true);
      const label = this.createNameSprite(state.name);
      rig.group.add(label);
      rig.group.position.set(state.x, state.y, state.z);
      rig.group.rotation.y = state.yaw;
      rig.group.visible = state.alive && this.phase !== 'lobby' && this.phase !== 'intro';
      this.scene.add(rig.group);
      entry = {
        state,
        rig,
        label,
        smoothPos: new THREE.Vector3(state.x, state.y, state.z),
        smoothYaw: state.yaw,
      };
      this.remotePlayers.set(state.uid, entry);
      return;
    }
    entry.state = state;
  }

  public clearRemotePlayers() {
    this.remotePlayers.forEach((entry) => {
      this.scene.remove(entry.rig.group);
      entry.label.material.map?.dispose();
      entry.label.material.dispose();
    });
    this.remotePlayers.clear();
  }

  public getLocalPlayerSyncState() {
    if (this.phase !== 'spawn_island' && this.phase !== 'plane' && this.phase !== 'parachute' && this.phase !== 'playing') {
      return null;
    }
    const activeWep = this.slots[this.activeSlot]?.id ?? 'pistol';
    const speed = Math.hypot(this.vx, this.vz);
    return {
      x: this.px,
      y: this.py,
      z: this.pz,
      yaw: this.yaw,
      pitch: this.pitch,
      hp: Math.round(this.health),
      alive: this.health > 0,
      stance: this.stance,
      weaponId: activeWep,
      moving: speed > 0.6,
    };
  }

  private updateRemotePlayers(dt: number) {
    const now = Date.now();
    this.remotePlayers.forEach((entry, uid) => {
      if (now - entry.state.timestamp > 8000) {
        this.scene.remove(entry.rig.group);
        entry.label.material.map?.dispose();
        entry.label.material.dispose();
        this.remotePlayers.delete(uid);
        return;
      }
      const visible =
        entry.state.alive &&
        (this.phase === 'spawn_island' ||
          this.phase === 'playing' ||
          this.phase === 'parachute' ||
          this.phase === 'plane');
      entry.rig.group.visible = visible;
      if (!visible) return;

      entry.smoothPos.x = THREE.MathUtils.damp(entry.smoothPos.x, entry.state.x, 12, dt);
      entry.smoothPos.y = THREE.MathUtils.damp(entry.smoothPos.y, entry.state.y, 12, dt);
      entry.smoothPos.z = THREE.MathUtils.damp(entry.smoothPos.z, entry.state.z, 12, dt);
      let dYaw = entry.state.yaw - entry.smoothYaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      entry.smoothYaw += dYaw * Math.min(1, dt * 12);

      entry.rig.group.position.copy(entry.smoothPos);
      entry.rig.group.rotation.y = entry.smoothYaw;

      this.animateCharacterRig(entry.rig, dt, {
        stance: entry.state.stance,
        speed: entry.state.moving ? 6.5 : 0,
        maxSpeed: 8.5,
        phase: this.elapsed * (entry.state.moving ? 9 : 1.8),
        isGrounded: true,
        isParachute: false,
        isSwimming: false,
        hasWeapon: true,
        isAds: false,
        peek: 0,
        punchTimer: 0,
        landingCompress: 0,
        leanPitch: 0,
        leanRoll: 0,
        weaponKick: 0,
      });
    });
  }

  public dispose() {
    this.disposed = true;
    this.clearRemotePlayers();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    soundEngine.stopAmbientLoops();
    this.exitPointerLock();
    this.cleanupListeners();
    this.particleGeo.dispose();
    this.particleMatCache.forEach((m) => m.dispose());
    this.particleMatCache.clear();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
