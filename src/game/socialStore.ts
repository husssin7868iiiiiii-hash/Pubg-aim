import { CharacterId, MapId, OutfitId, PlayerStance, RemotePlayerState, WeaponId } from './types';

const SOCIAL_KEY = 'pubg_aim_social_v1';
const CHANNEL_NAME = 'pubg_aim_social_mp';

export interface SocialUserRecord {
  uid: string;
  accountHandle: string;
  name: string;
  avatarId: string;
  characterId: CharacterId;
  outfitId: OutfitId;
  rankPoints: number;
  lastSeen: number;
  friends: string[];
}

export interface FriendRequestRecord {
  id: string;
  fromUid: string;
  fromName: string;
  toUid: string;
  toName: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: number;
}

export interface RoomInviteRecord {
  id: string;
  roomId: string;
  fromUid: string;
  fromName: string;
  toUid: string;
  mapId: MapId;
  status: 'pending' | 'accepted' | 'dismissed';
  createdAt: number;
}

export interface MultiplayerRoom {
  id: string;
  hostUid: string;
  hostName: string;
  mapId: MapId;
  memberUids: string[];
  started: boolean;
  updatedAt: number;
}

export interface SocialState {
  users: Record<string, SocialUserRecord>;
  requests: FriendRequestRecord[];
  roomInvites: RoomInviteRecord[];
  rooms: Record<string, MultiplayerRoom>;
}

const EMPTY_STATE: SocialState = {
  users: {},
  requests: [],
  roomInvites: [],
  rooms: {},
};

let channel: BroadcastChannel | null = null;
const socialListeners = new Set<(state: SocialState) => void>();
const remoteStateListeners = new Set<(player: RemotePlayerState) => void>();

function ensureChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!channel) {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (ev) => {
      const msg = ev.data as { type?: string; state?: SocialState; player?: RemotePlayerState } | null;
      if (!msg) return;
      if (msg.type === 'social_updated') {
        const fresh = loadSocialState();
        socialListeners.forEach((cb) => cb(fresh));
      } else if (msg.type === 'player_state' && msg.player) {
        remoteStateListeners.forEach((cb) => cb(msg.player as RemotePlayerState));
      }
    };
  }
  return channel;
}

export function generateUidFromHandle(handle: string): string {
  const clean = (handle || 'guest').trim().toLowerCase();
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const num = (hash >>> 0) % 900000000 + 100000000;
  return String(num);
}

export function loadSocialState(): SocialState {
  if (typeof window === 'undefined') return EMPTY_STATE;
  try {
    const raw = localStorage.getItem(SOCIAL_KEY);
    if (!raw) return EMPTY_STATE;
    const parsed = JSON.parse(raw) as Partial<SocialState>;
    return {
      users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
      requests: Array.isArray(parsed.requests) ? parsed.requests : [],
      roomInvites: Array.isArray(parsed.roomInvites) ? parsed.roomInvites : [],
      rooms: parsed.rooms && typeof parsed.rooms === 'object' ? parsed.rooms : {},
    };
  } catch {
    return EMPTY_STATE;
  }
}

function saveSocialState(state: SocialState) {
  try {
    localStorage.setItem(SOCIAL_KEY, JSON.stringify(state));
  } catch {}
  ensureChannel()?.postMessage({ type: 'social_updated' });
  socialListeners.forEach((cb) => cb(state));
}

export function subscribeSocial(cb: (state: SocialState) => void): () => void {
  ensureChannel();
  socialListeners.add(cb);
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === SOCIAL_KEY) {
      cb(loadSocialState());
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    socialListeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}

export function subscribeRemotePlayerStates(cb: (player: RemotePlayerState) => void): () => void {
  ensureChannel();
  remoteStateListeners.add(cb);
  return () => {
    remoteStateListeners.delete(cb);
  };
}

export function broadcastPlayerState(player: RemotePlayerState) {
  ensureChannel()?.postMessage({ type: 'player_state', player });
}

