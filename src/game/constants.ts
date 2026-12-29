import {
  CharacterId,
  CustomFaceId,
  CustomHairId,
  GunSkinId,
  LobbyGameMode,
  MapId,
  OutfitId,
  POILocation,
  ServerRegion,
  WeaponId,
  WeaponSpec,
} from './types';

export const WORLD_SCALE = 0.72;
export const MAP_SIZE = 4600;
export const MAP_HALF = 2300;
export const WATER_LEVEL = 0;
export const TOTAL_PLAYERS = 100;

export const SPAWN_ISLAND = {
  x: 0,
  z: -2680,
  y: 8.5,
  radius: 44,
  waitSeconds: 5,
};

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  m416: {
    id: 'm416',
    name: 'M416',
    slot: 'primary',
    ammoType: '556',
    damage: 41,
    headshotMult: 2.3,
    fireRate: 10.5,
    magSize: 30,
    reloadTime: 2.0,
    bulletSpeed: 880,
    range: 700,
    recoilPitch: 0.015,
    recoilYaw: 0.008,
    spreadHip: 0.032,
    spreadAds: 0.004,
    auto: true,
    canScope: true,
    color: '#d4a34f',
  },
  scarl: {
    id: 'scarl',
    name: 'SCAR-L',
    slot: 'primary',
    ammoType: '556',
    damage: 42,
    headshotMult: 2.3,
    fireRate: 9.6,
    magSize: 30,
    reloadTime: 2.05,
    bulletSpeed: 870,
    range: 700,
    recoilPitch: 0.014,
    recoilYaw: 0.007,
    spreadHip: 0.03,
    spreadAds: 0.0038,
    auto: true,
    canScope: true,
    color: '#c29b61',
  },
  akm: {
    id: 'akm',
    name: 'AKM',
    slot: 'primary',
    ammoType: '762',
    damage: 48,
    headshotMult: 2.35,
    fireRate: 8.8,
    magSize: 30,
    reloadTime: 2.3,
    bulletSpeed: 760,
    range: 650,
    recoilPitch: 0.025,
    recoilYaw: 0.014,
    spreadHip: 0.04,
    spreadAds: 0.007,
    auto: true,
    canScope: true,
    color: '#c97834',
  },
  kar98: {
    id: 'kar98',
    name: 'KAR98K',
    slot: 'primary',
    ammoType: '762',
    damage: 79,
    headshotMult: 2.5,
    fireRate: 0.85,
    magSize: 5,
    reloadTime: 2.8,
    bulletSpeed: 980,
    range: 1100,
    recoilPitch: 0.045,
    recoilYaw: 0.011,
    spreadHip: 0.048,
    spreadAds: 0.0009,
    auto: false,
    canScope: true,
    color: '#8c5a35',
  },
  dp28: {
    id: 'dp28',
    name: 'DP-28',
    slot: 'primary',
    ammoType: '762',
    damage: 51,
    headshotMult: 2.2,
    fireRate: 9.1,
    magSize: 47,
    reloadTime: 3.3,
    bulletSpeed: 790,
    range: 680,
    recoilPitch: 0.018,
    recoilYaw: 0.009,
    spreadHip: 0.036,
    spreadAds: 0.0045,
    auto: true,
    canScope: true,
    color: '#4b5563',
  },
  p90: {
    id: 'p90',
    name: 'P90',
    slot: 'primary',
    ammoType: '9mm',
    damage: 34,
    headshotMult: 2.0,
    fireRate: 16.5,
    magSize: 50,
    reloadTime: 2.1,
    bulletSpeed: 640,
    range: 420,
    recoilPitch: 0.01,
    recoilYaw: 0.006,
    spreadHip: 0.021,
    spreadAds: 0.004,
    auto: true,
    canScope: true,
    color: '#374151',
  },
  uzi: {
    id: 'uzi',
    name: 'UZI',
    slot: 'primary',
    ammoType: '9mm',
    damage: 26,
    headshotMult: 1.9,
    fireRate: 20.0,
    magSize: 35,
    reloadTime: 1.55,
    bulletSpeed: 480,
    range: 310,
    recoilPitch: 0.011,
    recoilYaw: 0.008,
    spreadHip: 0.027,
    spreadAds: 0.006,
    auto: true,
    canScope: true,
    color: '#52525b',
  },
  awm: {
    id: 'awm',
    name: 'AWM',
    slot: 'primary',
    ammoType: '300mag',
    damage: 108,
    headshotMult: 2.5,
    fireRate: 0.72,
    magSize: 5,
    reloadTime: 3.1,
    bulletSpeed: 1200,
    range: 1400,
    recoilPitch: 0.055,
    recoilYaw: 0.012,
    spreadHip: 0.055,
    spreadAds: 0.0006,
    auto: false,
    canScope: true,
    color: '#5a7846',
  },
  ump: {
    id: 'ump',
    name: 'UMP45',
    slot: 'primary',
    ammoType: '45acp',
    damage: 35,
    headshotMult: 2.0,
    fireRate: 11.5,
    magSize: 25,
    reloadTime: 1.75,
    bulletSpeed: 540,
    range: 420,
    recoilPitch: 0.01,
    recoilYaw: 0.007,
    spreadHip: 0.024,
    spreadAds: 0.005,
    auto: true,
    canScope: true,
    color: '#6b7280',
  },
  pistol: {
    id: 'pistol',
    name: 'P92',
    slot: 'pistol',
    ammoType: '9mm',
    damage: 26,
    headshotMult: 2.0,
    fireRate: 4.8,
    magSize: 15,
    reloadTime: 1.4,
    bulletSpeed: 460,
    range: 260,
    recoilPitch: 0.014,
    recoilYaw: 0.007,
    spreadHip: 0.028,
    spreadAds: 0.009,
    auto: false,
    canScope: true,
    color: '#9ca3af',
  },
  pan: {
    id: 'pan',
    name: 'PAN',
    slot: 'melee',
    ammoType: 'none',
    damage: 80,
    headshotMult: 1.5,
    fireRate: 1.6,
    magSize: 0,
    reloadTime: 0,
    bulletSpeed: 0,
    range: 3.4,
    recoilPitch: 0.02,
    recoilYaw: 0.02,
    spreadHip: 0,
    spreadAds: 0,
    auto: false,
    canScope: false,
    color: '#374151',
  },
  grenade: {
    id: 'grenade',
    name: 'FRAG',
    slot: 'throwable',
    ammoType: 'none',
    damage: 135,
    headshotMult: 1,
    fireRate: 1.0,
    magSize: 1,
    reloadTime: 0,
    bulletSpeed: 38,
    range: 18,
    recoilPitch: 0.01,
    recoilYaw: 0,
    spreadHip: 0,
    spreadAds: 0,
    auto: false,
    canScope: false,
    color: '#4d6138',
  },
};

