import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Backpack,
  Bell,
  Box,
  Check,
  ChevronRight,
  ChevronUp,
  Coins,
  Copy,
  Crown,
  Facebook,
  Flag,
  Gift,
  HelpCircle,
  LogOut,
  Mail,
  MapPin,
  Play,
  Plus,
  RotateCw,
  Scissors,
  Search,
  Settings,
  Shield,
  Shirt,
  ShoppingBag,
  Sparkles,
  Target,
  Trash2,
  Twitter,
  Upload,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { createCustomCharacterRigFromBuffer } from '../game/customModelLoader';
import { clearCustomModelData, saveCustomModelFile } from '../game/customModelStore';
import {
  AVATAR_FRAMES,
  AVATARS,
  CHARACTERS,
  DAILY_REWARDS,
  getRankInfo,
  GUN_SKINS,
  LOBBY_MODES,
  MAIL_MESSAGES,
  MAPS,
  MISSIONS_LIST,
  OUTFITS,
  SERVERS,
  SHOP_ITEMS,
  ShopItemSpec,
} from '../game/constants';
import {
  CharacterId,
  GunSkinId,
  LobbyGameMode,
  MapId,
  OutfitId,
  PartySize,
  PerspectiveMode,
  PlayerProfile,
  ServerRegion,
} from '../game/types';
import {
  FriendRequestRecord,
  MultiplayerRoom,
  RoomInviteRecord,
  SocialUserRecord,
} from '../game/socialStore';

interface LobbyScreenProps {
  profile: PlayerProfile;
  muted: boolean;
  isRotated?: boolean;
  socialUsers: Record<string, SocialUserRecord>;
  incomingRequests: FriendRequestRecord[];
  outgoingRequests: FriendRequestRecord[];
  incomingInvites: RoomInviteRecord[];
  activeRoom: MultiplayerRoom | null;
  onSendFriendRequest: (targetUid: string) => { ok: boolean; message: string };
  onRespondFriendRequest: (requestId: string, action: 'accept' | 'decline') => { ok: boolean; message: string };
  onRemoveFriend: (friendUid: string) => void;
  onInviteFriendToRoom: (friendUid: string) => { ok: boolean; message: string };
  onRespondRoomInvite: (inviteId: string, action: 'accept' | 'dismiss') => { ok: boolean; message: string };
  onLeaveRoom: () => void;
  onToggleMute: () => void;
  onUpdateProfile: (patch: Partial<PlayerProfile>) => void;
  onClaimGunSkin: (skinId: GunSkinId) => void;
  onClaimDaily: () => number | null;
  onOrbitDrag: (dx: number) => void;
  onLogout: () => void;
  onStartMatch: () => void;
  onOpenCustomize: () => void;
}