export function registerOrUpdateSocialUser(info: {
  accountHandle: string;
  name: string;
  avatarId: string;
  characterId: CharacterId;
  outfitId: OutfitId;
  rankPoints: number;
}): SocialUserRecord {
  const uid = generateUidFromHandle(info.accountHandle);
  const state = loadSocialState();
  const existing = state.users[uid];
  const record: SocialUserRecord = {
    uid,
    accountHandle: info.accountHandle,
    name: info.name.trim() || existing?.name || 'Player',
    avatarId: info.avatarId,
    characterId: info.characterId,
    outfitId: info.outfitId,
    rankPoints: info.rankPoints,
    lastSeen: Date.now(),
    friends: existing && Array.isArray(existing.friends) ? existing.friends : [],
  };
  state.users[uid] = record;
  saveSocialState(state);
  return record;
}

export function sendFriendRequest(
  fromUid: string,
  fromName: string,
  targetUid: string
): { ok: boolean; message: string } {
  const cleanTarget = targetUid.trim();
  if (!cleanTarget) return { ok: false, message: 'Enter a valid UID.' };
  if (cleanTarget === fromUid) return { ok: false, message: 'You cannot add yourself.' };

  const state = loadSocialState();
  const sender = state.users[fromUid];
  const target = state.users[cleanTarget];
  if (!target) {
    return { ok: false, message: 'Player UID not found. Log in with that account first.' };
  }

  if (sender?.friends.includes(cleanTarget) || target.friends.includes(fromUid)) {
    return { ok: false, message: `${target.name} is already in your Friend List.` };
  }

  const existingPending = state.requests.find(
    (r) =>
      r.status === 'pending' &&
      ((r.fromUid === fromUid && r.toUid === cleanTarget) ||
        (r.fromUid === cleanTarget && r.toUid === fromUid))
  );
  if (existingPending) {
    return {
      ok: false,
      message:
        existingPending.fromUid === fromUid
          ? 'Friend request already sent.'
          : `${target.name} already sent you a request! Check Notifications.`,
    };
  }

  state.requests.unshift({
    id: `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    fromUid,
    fromName: sender?.name || fromName,
    toUid: cleanTarget,
    toName: target.name,
    status: 'pending',
    createdAt: Date.now(),
  });
  // Keep latest 100 requests compact
  if (state.requests.length > 100) state.requests = state.requests.slice(0, 100);
  saveSocialState(state);
  return { ok: true, message: `Friend request sent to ${target.name}!` };
}

export function respondFriendRequest(
  requestId: string,
  currentUid: string,
  action: 'accept' | 'decline'
): { ok: boolean; message: string } {
  const state = loadSocialState();
  const req = state.requests.find((r) => r.id === requestId && r.toUid === currentUid);
  if (!req || req.status !== 'pending') {
    return { ok: false, message: 'Request no longer pending.' };
  }

  req.status = action === 'accept' ? 'accepted' : 'declined';

  if (action === 'accept') {
    // Mutual friendship: Sender added to Receiver AND Receiver added to Sender!
    const receiver = state.users[req.toUid];
    const sender = state.users[req.fromUid];
    if (receiver && !receiver.friends.includes(req.fromUid)) {
      receiver.friends = [...receiver.friends, req.fromUid];
    }
    if (sender && !sender.friends.includes(req.toUid)) {
      sender.friends = [...sender.friends, req.toUid];
    }
    saveSocialState(state);
    return { ok: true, message: `${req.fromName} and you are now friends!` };
  }

  saveSocialState(state);
  return { ok: true, message: 'Friend request declined.' };
}

export function removeFriendMutual(uidA: string, uidB: string) {
  const state = loadSocialState();
  if (state.users[uidA]) {
    state.users[uidA].friends = state.users[uidA].friends.filter((id) => id !== uidB);
  }
  if (state.users[uidB]) {
    state.users[uidB].friends = state.users[uidB].friends.filter((id) => id !== uidA);
  }
  saveSocialState(state);
}

export function createOrGetMultiplayerRoom(
  hostUid: string,
  hostName: string,
  mapId: MapId
): MultiplayerRoom {
  const state = loadSocialState();
  const existing = Object.values(state.rooms).find(
    (r) => r.memberUids.includes(hostUid) && Date.now() - r.updatedAt < 1000 * 60 * 30
  );
  if (existing) {
    existing.mapId = mapId;
    existing.updatedAt = Date.now();
    saveSocialState(state);
    return existing;
  }

  const code = String(Math.floor(100000 + Math.random() * 900000));
  const room: MultiplayerRoom = {
    id: `ROOM-${code}`,
    hostUid,
    hostName,
    mapId,
    memberUids: [hostUid],
    started: false,
    updatedAt: Date.now(),
  };
  state.rooms[room.id] = room;
  saveSocialState(state);
  return room;
}

export function inviteFriendToRoom(
  fromUid: string,
  fromName: string,
  toUid: string,
  mapId: MapId
): { ok: boolean; room: MultiplayerRoom; message: string } {
  const room = createOrGetMultiplayerRoom(fromUid, fromName, mapId);
  const state = loadSocialState();
  const target = state.users[toUid];
  if (!target) {
    return { ok: false, room, message: 'Friend not found.' };
  }

  // Prevent duplicate pending invites to same room
  state.roomInvites = state.roomInvites.filter(
    (inv) => !(inv.roomId === room.id && inv.toUid === toUid && inv.status === 'pending')
  );
  state.roomInvites.unshift({
    id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    roomId: room.id,
    fromUid,
    fromName,
    toUid,
    mapId,
    status: 'pending',
    createdAt: Date.now(),
  });
  if (state.roomInvites.length > 50) state.roomInvites = state.roomInvites.slice(0, 50);
  saveSocialState(state);
  return { ok: true, room, message: `Multiplayer invite sent to ${target.name}!` };
}

export function respondRoomInvite(
  inviteId: string,
  currentUid: string,
  action: 'accept' | 'dismiss'
): { ok: boolean; room: MultiplayerRoom | null; message: string } {
  const state = loadSocialState();
  const inv = state.roomInvites.find((i) => i.id === inviteId && i.toUid === currentUid);
  if (!inv) return { ok: false, room: null, message: 'Invite expired.' };
  inv.status = action === 'accept' ? 'accepted' : 'dismissed';

  if (action === 'accept') {
    let room = state.rooms[inv.roomId];
    if (!room) {
      room = {
        id: inv.roomId,
        hostUid: inv.fromUid,
        hostName: inv.fromName,
        mapId: inv.mapId,
        memberUids: [inv.fromUid, currentUid],
        started: false,
        updatedAt: Date.now(),
      };
      state.rooms[room.id] = room;
    } else if (!room.memberUids.includes(currentUid)) {
      room.memberUids = [...room.memberUids, currentUid];
      room.updatedAt = Date.now();
    }
    saveSocialState(state);
    return { ok: true, room, message: `Joined ${inv.fromName}'s squad room ${room.id}!` };
  }

  saveSocialState(state);
  return { ok: true, room: null, message: 'Invite dismissed.' };
}

export function leaveRoom(roomId: string, uid: string) {
  const state = loadSocialState();
  const room = state.rooms[roomId];
  if (!room) return;
  room.memberUids = room.memberUids.filter((id) => id !== uid);
  if (room.memberUids.length === 0) {
    delete state.rooms[roomId];
  } else {
    room.updatedAt = Date.now();
  }
  saveSocialState(state);
}

export function markRoomStarted(roomId: string, started: boolean) {
  const state = loadSocialState();
  const room = state.rooms[roomId];
  if (!room) return;
  room.started = started;
  room.updatedAt = Date.now();
  saveSocialState(state);
}

export function makeEmptyRemotePlayer(
  uid: string,
  roomId: string,
  name: string,
  characterId: CharacterId,
  outfitId: OutfitId,
  x: number,
  y: number,
  z: number,
  yaw: number,
  pitch: number,
  hp: number,
  alive: boolean,
  stance: PlayerStance,
  weaponId: WeaponId,
  moving: boolean
): RemotePlayerState {
  return {
    uid,
    roomId,
    name,
    characterId,
    outfitId,
    x,
    y,
    z,
    yaw,
    pitch,
    hp,
    alive,
    stance,
    weaponId,
    moving,
    timestamp: Date.now(),
  };
}