export const POIS: POILocation[] = [
  { id: 'pochinki', name: 'Pochinki', x: -310, z: -151, radius: 300, tier: 'high' },
  { id: 'school', name: 'School', x: 461, z: -468, radius: 260, tier: 'high' },
  { id: 'military', name: 'Military Base', x: 115, z: 1613, radius: 375, tier: 'high' },
  { id: 'forest', name: 'Mylta Forest', x: -1325, z: -842, radius: 590, tier: 'medium' },
  { id: 'bridge', name: 'Sosnovka Bridge', x: 115, z: 893, radius: 190, tier: 'landmark' },
  { id: 'river', name: 'Silver River', x: -864, z: 821, radius: 300, tier: 'landmark' },
  { id: 'georgopol', name: 'Georgopol', x: -1130, z: 223, radius: 330, tier: 'high' },
  { id: 'farm', name: 'Eastern Farm', x: 1274, z: 230, radius: 275, tier: 'medium' },
  { id: 'yasnaya', name: 'Yasnaya Polyana', x: 1181, z: -1130, radius: 300, tier: 'high' },
  { id: 'rozhok', name: 'Rozhok', x: -155, z: -1080, radius: 245, tier: 'medium' },
];

export interface CharacterSpec {
  id: CharacterId;
  name: string;
  gender: 'female' | 'male';
  skinLabel: string;
  role: string;
  shirtColor: number;
  pantsColor: number;
  accentColor: number;
  skinColor: number;
  hairColor: number;
  isLegendary?: boolean;
}

