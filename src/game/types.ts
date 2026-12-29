export type WeaponId =
  | 'm416'
  | 'scarl'
  | 'akm'
  | 'kar98'
  | 'dp28'
  | 'p90'
  | 'uzi'
  | 'awm'
  | 'ump'
  | 'pistol'
  | 'pan'
  | 'grenade';

export type AmmoType = '556' | '762' | '45acp' | '9mm' | '300mag' | 'none';

export type ScopeLevel = 1 | 2 | 4 | 8;

export type GripType = 'none' | 'vertical' | 'angled';

export type CharacterId =
  | 'tariq_legend'
  | 'aleena'
  | 'juli'
  | 'aaira'
  | 'salman'
  | 'tariq'
  | 'aadil'
  | 'anayat';

export type OutfitId =
  | 'commander'
  | 'legendary'
  | 'underwear'
  | 'specops'
  | 'desert'
  | 'arctic'
  | 'jacket'
  | 'casual';

export type CustomFaceId =
  | 'face_rugged'
  | 'face_clean'
  | 'face_stubble'
  | 'face_scar'
  | 'face_veteran'
  | 'face_warrior'
  | 'face_arctic'
  | 'face_locked';

export type CustomHairId =
  | 'hair_auburn_crop'
  | 'hair_buzz'
  | 'hair_spiky'
  | 'hair_pompadour'
  | 'hair_side_part'
  | 'hair_mohawk'
  | 'hair_curly'
  | 'hair_slick'
  | 'hair_manbun'
  | 'hair_bob'
  | 'hair_ponytail'
  | 'hair_twin';

export type GunSkinId = 'default' | 'silver_blue' | 'glacier' | 'crimson' | 'gold' | 'cyber';

export type MapId = 'erangel' | 'snow';

export type VehicleType = 'uaz' | 'dacia' | 'bike' | 'horse';

export type PlayerStance = 'stand' | 'crouch' | 'prone';

export type GamePhase =
  | 'intro'
  | 'lobby'
  | 'spawn_island'
  | 'plane'
  | 'parachute'
  | 'playing'
  | 'ended';

export type LootCategory =
  | 'weapon'
  | 'ammo'
  | 'medkit'
  | 'firstaid'
  | 'bandage'
  | 'syringe'
  | 'energy'
  | 'vest'
  | 'helmet'
  | 'backpack'
  | 'scope'
  | 'grip';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  slot: 'primary' | 'pistol' | 'melee' | 'throwable';
  ammoType: AmmoType;
  damage: number;
  headshotMult: number;
  fireRate: number;
  magSize: number;
  reloadTime: number;
  bulletSpeed: number;
  range: number;
  recoilPitch: number;
  recoilYaw: number;
  spreadHip: number;
  spreadAds: number;
  auto: boolean;
  canScope: boolean;
  color: string;
}

export interface WeaponInstance {
  id: WeaponId;
  ammoInMag: number;
  attachedScope: ScopeLevel;
  attachedGrip?: GripType;
}

export interface LootItem {
  id: string;
  x: number;
  y: number;
  z: number;
  category: LootCategory;
  weaponId?: WeaponId;
  ammoType?: AmmoType;
  amount?: number;
  level?: 1 | 2 | 3;
  scopeLevel?: ScopeLevel;
  gripType?: GripType;
  label: string;
  pickedUp: boolean;
}

export interface BuildingCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  isRoof?: boolean;
  isFloor?: boolean;
  disabled?: boolean;
}

export interface WalkableSurface {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yStart: number;
  yEnd: number;
  axis?: 'x' | 'z';
}

export interface POILocation {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  tier: 'high' | 'medium' | 'landmark';
}

export interface KillFeedEntry {
  id: number;
  killer: string;
  victim: string;
  weapon: string;
  isHeadshot: boolean;
  isPlayerInvolved: boolean;
  timestamp: number;
}

export interface TeammateHud {
  id: number;
  name: string;
  hp: number;
  alive: boolean;
  distance: number;
}

export interface VehiclePrompt {
  id: string;
  type: VehicleType;
  label: string;
}

