import { useCallback, useEffect, useRef, useState } from 'react';
import { CustomizeScreen } from './components/CustomizeScreen';
import { EndScreen } from './components/EndScreen';
import { GameHud } from './components/GameHud';
import { IntroSplash, IntroStage } from './components/IntroSplash';
import { LobbyScreen } from './components/LobbyScreen';
import { soundEngine } from './game/audio';
import {
  AVATAR_FRAMES,
  AVATARS,
  CHARACTERS,
  DAILY_REWARDS,
  GUN_SKINS,
  MAPS,
  OUTFITS,
} from './game/constants';
import { BattleRoyaleEngine } from './game/engine';
import { GamePhase, GunSkinId, HudSnapshot, MatchSummary, PlayerProfile } from './game/types';

const PROFILE_KEY = 'pubg_aim_profile_v3';

const DEFAULT_PROFILE: PlayerProfile = {
  name: 'TARIQ',
  characterId: 'tariq',
  outfitId: 'commander',
  humanGlbEnabled: true,
  unlockedOutfits: ['commander', 'specops', 'casual', 'desert', 'arctic', 'jacket', 'underwear'],
  gunSkinId: 'silver_blue',
  unlockedGunSkins: ['default', 'silver_blue'],
  selectedMap: 'erangel',
  server: 'Asia',
  gameMode: 'classic',
  perspective: 'TPP',
  partySize: 'Squad',
  avatarId: 'av3',
  frameId: 'fr_gold',
  sensitivity: 1.0,
  loggedIn: false,
  level: 1,
  xp: 0,
  coins: 126200,
  uc: 0,
  rpLevel: 1,
  rpPoints: 0,
  claimedMissions: [],
  rankPoints: 1250,
  wins: 0,
  kills: 0,
  matches: 0,
  lastDailyClaim: '',
  dailyStreak: 0,
};