export const CHARACTERS: CharacterSpec[] = [
  {
    id: 'tariq_legend',
    name: 'TARIQ',
    gender: 'female',
    skinLabel: 'Legendary',
    role: 'Joker Glacier Legend',
    shirtColor: 0x0b0c10,
    pantsColor: 0x090a0d,
    accentColor: 0x38bdf8,
    skinColor: 0xf4ece8,
    hairColor: 0xe6ecf5,
    isLegendary: true,
  },
  {
    id: 'aleena',
    name: 'Aleena',
    gender: 'female',
    skinLabel: 'Russian Fair',
    role: 'Valkyrie Assault',
    shirtColor: 0x1a1d22,
    pantsColor: 0x14171b,
    accentColor: 0xd97706,
    skinColor: 0xf6ddd0,
    hairColor: 0x5c422c,
  },
  {
    id: 'juli',
    name: 'Juli',
    gender: 'female',
    skinLabel: 'Medium',
    role: 'Shadow Scout',
    shirtColor: 0x262922,
    pantsColor: 0x1a1c17,
    accentColor: 0x94a3b8,
    skinColor: 0xc99272,
    hairColor: 0x1a1513,
  },
  {
    id: 'aaira',
    name: 'Aaira',
    gender: 'female',
    skinLabel: 'White Fair',
    role: 'Arctic Sniper',
    shirtColor: 0x20252d,
    pantsColor: 0x171a20,
    accentColor: 0x38bdf8,
    skinColor: 0xf2d2c2,
    hairColor: 0x241b17,
  },
  {
    id: 'salman',
    name: 'Salman',
    gender: 'male',
    skinLabel: 'Black',
    role: 'Heavy Breacher',
    shirtColor: 0x15171b,
    pantsColor: 0x101215,
    accentColor: 0xf59e0b,
    skinColor: 0x533829,
    hairColor: 0x0e0e10,
  },
  {
    id: 'tariq',
    name: 'Tariq',
    gender: 'male',
    skinLabel: 'Medium',
    role: 'Squad Commander',
    shirtColor: 0x1c2026,
    pantsColor: 0x15181c,
    accentColor: 0xfbbf24,
    skinColor: 0xc88e6c,
    hairColor: 0x161210,
  },
  {
    id: 'aadil',
    name: 'Aadil',
    gender: 'male',
    skinLabel: 'White',
    role: 'Precision Marksman',
    shirtColor: 0x232721,
    pantsColor: 0x191b17,
    accentColor: 0x64748b,
    skinColor: 0xefcdb8,
    hairColor: 0x3a2a1e,
  },
  {
    id: 'anayat',
    name: 'Anayat',
    gender: 'male',
    skinLabel: 'Medium',
    role: 'Combat Medic',
    shirtColor: 0x212722,
    pantsColor: 0x161a17,
    accentColor: 0x10b981,
    skinColor: 0xc48b69,
    hairColor: 0x191412,
  },
];

export interface OutfitSpec {
  id: OutfitId;
  name: string;
  shirtColor: number;
  pantsColor: number;
  desc: string;
}

export const OUTFITS: OutfitSpec[] = [
  { id: 'commander', name: 'Commander Cape Set', shirtColor: 0x13161b, pantsColor: 0x0e1014, desc: 'Black military suit, brown-red cape, cap with gold badge & black mask' },
  { id: 'legendary', name: 'Legendary Leather', shirtColor: 0x0c0d11, pantsColor: 0x090a0d, desc: 'Black leather suit, cargo straps & white sliders' },
  { id: 'casual', name: 'Striped Field Tee', shirtColor: 0x9ca36a, pantsColor: 0x8c7d5b, desc: 'Dirty yellow-green striped tee, khaki cargo & white shoes' },
  { id: 'underwear', name: 'Base Underwear', shirtColor: 0x181a1f, pantsColor: 0x181a1f, desc: 'Default starter brief' },
  { id: 'specops', name: 'Black Spec-Ops', shirtColor: 0x15171c, pantsColor: 0x101216, desc: 'Full black tactical suit' },
  { id: 'desert', name: 'Coyote Recon', shirtColor: 0x5a4c39, pantsColor: 0x3d3326, desc: 'Erangel field camo' },
  { id: 'arctic', name: 'Arctic Snow', shirtColor: 0xd1d9e0, pantsColor: 0x9aa6b2, desc: 'Vikendi winter parka' },
  { id: 'jacket', name: 'Crimson Biker', shirtColor: 0x5b181b, pantsColor: 0x191b20, desc: 'Armored combat jacket' },
];