type ActiveModal =
  | null
  | 'mode'
  | 'shop'
  | 'inventory'
  | 'missions'
  | 'workshop'
  | 'rp'
  | 'mail'
  | 'events'
  | 'profile'
  | 'settings'
  | 'controls'
  | 'social_brothers'
  | 'social_teamup'
  | 'social_cheer'
  | 'friends'
  | 'notifications';

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  profile,
  muted,
  isRotated = false,
  socialUsers,
  incomingRequests,
  outgoingRequests,
  incomingInvites,
  activeRoom,
  onSendFriendRequest,
  onRespondFriendRequest,
  onRemoveFriend,
  onInviteFriendToRoom,
  onRespondRoomInvite,
  onLeaveRoom,
  onToggleMute,
  onUpdateProfile,
  onClaimGunSkin,
  onClaimDaily,
  onOrbitDrag,
  onLogout,
  onStartMatch,
  onOpenCustomize,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const canClaimDaily = profile.lastDailyClaim !== today;

  const [modal, setModal] = useState<ActiveModal>(null);
  const [invTab, setInvTab] = useState<'clothes' | 'guns' | 'characters'>('clothes');
  const [shopTab, setShopTab] = useState<'all' | 'gun' | 'outfit' | 'crate'>('all');
  const [showMoreTray, setShowMoreTray] = useState(false);
  const [avatarImgFailed, setAvatarImgFailed] = useState(false);
  const [eventImgFailed, setEventImgFailed] = useState(false);
  const [claimedMailIds, setClaimedMailIds] = useState<string[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [uploadingModel, setUploadingModel] = useState(false);
  const [uidSearchInput, setUidSearchInput] = useState('');
  const [searchedUid, setSearchedUid] = useState<string | null>(null);

  const draggingRef = useRef(false);
  const lastPosRef = useRef({ x: 0, y: 0 });
  const modelInputRef = useRef<HTMLInputElement | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  const effW = isRotated ? viewport.h : viewport.w;
  const effH = isRotated ? viewport.w : viewport.h;
  const compactH = effH <= 460;
  const narrowW = effW <= 640;

  const rank = getRankInfo(profile.rankPoints);
  const xpNeeded = profile.level * 500;
  const stepProgress = Math.min(8, Math.floor((profile.xp / Math.max(1, xpNeeded)) * 8));
  const stepPct = Math.round((stepProgress / 8) * 100);
  const activeAvatar = AVATARS.find((a) => a.id === profile.avatarId) || AVATARS[0];
  const activeFrame = AVATAR_FRAMES.find((f) => f.id === profile.frameId) || AVATAR_FRAMES[0];

  const activeModeSpec = LOBBY_MODES.find((m) => m.id === profile.gameMode) || LOBBY_MODES[0];
  const activeMapSpec = MAPS.find((m) => m.id === profile.selectedMap) || MAPS[0];

  const avatarPhotoSrc =
    profile.characterId === 'tariq_legend'
      ? '/src/assets/images/tariq_legendary_showcase_1796189057690.jpg'
      : profile.customGender === 'female' ||
          profile.characterId === 'aleena' ||
          profile.characterId === 'juli' ||
          profile.characterId === 'aaira'
        ? '/src/assets/images/ue5_female_soldier_hero_1796185751328.jpg'
        : '/src/assets/images/ue5_male_soldier_hero_1796185751153.jpg';

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  const handleUploadCustomModel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingModel(true);
    try {
      const buffer = await file.arrayBuffer();
      await createCustomCharacterRigFromBuffer(buffer.slice(0), file.name, {
        scaleMultiplier: profile.customModelScale ?? 1.0,
        flip180: Boolean(profile.customModelFlip180),
      });
      await saveCustomModelFile(file);
      onUpdateProfile({
        humanGlbEnabled: false,
        customModelEnabled: true,
        customModelName: file.name,
        customModelRevision: (profile.customModelRevision ?? 0) + 1,
      });
      showToast(`3D Character "${file.name}" applied!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not load 3D model file.';
      showToast(msg);
    } finally {
      setUploadingModel(false);
    }
  };

  const handleRemoveCustomModel = async () => {
    await clearCustomModelData();
    onUpdateProfile({
      customModelEnabled: false,
      customModelName: undefined,
      customModelRevision: (profile.customModelRevision ?? 0) + 1,
    });
    showToast('Custom 3D character removed.');
  };

  const handleClaimDailyClick = () => {
    const earned = onClaimDaily();
    if (earned) {
      showToast(`+${earned.toLocaleString()} Gold Coins collected!`);
    }
  };

  const handleBuyShopItem = (item: ShopItemSpec) => {
    if (item.category === 'gun' && item.refId) {
      const skinId = item.refId as GunSkinId;
      if (profile.unlockedGunSkins.includes(skinId)) {
        onUpdateProfile({ gunSkinId: skinId });
        showToast(`${item.name} equipped!`);
        return;
      }
      if (profile.coins < item.priceGold) {
        showToast('Not enough Gold coins.');
        return;
      }
      onUpdateProfile({
        coins: profile.coins - item.priceGold,
        unlockedGunSkins: [...profile.unlockedGunSkins, skinId],
        gunSkinId: skinId,
      });
      showToast(`Purchased & equipped ${item.name}!`);
      return;
    }

    if (item.category === 'outfit' && item.refId) {
      const outfitId = item.refId as OutfitId;
      if (profile.unlockedOutfits.includes(outfitId)) {
        onUpdateProfile({ humanGlbEnabled: false, customModelEnabled: false, outfitId });
        showToast(`${item.name} equipped!`);
        return;
      }
      if (profile.coins < item.priceGold) {
        showToast('Not enough Gold coins.');
        return;
      }
      onUpdateProfile({
        coins: profile.coins - item.priceGold,
        unlockedOutfits: [...profile.unlockedOutfits, outfitId],
        humanGlbEnabled: false,
        customModelEnabled: false,
        outfitId,
      });
      showToast(`Purchased & equipped ${item.name}!`);
      return;
    }

    if (item.category === 'crate') {
      if (profile.coins < item.priceGold) {
        showToast('Not enough Gold coins.');
        return;
      }
      const bonusGold = 1200 + Math.floor(Math.random() * 1800);
      const bonusRp = 35;
      onUpdateProfile({
        coins: profile.coins - item.priceGold + bonusGold,
        rpPoints: profile.rpPoints + bonusRp,
      });
      showToast(`Crate opened: +${bonusGold.toLocaleString()} Gold & +${bonusRp} RP!`);
    }
  };

  const getMissionProgress = (metric: 'matches' | 'kills' | 'wins' | 'login') => {
    if (metric === 'login') return 1;
    if (metric === 'matches') return profile.matches;
    if (metric === 'kills') return profile.kills;
    return profile.wins;
  };

  const handleClaimMission = (missionId: string, rewardGold: number, rewardRp: number) => {
    if (profile.claimedMissions.includes(missionId)) return;
    const totalRp = profile.rpPoints + rewardRp;
    const nextRpLvl = 1 + Math.floor(totalRp / 100);
    onUpdateProfile({
      coins: profile.coins + rewardGold,
      rpPoints: totalRp,
      rpLevel: nextRpLvl,
      claimedMissions: [...profile.claimedMissions, missionId],
    });
    showToast(`Mission Claimed: +${rewardGold.toLocaleString()} Gold & +${rewardRp} RP`);
  };

  const unreadMailCount = MAIL_MESSAGES.filter((m) => m.goldBonus > 0 && !claimedMailIds.includes(m.id)).length;
  const myUid = profile.uid || '';
  const mySocialRecord = myUid ? socialUsers[myUid] : undefined;
  const myFriends = (mySocialRecord?.friends || [])
    .map((fUid) => socialUsers[fUid])
    .filter((u): u is SocialUserRecord => Boolean(u));
  const pendingNotifCount = incomingRequests.length + incomingInvites.length;
  const searchResultUser = searchedUid ? socialUsers[searchedUid] || null : null;

  const handleCopyUid = () => {
    if (!myUid) return;
    navigator.clipboard?.writeText(myUid).catch(() => {});
    showToast(`UID copied: ${myUid}`);
  };

  const handleSearchUid = () => {
    const clean = uidSearchInput.trim();
    if (!clean) {
      setSearchedUid(null);
      showToast('Enter a player UID to search.');
      return;
    }
    setSearchedUid(clean);
    if (!socialUsers[clean]) {
      showToast('No player found with that UID.');
    }
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none overflow-hidden">
      {/* Fullscreen 360-degree Drag-to-Orbit Layer behind Lobby UI */}
      <div
        className="pointer-events-auto fixed inset-0 z-0 cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => {
          draggingRef.current = true;
          lastPosRef.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          const dx = isRotated
            ? e.clientY - lastPosRef.current.y
            : e.clientX - lastPosRef.current.x;
          lastPosRef.current = { x: e.clientX, y: e.clientY };
          onOrbitDrag(dx);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
      />

      {/* Feedback Toast */}
      {toastMsg && (
        <div className="fixed top-12 left-1/2 -translate-x-1/2 z-50 px-4 py-1.5 rounded bg-zinc-950/95 border border-amber-400 text-amber-300 text-xs font-bold shadow-lg">
          {toastMsg}
        </div>
      )}

      {/* TOP CENTER: Small PUBG AIM Logo (always visible) */}
      <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 bg-zinc-950/90 border border-amber-400/45 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded">
        <img
          src="/src/assets/images/pubg_aim_logo_1796349778805.jpg"
          alt="PUBG AIM Logo"
          referrerPolicy="no-referrer"
          className="w-4 h-4 sm:w-5 sm:h-5 rounded-sm object-cover border border-amber-400/60"
        />
        <span className="font-display text-[10px] sm:text-xs font-black tracking-[0.22em] text-amber-300 uppercase whitespace-nowrap">
          PUBG AIM
        </span>
      </div>

      {/* TOP LEFT CORNER */}
      <div
        className={`pointer-events-auto absolute z-10 flex flex-col items-start ${
          compactH ? 'top-2 left-2 gap-1' : 'top-3 left-3 sm:top-4 sm:left-4 gap-1.5'
        }`}
      >
        {/* PUBG AIM Logo (Level 3 Helmet + AKM Soldier) + Crown Icon */}
        <div className={`flex items-center gap-1.5 rounded bg-zinc-950/90 border border-amber-400/50 shadow ${compactH ? 'px-2 py-0.5' : 'px-2.5 py-1'}`}>
          <img
            src="/src/assets/images/pubg_aim_logo_1796349778805.jpg"
            alt="PUBG AIM Level 3 Helmet AKM Logo"
            referrerPolicy="no-referrer"
            className={`${compactH ? 'w-5 h-5' : 'w-7 h-7'} rounded-sm object-cover border border-amber-400/70 shrink-0`}
          />
          <Crown className="w-3.5 h-3.5 text-amber-400 fill-amber-400/30 shrink-0" />
          <span className={`font-display font-black tracking-[0.18em] text-white uppercase ${compactH ? 'text-[11px]' : 'text-xs sm:text-sm'}`}>
            PUBG <span className="text-amber-400">AIM</span>
          </span>
        </div>

        {/* Player Profile Box: Avatar Photo, Name "TARIQ", Level, 0/8 Progress Bar */}
        <button
          type="button"
          onClick={() => setModal('profile')}
          className={`flex items-center gap-2 bg-zinc-950/88 hover:bg-zinc-900/95 border border-white/20 hover:border-amber-400/70 rounded text-left transition-colors cursor-pointer ${
            compactH ? 'px-2 py-1' : 'px-2.5 py-1.5'
          }`}
        >
          <div
            className={`relative rounded overflow-hidden shrink-0 flex items-center justify-center bg-zinc-900 ${
              compactH ? 'w-8 h-8' : 'w-10 h-10'
            }`}
            style={{ border: `2px solid ${activeFrame.border}` }}
          >
            {!avatarImgFailed ? (
              <img
                src={avatarPhotoSrc}
                alt={profile.name}
                referrerPolicy="no-referrer"
                onError={() => setAvatarImgFailed(true)}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <span className="text-base">{activeAvatar.icon}</span>
            )}
          </div>

          <div className={compactH ? 'min-w-[96px]' : 'min-w-[112px] sm:min-w-[132px]'}>
            <div className="flex items-center justify-between gap-2">
              <span className={`${compactH ? 'text-[11px]' : 'text-xs sm:text-sm'} font-bold text-white tracking-wide truncate max-w-[85px]`}>
                {profile.name}
              </span>
              <span className="text-[10px] font-bold text-amber-400 font-mono-num">
                LV.{profile.level}
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <div className="flex-1 h-1.5 bg-zinc-800 rounded-sm overflow-hidden">
                <div className="h-full bg-amber-400" style={{ width: `${stepPct}%` }} />
              </div>
              <span className="text-[9px] font-mono-num text-zinc-300 font-semibold">
                {stepProgress}/8
              </span>
            </div>
            {myUid && (
              <div className="text-[9px] font-mono-num text-amber-300/90 mt-0.5 leading-none">
                UID: {myUid}
              </div>
            )}
          </div>
        </button>

        {/* 3 Compact Buttons: Brothers in Arms, Team-up Platform, Cheer Park */}
        <div className="flex flex-wrap items-center gap-1 max-w-[330px]">
          <button
            type="button"
            onClick={() => setModal('social_brothers')}
            className={`flex items-center gap-1 rounded bg-zinc-950/85 hover:bg-zinc-900 border border-white/15 hover:border-amber-400/60 font-semibold text-zinc-200 cursor-pointer whitespace-nowrap ${
              compactH ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-1 text-[10px]'
            }`}
          >
            <Shield className="w-3 h-3 text-amber-400 shrink-0" />
            <span>Brothers in Arms</span>
          </button>
          <button
            type="button"
            onClick={() => setModal('social_teamup')}
            className={`flex items-center gap-1 rounded bg-zinc-950/85 hover:bg-zinc-900 border border-white/15 hover:border-sky-400/60 font-semibold text-zinc-200 cursor-pointer whitespace-nowrap ${
              compactH ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-1 text-[10px]'
            }`}
          >
            <UserPlus className="w-3 h-3 text-sky-400 shrink-0" />
            <span>Team-up Platform</span>
          </button>
          <button
            type="button"
            onClick={() => setModal('social_cheer')}
            className={`flex items-center gap-1 rounded bg-zinc-950/85 hover:bg-zinc-900 border border-white/15 hover:border-emerald-400/60 font-semibold text-zinc-200 cursor-pointer whitespace-nowrap ${
              compactH ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-1 text-[10px]'
            }`}
          >
            <Flag className="w-3 h-3 text-emerald-400 shrink-0" />
            <span>Cheer Park</span>
          </button>
        </div>
      </div>

      {/* TOP RIGHT CORNER */}
      <div
        className={`pointer-events-auto absolute z-10 flex flex-col items-end ${
          compactH ? 'top-2 right-2 gap-1' : 'top-3 right-3 sm:top-4 sm:right-4 gap-1.5'
        }`}
      >
        {/* Currency Row: UC 0 | Gold 126,200 | + */}
        <div className={`flex items-center gap-1.5 bg-zinc-950/88 border border-white/20 rounded ${compactH ? 'px-2 py-0.5' : 'px-2.5 py-1'}`}>
          <div className="flex items-center gap-1 pr-1.5 border-r border-white/15">
            <span className="px-1 py-0.5 rounded-sm bg-sky-500 text-black font-black text-[9px] leading-none">
              UC
            </span>
            <span className="font-mono-num text-xs font-bold text-white">{profile.uc}</span>
          </div>
          <div className="flex items-center gap-1">
            <Coins className="w-3.5 h-3.5 text-amber-400" />
            <span className="font-mono-num text-xs font-bold text-amber-300">
              {profile.coins.toLocaleString()}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setModal('events')}
            className="ml-0.5 w-5 h-5 rounded-sm bg-amber-400 hover:bg-amber-300 text-black flex items-center justify-center cursor-pointer"
            title="Claim Free Gold & Supplies"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.6]" />
          </button>
        </div>

        {/* 3 Buttons: RP | Mail Icon | SHOP */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setModal('rp')}
            className={`flex items-center gap-1 rounded bg-gradient-to-b from-amber-400 to-amber-600 hover:from-amber-300 hover:to-amber-500 text-black font-display font-black text-xs tracking-wider cursor-pointer shadow ${
              compactH ? 'px-2.5 py-1' : 'px-3 py-1.5'
            }`}
          >
            <Crown className="w-3.5 h-3.5" />
            <span>RP</span>
          </button>

          <button
            type="button"
            onClick={() => setModal('mail')}
            className={`relative rounded bg-zinc-950/88 hover:bg-zinc-900 border border-white/20 hover:border-amber-400 text-zinc-200 cursor-pointer ${
              compactH ? 'p-1' : 'p-1.5'
            }`}
            title="System Mail"
          >
            <Mail className="w-4 h-4" />
            {unreadMailCount > 0 && (
              <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-red-500 text-[9px] font-bold text-white flex items-center justify-center">
                {unreadMailCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setModal('friends')}
            className={`flex items-center gap-1 rounded bg-zinc-950/90 hover:bg-zinc-900 border border-sky-400/60 hover:border-sky-300 text-sky-300 font-display font-bold text-xs tracking-wider uppercase cursor-pointer ${
              compactH ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1.5'
            }`}
            title="Add Friend by UID"
          >
            <UserPlus className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="hidden sm:inline">Add Friend</span>
          </button>

          <button
            type="button"
            onClick={() => setModal('notifications')}
            className={`relative flex flex-col items-center justify-center rounded bg-zinc-950/90 hover:bg-zinc-900 border border-yellow-400/60 hover:border-yellow-300 cursor-pointer ${
              compactH ? 'p-1' : 'px-2 py-1.5'
            }`}
            title="Friend Notifications"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4 text-yellow-400 fill-yellow-400/20" />
            {pendingNotifCount > 0 && (
              <span
                className="w-2 h-2 rounded-full bg-red-500 mt-0.5 shadow-[0_0_6px_rgba(239,68,68,0.95)] animate-pulse"
                aria-label="New friend request"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => setModal('shop')}
            className={`flex items-center gap-1.5 rounded bg-zinc-950/90 hover:bg-zinc-900 border border-amber-400/60 hover:border-amber-300 text-amber-300 font-display font-bold text-xs tracking-wider uppercase cursor-pointer ${
              compactH ? 'px-2.5 py-1' : 'px-3 py-1.5'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5 text-amber-400" />
            <span>SHOP</span>
          </button>
        </div>
      </div>

      {/* RIGHT SIDE MIDDLE: EVENTS Box pinned safely between Top-Right and Bottom-Right */}
      <button
        type="button"
        onClick={() => setModal('events')}
        className={`pointer-events-auto absolute z-10 right-2 sm:right-4 top-[48%] -translate-y-1/2 group flex flex-col rounded overflow-hidden bg-zinc-950/90 border border-amber-400/50 hover:border-amber-300 shadow-lg text-left cursor-pointer ${
          compactH ? 'w-24' : 'w-28 sm:w-32'
        }`}
      >
        <div className={`relative w-full bg-zinc-900 overflow-hidden ${compactH ? 'h-14' : 'h-20 sm:h-24'}`}>
          {!eventImgFailed ? (
            <img
              src="/src/assets/images/ue5_male_soldier_hero_1796185751153.jpg"
              alt="Season Events"
              referrerPolicy="no-referrer"
              onError={() => setEventImgFailed(true)}
              className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-amber-700 to-zinc-900 flex items-center justify-center text-amber-300">
              <Gift className="w-6 h-6" />
            </div>
          )}
          <div className="absolute top-1 right-1 flex items-center gap-1">
            <span className="w-4 h-4 rounded-sm bg-blue-600 text-white flex items-center justify-center">
              <Facebook className="w-2.5 h-2.5" />
            </span>
            <span className="w-4 h-4 rounded-sm bg-sky-500 text-white flex items-center justify-center">
              <Twitter className="w-2.5 h-2.5" />
            </span>
          </div>
        </div>
        <div className="flex items-center justify-between px-2 py-1 bg-zinc-950 border-t border-amber-400/30">
          <span className="font-display text-[10px] sm:text-[11px] font-bold tracking-wider text-amber-300 uppercase">
            EVENTS
          </span>
          {canClaimDaily && <span className="w-2 h-2 rounded-full bg-red-500" />}
        </div>
      </button>

      {/* BOTTOM LEFT CORNER */}
      <div
        className={`pointer-events-auto absolute z-10 flex flex-col items-start ${
          compactH ? 'bottom-2 left-2 gap-1' : 'bottom-3 left-3 sm:bottom-4 sm:left-4 gap-1.5'
        }`}
      >
        {/* Select Mode button with arrow */}
        <button
          type="button"
          onClick={() => setModal('mode')}
          className={`flex items-center justify-between gap-2 rounded bg-zinc-950/90 hover:bg-zinc-900 border border-white/20 hover:border-amber-400/60 font-semibold text-zinc-200 cursor-pointer ${
            compactH || narrowW ? 'w-36 px-2 py-0.5 text-[11px]' : 'w-44 sm:w-48 px-2.5 py-1 text-xs'
          }`}
        >
          <span>Select Mode</span>
          <ChevronRight className="w-3.5 h-3.5 text-amber-400" />
        </button>

        {/* Classic Box: "Classic" / "Battle Royale" / TPP icon */}
        <button
          type="button"
          onClick={() => setModal('mode')}
          className={`flex items-center justify-between rounded bg-zinc-950/90 hover:bg-zinc-900 border border-white/20 hover:border-amber-400/60 text-left cursor-pointer ${
            compactH || narrowW ? 'w-36 px-2 py-1' : 'w-44 sm:w-48 px-2.5 py-1.5'
          }`}
        >
          <div className="min-w-0">
            <div className={`${compactH ? 'text-[11px]' : 'text-xs'} font-bold text-white leading-tight truncate`}>
              {activeModeSpec.name} · {activeMapSpec.name.split(' ')[0]}
            </div>
            <div className="text-[9px] sm:text-[10px] text-amber-300 font-semibold leading-tight mt-0.5 truncate">
              {profile.gameMode === 'classic' ? 'Battle Royale' : activeModeSpec.subtitle.split('·')[0].trim()}
            </div>
          </div>
          <div className="flex flex-col items-center px-1.5 py-0.5 rounded bg-zinc-800 border border-white/15 shrink-0">
            <Users className="w-3 h-3 text-amber-400" />
            <span className="text-[8px] sm:text-[9px] font-bold text-zinc-200 leading-none mt-0.5">
              {profile.perspective}
            </span>
          </div>
        </button>

        {/* Big YELLOW START Button */}
        <button
          type="button"
          onClick={onStartMatch}
          className={`bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-500 hover:from-yellow-200 hover:to-amber-400 text-black font-display font-black tracking-[0.22em] uppercase rounded shadow-[0_4px_20px_rgba(245,158,11,0.55)] border border-yellow-200 active:scale-95 transition-transform flex items-center justify-center gap-2 cursor-pointer ${
            compactH || narrowW ? 'w-36 py-1.5 text-sm' : 'w-44 sm:w-48 py-2.5 text-base sm:text-lg'
          }`}
        >
          <Play className="w-4 h-4 fill-black" />
          <span>START</span>
        </button>

        {/* Asia Server Label */}
        <button
          type="button"
          onClick={() => setModal('mode')}
          className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-zinc-950/80 border border-white/10 text-[10px] sm:text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          <span>{profile.server}</span>
        </button>
      </div>

      {/* BOTTOM RIGHT CORNER: 4 Buttons in One Line (WORKSHOP, MISSIONS, INVENTORY, Arrow Up) */}
      <div
        className={`pointer-events-auto absolute z-10 flex flex-col items-end ${
          compactH ? 'bottom-2 right-2' : 'bottom-3 right-3 sm:bottom-4 sm:right-4'
        }`}
      >
        {/* Quick Tray toggled by Arrow Up */}
        {showMoreTray && (
          <div className="mb-1.5 w-52 sm:w-56 bg-zinc-950/95 border border-white/20 rounded-md p-2 shadow-2xl grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setShowMoreTray(false);
                setInvTab('characters');
                setModal('inventory');
              }}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded bg-zinc-900 hover:bg-zinc-800 text-[11px] font-semibold text-zinc-200 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-sky-400" />
              <span>Characters</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowMoreTray(false);
                onOpenCustomize();
              }}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded bg-zinc-900 hover:bg-zinc-800 text-[11px] font-semibold text-zinc-200 cursor-pointer"
            >
              <Scissors className="w-3.5 h-3.5 text-amber-400" />
              <span>Appearance</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowMoreTray(false);
                setModal('controls');
              }}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded bg-zinc-900 hover:bg-zinc-800 text-[11px] font-semibold text-zinc-200 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5 text-emerald-400" />
              <span>Controls</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowMoreTray(false);
                setModal('settings');
              }}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded bg-zinc-900 hover:bg-zinc-800 text-[11px] font-semibold text-zinc-200 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-zinc-300" />
              <span>Settings</span>
            </button>
          </div>
        )}

        <div className={`flex items-center bg-zinc-950/90 border border-white/20 rounded ${compactH || narrowW ? 'gap-1 p-1' : 'gap-1.5 p-1.5'}`}>
          <button
            type="button"
            onClick={() => setModal('workshop')}
            className={`flex items-center gap-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-white/10 hover:border-amber-400/60 font-display font-bold tracking-wider text-white uppercase cursor-pointer ${
              compactH || narrowW ? 'px-2 py-1.5 text-[10px]' : 'px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-xs'
            }`}
          >
            <Wrench className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>WORKSHOP</span>
          </button>

          <button
            type="button"
            onClick={() => setModal('missions')}
            className={`flex items-center gap-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-white/10 hover:border-amber-400/60 font-display font-bold tracking-wider text-white uppercase cursor-pointer ${
              compactH || narrowW ? 'px-2 py-1.5 text-[10px]' : 'px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-xs'
            }`}
          >
            <Target className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>MISSIONS</span>
          </button>

          <button
            type="button"
            onClick={() => setModal('inventory')}
            className={`flex items-center gap-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-white/10 hover:border-amber-400/60 font-display font-bold tracking-wider text-white uppercase cursor-pointer ${
              compactH || narrowW ? 'px-2 py-1.5 text-[10px]' : 'px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-xs'
            }`}
          >
            <Backpack className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>INVENTORY</span>
          </button>

          <button
            type="button"
            onClick={() => setShowMoreTray((v) => !v)}
            aria-label="More Options"
            className={`rounded border transition-colors cursor-pointer ${
              compactH || narrowW ? 'p-1.5' : 'p-2'
            } ${
              showMoreTray
                ? 'bg-amber-400 text-black border-amber-300'
                : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border-white/10'
            }`}
          >
            <ChevronUp className={`w-4 h-4 transition-transform ${showMoreTray ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {/* SELECT MODE & SERVER MODAL */}
      {modal === 'mode' && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-amber-400/40 rounded-lg max-w-xl w-full max-h-[90%] overflow-y-auto p-4 sm:p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-amber-400 uppercase tracking-wider">
                Select Mode & Match Settings
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1.5 rounded bg-zinc-900 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <div className="text-[11px] font-bold uppercase text-zinc-400 mb-1.5">Game Mode</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {LOBBY_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onUpdateProfile({ gameMode: m.id as LobbyGameMode })}
                    className={`p-3 rounded border text-left cursor-pointer ${
                      profile.gameMode === m.id
                        ? 'bg-amber-500/20 border-amber-400 text-white'
                        : 'bg-zinc-900 border-white/10 text-zinc-300 hover:border-white/30'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm">{m.name}</span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-400 text-black font-bold">
                        {m.badge}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-1">{m.subtitle}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-bold uppercase text-zinc-400 mb-1.5">Battleground Map</div>
              <div className="grid grid-cols-2 gap-2">
                {MAPS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onUpdateProfile({ selectedMap: m.id as MapId })}
                    className={`flex items-center gap-2.5 p-3 rounded border text-left cursor-pointer ${
                      profile.selectedMap === m.id
                        ? 'bg-amber-500/20 border-amber-400 text-white'
                        : 'bg-zinc-900 border-white/10 text-zinc-300 hover:border-white/30'
                    }`}
                  >
                    <MapPin className={`w-4 h-4 ${m.id === 'snow' ? 'text-sky-300' : 'text-emerald-400'}`} />
                    <div>
                      <div className="text-sm font-bold">{m.name}</div>
                      <div className="text-[11px] text-zinc-400">{m.subtitle}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase text-zinc-400 mb-1.5">Team</div>
                <div className="flex gap-1">
                  {(['Squad', 'Duo', 'Solo'] as PartySize[]).map((ps) => (
                    <button
                      key={ps}
                      type="button"
                      onClick={() => onUpdateProfile({ partySize: ps })}
                      className={`flex-1 py-1.5 rounded text-xs font-bold border cursor-pointer ${
                        profile.partySize === ps
                          ? 'bg-amber-400 text-black border-amber-300'
                          : 'bg-zinc-900 text-zinc-300 border-white/10'
                      }`}
                    >
                      {ps}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-bold uppercase text-zinc-400 mb-1.5">Camera</div>
                <div className="flex gap-1">
                  {(['TPP', 'FPP'] as PerspectiveMode[]).map((pv) => (
                    <button
                      key={pv}
                      type="button"
                      onClick={() => onUpdateProfile({ perspective: pv })}
                      className={`flex-1 py-1.5 rounded text-xs font-bold border cursor-pointer ${
                        profile.perspective === pv
                          ? 'bg-amber-400 text-black border-amber-300'
                          : 'bg-zinc-900 text-zinc-300 border-white/10'
                      }`}
                    >
                      {pv}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-bold uppercase text-zinc-400 mb-1.5">Server</div>
                <div className="flex gap-1">
                  {SERVERS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onUpdateProfile({ server: s.id as ServerRegion })}
                      className={`flex-1 py-1.5 px-1 rounded text-[11px] font-bold border truncate cursor-pointer ${
                        profile.server === s.id
                          ? 'bg-emerald-500 text-black border-emerald-400'
                          : 'bg-zinc-900 text-zinc-300 border-white/10'
                      }`}
                    >
                      {s.id === 'North America' ? 'NA' : s.id}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="px-4 py-2 rounded bg-zinc-900 border border-white/15 text-xs font-semibold text-zinc-300 cursor-pointer"
              >
                OK
              </button>
              <button
                type="button"
                onClick={() => {
                  setModal(null);
                  onStartMatch();
                }}
                className="px-6 py-2 rounded bg-amber-400 hover:bg-amber-300 text-black text-xs font-black uppercase tracking-wider cursor-pointer"
              >
                Start Match
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SHOP MODAL */}
      {modal === 'shop' && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-amber-400/40 rounded-lg max-w-2xl w-full max-h-[90%] overflow-y-auto p-4 sm:p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-3">
                <h2 className="font-display text-lg font-bold text-amber-400 uppercase tracking-wider">
                  PUBG AIM Shop
                </h2>
                <span className="flex items-center gap-1 px-2.5 py-0.5 rounded bg-zinc-900 border border-amber-400/30 text-xs font-mono-num font-bold text-amber-300">
                  <Coins className="w-3.5 h-3.5 text-amber-400" />
                  {profile.coins.toLocaleString()}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1.5 rounded bg-zinc-900 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-2 mb-4">
              {(['all', 'gun', 'outfit', 'crate'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setShopTab(t)}
                  className={`px-3 py-1.5 rounded text-xs font-bold uppercase cursor-pointer ${
                    shopTab === t ? 'bg-amber-400 text-black' : 'bg-zinc-900 text-zinc-300'
                  }`}
                >
                  {t === 'all' ? 'Featured' : t === 'gun' ? 'Gun Skins' : t === 'outfit' ? 'Outfits' : 'Crates'}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto pr-1">
              {SHOP_ITEMS.filter((i) => shopTab === 'all' || i.category === shopTab).map((item) => {
                const owned =
                  (item.category === 'gun' && item.refId && profile.unlockedGunSkins.includes(item.refId as GunSkinId)) ||
                  (item.category === 'outfit' && item.refId && profile.unlockedOutfits.includes(item.refId as OutfitId));
                const equipped =
                  (item.category === 'gun' && item.refId === profile.gunSkinId) ||
                  (item.category === 'outfit' && item.refId === profile.outfitId);

                return (
                  <div
                    key={item.id}
                    className={`p-3 rounded border flex items-center justify-between gap-2 ${
                      equipped ? 'bg-amber-500/15 border-amber-400' : 'bg-zinc-900 border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-9 h-9 rounded border border-white/25 shrink-0"
                        style={{ backgroundColor: item.swatch }}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">{item.name}</div>
                        <div className="text-[11px] text-zinc-400 truncate">{item.desc}</div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleBuyShopItem(item)}
                      className={`px-3 py-1.5 rounded text-xs font-bold uppercase shrink-0 cursor-pointer ${
                        equipped
                          ? 'bg-emerald-500 text-black'
                          : owned
                            ? 'bg-zinc-800 hover:bg-zinc-700 text-white'
                            : 'bg-amber-400 hover:bg-amber-300 text-black'
                      }`}
                    >
                      {equipped ? 'Equipped' : owned ? 'Equip' : `${item.priceGold.toLocaleString()} G`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* INVENTORY MODAL: Clothes + Gun Skins + Characters */}
      {modal === 'inventory' && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-amber-500/35 rounded-lg max-w-2xl w-full max-h-[90%] overflow-y-auto p-4 sm:p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-amber-400 uppercase tracking-wider">
                Inventory & Wardrobe
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1.5 rounded bg-zinc-900 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-2 mb-4">
              <button
                type="button"
                onClick={() => setInvTab('clothes')}
                className={`flex-1 py-2 rounded text-xs font-bold uppercase flex items-center justify-center gap-1.5 cursor-pointer ${
                  invTab === 'clothes' ? 'bg-amber-400 text-black' : 'bg-zinc-900 text-zinc-300'
                }`}
              >
                <Shirt className="w-4 h-4" />
                <span>Outfits</span>
              </button>
              <button
                type="button"
                onClick={() => setInvTab('guns')}
                className={`flex-1 py-2 rounded text-xs font-bold uppercase flex items-center justify-center gap-1.5 cursor-pointer ${
                  invTab === 'guns' ? 'bg-amber-400 text-black' : 'bg-zinc-900 text-zinc-300'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                <span>Weapons</span>
              </button>
              <button
                type="button"
                onClick={() => setInvTab('characters')}
                className={`flex-1 py-2 rounded text-xs font-bold uppercase flex items-center justify-center gap-1.5 cursor-pointer ${
                  invTab === 'characters' ? 'bg-amber-400 text-black' : 'bg-zinc-900 text-zinc-300'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Characters</span>
              </button>
            </div>

            {invTab === 'clothes' && (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {OUTFITS.map((o) => {
                  const active =
                    !profile.humanGlbEnabled &&
                    !profile.customModelEnabled &&
                    profile.outfitId === o.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() =>
                        onUpdateProfile({
                          humanGlbEnabled: false,
                          customModelEnabled: false,
                          outfitId: o.id as OutfitId,
                        })
                      }
                      className={`w-full flex items-center justify-between p-3 rounded border text-left cursor-pointer ${
                        active
                          ? 'bg-amber-500/20 border-amber-400 text-white'
                          : 'bg-zinc-900 border-white/10 text-zinc-300 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="w-7 h-7 rounded border border-white/20"
                          style={{ backgroundColor: `#${o.shirtColor.toString(16).padStart(6, '0')}` }}
                        />
                        <div>
                          <div className="text-sm font-bold">{o.name}</div>
                          <div className="text-[11px] text-zinc-400">{o.desc}</div>
                        </div>
                      </div>
                      {active && <Check className="w-4 h-4 text-amber-400" />}
                    </button>
                  );
                })}
              </div>
            )}

            {invTab === 'guns' && (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {GUN_SKINS.map((skin) => {
                  const unlocked = profile.unlockedGunSkins.includes(skin.id);
                  const equipped = profile.gunSkinId === skin.id;
                  return (
                    <div
                      key={skin.id}
                      className={`flex items-center justify-between p-3 rounded border ${
                        equipped ? 'bg-amber-500/20 border-amber-400' : 'bg-zinc-900 border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="w-7 h-7 rounded border border-white/25"
                          style={{ backgroundColor: skin.swatch }}
                        />
                        <div>
                          <div className="text-sm font-bold text-white">{skin.name}</div>
                          <div className="text-[11px] text-zinc-400">
                            {unlocked ? 'Owned in Armory' : 'Free Gift Available'}
                          </div>
                        </div>
                      </div>

                      {!unlocked && skin.freeClaim ? (
                        <button
                          type="button"
                          onClick={() => onClaimGunSkin(skin.id)}
                          className="px-3 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold uppercase cursor-pointer"
                        >
                          Claim Free
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onUpdateProfile({ gunSkinId: skin.id })}
                          className={`px-3 py-1.5 rounded text-xs font-bold uppercase cursor-pointer ${
                            equipped ? 'bg-amber-400 text-black' : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                          }`}
                        >
                          {equipped ? 'Equipped' : 'Equip'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {invTab === 'characters' && (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                <div
                  className={`flex items-center justify-between gap-2 p-2.5 rounded border ${
                    profile.humanGlbEnabled && !profile.customModelEnabled
                      ? 'bg-emerald-500/15 border-emerald-400'
                      : 'border-white/15 bg-zinc-900/90'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                      <Box className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Real 3D Human Soldier (.GLB)</span>
                    </div>
                    <div className="text-[10px] text-zinc-400">
                      Full rigged 3D tactical human body with realistic walk &amp; run animations
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateProfile({
                        humanGlbEnabled: true,
                        customModelEnabled: false,
                      })
                    }
                    className={`px-2.5 py-1.5 rounded text-[11px] font-bold uppercase shrink-0 cursor-pointer ${
                      profile.humanGlbEnabled && !profile.customModelEnabled
                        ? 'bg-emerald-400 text-black'
                        : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                    }`}
                  >
                    {profile.humanGlbEnabled && !profile.customModelEnabled ? 'Active' : 'Use Human'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 p-2.5 rounded border border-amber-400/35 bg-zinc-900/90">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                      <Box className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {profile.customModelName
                          ? `Custom 3D: ${profile.customModelName}`
                          : 'Import Your Own 3D Model (.GLB / .GLTF / .FBX)'}
                      </span>
                    </div>
                    <div className="text-[10px] text-zinc-400">
                      {profile.customModelEnabled
                        ? 'Currently active in Lobby & Match'
                        : 'Select any downloaded 3D character from device'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setModal('workshop')}
                      className="px-2.5 py-1.5 rounded bg-amber-400 hover:bg-amber-300 text-black text-[11px] font-bold uppercase cursor-pointer"
                    >
                      {profile.customModelName ? 'Manage' : 'Upload 3D'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {CHARACTERS.map((char) => {
                    const selected =
                      !profile.customModelEnabled &&
                      !profile.humanGlbEnabled &&
                      profile.characterId === char.id;
                    return (
                      <button
                        key={char.id}
                        type="button"
                        onClick={() => {
                          if (char.id === 'tariq_legend') {
                            onUpdateProfile({
                              humanGlbEnabled: false,
                              customModelEnabled: false,
                              characterId: 'tariq_legend',
                              outfitId: 'legendary',
                              gunSkinId: 'glacier',
                            });
                          } else if (char.id === 'tariq') {
                            onUpdateProfile({
                              humanGlbEnabled: false,
                              customModelEnabled: false,
                              characterId: 'tariq',
                              outfitId: 'commander',
                              gunSkinId: 'silver_blue',
                            });
                          } else {
                            onUpdateProfile({
                              humanGlbEnabled: false,
                              customModelEnabled: false,
                              characterId: char.id as CharacterId,
                            });
                          }
                        }}
                        className={`p-2.5 rounded border text-left cursor-pointer ${
                          selected
                            ? 'bg-amber-500/20 border-amber-400 text-white'
                            : 'bg-zinc-900 border-white/10 text-zinc-300 hover:border-white/30'
                        }`}
                      >
                        <div className="text-sm font-bold">{char.name}</div>
                        <div className="text-[10px] text-amber-300">{char.skinLabel}</div>
                        <div className="text-[10px] text-zinc-400 mt-0.5">{char.role}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* WORKSHOP MODAL */}
      {modal === 'workshop' && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-amber-400/40 rounded-lg max-w-lg w-full max-h-[90%] overflow-y-auto p-4 sm:p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-amber-400 uppercase tracking-wider">
                PUBG AIM Workshop
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1.5 rounded bg-zinc-900 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setModal(null);
                  onOpenCustomize();
                }}
                className="p-4 rounded bg-zinc-900 hover:bg-zinc-800 border border-amber-400/50 text-left cursor-pointer"
              >
                <Scissors className="w-6 h-6 text-amber-400 mb-2" />
                <div className="text-sm font-bold text-white">Character Customize</div>
                <div className="text-xs text-zinc-400 mt-1">
                  3D Face, Hairstyles, Gender & Appearance Studio
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setInvTab('guns');
                  setModal('inventory');
                }}
                className="p-4 rounded bg-zinc-900 hover:bg-zinc-800 border border-sky-400/50 text-left cursor-pointer"
              >
                <Wrench className="w-6 h-6 text-sky-400 mb-2" />
                <div className="text-sm font-bold text-white">GunCraft Lab</div>
                <div className="text-xs text-zinc-400 mt-1">
                  Equip Blue-Silver M416, Glacier Frost & Finish Skins
                </div>
              </button>
            </div>

            {/* BUILT-IN REAL 3D HUMAN SOLDIER */}
            <div className="p-3.5 rounded bg-zinc-900/95 border border-sky-400/45 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-white flex items-center gap-2">
                  <Box className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>Real 3D Human Soldier (.GLB)</span>
                </div>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Full-body rigged human soldier with skeletal Idle, Walk &amp; Run animations.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateProfile({
                    humanGlbEnabled: true,
                    customModelEnabled: false,
                  })
                }
                className={`px-3 py-1.5 rounded text-xs font-black uppercase shrink-0 cursor-pointer ${
                  profile.humanGlbEnabled && !profile.customModelEnabled
                    ? 'bg-sky-400 text-black'
                    : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                }`}
              >
                {profile.humanGlbEnabled && !profile.customModelEnabled ? 'Active' : 'Use Human'}
              </button>
            </div>

            {/* CUSTOM 3D CHARACTER MODEL UPLOADER */}
            <div className="p-4 rounded bg-zinc-900/95 border border-emerald-400/45 space-y-3">
              <input
                ref={modelInputRef}
                type="file"
                accept=".glb,.gltf,.fbx"
                onChange={handleUploadCustomModel}
                className="hidden"
              />
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Box className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Custom 3D Character (.GLB / .GLTF / .FBX)</span>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Select any downloaded 3D character from your phone or PC to play with it in Lobby &amp; Match.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={uploadingModel}
                  onClick={() => modelInputRef.current?.click()}
                  className="px-3 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-black uppercase flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingModel ? 'Loading...' : profile.customModelName ? 'Replace' : 'Upload File'}</span>
                </button>
              </div>

              {profile.customModelName && (
                <div className="pt-2.5 border-t border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-emerald-300 font-semibold truncate">
                      {profile.customModelName}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateProfile({
                            humanGlbEnabled: false,
                            customModelEnabled: !profile.customModelEnabled,
                          })
                        }
                        className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase cursor-pointer ${
                          profile.customModelEnabled
                            ? 'bg-amber-400 text-black'
                            : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                        }`}
                      >
                        {profile.customModelEnabled ? 'Active' : 'Use Model'}
                      </button>
                      <button
                        type="button"
                        onClick={handleRemoveCustomModel}
                        title="Remove Custom 3D Model"
                        className="p-1.5 rounded bg-red-950/80 hover:bg-red-900 border border-red-500/40 text-red-200 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <label className="flex-1 flex items-center gap-2 text-[11px] text-zinc-300">
                      <span className="shrink-0 font-semibold">Size</span>
                      <input
                        type="range"
                        min={0.7}
                        max={1.4}
                        step={0.05}
                        value={profile.customModelScale ?? 1.0}
                        onChange={(e) =>
                          onUpdateProfile({
                            humanGlbEnabled: false,
                            customModelEnabled: true,
                            customModelScale: Number(e.target.value),
                          })
                        }
                        className="w-full accent-emerald-400 cursor-pointer"
                      />
                      <span className="font-mono-num text-emerald-300 w-9 text-right">
                        {(profile.customModelScale ?? 1.0).toFixed(2)}x
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateProfile({
                          humanGlbEnabled: false,
                          customModelEnabled: true,
                          customModelFlip180: !profile.customModelFlip180,
                        })
                      }
                      className={`px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1 border cursor-pointer shrink-0 ${
                        profile.customModelFlip180
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                          : 'bg-zinc-800 border-white/10 text-zinc-300'
                      }`}
                    >
                      <RotateCw className="w-3 h-3" />
                      <span>180°</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MISSIONS MODAL */}
      {modal === 'missions' && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-emerald-400/40 rounded-lg max-w-lg w-full max-h-[90%] overflow-y-auto p-4 sm:p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-emerald-400 uppercase tracking-wider">
                Daily & Progress Missions
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1.5 rounded bg-zinc-900 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              {MISSIONS_LIST.map((m) => {
                const val = getMissionProgress(m.metric);
                const complete = val >= m.target;
                const claimed = profile.claimedMissions.includes(m.id);
                return (
                  <div
                    key={m.id}
                    className="p-3 rounded bg-zinc-900 border border-white/10 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-white">{m.title}</div>
                      <div className="text-xs text-zinc-400">{m.desc}</div>
                      <div className="text-[11px] text-amber-300 mt-1 font-mono-num">
                        Progress: {Math.min(val, m.target)}/{m.target} · Reward: {m.rewardGold.toLocaleString()} G + {m.rewardRp} RP
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!complete || claimed}
                      onClick={() => handleClaimMission(m.id, m.rewardGold, m.rewardRp)}
                      className={`px-3 py-1.5 rounded text-xs font-bold uppercase shrink-0 ${
                        claimed
                          ? 'bg-zinc-800 text-zinc-500 cursor-default'
                          : complete
                            ? 'bg-amber-400 hover:bg-amber-300 text-black cursor-pointer'
                            : 'bg-zinc-800 text-zinc-400 cursor-not-allowed'
                      }`}
                    >
                      {claimed ? 'Claimed' : complete ? 'Collect' : 'Active'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ROYALE PASS (RP) MODAL */}
      {modal === 'rp' && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-amber-400/50 rounded-lg max-w-md w-full max-h-[90%] overflow-y-auto p-4 sm:p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-400" />
                <h2 className="font-display text-lg font-bold text-amber-400 uppercase">
                  Royale Pass · Rank {profile.rpLevel}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1.5 rounded bg-zinc-900 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded bg-zinc-900 border border-white/10">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-zinc-300 font-semibold">RP Points</span>
                <span className="font-mono-num text-amber-300 font-bold">{profile.rpPoints % 100} / 100</span>
              </div>
              <div className="w-full h-2 bg-zinc-800 rounded overflow-hidden">
                <div className="h-full bg-amber-400" style={{ width: `${profile.rpPoints % 100}%` }} />
              </div>
            </div>

            <div className="text-xs text-zinc-300 space-y-1.5">
              <div className="p-2.5 rounded bg-zinc-900/80 border border-amber-400/25 flex justify-between">
                <span>RP Rank 1 · Commander Cape Set</span>
                <span className="text-emerald-400 font-bold">Unlocked</span>
              </div>
              <div className="p-2.5 rounded bg-zinc-900/80 border border-white/10 flex justify-between">
                <span>RP Rank 5 · 2,500 Gold Supply</span>
                <span className="text-amber-300 font-bold">Complete Missions</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setModal('missions')}
              className="w-full py-2 rounded bg-amber-400 hover:bg-amber-300 text-black text-xs font-bold uppercase cursor-pointer"
            >
              Open RP Missions
            </button>
          </div>
        </div>
      )}

      {/* MAIL MODAL */}
      {modal === 'mail' && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-white/20 rounded-lg max-w-md w-full max-h-[90%] overflow-y-auto p-4 sm:p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white uppercase">System Mail</h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1.5 rounded bg-zinc-900 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {MAIL_MESSAGES.map((mail) => {
              const collected = claimedMailIds.includes(mail.id);
              return (
                <div key={mail.id} className="p-3 rounded bg-zinc-900 border border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-white">{mail.title}</span>
                    <span className="text-[10px] text-zinc-400">{mail.sender}</span>
                  </div>
                  <p className="text-xs text-zinc-300">{mail.body}</p>
                  {mail.goldBonus > 0 && (
                    <button
                      type="button"
                      disabled={collected}
                      onClick={() => {
                        setClaimedMailIds((prev) => [...prev, mail.id]);
                        onUpdateProfile({ coins: profile.coins + mail.goldBonus });
                        showToast(`Collected +${mail.goldBonus} Gold from Mail!`);
                      }}
                      className={`px-3 py-1 rounded text-xs font-bold ${
                        collected
                          ? 'bg-zinc-800 text-zinc-500 cursor-default'
                          : 'bg-amber-400 text-black hover:bg-amber-300 cursor-pointer'
                      }`}
                    >
                      {collected ? 'Claimed' : `Collect +${mail.goldBonus} Gold`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* EVENTS & DAILY SUPPLY MODAL */}
      {modal === 'events' && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-amber-500/35 rounded-lg max-w-lg w-full max-h-[90%] overflow-y-auto p-4 sm:p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-xl font-bold text-amber-400 tracking-wide uppercase">
                  Events & Daily Supply Drop
                </h2>
                <p className="text-xs text-zinc-400">
                  Streak: {profile.dailyStreak} Day(s) · Follow PUBG AIM on Social
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1.5 rounded bg-zinc-900 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 mb-4">
              {DAILY_REWARDS.map((r, idx) => {
                const currentDay = (profile.dailyStreak % 7) + (canClaimDaily ? 1 : 0);
                const claimed = idx + 1 < currentDay || (!canClaimDaily && idx + 1 === (profile.dailyStreak % 7 || 7));
                const isToday = canClaimDaily && idx + 1 === ((profile.dailyStreak % 7) + 1);
                return (
                  <div
                    key={r.day}
                    className={`flex flex-col items-center justify-center p-2 rounded border text-center ${
                      isToday
                        ? 'bg-amber-500/20 border-amber-400 text-white'
                        : claimed
                          ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                          : 'bg-zinc-900 border-white/10 text-zinc-400'
                    }`}
                  >
                    <span className="text-[10px] uppercase">Day {r.day}</span>
                    <Coins className="w-4 h-4 my-1 text-amber-400" />
                    <span className="font-mono-num text-xs font-bold">{r.coins}</span>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => showToast('Shared PUBG AIM Event to Facebook!')}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <Facebook className="w-3.5 h-3.5" />
                  <span>Facebook</span>
                </button>
                <button
                  type="button"
                  onClick={() => showToast('Shared PUBG AIM Event to Twitter!')}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-sky-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <Twitter className="w-3.5 h-3.5" />
                  <span>Twitter</span>
                </button>
              </div>
              {canClaimDaily && (
                <button
                  type="button"
                  onClick={handleClaimDailyClick}
                  className="px-4 py-2 rounded bg-amber-400 hover:bg-amber-300 text-black text-xs font-bold uppercase cursor-pointer"
                >
                  Claim Daily Gold
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ADD FRIEND & MUTUAL FRIEND LIST / MULTIPLAYER SQUAD MODAL */}
      {modal === 'friends' && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-sky-400/45 rounded-lg max-w-lg w-full max-h-[90%] overflow-y-auto p-4 sm:p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-sky-400" />
                <h2 className="font-display text-lg font-bold text-sky-300 uppercase tracking-wider">
                  Add Friend & Squad
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1.5 rounded bg-zinc-900 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Your UID */}
            <div className="flex items-center justify-between gap-2 p-2.5 rounded bg-zinc-900 border border-amber-400/30">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-zinc-400">Your Player UID</div>
                <div className="font-mono-num text-sm font-bold text-amber-300">{myUid || 'Login required'}</div>
              </div>
              <button
                type="button"
                onClick={handleCopyUid}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-amber-400 hover:bg-amber-300 text-black text-xs font-bold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy UID</span>
              </button>
            </div>

            {/* Active Multiplayer Room Banner */}
            {activeRoom && (
              <div className="p-3 rounded bg-emerald-950/50 border border-emerald-400/45 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-emerald-300 uppercase">
                    Multiplayer Room: {activeRoom.id}
                  </div>
                  <button
                    type="button"
                    onClick={onLeaveRoom}
                    className="text-[10px] px-2 py-0.5 rounded bg-zinc-900 text-red-300 hover:bg-red-950 cursor-pointer"
                  >
                    Leave
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeRoom.memberUids.map((mUid) => {
                    const u = socialUsers[mUid];
                    return (
                      <span
                        key={mUid}
                        className="px-2 py-0.5 rounded bg-zinc-900 border border-emerald-400/30 text-[11px] font-semibold text-white"
                      >
                        {u?.name || mUid} {mUid === activeRoom.hostUid ? '(Host)' : ''}
                      </span>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setModal(null);
                    onStartMatch();
                  }}
                  className="w-full py-2 rounded bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-black uppercase tracking-wider cursor-pointer"
                >
                  Start Multiplayer Match
                </button>
              </div>
            )}

            {/* Search by UID */}
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase text-zinc-400">
                Search Player by UID
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={uidSearchInput}
                  onChange={(e) => setUidSearchInput(e.target.value.replace(/\D/g, '').slice(0, 12))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSearchUid();
                  }}
                  placeholder="Enter 9-digit UID..."
                  className="flex-1 px-3 py-2 rounded bg-zinc-900 border border-white/20 focus:border-sky-400 text-white font-mono-num text-sm outline-none"
                />
                <button
                  type="button"
                  onClick={handleSearchUid}
                  className="px-3.5 py-2 rounded bg-sky-500 hover:bg-sky-400 text-black font-bold text-xs flex items-center gap-1 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Search</span>
                </button>
              </div>

              {searchedUid && (
                <div className="p-3 rounded bg-zinc-900 border border-white/15">
                  {searchResultUser ? (
                    (() => {
                      const isSelf = searchResultUser.uid === myUid;
                      const isFriend = myFriends.some((f) => f.uid === searchResultUser.uid);
                      const isPendingOut = outgoingRequests.some(
                        (r) => r.toUid === searchResultUser.uid && r.status === 'pending'
                      );
                      const isPendingIn = incomingRequests.some(
                        (r) => r.fromUid === searchResultUser.uid && r.status === 'pending'
                      );
                      return (
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-white">{searchResultUser.name}</div>
                            <div className="text-[11px] font-mono-num text-zinc-400">
                              UID: {searchResultUser.uid}
                            </div>
                          </div>
                          {isSelf ? (
                            <span className="text-[11px] text-amber-300 font-semibold">You</span>
                          ) : isFriend ? (
                            <span className="text-[11px] text-emerald-400 font-bold">Friend</span>
                          ) : isPendingOut ? (
                            <span className="text-[11px] text-amber-300 font-semibold">Requested</span>
                          ) : isPendingIn ? (
                            <button
                              type="button"
                              onClick={() => setModal('notifications')}
                              className="px-3 py-1.5 rounded bg-yellow-400 text-black text-xs font-bold cursor-pointer"
                            >
                              View Request
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                const res = onSendFriendRequest(searchResultUser.uid);
                                showToast(res.message);
                              }}
                              className="px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-black text-xs font-bold cursor-pointer"
                            >
                              Send Request
                            </button>
                          )}
                        </div>
                      );
                    })()
                  ) : (
                    <div className="text-xs text-zinc-400">
                      No player found with UID <span className="font-mono-num text-white">{searchedUid}</span>.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Friend List (Mutual) */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase text-zinc-400 flex items-center justify-between">
                <span>Friend List ({myFriends.length})</span>
              </div>
              {myFriends.length === 0 ? (
                <div className="p-3 rounded bg-zinc-900/70 border border-white/10 text-xs text-zinc-400 text-center">
                  No friends added yet. Search a UID and send a friend request!
                </div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {myFriends.map((fr) => (
                    <div
                      key={fr.uid}
                      className="flex items-center justify-between gap-2 p-2.5 rounded bg-zinc-900 border border-white/10"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white flex items-center gap-1.5 truncate">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                          <span>{fr.name}</span>
                        </div>
                        <div className="text-[10px] font-mono-num text-zinc-400">UID: {fr.uid}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const res = onInviteFriendToRoom(fr.uid);
                            showToast(res.message);
                          }}
                          className="px-2.5 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-black text-[11px] font-bold cursor-pointer"
                        >
                          Invite (MP)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onRemoveFriend(fr.uid);
                            showToast(`Removed ${fr.name}.`);
                          }}
                          className="p-1.5 rounded bg-zinc-800 hover:bg-red-900 text-zinc-400 hover:text-red-200 cursor-pointer"
                          title="Remove Friend"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Other Registered Accounts on This Device (real logged-in accounts only) */}
            {Object.values(socialUsers).some((u) => u.uid !== myUid) && (
              <div className="space-y-1.5 pt-2 border-t border-white/10">
                <div className="text-[10px] font-bold uppercase text-zinc-500">
                  Other Accounts on This Browser
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.values(socialUsers)
                    .filter((u) => u.uid !== myUid)
                    .map((u) => (
                      <button
                        key={u.uid}
                        type="button"
                        onClick={() => {
                          setUidSearchInput(u.uid);
                          setSearchedUid(u.uid);
                        }}
                        className="px-2 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-[10px] text-zinc-300 font-mono-num cursor-pointer"
                      >
                        {u.name} · {u.uid}
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* YELLOW BELL NOTIFICATIONS MODAL */}
      {modal === 'notifications' && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-yellow-400/50 rounded-lg max-w-md w-full max-h-[90%] overflow-y-auto p-4 sm:p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-yellow-400 fill-yellow-400/20" />
                <h2 className="font-display text-lg font-bold text-yellow-400 uppercase tracking-wider">
                  Notifications
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1.5 rounded bg-zinc-900 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {incomingRequests.length === 0 && incomingInvites.length === 0 ? (
              <div className="p-6 rounded bg-zinc-900/70 border border-white/10 text-center text-xs text-zinc-400">
                No new friend requests or squad invites right now.
              </div>
            ) : (
              <div className="space-y-2.5">
                {incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-3 rounded bg-zinc-900 border border-yellow-400/35 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-yellow-300 uppercase">Friend Request</div>
                      <div className="text-sm font-bold text-white truncate">{req.fromName}</div>
                      <div className="text-[10px] font-mono-num text-zinc-400">UID: {req.fromUid}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          const res = onRespondFriendRequest(req.id, 'accept');
                          showToast(res.message);
                        }}
                        className="px-3 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold cursor-pointer"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const res = onRespondFriendRequest(req.id, 'decline');
                          showToast(res.message);
                        }}
                        className="px-2.5 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold cursor-pointer"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}

                {incomingInvites.map((inv) => (
                  <div
                    key={inv.id}
                    className="p-3 rounded bg-zinc-900 border border-emerald-400/40 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-emerald-400 uppercase">Multiplayer Invite</div>
                      <div className="text-sm font-bold text-white truncate">
                        {inv.fromName} · {inv.roomId}
                      </div>
                      <div className="text-[10px] text-zinc-400">Map: {inv.mapId.toUpperCase()}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          const res = onRespondRoomInvite(inv.id, 'accept');
                          showToast(res.message);
                          if (res.ok) setModal('friends');
                        }}
                        className="px-3 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold cursor-pointer"
                      >
                        Join
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const res = onRespondRoomInvite(inv.id, 'dismiss');
                          showToast(res.message);
                        }}
                        className="px-2.5 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold cursor-pointer"
                      >
                        Ignore
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SOCIAL MODALS: Brothers in Arms / Team-up Platform / Cheer Park */}
      {(modal === 'social_brothers' || modal === 'social_teamup' || modal === 'social_cheer') && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-amber-400/40 rounded-lg max-w-md w-full max-h-[90%] overflow-y-auto p-4 sm:p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-amber-400 uppercase">
                {modal === 'social_brothers'
                  ? 'Brothers in Arms'
                  : modal === 'social_teamup'
                    ? 'Team-up Platform'
                    : 'Cheer Park'}
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1.5 rounded bg-zinc-900 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-300">
              {modal === 'social_brothers'
                ? 'Pair up with veteran squad commanders or invite your friends by UID to your active Battle Royale roster.'
                : modal === 'social_teamup'
                  ? `Server: ${profile.server} · Mode: ${activeModeSpec.name} (${profile.perspective}). Recruit a full 4-player squad.`
                  : 'Warm up your aim on Erangel Valley or drop straight into action with your equipped Blue-Silver M416.'}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModal('friends')}
                className="px-4 py-2 rounded bg-sky-500 hover:bg-sky-400 text-black text-xs font-bold cursor-pointer"
              >
                Open Friends
              </button>
              <button
                type="button"
                onClick={() => {
                  setModal(null);
                  onUpdateProfile({ partySize: 'Squad' });
                  onStartMatch();
                }}
                className="px-5 py-2 rounded bg-amber-400 hover:bg-amber-300 text-black text-xs font-black uppercase cursor-pointer"
              >
                Deploy Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PROFILE MODAL */}
      {modal === 'profile' && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-white/15 rounded-lg max-w-md w-full max-h-[90%] overflow-y-auto p-4 sm:p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-white uppercase">Player Profile</h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1.5 rounded bg-zinc-900 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-4 mb-4 p-3 rounded bg-zinc-900/80 border border-white/10">
              <div
                className="w-16 h-16 rounded-lg overflow-hidden flex items-center justify-center text-3xl shrink-0"
                style={{ backgroundColor: activeAvatar.bg, border: `3px solid ${activeFrame.border}` }}
              >
                {activeAvatar.icon}
              </div>
              <div className="flex-1">
                <input
                  type="text"
                  maxLength={16}
                  value={profile.name}
                  onChange={(e) => onUpdateProfile({ name: e.target.value })}
                  className="bg-zinc-950 border border-white/20 rounded px-2 py-1 text-sm font-bold text-white w-full outline-none focus:border-amber-400"
                />
                <div className="text-xs text-amber-400 mt-1 flex items-center gap-1">
                  <Award className="w-3.5 h-3.5" />
                  <span>{rank.name} · {profile.rankPoints} RP</span>
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  {profile.matches} Matches · {profile.wins} Wins · {profile.kills} Kills
                </div>
              </div>
            </div>

            <div className="mb-4">
              <div className="text-xs font-bold uppercase text-zinc-400 mb-2">Choose Avatar</div>
              <div className="grid grid-cols-6 gap-2">
                {AVATARS.map((av) => (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => onUpdateProfile({ avatarId: av.id })}
                    className={`h-11 rounded flex items-center justify-center text-xl border cursor-pointer ${
                      profile.avatarId === av.id ? 'border-amber-400 scale-105' : 'border-white/15 opacity-75'
                    }`}
                    style={{ backgroundColor: av.bg }}
                    title={av.label}
                  >
                    {av.icon}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-bold uppercase text-zinc-400 mb-2">Choose Avatar Frame</div>
              <div className="space-y-1.5">
                {AVATAR_FRAMES.map((fr) => (
                  <button
                    key={fr.id}
                    type="button"
                    onClick={() => onUpdateProfile({ frameId: fr.id })}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded border text-xs font-semibold cursor-pointer ${
                      profile.frameId === fr.id
                        ? 'bg-amber-500/20 border-amber-400 text-white'
                        : 'bg-zinc-900 border-white/10 text-zinc-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-4 h-4 rounded-sm"
                        style={{ border: `2px solid ${fr.border}` }}
                      />
                      <span>{fr.name}</span>
                    </div>
                    {profile.frameId === fr.id && <Check className="w-3.5 h-3.5 text-amber-400" />}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SETTINGS MODAL */}
      {modal === 'settings' && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-white/15 rounded-lg max-w-sm w-full max-h-[90%] overflow-y-auto p-4 sm:p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white uppercase">Settings</h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1.5 rounded bg-zinc-900 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-zinc-300 font-semibold">Camera Sensitivity</span>
                <span className="font-mono-num text-amber-400 font-bold">
                  {Math.round(profile.sensitivity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.2}
                step={0.1}
                value={profile.sensitivity}
                onChange={(e) => onUpdateProfile({ sensitivity: Number(e.target.value) })}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>

            <button
              type="button"
              onClick={onToggleMute}
              className="w-full py-2.5 px-3 rounded bg-zinc-900 border border-white/15 text-xs font-semibold text-white flex items-center justify-between cursor-pointer"
            >
              <span>Game Audio</span>
              <span className="flex items-center gap-1.5 text-amber-400">
                {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
                {muted ? 'Muted' : 'Enabled'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setModal(null);
                onLogout();
              }}
              className="w-full py-2.5 rounded bg-red-950/80 hover:bg-red-900 border border-red-500/40 text-red-200 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout Account</span>
            </button>
          </div>
        </div>
      )}

      {/* CONTROLS GUIDE MODAL */}
      {modal === 'controls' && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-white/15 rounded-lg max-w-md w-full max-h-[90%] overflow-y-auto p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-lg font-bold text-white uppercase">Combat Controls</h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1.5 rounded bg-zinc-900 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-zinc-300">
              <div className="flex justify-between py-1 border-b border-white/10">
                <span>Move / Auto-Run</span>
                <span className="font-mono-num text-amber-400">WASD / Push Joystick Forward</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/10">
                <span>Peek Left / Right</span>
                <span className="font-mono-num text-amber-400">Q / E or Peek Buttons</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/10">
                <span>Scope / ADS Zoom</span>
                <span className="font-mono-num text-amber-400">Right Click / V / SCOPE</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/10">
                <span>Drive Car / Ride Horse / Door / Loot</span>
                <span className="font-mono-num text-amber-400">F / Action Prompt</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/10">
                <span>Jump / Crouch / Prone / Reload</span>
                <span className="font-mono-num text-amber-400">Space / C / Z / R</span>
              </div>
              <div className="flex justify-between py-1">
                <span>Medkit / First Aid / Bandage / Drink</span>
                <span className="font-mono-num text-amber-400">H / J / B / G</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
