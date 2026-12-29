import React, { useEffect, useRef, useState } from 'react';
import {
  Car,
  CornerUpLeft,
  CornerUpRight,
  Crosshair,
  DoorOpen,
  Heart,
  Map as MapIcon,
  Mic,
  MicOff,
  Pause,
  PlusSquare,
  RotateCw,
  Shield,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { WEAPONS } from '../game/constants';
import { BattleRoyaleEngine } from '../game/engine';
import { HudSnapshot, ScopeLevel, WeaponId } from '../game/types';

const GUNS_ATLAS_A = '/src/assets/images/guns_atlas_a_1798518656263.jpg';
const GUNS_ATLAS_B = '/src/assets/images/guns_atlas_b_1798518656241.jpg';
const MED_ITEMS_ATLAS = '/src/assets/images/med_items_atlas_1798518643180.jpg';

const WEAPON_ICON_MAP: Partial<Record<WeaponId, { url: string; pos: string }>> = {
  m416: { url: GUNS_ATLAS_A, pos: '0% 0%' },
  akm: { url: GUNS_ATLAS_A, pos: '100% 0%' },
  kar98: { url: GUNS_ATLAS_A, pos: '0% 100%' },
  scarl: { url: GUNS_ATLAS_A, pos: '100% 100%' },
  dp28: { url: GUNS_ATLAS_B, pos: '0% 0%' },
  p90: { url: GUNS_ATLAS_B, pos: '100% 0%' },
  uzi: { url: GUNS_ATLAS_B, pos: '0% 100%' },
  pan: { url: GUNS_ATLAS_B, pos: '100% 100%' },
};

const MED_ICON_POS: Record<'medkit' | 'firstaid' | 'syringe' | 'bandage', string> = {
  medkit: '0% 0%',
  firstaid: '100% 0%',
  syringe: '0% 100%',
  bandage: '100% 100%',
};

function WeaponSprite({ id, className = 'w-12 h-6' }: { id: WeaponId; className?: string }) {
  const icon = WEAPON_ICON_MAP[id];
  if (!icon) return null;
  return (
    <span
      className={`inline-block rounded-sm bg-no-repeat shrink-0 ${className}`}
      style={{
        backgroundImage: `url(${icon.url})`,
        backgroundSize: '200% 200%',
        backgroundPosition: icon.pos,
      }}
    />
  );
}

function MedSprite({
  type,
  className = 'w-5 h-5',
}: {
  type: 'medkit' | 'firstaid' | 'syringe' | 'bandage';
  className?: string;
}) {
  return (
    <span
      className={`inline-block rounded-sm bg-no-repeat shrink-0 ${className}`}
      style={{
        backgroundImage: `url(${MED_ITEMS_ATLAS})`,
        backgroundSize: '200% 200%',
        backgroundPosition: MED_ICON_POS[type],
      }}
    />
  );
}

interface GameHudProps {
  hud: HudSnapshot;
  engine: BattleRoyaleEngine | null;
  muted: boolean;
  isRotated?: boolean;
  onToggleMute: () => void;
  onQuitToLobby: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  engine,
  muted,
  isRotated = false,
  onToggleMute,
  onQuitToLobby,
}) => {
  const miniMapRef = useRef<HTMLCanvasElement | null>(null);
  const fullMapRef = useRef<HTMLCanvasElement | null>(null);
  const [showFullMap, setShowFullMap] = useState(false);
  const [micMode, setMicMode] = useState<'off' | 'team' | 'all'>('off');
  const [micSpeaking, setMicSpeaking] = useState(false);
  const [micError, setMicError] = useState('');
  const [showMicPrompt, setShowMicPrompt] = useState(false);
  const [micPromptState, setMicPromptState] = useState<'ask' | 'requesting' | 'denied' | 'unavailable'>('ask');
  const [micPromptDetail, setMicPromptDetail] = useState('');
  const micStreamRef = useRef<MediaStream | null>(null);
  const micAudioCtxRef = useRef<AudioContext | null>(null);
  const micRafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (micRafRef.current !== null) cancelAnimationFrame(micRafRef.current);
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      micAudioCtxRef.current?.close().catch(() => {});
    };
  }, []);

  const stopMic = () => {
    if (micRafRef.current !== null) {
      cancelAnimationFrame(micRafRef.current);
      micRafRef.current = null;
    }
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    micAudioCtxRef.current?.close().catch(() => {});
    micAudioCtxRef.current = null;
    setMicSpeaking(false);
  };

  const requestAndStartMic = async (targetMode: 'team' | 'all' = 'team') => {
    setMicError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicPromptState('unavailable');
      setMicPromptDetail('Is browser/device mein microphone support ya permission available nahi hai.');
      setShowMicPrompt(true);
      setMicMode('off');
      return;
    }
    setMicPromptState('requesting');
    setMicPromptDetail('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AC();
      micAudioCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const poll = () => {
        if (!micStreamRef.current) return;
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        setMicSpeaking(sum / data.length > 18);
        micRafRef.current = requestAnimationFrame(poll);
      };
      poll();
      setMicMode(targetMode);
      setShowMicPrompt(false);
      setMicError('');
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setMicPromptState('unavailable');
        setMicPromptDetail('Koi microphone device nahi mila. Headset ya mic connect karke dobara try karein.');
        setMicError('No Mic');
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        setMicPromptState('unavailable');
        setMicPromptDetail('Microphone kisi aur app mein use ho raha hai. Usse band karke try karein.');
        setMicError('Mic Busy');
      } else {
        setMicPromptState('denied');
        setMicPromptDetail(
          'Microphone permission deny ho gayi hai. Browser address bar ya device settings mein jaakar Mic "Allow" karein, phir Try Again dabayein.'
        );
        setMicError('Allow Mic');
      }
      setShowMicPrompt(true);
      setMicMode('off');
    }
  };

  const handleCycleMic = async () => {
    setMicError('');
    const next: 'off' | 'team' | 'all' =
      micMode === 'off' ? 'team' : micMode === 'team' ? 'all' : 'off';
    if (next === 'off') {
      stopMic();
      setMicMode('off');
      return;
    }
    if (micStreamRef.current) {
      setMicMode(next);
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicPromptState('unavailable');
      setMicPromptDetail('Is browser/device mein microphone support ya permission available nahi hai.');
      setShowMicPrompt(true);
      setMicMode('off');
      return;
    }
    try {
      if (navigator.permissions && navigator.permissions.query) {
        const status = await navigator.permissions.query({
          name: 'microphone' as PermissionName,
        });
        if (status.state === 'granted') {
          await requestAndStartMic(next);
          return;
        }
        if (status.state === 'denied') {
          setMicPromptState('denied');
          setMicPromptDetail(
            'Microphone permission block hai. Browser address bar ya device settings mein Mic "Allow" karein, phir Try Again dabayein.'
          );
          setShowMicPrompt(true);
          return;
        }
      }
    } catch {
      // Permissions API unsupported — show in-game prompt below
    }
    setMicPromptState('ask');
    setMicPromptDetail('');
    setShowMicPrompt(true);
  };

  const joyContainerRef = useRef<HTMLDivElement | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const joyTouchId = useRef<number | null>(null);

  const lookTouchId = useRef<number | null>(null);
  const lastLookPos = useRef({ x: 0, y: 0 });
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const effW = isRotated ? viewport.h : viewport.w;
  const effH = isRotated ? viewport.w : viewport.h;
  const compact = effH <= 500 || effW <= 900;
  const showCenterBar = effW >= 540;

  useEffect(() => {
    if (!engine) return;
    if (miniMapRef.current) {
      engine.renderMapCanvas(miniMapRef.current, false);
    }
    if (showFullMap && fullMapRef.current) {
      engine.renderMapCanvas(fullMapRef.current, true);
    }
  }, [engine, hud, showFullMap]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyM') {
        setShowFullMap((v) => !v);
      } else if (e.code === 'Escape' && showFullMap) {
        setShowFullMap(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showFullMap]);

  const updateJoystickFromPoint = (clientX: number, clientY: number) => {
    const el = joyContainerRef.current;
    if (!el || !engine) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = (isRotated ? rect.height : rect.width) * 0.4;
    let dx = isRotated ? clientY - cy : clientX - cx;
    let dy = isRotated ? -(clientX - cx) : clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    engine.setJoystick(dx / maxR, -dy / maxR);
  };

  const resetJoystick = () => {
    joyTouchId.current = null;
    setJoyKnob({ x: 0, y: 0 });
    engine?.setJoystick(0, 0);
  };

  const activeWeapon = hud.slots[hud.activeSlot];
  const activeSpec = activeWeapon ? WEAPONS[activeWeapon.id] : null;
  const scopedOverlay = hud.isAds && hud.activeScope > 1 && activeSpec?.canScope;

  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const dirLabel = dirs[Math.round(hud.yawDeg / 45) % 8];

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const isSpawnIsland = hud.phase === 'spawn_island';
  const isPlane = hud.phase === 'plane';
  const isParachute = hud.phase === 'parachute';
  const isPlaying = hud.phase === 'playing';

  return (
    <div className="fixed inset-0 z-30 pointer-events-none select-none overflow-hidden">
      {/* Damage / Blue Zone Vignettes */}
      {hud.damageFlash > 0.02 && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            boxShadow: `inset 0 0 90px rgba(220, 38, 38, ${hud.damageFlash})`,
          }}
        />
      )}
      {hud.inBlueZone && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 85px rgba(37, 99, 235, 0.72)',
          }}
        />
      )}

      {/* 2x / 4x / 8x Realistic Sniper Scope Reticle Overlay */}
      {scopedOverlay && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
          <div
            className="w-full h-full flex items-center justify-center"
            style={{
              background:
                'radial-gradient(circle at center, transparent 27%, rgba(4,6,10,0.96) 29%)',
            }}
          >
            <svg width="340" height="340" viewBox="0 0 340 340" className="opacity-95">
              <circle cx="170" cy="170" r="158" stroke="#0f172a" strokeWidth="6" fill="none" />
              <line x1="10" y1="170" x2="145" y2="170" stroke="#111827" strokeWidth="2.2" />
              <line x1="195" y1="170" x2="330" y2="170" stroke="#111827" strokeWidth="2.2" />
              <line x1="170" y1="10" x2="170" y2="145" stroke="#111827" strokeWidth="2.2" />
              <line x1="170" y1="195" x2="170" y2="330" stroke="#111827" strokeWidth="2.2" />
              <line x1="145" y1="170" x2="195" y2="170" stroke="#ef4444" strokeWidth="1" opacity="0.85" />
              <line x1="170" y1="145" x2="170" y2="195" stroke="#ef4444" strokeWidth="1" opacity="0.85" />
              {[-20, -10, 10, 20].map((off) => (
                <React.Fragment key={off}>
                  <circle cx={170 + off} cy="170" r="1.6" fill="#111827" />
                  <circle cx="170" cy={170 + off} r="1.6" fill="#111827" />
                </React.Fragment>
              ))}
              <circle cx="170" cy="170" r="2.2" fill="#ef4444" />
            </svg>
          </div>
          <span className="absolute top-[22%] text-xs font-mono-num font-bold text-amber-400 bg-black/70 px-2 py-0.5 rounded">
            {hud.activeScope}X OPTIC
          </span>
        </div>
      )}

      {/* Right-Side Touch Drag-to-Aim Zone */}
      <div
        className="pointer-events-auto absolute top-0 right-0 bottom-0 left-[38%] z-0"
        onTouchStart={(e) => {
          if (lookTouchId.current !== null) return;
          const t = e.changedTouches[0];
          lookTouchId.current = t.identifier;
          lastLookPos.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchMove={(e) => {
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === lookTouchId.current) {
              const rawDx = t.clientX - lastLookPos.current.x;
              const rawDy = t.clientY - lastLookPos.current.y;
              lastLookPos.current = { x: t.clientX, y: t.clientY };
              const dx = isRotated ? rawDy : rawDx;
              const dy = isRotated ? -rawDx : rawDy;
              engine?.addLookDelta(dx * 1.4, dy * 1.4);
            }
          }
        }}
        onTouchEnd={(e) => {
          for (let i = 0; i < e.changedTouches.length; i++) {
            if (e.changedTouches[i].identifier === lookTouchId.current) {
              lookTouchId.current = null;
            }
          }
        }}
        onTouchCancel={() => {
          lookTouchId.current = null;
        }}
      />

      {/* TOP BAR */}
      <div className={`relative z-10 flex items-start justify-between gap-2 ${compact ? 'p-2' : 'p-4'}`}>
        {/* Top-Left: Controls, 4-Player Squad HP & Kill Feed */}
        <div className={`flex flex-col gap-1.5 ${compact ? 'max-w-[152px]' : 'max-w-[240px]'}`}>
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => engine?.togglePause()}
              className={`${compact ? 'p-1.5' : 'p-2'} rounded bg-zinc-950/80 border border-white/15 text-white hover:border-amber-400 cursor-pointer`}
              title="Pause (P)"
            >
              <Pause className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              className={`${compact ? 'p-1.5' : 'p-2'} rounded bg-zinc-950/80 border border-white/15 text-white hover:border-amber-400 cursor-pointer`}
              title="Mute / Unmute"
            >
              {muted ? (
                <VolumeX className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-red-400`} />
              ) : (
                <Volume2 className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowFullMap(true)}
              className={`${compact ? 'px-2 py-1.5 text-[11px]' : 'px-2.5 py-2 text-xs'} rounded bg-zinc-950/80 border border-white/15 font-semibold text-zinc-200 hover:border-amber-400 flex items-center gap-1 cursor-pointer`}
            >
              <MapIcon className="w-3.5 h-3.5 text-amber-400" />
              {effW >= 600 && <span>Map</span>}
            </button>
          </div>

          {/* 4-Player Squad Panel (3 Teammates) */}
          {hud.teammates.length > 0 && (
            <div className={`bg-zinc-950/80 border border-white/10 rounded ${compact ? 'p-1 space-y-0.5' : 'p-1.5 space-y-1'}`}>
              {hud.teammates.map((m, idx) => (
                <div key={m.id} className={`flex items-center gap-1 ${compact ? 'text-[9px]' : 'text-[10px]'}`}>
                  <span className={`${compact ? 'w-3 h-3 text-[8px]' : 'w-3.5 h-3.5'} rounded-full bg-emerald-500 text-black font-bold flex items-center justify-center shrink-0`}>
                    {idx + 2}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between text-zinc-200 font-semibold truncate gap-1">
                      <span className="truncate">{m.name}</span>
                      <span className="text-zinc-400 font-mono-num shrink-0">{m.alive ? `${m.distance}m` : 'KO'}</span>
                    </div>
                    <div className="h-1 bg-zinc-800 rounded overflow-hidden">
                      <div
                        className={`h-full ${m.alive ? 'bg-emerald-400' : 'bg-red-600'}`}
                        style={{ width: `${m.alive ? m.hp : 0}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-0.5">
            {hud.killFeed.slice(0, compact ? 2 : 4).map((kf) => (
              <div
                key={kf.id}
                className={`${compact ? 'text-[9px] px-1.5 py-0.5' : 'text-[11px] px-2 py-0.5'} rounded truncate ${
                  kf.isPlayerInvolved
                    ? 'bg-amber-500/85 text-black font-bold'
                    : 'bg-zinc-950/75 text-zinc-200'
                }`}
              >
                {kf.killer} [{kf.weapon}
                {kf.isHeadshot ? ' HS' : ''}] {kf.victim}
              </div>
            ))}
          </div>
        </div>

        {/* Top-Center: Compass + Alive/Kills + Zone */}
        <div className="flex flex-col items-center gap-1">
          <div className={`flex items-center bg-zinc-950/85 border border-white/15 rounded ${compact ? 'gap-2 px-2 py-1' : 'gap-3 px-3 py-1.5'}`}>
            <div className="flex items-center gap-1">
              <span className={`font-mono-num font-bold text-white bg-zinc-800 px-1.5 rounded ${compact ? 'text-xs' : 'text-base'}`}>
                {hud.alive}
              </span>
              <span className={`${compact ? 'text-[9px]' : 'text-[11px]'} text-zinc-400 uppercase`}>Alive</span>
            </div>
            <div className="h-3.5 w-px bg-white/15" />
            <div className="flex items-center gap-1">
              <span className={`font-mono-num font-bold text-amber-400 ${compact ? 'text-xs' : 'text-base'}`}>
                {hud.kills}
              </span>
              <span className={`${compact ? 'text-[9px]' : 'text-[11px]'} text-zinc-400 uppercase`}>Kills</span>
            </div>
            {effW >= 620 && (
              <>
                <div className="h-3.5 w-px bg-white/15" />
                <div className="flex items-center gap-1 font-mono-num text-[11px]">
                  <span className="text-amber-300 font-bold">{dirLabel}</span>
                  <span className="text-zinc-400">{Math.round(hud.yawDeg)}°</span>
                </div>
              </>
            )}
          </div>

          <div className={`flex items-center gap-1.5 font-mono-num bg-zinc-950/80 border border-white/10 rounded ${compact ? 'text-[9px] px-2 py-0.5' : 'text-[11px] px-2.5 py-0.5'}`}>
            <span className={hud.inBlueZone ? 'text-blue-400 font-bold' : 'text-zinc-300'}>
              ZONE {hud.zonePhase} · {hud.zoneState === 'shrinking' ? 'SHRINK' : 'NEXT'}{' '}
              {formatTimer(hud.zoneTimer)}
            </span>
            <span className="text-zinc-500">·</span>
            <span className="text-amber-300 truncate max-w-[90px]">{hud.currentPoi}</span>
          </div>
        </div>

        {/* Top-Right: PUBG-Style Speaker & Mic Buttons beside Tactical Mini-Map */}
        <div className="pointer-events-auto flex items-start gap-2">
          <div className="flex flex-col gap-1.5 items-center pt-0.5">
            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? 'Speaker Off (Unmute)' : 'Speaker On (Mute)'}
              className={`${compact ? 'w-8 h-8' : 'w-10 h-10'} rounded-full border-2 flex flex-col items-center justify-center transition-all cursor-pointer shadow-md ${
                muted
                  ? 'bg-zinc-950/90 border-red-500/70 text-red-400'
                  : 'bg-zinc-950/90 border-amber-400/80 text-amber-300 hover:bg-amber-500/20'
              }`}
            >
              {muted ? (
                <VolumeX className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
              ) : (
                <Volume2 className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
              )}
              <span className="text-[7px] font-bold leading-none mt-0.5">{muted ? 'OFF' : 'ALL'}</span>
            </button>

            <button
              type="button"
              onClick={handleCycleMic}
              title={micMode === 'off' ? 'Turn Mic On (Team)' : micMode === 'team' ? 'Mic: Team (Tap for All)' : 'Mic: All (Tap for Off)'}
              className={`${compact ? 'w-8 h-8' : 'w-10 h-10'} rounded-full border-2 flex flex-col items-center justify-center transition-all cursor-pointer shadow-md ${
                micMode === 'off'
                  ? 'bg-zinc-950/90 border-white/25 text-zinc-400 hover:border-white/50'
                  : micSpeaking
                    ? 'bg-emerald-500/30 border-emerald-400 text-emerald-200 ring-2 ring-emerald-400/60 animate-pulse'
                    : 'bg-zinc-950/90 border-emerald-400/80 text-emerald-300 hover:bg-emerald-500/20'
              }`}
            >
              {micMode === 'off' ? (
                <MicOff className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
              ) : (
                <Mic className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
              )}
              <span className="text-[7px] font-bold leading-none mt-0.5">
                {micMode === 'off' ? 'MIC' : micMode.toUpperCase()}
              </span>
            </button>
            {micError && (
              <span className="text-[8px] font-bold text-red-400 bg-black/80 px-1 rounded whitespace-nowrap">
                {micError}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowFullMap(true)}
            className="relative rounded border-2 border-white/25 overflow-hidden bg-zinc-950 shadow-lg cursor-pointer"
            title="Expand Island Map (M)"
          >
            <canvas
              ref={miniMapRef}
              width={144}
              height={144}
              className={`${compact ? 'w-[84px] h-[84px]' : 'w-[136px] h-[136px]'} block`}
            />
            <span className="absolute bottom-1 right-1 text-[9px] font-mono-num bg-black/75 text-zinc-200 px-1 rounded">
              M
            </span>
          </button>
        </div>
      </div>

      {/* CENTER OVERLAYS */}
      <div className="relative z-10 flex flex-col items-center justify-center pointer-events-none">
        {isSpawnIsland && (
          <div className="mt-4 flex flex-col items-center gap-1.5 bg-zinc-950/90 border-2 border-amber-400/75 px-6 py-3 rounded-lg shadow-[0_0_32px_rgba(245,158,11,0.35)]">
            <span className="text-[11px] font-bold tracking-[0.22em] text-amber-300 uppercase">
              Spawn Island · Real Players Only ({hud.spawnIslandPlayers})
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">
                Plane departs in
              </span>
              <span className="font-mono-num text-3xl sm:text-4xl font-black text-white leading-none">
                {hud.spawnCountdown}
              </span>
              <span className="text-xs font-bold text-amber-400 uppercase">sec</span>
            </div>
          </div>
        )}

        {hud.statusBanner && !isSpawnIsland && (
          <div className="mt-2 bg-zinc-950/85 border border-amber-500/40 text-amber-300 text-xs sm:text-sm font-display font-bold tracking-wider px-4 py-1.5 rounded uppercase">
            {hud.statusBanner}
          </div>
        )}

        {hud.isSwimming && (
          <div className="mt-2 bg-sky-950/95 border border-sky-400 text-sky-200 text-xs font-display font-bold tracking-wider px-4 py-1.5 rounded uppercase">
            SWIMMING · WEAPONS DISABLED IN WATER
          </div>
        )}

        {hud.inBlueZone && (
          <div className="mt-2 bg-blue-950/90 border border-blue-400 text-blue-100 text-xs font-bold px-3 py-1 rounded">
            OUTSIDE SAFE ZONE — RUN INSIDE WHITE CIRCLE!
          </div>
        )}

        {(hud.isReloading || hud.isHealing) && (
          <div className="mt-6 bg-zinc-950/85 border border-white/20 rounded px-4 py-2 w-48">
            <div className="flex justify-between text-[11px] font-semibold text-amber-300 mb-1">
              <span>{hud.isReloading ? 'RELOADING' : hud.healLabel.toUpperCase()}</span>
              <span className="font-mono-num">
                {Math.round((hud.isReloading ? hud.reloadProgress : hud.healProgress) * 100)}%
              </span>
            </div>
            <div className="h-1.5 bg-zinc-800 rounded overflow-hidden">
              <div
                className="h-full bg-amber-400"
                style={{
                  width: `${(hud.isReloading ? hud.reloadProgress : hud.healProgress) * 100}%`,
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Center Crosshair + Hitmarker */}
      {isPlaying && !scopedOverlay && !hud.drivingVehicle && !hud.isSwimming && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none z-10">
          <div className="relative w-10 h-10 flex items-center justify-center">
            <div className="w-1 h-1 rounded-full bg-amber-300" />
            <span className="absolute top-1 w-0.5 h-2 bg-white/90" />
            <span className="absolute bottom-1 w-0.5 h-2 bg-white/90" />
            <span className="absolute left-1 h-0.5 w-2 bg-white/90" />
            <span className="absolute right-1 h-0.5 w-2 bg-white/90" />

            {hud.hitMarker.active && (
              <svg
                key={hud.hitMarker.seq}
                width="32"
                height="32"
                viewBox="0 0 32 32"
                className="absolute animate-hit-pop"
              >
                <line
                  x1="6"
                  y1="6"
                  x2="12"
                  y2="12"
                  stroke={hud.hitMarker.headshot || hud.hitMarker.kill ? '#ef4444' : '#ffffff'}
                  strokeWidth="2.4"
                />
                <line
                  x1="26"
                  y1="6"
                  x2="20"
                  y2="12"
                  stroke={hud.hitMarker.headshot || hud.hitMarker.kill ? '#ef4444' : '#ffffff'}
                  strokeWidth="2.4"
                />
                <line
                  x1="6"
                  y1="26"
                  x2="12"
                  y2="20"
                  stroke={hud.hitMarker.headshot || hud.hitMarker.kill ? '#ef4444' : '#ffffff'}
                  strokeWidth="2.4"
                />
                <line
                  x1="26"
                  y1="26"
                  x2="20"
                  y2="20"
                  stroke={hud.hitMarker.headshot || hud.hitMarker.kill ? '#ef4444' : '#ffffff'}
                  strokeWidth="2.4"
                />
              </svg>
            )}
          </div>
        </div>
      )}

      {/* PLANE PHASE: ONLY JUMP BUTTON */}
      {isPlane && (
        <div className={`fixed inset-x-0 ${compact ? 'bottom-8' : 'bottom-14'} flex flex-col items-center gap-3 z-20 pointer-events-none`}>
          <button
            type="button"
            onClick={() => engine?.ejectFromPlane()}
            className="pointer-events-auto px-10 py-3.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-black font-display font-bold text-lg tracking-widest uppercase rounded-md shadow-[0_0_24px_rgba(245,158,11,0.55)] active:scale-95 transition-transform cursor-pointer"
          >
            JUMP
          </button>
        </div>
      )}

      {/* PARACHUTE PROMPT */}
      {isParachute && (
        <div className={`fixed inset-x-0 ${compact ? 'bottom-20' : 'bottom-32'} flex flex-col items-center gap-2 z-20 pointer-events-none`}>
          <div className="flex items-center gap-4 bg-zinc-950/85 border border-white/15 rounded px-4 py-1 text-xs font-mono-num">
            <span>ALT: {hud.altitude}m</span>
            <span>SPD: {hud.speed} km/h</span>
          </div>

          {!hud.parachuteOpen && (
            <button
              type="button"
              onClick={() => engine?.deployParachute()}
              className="pointer-events-auto px-7 py-3 bg-amber-500 hover:bg-amber-400 text-black font-display font-bold text-sm sm:text-base tracking-widest uppercase rounded shadow-lg cursor-pointer"
            >
              OPEN PARACHUTE
            </button>
          )}
        </div>
      )}

      {/* BOTTOM HUD: Independently anchored zones so no buttons clip off-screen on mobile landscape */}
      {!isPlane && (
        <>
          {/* Bottom-Left: Virtual Joystick + Auto-Run Pill + Health/Armor */}
          <div className={`fixed ${compact ? 'bottom-2 left-2 gap-1' : 'bottom-4 left-4 gap-2'} z-10 pointer-events-none flex flex-col items-start`}>
            {isPlaying && hud.autoRun && (
              <button
                type="button"
                onClick={() => engine?.cancelAutoRun()}
                className={`pointer-events-auto rounded bg-amber-500 text-black font-bold uppercase tracking-wider shadow cursor-pointer ${
                  compact ? 'px-2 py-0.5 text-[9px]' : 'px-2.5 py-1 text-[10px]'
                }`}
              >
                AUTO-RUN ON · TAP TO STOP
              </button>
            )}

            {/* Virtual Joystick (Active in Parachute + Playing) */}
            <div
              ref={joyContainerRef}
              className={`pointer-events-auto relative ${compact ? 'w-24 h-24' : 'w-32 h-32'} rounded-full bg-zinc-950/60 border-2 border-white/20 flex items-center justify-center touch-none`}
              onTouchStart={(e) => {
                const t = e.changedTouches[0];
                joyTouchId.current = t.identifier;
                updateJoystickFromPoint(t.clientX, t.clientY);
              }}
              onTouchMove={(e) => {
                for (let i = 0; i < e.changedTouches.length; i++) {
                  const t = e.changedTouches[i];
                  if (t.identifier === joyTouchId.current) {
                    updateJoystickFromPoint(t.clientX, t.clientY);
                  }
                }
              }}
              onTouchEnd={resetJoystick}
              onTouchCancel={resetJoystick}
              onMouseDown={(e) => {
                e.stopPropagation();
                updateJoystickFromPoint(e.clientX, e.clientY);
                const onMove = (me: MouseEvent) => updateJoystickFromPoint(me.clientX, me.clientY);
                const onUp = () => {
                  resetJoystick();
                  window.removeEventListener('mousemove', onMove);
                  window.removeEventListener('mouseup', onUp);
                };
                window.addEventListener('mousemove', onMove);
                window.addEventListener('mouseup', onUp);
              }}
            >
              <div
                className={`${compact ? 'w-9 h-9' : 'w-11 h-11'} rounded-full bg-amber-400/85 border-2 border-white shadow-md`}
                style={{
                  transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
                }}
              />
            </div>

            {isPlaying && (
              <div className={`bg-zinc-950/85 border border-white/15 rounded ${compact ? 'p-1.5 w-40' : 'p-2 w-56'}`}>
                <div className={`flex items-center justify-between ${compact ? 'text-[10px] mb-0.5' : 'text-[11px] mb-1'}`}>
                  <div className="flex items-center gap-1.5 font-mono-num">
                    <span className={hud.vestLevel > 0 ? 'text-sky-300 font-bold' : 'text-zinc-500'}>
                      V{hud.vestLevel}
                    </span>
                    <span className={hud.helmetLevel > 0 ? 'text-amber-300 font-bold' : 'text-zinc-500'}>
                      H{hud.helmetLevel}
                    </span>
                    <span className={hud.backpackLevel > 0 ? 'text-emerald-300 font-bold' : 'text-zinc-500'}>
                      BAG{hud.backpackLevel}
                    </span>
                  </div>
                  <span className="font-mono-num font-bold text-white">{hud.health} HP</span>
                </div>
                <div className="h-1 bg-zinc-800 rounded overflow-hidden mb-1">
                  <div className="h-full bg-amber-400" style={{ width: `${hud.energy}%` }} />
                </div>
                <div className={`${compact ? 'h-2 mb-1' : 'h-2.5 mb-1.5'} bg-zinc-800 rounded overflow-hidden`}>
                  <div
                    className={`h-full transition-all duration-100 ${
                      hud.health > 50 ? 'bg-emerald-400' : hud.health > 25 ? 'bg-amber-400' : 'bg-red-500'
                    }`}
                    style={{ width: `${hud.health}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[9px] font-mono-num text-zinc-400">
                  <span>BAG Lv.{hud.backpackLevel}</span>
                  <span className={hud.backpackUsed >= hud.backpackMax * 0.9 ? 'text-amber-300 font-bold' : ''}>
                    {hud.backpackUsed}/{hud.backpackMax}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Bottom-Center: Doors, Vehicles/Horses, Heals, Scopes & Weapon Slots */}
          {isPlaying && showCenterBar && (
            <div className={`fixed ${compact ? 'bottom-2 gap-1' : 'bottom-4 gap-2'} left-1/2 -translate-x-1/2 z-10 pointer-events-none flex flex-col items-center`}>
              {(hud.drivingVehicle || hud.nearbyVehicle || hud.nearbyDoor || hud.nearbyLoot.length > 0) && (
                <div className="pointer-events-auto flex flex-wrap justify-center gap-1 max-w-[340px]">
                  {hud.drivingVehicle && (
                    <button
                      type="button"
                      onClick={() => engine?.toggleVehicle()}
                      className={`${compact ? 'px-2 py-1 text-[10px]' : 'px-3.5 py-1.5 text-xs'} rounded bg-red-950/95 border border-red-400 font-bold text-red-200 hover:bg-red-500 hover:text-black flex items-center gap-1 cursor-pointer`}
                    >
                      <Car className="w-3.5 h-3.5" />
                      <span>[F] EXIT {hud.drivingVehicle.label.toUpperCase()}</span>
                    </button>
                  )}
                  {hud.nearbyVehicle && !hud.drivingVehicle && (
                    <button
                      type="button"
                      onClick={() => engine?.toggleVehicle()}
                      className={`${compact ? 'px-2 py-1 text-[10px]' : 'px-3.5 py-1.5 text-xs'} rounded bg-sky-950/95 border border-sky-400 font-bold text-sky-200 hover:bg-sky-400 hover:text-black flex items-center gap-1 cursor-pointer`}
                    >
                      <Car className="w-3.5 h-3.5" />
                      <span>
                        [F] {hud.nearbyVehicle.type === 'horse' ? 'RIDE' : 'DRIVE'}{' '}
                        {hud.nearbyVehicle.label.toUpperCase()}
                      </span>
                    </button>
                  )}
                  {hud.nearbyDoor && (
                    <button
                      type="button"
                      onClick={() => engine?.toggleNearestDoor()}
                      className={`${compact ? 'px-2 py-1 text-[10px]' : 'px-3 py-1 text-xs'} rounded bg-emerald-950/95 border border-emerald-400 font-bold text-emerald-300 hover:bg-emerald-500 hover:text-black flex items-center gap-1 cursor-pointer`}
                    >
                      <DoorOpen className="w-3.5 h-3.5" />
                      <span>[F] {hud.nearbyDoor.isOpen ? 'CLOSE DOOR' : 'OPEN DOOR'}</span>
                    </button>
                  )}
                  {hud.nearbyLoot.slice(0, compact ? 2 : 4).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => engine?.manualPickup(item.id)}
                      className={`${compact ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1 text-xs'} rounded bg-zinc-950/90 border border-amber-400/60 font-semibold text-amber-300 hover:bg-amber-500 hover:text-black flex items-center gap-1.5 cursor-pointer`}
                    >
                      {item.weaponId && <WeaponSprite id={item.weaponId} className="w-8 h-4" />}
                      {(item.category === 'medkit' || item.category === 'firstaid' || item.category === 'syringe' || item.category === 'bandage') && (
                        <MedSprite type={item.category} className="w-4 h-4" />
                      )}
                      <span>[F] {item.label}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Quick Heals with Real PUBG Item Textures (Med Kit, First Aid Kit, Syringe Injection, Bandage, Energy) */}
              <div className="pointer-events-auto flex items-center flex-wrap justify-center gap-1">
                <button
                  type="button"
                  onClick={() => engine?.useHeal('medkit')}
                  disabled={hud.medkits <= 0}
                  title="Med Kit [H] — Full 100 HP"
                  className={`${compact ? 'px-1.5 py-1 text-[10px]' : 'px-2 py-1 text-xs'} rounded bg-zinc-950/90 border border-white/15 flex items-center gap-1 text-zinc-100 disabled:opacity-40 hover:border-red-400 cursor-pointer`}
                >
                  <MedSprite type="medkit" className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
                  <span>{compact ? hud.medkits : `Med (${hud.medkits})`}</span>
                </button>
                <button
                  type="button"
                  onClick={() => engine?.useHeal('firstaid')}
                  disabled={hud.firstAidKits <= 0}
                  title="First Aid Kit [J] — Heals up to 85 HP"
                  className={`${compact ? 'px-1.5 py-1 text-[10px]' : 'px-2 py-1 text-xs'} rounded bg-zinc-950/90 border border-white/15 flex items-center gap-1 text-zinc-100 disabled:opacity-40 hover:border-orange-400 cursor-pointer`}
                >
                  <MedSprite type="firstaid" className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
                  <span>{compact ? hud.firstAidKits : `First Aid (${hud.firstAidKits})`}</span>
                </button>
                <button
                  type="button"
                  onClick={() => engine?.useHeal('syringe')}
                  disabled={hud.syringes <= 0}
                  title="Adrenaline Syringe [K] — 100 Boost + 25 HP"
                  className={`${compact ? 'px-1.5 py-1 text-[10px]' : 'px-2 py-1 text-xs'} rounded bg-zinc-950/90 border border-white/15 flex items-center gap-1 text-zinc-100 disabled:opacity-40 hover:border-rose-400 cursor-pointer`}
                >
                  <MedSprite type="syringe" className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
                  <span>{compact ? hud.syringes : `Syringe (${hud.syringes})`}</span>
                </button>
                <button
                  type="button"
                  onClick={() => engine?.useHeal('bandage')}
                  disabled={hud.bandages <= 0}
                  title="Bandage [B] — +15 HP"
                  className={`${compact ? 'px-1.5 py-1 text-[10px]' : 'px-2 py-1 text-xs'} rounded bg-zinc-950/90 border border-white/15 flex items-center gap-1 text-zinc-100 disabled:opacity-40 hover:border-emerald-400 cursor-pointer`}
                >
                  <MedSprite type="bandage" className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
                  <span>{compact ? hud.bandages : `Band (${hud.bandages})`}</span>
                </button>
                <button
                  type="button"
                  onClick={() => engine?.useHeal('energy')}
                  disabled={hud.energyDrinks <= 0}
                  title="Energy Drink [G]"
                  className={`${compact ? 'px-1.5 py-1 text-[10px]' : 'px-2 py-1 text-xs'} rounded bg-zinc-950/90 border border-white/15 flex items-center gap-1 text-zinc-200 disabled:opacity-40 hover:border-sky-400 cursor-pointer`}
                >
                  <Zap className="w-3.5 h-3.5 text-sky-400" />
                  <span>{hud.energyDrinks}</span>
                </button>

                {activeSpec?.canScope && (
                  <div className={`flex items-center gap-0.5 bg-zinc-950/85 border border-white/15 rounded ${compact ? 'p-0.5' : 'ml-1 p-1'}`}>
                    {hud.availableScopes.map((sc: ScopeLevel) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => engine?.cycleScope(sc)}
                        className={`${compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'} rounded font-mono-num font-bold cursor-pointer ${
                          hud.activeScope === sc
                            ? 'bg-amber-500 text-black'
                            : 'text-zinc-300 hover:text-white'
                        }`}
                      >
                        {sc === 1 ? '1x' : `${sc}x`}
                      </button>
                    ))}
                    {hud.availableGrips.length > 0 && (
                      <button
                        type="button"
                        onClick={() => engine?.cycleGrip()}
                        className={`${compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[10px]'} rounded font-mono-num font-bold cursor-pointer border ${
                          hud.activeGrip !== 'none'
                            ? 'bg-teal-500/25 border-teal-400 text-teal-200'
                            : 'border-white/15 text-zinc-400 hover:text-white'
                        }`}
                        title="Switch Foregrip"
                      >
                        {hud.activeGrip === 'vertical'
                          ? 'VG'
                          : hud.activeGrip === 'angled'
                            ? 'AG'
                            : 'GRIP'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* 5 Weapon Slots */}
              <div className="pointer-events-auto flex items-center gap-1">
                {[0, 1, 2, 3, 4].map((idx) => {
                  const inst =
                    idx === 4
                      ? hud.grenades > 0
                        ? { id: 'grenade' as const, ammoInMag: hud.grenades, attachedScope: 1 as const, attachedGrip: 'none' as const }
                        : null
                      : hud.slots[idx];
                  const spec = inst ? WEAPONS[inst.id] : null;
                  const active = hud.activeSlot === idx;
                  const reserve = spec && spec.ammoType !== 'none' ? hud.ammoReserve[spec.ammoType] : null;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => engine?.selectSlot(idx)}
                      className={`${compact ? 'min-w-[50px] max-w-[66px] px-1.5 py-1' : 'min-w-[82px] px-2.5 py-1.5'} rounded border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-amber-500/25 border-amber-400 text-white'
                          : 'bg-zinc-950/85 border-white/15 text-zinc-400 hover:border-white/30'
                      }`}
                    >
                      <div className={`flex items-center justify-between ${compact ? 'text-[9px]' : 'text-[10px]'}`}>
                        <span>{idx + 1}</span>
                        <div className="flex items-center gap-0.5">
                          {inst && inst.attachedGrip && inst.attachedGrip !== 'none' && (
                            <span className="text-teal-300 font-mono-num">
                              {inst.attachedGrip === 'vertical' ? 'VG' : 'AG'}
                            </span>
                          )}
                          {inst && spec?.canScope && (
                            <span className="text-amber-300 font-mono-num">{inst.attachedScope}x</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {inst && WEAPON_ICON_MAP[inst.id] && (
                          <WeaponSprite id={inst.id} className={compact ? 'w-9 h-4' : 'w-12 h-6'} />
                        )}
                        <div className={`${compact ? 'text-[10px]' : 'text-xs'} font-bold truncate text-white`}>
                          {spec ? spec.name : active ? (hud.isSwimming ? 'Swim' : 'Fists') : 'Empty'}
                        </div>
                      </div>
                      <div className={`${compact ? 'text-[9px]' : 'text-[11px]'} font-mono-num text-zinc-300 truncate`}>
                        {spec
                          ? spec.magSize > 0
                            ? `${inst!.ammoInMag}/${reserve ?? 0}`
                            : inst!.id === 'grenade'
                              ? `x${hud.grenades}`
                              : 'Melee'
                          : active
                            ? 'Loot'
                            : '—'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Bottom-Right: Action Buttons (PEEK L/R, VEHICLE, PRONE, CROUCH, JUMP, SCOPE, RELOAD, FIRE) */}
          {isPlaying && (
            <div className={`fixed ${compact ? 'bottom-2 right-2 gap-1.5' : 'bottom-4 right-4 gap-2'} z-10 pointer-events-auto flex flex-col items-end`}>
              {/* Narrow Fallback Prompts & Weapons only when effW < 540 */}
              {!showCenterBar && (
                <>
                  {(hud.drivingVehicle || hud.nearbyVehicle || hud.nearbyDoor || hud.nearbyLoot.length > 0) && (
                    <div className="flex flex-wrap justify-end gap-1 max-w-[200px]">
                      {hud.drivingVehicle && (
                        <button
                          type="button"
                          onClick={() => engine?.toggleVehicle()}
                          className="px-2 py-1 rounded bg-red-950/95 border border-red-400 text-[10px] font-bold text-red-200 flex items-center gap-1"
                        >
                          <Car className="w-3 h-3" />
                          <span>EXIT</span>
                        </button>
                      )}
                      {hud.nearbyVehicle && !hud.drivingVehicle && (
                        <button
                          type="button"
                          onClick={() => engine?.toggleVehicle()}
                          className="px-2 py-1 rounded bg-sky-950/95 border border-sky-400 text-[10px] font-bold text-sky-200 flex items-center gap-1"
                        >
                          <Car className="w-3 h-3" />
                          <span>{hud.nearbyVehicle.type === 'horse' ? 'RIDE' : 'DRIVE'}</span>
                        </button>
                      )}
                      {hud.nearbyDoor && (
                        <button
                          type="button"
                          onClick={() => engine?.toggleNearestDoor()}
                          className="px-2 py-1 rounded bg-emerald-950/95 border border-emerald-400 text-[10px] font-bold text-emerald-300 flex items-center gap-1"
                        >
                          <DoorOpen className="w-3 h-3" />
                          <span>{hud.nearbyDoor.isOpen ? 'CLOSE' : 'OPEN'}</span>
                        </button>
                      )}
                      {hud.nearbyLoot.slice(0, 2).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => engine?.manualPickup(item.id)}
                          className="px-2 py-1 rounded bg-zinc-950/90 border border-amber-400/70 text-[10px] font-bold text-amber-300"
                        >
                          + {item.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap justify-end items-center gap-1 max-w-[210px]">
                    {activeSpec?.canScope && (
                      <button
                        type="button"
                        disabled={hud.isSwimming}
                        onClick={() => engine?.cycleScope()}
                        className="px-1.5 py-1 rounded bg-zinc-950/85 border border-amber-400/60 text-[10px] font-bold text-amber-300 disabled:opacity-40"
                      >
                        {hud.activeScope}X
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (hud.medkits > 0) engine?.useHeal('medkit');
                        else if (hud.firstAidKits > 0) engine?.useHeal('firstaid');
                        else if (hud.syringes > 0) engine?.useHeal('syringe');
                        else if (hud.bandages > 0) engine?.useHeal('bandage');
                        else if (hud.energyDrinks > 0) engine?.useHeal('energy');
                      }}
                      disabled={hud.isSwimming || hud.medkits + hud.firstAidKits + hud.syringes + hud.bandages + hud.energyDrinks <= 0}
                      className="px-2 py-1 rounded bg-zinc-950/85 border border-white/20 text-[10px] font-bold text-emerald-300 disabled:opacity-40"
                    >
                      HEAL ({hud.medkits + hud.firstAidKits + hud.syringes + hud.bandages})
                    </button>
                    {[0, 1, 2, 3, 4].map((idx) => {
                      const inst = idx === 4 ? (hud.grenades > 0 ? { id: 'grenade' as const } : null) : hud.slots[idx];
                      if (!inst && idx !== hud.activeSlot) return null;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => engine?.selectSlot(idx)}
                          className={`px-1.5 py-1 rounded border text-[10px] font-bold ${
                            hud.activeSlot === idx
                              ? 'bg-amber-500 text-black border-amber-400'
                              : 'bg-zinc-950/85 text-white border-white/20'
                          }`}
                        >
                          {inst ? WEAPONS[inst.id].name : 'Fists'}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {/* Peek Left & Peek Right Row */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={hud.isSwimming}
                  onClick={() => engine?.togglePeek(-1)}
                  className={`${compact ? 'w-9 h-9' : 'w-11 h-11'} rounded-full border-2 flex items-center justify-center cursor-pointer disabled:opacity-35 ${
                    hud.peek === -1
                      ? 'bg-amber-500 text-black border-amber-300'
                      : 'bg-zinc-950/80 text-white border-white/25'
                  }`}
                  title="Peek Left (Q)"
                >
                  <CornerUpLeft className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                </button>
                <button
                  type="button"
                  disabled={hud.isSwimming}
                  onClick={() => engine?.togglePeek(1)}
                  className={`${compact ? 'w-9 h-9' : 'w-11 h-11'} rounded-full border-2 flex items-center justify-center cursor-pointer disabled:opacity-35 ${
                    hud.peek === 1
                      ? 'bg-amber-500 text-black border-amber-300'
                      : 'bg-zinc-950/80 text-white border-white/25'
                  }`}
                  title="Peek Right (E)"
                >
                  <CornerUpRight className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                </button>
              </div>

              {/* Action Buttons Grid (PRONE, CROUCH, JUMP, SCOPE, RELOAD, FIRE) */}
              <div className={`grid grid-cols-3 ${compact ? 'gap-1.5' : 'gap-2'} items-end`}>
                <button
                  type="button"
                  disabled={hud.isSwimming}
                  onClick={() => engine?.toggleProne()}
                  className={`${compact ? 'w-10 h-10 text-[8px]' : 'w-12 h-12 text-[10px]'} rounded-full border-2 font-bold flex items-center justify-center cursor-pointer disabled:opacity-35 ${
                    hud.isProne
                      ? 'bg-amber-500 text-black border-amber-300'
                      : 'bg-zinc-950/80 text-white border-white/25'
                  }`}
                  title="Prone (Z)"
                >
                  PRONE
                </button>

                <button
                  type="button"
                  disabled={hud.isSwimming}
                  onClick={() => engine?.toggleCrouch()}
                  className={`${compact ? 'w-10 h-10 text-[8px]' : 'w-12 h-12 text-[10px]'} rounded-full border-2 font-bold flex items-center justify-center cursor-pointer disabled:opacity-35 ${
                    hud.isCrouching
                      ? 'bg-amber-500 text-black border-amber-300'
                      : 'bg-zinc-950/80 text-white border-white/25'
                  }`}
                  title="Crouch (C)"
                >
                  CROUCH
                </button>

                <button
                  type="button"
                  disabled={hud.isSwimming}
                  onClick={() => engine?.triggerJump()}
                  className={`${compact ? 'w-10 h-10 text-[8px]' : 'w-12 h-12 text-[10px]'} rounded-full bg-zinc-950/80 border-2 border-white/25 text-white font-bold flex items-center justify-center cursor-pointer active:scale-95 disabled:opacity-35`}
                  title="Jump (Space)"
                >
                  JUMP
                </button>

                <button
                  type="button"
                  disabled={hud.isSwimming || !activeWeapon}
                  onClick={() => engine?.toggleAds()}
                  className={`${compact ? 'w-10 h-10' : 'w-12 h-12'} rounded-full border-2 flex flex-col items-center justify-center cursor-pointer disabled:opacity-35 ${
                    hud.isAds
                      ? 'bg-amber-500 text-black border-amber-300'
                      : 'bg-zinc-950/80 text-white border-white/25'
                  }`}
                  title="Scope On / Off (Right-Click / V)"
                >
                  <Crosshair className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                  <span className="text-[8px] font-bold leading-none mt-0.5">
                    {hud.isAds ? 'ON' : `${hud.activeScope}X`}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={hud.isSwimming || !activeWeapon}
                  onClick={() => engine?.startReload()}
                  className={`${compact ? 'w-10 h-10' : 'w-12 h-12'} rounded-full bg-zinc-950/80 border-2 border-white/25 text-white flex items-center justify-center cursor-pointer active:scale-95 disabled:opacity-35`}
                  title="Reload (R)"
                >
                  <RotateCw className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                </button>

                <button
                  type="button"
                  disabled={hud.isSwimming}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    if (!hud.isSwimming) engine?.setTouchFire(true);
                  }}
                  onMouseUp={() => engine?.setTouchFire(false)}
                  onMouseLeave={() => engine?.setTouchFire(false)}
                  onTouchStart={(e) => {
                    e.preventDefault();
                    if (!hud.isSwimming) engine?.setTouchFire(true);
                  }}
                  onTouchEnd={(e) => {
                    e.preventDefault();
                    engine?.setTouchFire(false);
                  }}
                  className={`${compact ? 'w-12 h-12 text-[10px]' : 'w-16 h-16 text-xs'} rounded-full border-2 font-display font-bold tracking-wider flex items-center justify-center ${
                    hud.isSwimming
                      ? 'bg-sky-950/80 border-sky-400/50 text-sky-300 cursor-not-allowed opacity-75'
                      : 'bg-gradient-to-br from-red-500 to-orange-600 border-amber-300 text-white shadow-[0_0_20px_rgba(239,68,68,0.55)] active:scale-90 transition-transform cursor-pointer'
                  }`}
                >
                  {hud.isSwimming ? 'SWIM' : activeWeapon ? 'FIRE' : 'PUNCH'}
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Desktop Pointer Lock Hint */}
      {isPlaying && !hud.pointerLocked && !hud.isPaused && !compact && (
        <div className="fixed bottom-1 left-1/2 -translate-x-1/2 text-[11px] text-zinc-300 bg-zinc-950/75 px-2.5 py-0.5 rounded pointer-events-none">
          Click to aim · WASD Move · Q/E Peek L/R · F Ride/Door/Loot · H/J/K/B/G Heal · Right-Click Scope · M Map
        </div>
      )}

      {/* Full Island Map Modal */}
      {showFullMap && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/85 flex items-center justify-center p-3">
          <div className="bg-zinc-950 border border-white/20 rounded-lg p-3 sm:p-4 max-w-2xl w-full max-h-[94%] overflow-y-auto flex flex-col items-center">
            <div className="w-full flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-amber-400" />
                <span className="font-display text-xs sm:text-base font-bold text-white uppercase tracking-wider">
                  {hud.mapId === 'snow' ? 'Vikendi Snow' : 'Erangel Valley'} — Tactical Map
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowFullMap(false)}
                className="p-1.5 rounded bg-zinc-900 text-zinc-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <canvas
              ref={fullMapRef}
              width={540}
              height={540}
              className={`${compact ? 'w-[220px] h-[220px]' : 'w-full max-w-[500px] aspect-square'} rounded border border-white/15`}
            />
            <div className="mt-2 flex flex-wrap justify-center gap-3 text-[10px] sm:text-[11px] text-zinc-400">
              <span>Yellow Arrow: You</span>
              <span className="text-emerald-400">Green Dots: Squadmates</span>
              <span className="text-blue-400">Blue Circle: Blue Zone</span>
              <span className="text-white">White Circle: Safe Zone</span>
            </div>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {hud.isPaused && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-white/20 rounded-lg p-5 sm:p-6 max-w-sm w-full max-h-[92%] overflow-y-auto text-center space-y-3">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-amber-400 uppercase tracking-wider">
              Match Paused
            </h2>
            <p className="text-xs text-zinc-400">
              {hud.alive} Alive · {hud.kills} Eliminations · {hud.currentPoi}
            </p>
            <div className="pt-2 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => engine?.togglePause(false)}
                className="w-full py-2.5 rounded bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm uppercase cursor-pointer"
              >
                Resume Match
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                className="w-full py-2.5 rounded bg-zinc-900 border border-white/15 text-white text-sm font-semibold cursor-pointer"
              >
                {muted ? 'Unmute Sound' : 'Mute Sound'}
              </button>
              <button
                type="button"
                onClick={onQuitToLobby}
                className="w-full py-2.5 rounded bg-red-950/70 border border-red-500/40 text-red-200 hover:bg-red-900/70 text-sm font-semibold cursor-pointer"
              >
                Leave Match to Lobby
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Microphone Permission Modal */}
      {showMicPrompt && (
        <div className="pointer-events-auto fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border-2 border-amber-400/60 rounded-xl p-5 max-w-xs sm:max-w-sm w-full max-h-[92%] overflow-y-auto text-center space-y-3 shadow-[0_0_32px_rgba(245,158,11,0.25)]">
            <div className="mx-auto w-12 h-12 rounded-full bg-amber-500/15 border border-amber-400/60 flex items-center justify-center">
              {micPromptState === 'denied' || micPromptState === 'unavailable' ? (
                <MicOff className="w-6 h-6 text-red-400" />
              ) : (
                <Mic className="w-6 h-6 text-amber-400" />
              )}
            </div>
            <h3 className="font-display text-base sm:text-lg font-bold text-white uppercase tracking-wider">
              {micPromptState === 'denied'
                ? 'Mic Permission Blocked'
                : micPromptState === 'unavailable'
                  ? 'Microphone Unavailable'
                  : 'Microphone Permission'}
            </h3>
            <p className="text-xs text-zinc-300 leading-relaxed">
              {micPromptDetail ||
                'Voice mic on karne ke liye PUBG AIM ko aapke microphone ki permission chahiye.'}
            </p>
            <div className="pt-1 flex flex-col gap-2">
              {micPromptState !== 'unavailable' && (
                <button
                  type="button"
                  disabled={micPromptState === 'requesting'}
                  onClick={() => requestAndStartMic('team')}
                  className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-black font-bold text-sm uppercase tracking-wider cursor-pointer"
                >
                  {micPromptState === 'requesting'
                    ? 'Requesting...'
                    : micPromptState === 'denied'
                      ? 'Try Again'
                      : 'Allow Mic'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowMicPrompt(false);
                  if (micPromptState === 'ask') setMicError('');
                }}
                className="w-full py-2 rounded-lg bg-zinc-900 border border-white/15 text-zinc-300 hover:text-white text-xs font-semibold uppercase tracking-wider cursor-pointer"
              >
                {micPromptState === 'ask' ? "Don't Allow" : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