export interface CustomFaceSpec {
  id: CustomFaceId;
  name: string;
  skinColor: number;
  skinHex: string;
  facialHair: 'beard' | 'stubble' | 'goatee' | 'mustache' | 'none';
  expression: 'angry' | 'stern' | 'calm';
  scar?: boolean;
  warPaint?: boolean;
  eyeColor: string;
  hairHint: string;
  locked?: boolean;
}

export const CUSTOM_FACES: CustomFaceSpec[] = [
  {
    id: 'face_rugged',
    name: 'Fierce Beard',
    skinColor: 0xd9a88a,
    skinHex: '#d9a88a',
    facialHair: 'beard',
    expression: 'angry',
    eyeColor: '#4b3621',
    hairHint: '#7b3b24',
  },
  {
    id: 'face_clean',
    name: 'Classic',
    skinColor: 0xe6b99c,
    skinHex: '#e6b99c',
    facialHair: 'none',
    expression: 'calm',
    eyeColor: '#2c3e50',
    hairHint: '#2b201b',
  },
  {
    id: 'face_stubble',
    name: 'Commander',
    skinColor: 0xc99272,
    skinHex: '#c99272',
    facialHair: 'stubble',
    expression: 'stern',
    eyeColor: '#3b2f2f',
    hairHint: '#1b1614',
  },
  {
    id: 'face_scar',
    name: 'Scarred',
    skinColor: 0xdeb092,
    skinHex: '#deb092',
    facialHair: 'goatee',
    expression: 'angry',
    scar: true,
    eyeColor: '#3f5243',
    hairHint: '#3b261c',
  },
  {
    id: 'face_veteran',
    name: 'Veteran',
    skinColor: 0xd19c7e,
    skinHex: '#d19c7e',
    facialHair: 'mustache',
    expression: 'stern',
    eyeColor: '#342c24',
    hairHint: '#5c544e',
  },
  {
    id: 'face_warrior',
    name: 'Strike',
    skinColor: 0xb98263,
    skinHex: '#b98263',
    facialHair: 'stubble',
    expression: 'angry',
    warPaint: true,
    eyeColor: '#241a16',
    hairHint: '#141518',
  },
  {
    id: 'face_arctic',
    name: 'Nordic',
    skinColor: 0xf1cdba,
    skinHex: '#f1cdba',
    facialHair: 'none',
    expression: 'stern',
    eyeColor: '#2563eb',
    hairHint: '#b68f54',
  },
  {
    id: 'face_locked',
    name: 'Elite Phantom',
    skinColor: 0xc59a84,
    skinHex: '#c59a84',
    facialHair: 'beard',
    expression: 'angry',
    eyeColor: '#991b1b',
    hairHint: '#18181b',
    locked: true,
  },
];

export interface CustomHairSpec {
  id: CustomHairId;
  name: string;
  color: number;
  hex: string;
  style:
    | 'auburn_crop'
    | 'buzz'
    | 'spiky'
    | 'pompadour'
    | 'side_part'
    | 'mohawk'
    | 'curly'
    | 'slick'
    | 'manbun'
    | 'bob'
    | 'ponytail'
    | 'twin';
}

export const CUSTOM_HAIRS: CustomHairSpec[] = [
  { id: 'hair_auburn_crop', name: 'Rust Crop', color: 0x7b3b24, hex: '#7b3b24', style: 'auburn_crop' },
  { id: 'hair_buzz', name: 'Buzz Cut', color: 0x261d18, hex: '#261d18', style: 'buzz' },
  { id: 'hair_spiky', name: 'Spiky Fade', color: 0x16171b, hex: '#16171b', style: 'spiky' },
  { id: 'hair_pompadour', name: 'Pompadour', color: 0x4e3222, hex: '#4e3222', style: 'pompadour' },
  { id: 'hair_side_part', name: 'Side Part', color: 0xb68f54, hex: '#b68f54', style: 'side_part' },
  { id: 'hair_mohawk', name: 'Mohawk', color: 0x1c1e24, hex: '#1c1e24', style: 'mohawk' },
  { id: 'hair_curly', name: 'Curly Top', color: 0x6b2f1b, hex: '#6b2f1b', style: 'curly' },
  { id: 'hair_slick', name: 'Slick Back', color: 0xc4ccd6, hex: '#c4ccd6', style: 'slick' },
  { id: 'hair_manbun', name: 'Top Knot', color: 0x2f2018, hex: '#2f2018', style: 'manbun' },
  { id: 'hair_bob', name: 'Combat Bob', color: 0x2a1d17, hex: '#2a1d17', style: 'bob' },
  { id: 'hair_ponytail', name: 'Ponytail', color: 0x3e271c, hex: '#3e271c', style: 'ponytail' },
  { id: 'hair_twin', name: 'Twin Tails', color: 0xe5ebf2, hex: '#e5ebf2', style: 'twin' },
];