function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    const parsed = JSON.parse(raw);
    const merged: PlayerProfile = { ...DEFAULT_PROFILE, ...parsed };

    if (!CHARACTERS.some((c) => c.id === merged.characterId)) {
      merged.characterId = DEFAULT_PROFILE.characterId;
    }
    if (!OUTFITS.some((o) => o.id === merged.outfitId)) {
      merged.outfitId = DEFAULT_PROFILE.outfitId;
    }
    if (!Array.isArray(merged.unlockedOutfits) || merged.unlockedOutfits.length === 0) {
      merged.unlockedOutfits = DEFAULT_PROFILE.unlockedOutfits;
    }
    if (!GUN_SKINS.some((s) => s.id === merged.gunSkinId)) {
      merged.gunSkinId = DEFAULT_PROFILE.gunSkinId;
    }
    if (!Array.isArray(merged.unlockedGunSkins) || merged.unlockedGunSkins.length === 0) {
      merged.unlockedGunSkins = ['default', 'silver_blue'];
    } else if (!merged.unlockedGunSkins.includes('default')) {
      merged.unlockedGunSkins = ['default', ...merged.unlockedGunSkins];
    }
    if (!MAPS.some((m) => m.id === merged.selectedMap)) {
      merged.selectedMap = DEFAULT_PROFILE.selectedMap;
    }
    if (!AVATARS.some((a) => a.id === merged.avatarId)) {
      merged.avatarId = DEFAULT_PROFILE.avatarId;
    }
    if (!AVATAR_FRAMES.some((f) => f.id === merged.frameId)) {
      merged.frameId = DEFAULT_PROFILE.frameId;
    }
    if (!Array.isArray(merged.claimedMissions)) {
      merged.claimedMissions = [];
    }
    if (typeof merged.sensitivity !== 'number' || Number.isNaN(merged.sensitivity)) {
      merged.sensitivity = 1.0;
    }
    merged.sensitivity = Math.min(2.2, Math.max(0.4, merged.sensitivity));
    if (parsed.humanGlbEnabled === undefined) {
      merged.humanGlbEnabled = !merged.customModelEnabled;
    }
    return merged;
  } catch {
    return DEFAULT_PROFILE;
  }
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BattleRoyaleEngine | null>(null);

  const [profile, setProfile] = useState<PlayerProfile>(loadProfile);
  const [phase, setPhase] = useState<GamePhase>('intro');
  const [introStage, setIntroStage] = useState<IntroStage>('studio');
  const [loadProgress, setLoadProgress] = useState(0);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [matchSummary, setMatchSummary] = useState<MatchSummary | null>(null);
  const [muted, setMuted] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [studioFinished, setStudioFinished] = useState(false);
  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );

  // Track screen portrait/landscape state across resize & orientation changes
  useEffect(() => {
    const updateOrientation = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    updateOrientation();
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', updateOrientation);
    return () => {
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', updateOrientation);
    };
  }, []);

  const tryNativeLandscapeLock = useCallback(() => {
    try {
      const orient = screen.orientation as { lock?: (o: string) => Promise<void> } | undefined;
      orient?.lock?.('landscape')?.catch(() => {});
    } catch {}
  }, []);

  const handleStudioComplete = useCallback(() => {
    setStudioFinished(true);
    tryNativeLandscapeLock();
  }, [tryNativeLandscapeLock]);

  const rotateToLandscape = studioFinished && isPortrait;

  // Sync rotation state & resize WebGL canvas when auto-rotating into landscape
  useEffect(() => {
    engineRef.current?.setViewportRotated(rotateToLandscape);
    const raf = requestAnimationFrame(() => {
      engineRef.current?.handleResize();
    });
    return () => cancelAnimationFrame(raf);
  }, [rotateToLandscape]);

  // Persist profile
  useEffect(() => {
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    } catch {}
  }, [profile]);

  const handleMatchEnd = useCallback((summary: MatchSummary) => {
    setMatchSummary(summary);
    setPhase('ended');
    setProfile((prev) => {
      let newXp = prev.xp + summary.xpEarned;
      let newLvl = prev.level;
      while (newXp >= newLvl * 500) {
        newXp -= newLvl * 500;
        newLvl++;
      }
      return {
        ...prev,
        coins: prev.coins + summary.coinsEarned,
        rankPoints: Math.max(0, prev.rankPoints + summary.rpEarned),
        xp: newXp,
        level: newLvl,
        wins: prev.wins + (summary.won ? 1 : 0),
        kills: prev.kills + summary.kills,
        matches: prev.matches + 1,
      };
    });
  }, []);

  // Initialize Three.js Engine once in isolated ref container
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const engine = new BattleRoyaleEngine(
      container,
      (snapshot) => {
        setHud(snapshot);
      },
      handleMatchEnd,
      (pct) => setLoadProgress(pct)
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleMatchEnd]);

  // Sync character, outfit, gun skin, custom 3D model, map & sensitivity to 3D engine
  useEffect(() => {
    engineRef.current?.setCustomization({
      name: profile.name,
      characterId: profile.characterId,
      outfitId: profile.outfitId,
      gunSkinId: profile.gunSkinId,
      selectedMap: profile.selectedMap,
      sensitivity: profile.sensitivity,
      customGender: profile.customGender,
      customFaceId: profile.customFaceId,
      customHairId: profile.customHairId,
      humanGlbEnabled: profile.humanGlbEnabled,
      customModelEnabled: profile.customModelEnabled,
      customModelScale: profile.customModelScale,
      customModelFlip180: profile.customModelFlip180,
      customModelRevision: profile.customModelRevision,
    });
  }, [
    profile.name,
    profile.characterId,
    profile.outfitId,
    profile.gunSkinId,
    profile.selectedMap,
    profile.sensitivity,
    profile.customGender,
    profile.customFaceId,
    profile.customHairId,
    profile.humanGlbEnabled,
    profile.customModelEnabled,
    profile.customModelScale,
    profile.customModelFlip180,
    profile.customModelRevision,
  ]);

  // Pause main WebGL rendering while standalone studio CustomizeScreen is open
  useEffect(() => {
    engineRef.current?.setRenderPaused(phase === 'lobby' && showCustomize);
  }, [phase, showCustomize]);

  // Play Lobby Piano Melody Beat while in Lobby and not muted
  useEffect(() => {
    if (phase === 'lobby' && !muted) {
      soundEngine.unlock();
      soundEngine.setLobbyMusic(true);
      const resumeOnInput = () => {
        soundEngine.unlock();
        soundEngine.setLobbyMusic(true);
      };
      window.addEventListener('pointerdown', resumeOnInput, { once: true });
      window.addEventListener('keydown', resumeOnInput, { once: true });
      return () => {
        window.removeEventListener('pointerdown', resumeOnInput);
        window.removeEventListener('keydown', resumeOnInput);
        soundEngine.setLobbyMusic(false);
      };
    }
    soundEngine.setLobbyMusic(false);
  }, [phase, muted]);

  const handleUpdateProfile = (patch: Partial<PlayerProfile>) => {
    setProfile((prev) => ({ ...prev, ...patch }));
  };

  const handleLogin = (
    provider: 'google' | 'facebook' | 'whatsapp',
    accountName: string,
    accountHandle: string
  ) => {
    setProfile((prev) => ({
      ...prev,
      loggedIn: true,
      loginProvider: provider,
      loginAccount: accountHandle,
      name: prev.name && prev.name !== 'Tariq' && prev.name !== 'TARIQ' ? prev.name : prev.name || accountName.split(' ')[0] || 'TARIQ',
    }));
  };

  const handleLogout = () => {
    soundEngine.playPickup();
    setProfile((prev) => ({
      ...prev,
      loggedIn: false,
    }));
    setIntroStage('login');
    setPhase('intro');
    engineRef.current?.setPhase('intro');
  };

  const handleClaimGunSkin = (skinId: GunSkinId) => {
    soundEngine.playPickup();
    setProfile((prev) => {
      const already = prev.unlockedGunSkins.includes(skinId);
      return {
        ...prev,
        unlockedGunSkins: already ? prev.unlockedGunSkins : [...prev.unlockedGunSkins, skinId],
        gunSkinId: skinId,
      };
    });
  };

  const handleOrbitDrag = (dx: number) => {
    engineRef.current?.addLobbyOrbit(dx);
  };

  const handleClaimDaily = (): number | null => {
    const today = new Date().toISOString().slice(0, 10);
    if (profile.lastDailyClaim === today) return null;
    const reward = DAILY_REWARDS[profile.dailyStreak % DAILY_REWARDS.length];
    soundEngine.playPickup();
    setProfile((prev) => ({
      ...prev,
      coins: prev.coins + reward.coins,
      dailyStreak: prev.dailyStreak + 1,
      lastDailyClaim: today,
    }));
    return reward.coins;
  };

  const handleIntroComplete = () => {
    setPhase('lobby');
    engineRef.current?.setPhase('lobby');
  };

  const handleStartMatch = () => {
    setMatchSummary(null);
    setPhase('plane');
    engineRef.current?.startMatch();
  };

  const handleQuitToLobby = () => {
    setMatchSummary(null);
    setPhase('lobby');
    engineRef.current?.setPhase('lobby');
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  return (
    <div
      onPointerDown={() => {
        if (studioFinished) tryNativeLandscapeLock();
      }}
      className={rotateToLandscape ? 'bg-black overflow-hidden' : 'relative w-full h-full bg-black overflow-hidden'}
      style={
        rotateToLandscape
          ? {
              position: 'fixed',
              top: 0,
              left: '100vw',
              width: '100vh',
              height: '100vw',
              transform: 'rotate(90deg)',
              transformOrigin: 'top left',
            }
          : undefined
      }
    >
      {/* AI-Generated Lobby Backdrop (Broken Airplane + Soldier Prone in Shield) behind 3D Character */}
      {phase === 'lobby' && (
        <img
          src="/src/assets/images/lobby_broken_plane_shield_1796306260694.jpg"
          alt="Battleground Lobby Backdrop"
          referrerPolicy="no-referrer"
          className="fixed inset-0 w-full h-full object-cover pointer-events-none select-none z-0"
        />
      )}

      {/* Isolated WebGL Viewport Container */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full z-10" />

      {phase === 'intro' && (
        <IntroSplash
          loadProgress={loadProgress}
          initialStage={introStage}
          isLoggedIn={profile.loggedIn}
          playerName={profile.name}
          onLogin={handleLogin}
          onChangeName={(name) => handleUpdateProfile({ name })}
          onStudioComplete={handleStudioComplete}
          onComplete={handleIntroComplete}
        />
      )}

      {phase === 'lobby' && (
        <LobbyScreen
          profile={profile}
          muted={muted}
          isRotated={rotateToLandscape}
          onToggleMute={handleToggleMute}
          onUpdateProfile={handleUpdateProfile}
          onClaimGunSkin={handleClaimGunSkin}
          onClaimDaily={handleClaimDaily}
          onOrbitDrag={handleOrbitDrag}
          onLogout={handleLogout}
          onStartMatch={handleStartMatch}
          onOpenCustomize={() => setShowCustomize(true)}
        />
      )}

      {phase === 'lobby' && showCustomize && (
        <CustomizeScreen
          profile={profile}
          isRotated={rotateToLandscape}
          onApply={handleUpdateProfile}
          onClose={() => setShowCustomize(false)}
        />
      )}

      {(phase === 'plane' || phase === 'parachute' || phase === 'playing') && hud && (
        <GameHud
          hud={hud}
          engine={engineRef.current}
          muted={muted}
          isRotated={rotateToLandscape}
          onToggleMute={handleToggleMute}
          onQuitToLobby={handleQuitToLobby}
        />
      )}

      {phase === 'ended' && matchSummary && (
        <EndScreen
          summary={matchSummary}
          onPlayAgain={handleStartMatch}
          onReturnLobby={handleQuitToLobby}
        />
      )}
    </div>
  );
}