export type ServerRegion = 'Asia' | 'Europe' | 'North America';
export type LobbyGameMode = 'classic' | 'arena' | 'arcade';
export type PerspectiveMode = 'TPP' | 'FPP';
export type PartySize = 'Squad' | 'Duo' | 'Solo';

export interface PlayerProfile {
  name: string;
  characterId: CharacterId;
  outfitId: OutfitId;
  unlockedOutfits: OutfitId[];
  customGender?: 'male' | 'female';
  customFaceId?: CustomFaceId;
  customHairId?: CustomHairId;
  humanGlbEnabled?: boolean;
  customModelEnabled?: boolean;
  customModelName?: string;
  customModelScale?: number;
  customModelFlip180?: boolean;
  customModelRevision?: number;
  gunSkinId: GunSkinId;
  unlockedGunSkins: GunSkinId[];
  selectedMap: MapId;
  server: ServerRegion;
  gameMode: LobbyGameMode;
  perspective: PerspectiveMode;
  partySize: PartySize;
  avatarId: string;
  frameId: string;
  sensitivity: number;
  loggedIn: boolean;
  uid?: string;
  loginProvider?: 'google' | 'facebook' | 'guest' | 'whatsapp';
  loginAccount?: string;
  level: number;
  xp: number;
  coins: number;
  uc: number;
  rpLevel: number;
  rpPoints: number;
  claimedMissions: string[];
  rankPoints: number;
  wins: number;
  kills: number;
  matches: number;
  lastDailyClaim: string;
  dailyStreak: number;
}

export interface MatchSummary {
  won: boolean;
  rank: number;
  totalPlayers: number;
  kills: number;
  damage: number;
  survivalSeconds: number;
  coinsEarned: number;
  rpEarned: number;
  xpEarned: number;
  killedBy?: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  mapId: MapId;
  alive: number;
  totalPlayers: number;
  kills: number;
  damage: number;
  health: number;
  maxHealth: number;
  energy: number;
  vestLevel: 0 | 1 | 2 | 3;
  vestDurability: number;
  helmetLevel: 0 | 1 | 2 | 3;
  helmetDurability: number;
  backpackLevel: 0 | 1 | 2 | 3;
  backpackUsed: number;
  backpackMax: number;
  stance: PlayerStance;
  isCrouching: boolean;
  isProne: boolean;
  isSwimming: boolean;
  peek: -1 | 0 | 1;
  autoRun: boolean;
  isReloading: boolean;
  reloadProgress: number;
  isHealing: boolean;
  healLabel: string;
  healProgress: number;
  isAds: boolean;
  activeScope: ScopeLevel;
  availableScopes: ScopeLevel[];
  activeGrip: GripType;
  availableGrips: GripType[];
  activeSlot: number;
  slots: (WeaponInstance | null)[];
  ammoReserve: Record<AmmoType, number>;
  medkits: number;
  firstAidKits: number;
  bandages: number;
  syringes: number;
  energyDrinks: number;
  grenades: number;
  spawnCountdown: number;
  spawnIslandPlayers: number;
  yawDeg: number;
  speed: number;
  altitude: number;
  parachuteOpen: boolean;
  canEject: boolean;
  inBlueZone: boolean;
  zonePhase: number;
  zoneState: 'waiting' | 'shrinking';
  zoneTimer: number;
  zoneDistance: number;
  hitMarker: { active: boolean; headshot: boolean; kill: boolean; seq: number };
  damageFlash: number;
  nearbyLoot: LootItem[];
  nearbyDoor: { id: string; isOpen: boolean } | null;
  nearbyVehicle: VehiclePrompt | null;
  drivingVehicle: VehiclePrompt | null;
  teammates: TeammateHud[];
  killFeed: KillFeedEntry[];
  planeProgress: number;
  isPaused: boolean;
  pointerLocked: boolean;
  currentPoi: string;
  statusBanner: string;
}

export interface RemotePlayerState {
  uid: string;
  roomId: string;
  name: string;
  characterId: CharacterId;
  outfitId: OutfitId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  alive: boolean;
  stance: PlayerStance;
  weaponId: WeaponId;
  moving: boolean;
  timestamp: number;
}