export interface GunSkinSpec {
  id: GunSkinId;
  name: string;
  primaryColor: number;
  trimColor: number;
  metalness: number;
  roughness: number;
  freeClaim: boolean;
  swatch: string;
}

export const GUN_SKINS: GunSkinSpec[] = [
  { id: 'default', name: 'Factory Steel', primaryColor: 0x262b32, trimColor: 0x625644, metalness: 0.85, roughness: 0.3, freeClaim: false, swatch: '#3b424c' },
  { id: 'silver_blue', name: 'Blue-Silver M416', primaryColor: 0xdbe4ee, trimColor: 0x1d4ed8, metalness: 0.9, roughness: 0.2, freeClaim: true, swatch: '#3b82f6' },
  { id: 'glacier', name: 'Glacier Frost', primaryColor: 0xbae6fd, trimColor: 0x0284c7, metalness: 0.78, roughness: 0.16, freeClaim: true, swatch: '#38bdf8' },
  { id: 'crimson', name: 'Bloodline Red', primaryColor: 0x991b1b, trimColor: 0xf59e0b, metalness: 0.74, roughness: 0.24, freeClaim: true, swatch: '#dc2626' },
  { id: 'gold', name: 'Gold Pharaoh', primaryColor: 0xeab308, trimColor: 0x18181b, metalness: 0.94, roughness: 0.15, freeClaim: true, swatch: '#facc15' },
  { id: 'cyber', name: 'Cyber Neon', primaryColor: 0x0f172a, trimColor: 0x22d3ee, metalness: 0.82, roughness: 0.2, freeClaim: true, swatch: '#06b6d4' },
];

export const SERVERS: { id: ServerRegion; ping: string }[] = [
  { id: 'Asia', ping: '24 ms' },
  { id: 'Europe', ping: '58 ms' },
  { id: 'North America', ping: '92 ms' },
];

export const LOBBY_MODES: { id: LobbyGameMode; name: string; subtitle: string; badge: string }[] = [
  { id: 'classic', name: 'Classic', subtitle: 'Battle Royale · 100 Players', badge: 'RANKED' },
  { id: 'arena', name: 'Arena', subtitle: '4v4 TDM · Fast Combat', badge: 'ARCADE' },
  { id: 'arcade', name: 'Quick Match', subtitle: '8 Min Hot Drop · Pochinki', badge: 'FAST' },
];

export interface ShopItemSpec {
  id: string;
  name: string;
  category: 'outfit' | 'gun' | 'crate';
  refId?: OutfitId | GunSkinId;
  priceGold: number;
  desc: string;
  swatch: string;
}

export const SHOP_ITEMS: ShopItemSpec[] = [
  { id: 'shop_silver_blue', name: 'Blue-Silver M416', category: 'gun', refId: 'silver_blue', priceGold: 4500, desc: 'Brushed silver receiver with cobalt blue rails', swatch: '#2563eb' },
  { id: 'shop_glacier', name: 'Glacier Frost M416', category: 'gun', refId: 'glacier', priceGold: 12000, desc: 'Crystal frozen ice barrel & glow shards', swatch: '#38bdf8' },
  { id: 'shop_gold', name: 'Gold Pharaoh Rifle', category: 'gun', refId: 'gold', priceGold: 9500, desc: '24K etched golden assault rifle finish', swatch: '#facc15' },
  { id: 'shop_crimson', name: 'Bloodline Red Rifle', category: 'gun', refId: 'crimson', priceGold: 6200, desc: 'Crimson metallic armor plating', swatch: '#dc2626' },
  { id: 'shop_cyber', name: 'Cyber Neon Rifle', category: 'gun', refId: 'cyber', priceGold: 7800, desc: 'Matte obsidian chassis with cyan trim', swatch: '#06b6d4' },
  { id: 'shop_commander', name: 'Commander Cape Set', category: 'outfit', refId: 'commander', priceGold: 8000, desc: 'Black military suit, brown-red cape & gold badge cap', swatch: '#6e251e' },
  { id: 'shop_legendary', name: 'TARIQ Legendary Suit', category: 'outfit', refId: 'legendary', priceGold: 15000, desc: 'Leather tactical suit & Joker mask style', swatch: '#0f172a' },
  { id: 'shop_crate', name: 'Classic Supply Crate', category: 'crate', priceGold: 1800, desc: 'Open for guaranteed Gold & RP bonus drop', swatch: '#d97706' },
];

export interface MissionSpec {
  id: string;
  title: string;
  desc: string;
  rewardGold: number;
  rewardRp: number;
  target: number;
  metric: 'matches' | 'kills' | 'wins' | 'login';
}

export const MISSIONS_LIST: MissionSpec[] = [
  { id: 'm_login', title: 'Daily Check-In', desc: 'Log into PUBG AIM Lobby today', rewardGold: 800, rewardRp: 40, target: 1, metric: 'login' },
  { id: 'm_match1', title: 'Battlefield Entry', desc: 'Complete 1 Classic Battle Royale match', rewardGold: 1500, rewardRp: 75, target: 1, metric: 'matches' },
  { id: 'm_kills3', title: 'Sharpshooter', desc: 'Score 3 eliminations in any mode', rewardGold: 2200, rewardRp: 100, target: 3, metric: 'kills' },
  { id: 'm_win1', title: 'Winner Winner', desc: 'Achieve 1 Chicken Dinner victory', rewardGold: 5000, rewardRp: 200, target: 1, metric: 'wins' },
];

export const MAIL_MESSAGES = [
  { id: 'mail_welcome', sender: 'PUBG AIM HQ', title: 'Commander Uniform Issued', body: 'Welcome to Season Classic. Your Black Military uniform, Brown-Red Cape, Gold Badge Cap, and Blue-Silver M416 are equipped.', goldBonus: 500 },
  { id: 'mail_season', sender: 'Royale Pass Desk', title: 'Asia Server Low-Ping Boost', body: 'Erangel and Vikendi matchmaking servers are live with full 100-player battlegrounds.', goldBonus: 0 },
];

export interface MapSpec {
  id: MapId;
  name: string;
  subtitle: string;
  badge: string;
}

export const MAPS: MapSpec[] = [
  { id: 'erangel', name: 'Erangel Valley', subtitle: 'Daylight Green · Compact 4.6×4.6 km', badge: 'MAP 1' },
  { id: 'snow', name: 'Vikendi Snow', subtitle: 'Snowy Ground · Compact 4.6×4.6 km', badge: 'MAP 2' },
];

export const AVATARS = [
  { id: 'av1', label: 'Ghost Helmet', bg: '#1e293b', icon: '🪖' },
  { id: 'av2', label: 'Valkyrie', bg: '#4c1d95', icon: '👩🏻‍✈️' },
  { id: 'av3', label: 'Commander', bg: '#78350f', icon: '🎖️' },
  { id: 'av4', label: 'Wolf Recon', bg: '#14532d', icon: '🐺' },
  { id: 'av5', label: 'Sniper Ace', bg: '#7f1d1d', icon: '🎯' },
  { id: 'av6', label: 'Ninja Crest', bg: '#09090b', icon: '⚔️' },
];

export const AVATAR_FRAMES = [
  { id: 'fr_none', name: 'Standard Steel', border: '#52525b', glow: 'none' },
  { id: 'fr_gold', name: 'Conqueror Gold', border: '#f59e0b', glow: '0 0 14px rgba(245,158,11,0.65)' },
  { id: 'fr_crimson', name: 'Blood Dragon', border: '#ef4444', glow: '0 0 14px rgba(239,68,68,0.65)' },
  { id: 'fr_ice', name: 'Vikendi Frost', border: '#38bdf8', glow: '0 0 14px rgba(56,189,248,0.65)' },
  { id: 'fr_emerald', name: 'Spec-Ops Jade', border: '#10b981', glow: '0 0 14px rgba(16,185,129,0.65)' },
];

export const DEVICE_LOGIN_ACCOUNTS: Record<'google' | 'facebook' | 'whatsapp', { name: string; handle: string }[]> = {
  google: [
    { name: 'Tariq Sheikh', handle: 'husssin7868iiiiiii@gmail.com' },
    { name: 'Ninja Gamer', handle: 'ninjastudio.play@gmail.com' },
    { name: 'Pro Sniper', handle: 'pubgaim.pro@gmail.com' },
  ],
  facebook: [
    { name: 'Tariq Sheikh (FB)', handle: 'fb.com/tariq.sheikh.786' },
    { name: 'Aleena Gaming', handle: 'fb.com/aleena.pubg' },
  ],
  whatsapp: [
    { name: 'Tariq Sheikh WA', handle: '+91 98••• ••786' },
    { name: 'Squad Lead WA', handle: '+92 30••• ••416' },
  ],
};

export const RANK_TIERS = [
  { name: 'Bronze', minRp: 0, color: '#cd7f32' },
  { name: 'Silver', minRp: 1200, color: '#cbd5e1' },
  { name: 'Gold', minRp: 1700, color: '#fbbf24' },
  { name: 'Platinum', minRp: 2200, color: '#38bdf8' },
  { name: 'Diamond', minRp: 2700, color: '#818cf8' },
  { name: 'Crown', minRp: 3200, color: '#f472b6' },
  { name: 'Ace', minRp: 3700, color: '#fb7185' },
  { name: 'Conqueror', minRp: 4300, color: '#f59e0b' },
];

export function getRankInfo(rp: number) {
  let current = RANK_TIERS[0];
  for (const tier of RANK_TIERS) {
    if (rp >= tier.minRp) current = tier;
  }
  return current;
}

export const DAILY_REWARDS = [
  { day: 1, coins: 250, label: 'Day 1 Supply' },
  { day: 2, coins: 400, label: 'Day 2 Ammo Box' },
  { day: 3, coins: 600, label: 'Day 3 Tactical Drop' },
  { day: 4, coins: 850, label: 'Day 4 Crate' },
  { day: 5, coins: 1100, label: 'Day 5 Elite Drop' },
  { day: 6, coins: 1500, label: 'Day 6 Flare Crate' },
  { day: 7, coins: 2500, label: 'Day 7 Chicken Jackpot' },
];

export const ZONE_PHASES = [
  { waitSec: 25, shrinkSec: 18, radius: 1550, dps: 1.5 },
  { waitSec: 24, shrinkSec: 18, radius: 990, dps: 3.0 },
  { waitSec: 22, shrinkSec: 16, radius: 590, dps: 5.5 },
  { waitSec: 20, shrinkSec: 16, radius: 300, dps: 9.0 },
  { waitSec: 18, shrinkSec: 15, radius: 130, dps: 14.0 },
  { waitSec: 16, shrinkSec: 15, radius: 28, dps: 22.0 },
];

export const BOT_NAMES = [
  'ShadowViper', 'KobraX', 'SniperKing', 'AlphaWolf', 'NinjaBot99', 'PochinkiBoss',
  'M416Master', 'AWM_Hunter', 'GhostRecon', 'DeltaForce', 'ZoneRunner', 'PanWarrior',
  'ApexSniper', 'StormRider', 'TacticalAce', 'IronSight', 'ZeroRecoil', 'Victor_BR',
  'ScoutPro', 'CrimsonFox', 'BladeRunner', 'Vortex99', 'TitanFall', 'DesertEagle',
  'MyltaRaider', 'BridgeCamp', 'SchoolHero', 'LootGoblin', 'RedZone77', 'ChickenChaser',
  'NightStalker', 'RapidFire', 'SilverBullet', 'SmokeScreen', 'FragOut', 'HelmetLv3',
  'ClutchMaster', 'LoneWolf', 'BlackMamba', 'FrostBite', 'ThunderBolt', 'CyberNinja',
  'PhantomOp', 'StealthX', 'HawkEye', 'RamboAI', 'Valkyrie', 'StrikeTeam', 'EchoSix',
];
