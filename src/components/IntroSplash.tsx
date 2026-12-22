import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import { DEVICE_LOGIN_ACCOUNTS } from '../game/constants';

export type IntroStage = 'studio' | 'download' | 'login' | 'lobbyLoad';

interface IntroSplashProps {
  loadProgress: number;
  initialStage?: IntroStage;
  isLoggedIn: boolean;
  playerName: string;
  onLogin: (provider: 'google' | 'facebook' | 'whatsapp', accountName: string, accountHandle: string) => void;
  onChangeName: (name: string) => void;
  onStudioComplete?: () => void;
  onComplete: () => void;
}

export const IntroSplash: React.FC<IntroSplashProps> = ({
  loadProgress,
  initialStage = 'studio',
  isLoggedIn,
  playerName,
  onLogin,
  onChangeName,
  onStudioComplete,
  onComplete,
}) => {
  const [stage, setStage] = useState<IntroStage>(initialStage);
  const [resPct, setResPct] = useState(0);
  const [sndPct, setSndPct] = useState(0);
  const [selectedProvider, setSelectedProvider] = useState<'google' | 'facebook' | 'whatsapp' | null>(null);
  const [lobbyPct, setLobbyPct] = useState(0);
  const [nameInput, setNameInput] = useState(playerName || 'Tariq');
  const introPlayedRef = useRef(false);

  // Sync external initialStage changes (e.g., on Logout)
  useEffect(() => {
    setStage(initialStage);
    if (initialStage === 'login') {
      setSelectedProvider(null);
      setLobbyPct(0);
    }
  }, [initialStage]);

  // Stage 1: Black screen, ONLY white "Ninja Studio" + smaller "Tariq Sheikh" for 4 seconds
  useEffect(() => {
    if (stage !== 'studio') return;

    const tryPlayIntro = () => {
      if (introPlayedRef.current) return;
      soundEngine.unlock();
      soundEngine.playNinjaIntroSound();
      introPlayedRef.current = true;
    };
    tryPlayIntro();
    window.addEventListener('pointerdown', tryPlayIntro, { once: true });
    window.addEventListener('keydown', tryPlayIntro, { once: true });

    const timer = window.setTimeout(() => {
      onStudioComplete?.();
      setStage('download');
    }, 4000);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', tryPlayIntro);
      window.removeEventListener('keydown', tryPlayIntro);
    };
  }, [stage, onStudioComplete]);

  // Stage 2: Sequential Resource Download Line (0->100%) then Sound Download Line (0->100%)
  useEffect(() => {
    if (stage !== 'download') return;
    let raf = 0;
    const start = performance.now();

    const step = (now: number) => {
      const elapsed = now - start;
      const r = Math.min(100, (elapsed / 2100) * 100);
      const s = elapsed > 2100 ? Math.min(100, ((elapsed - 2100) / 1800) * 100) : 0;
      setResPct(Math.round(r));
      setSndPct(Math.round(s));

      if (r < 100 || s < 100 || loadProgress < 100) {
        raf = requestAnimationFrame(step);
      } else {
        window.setTimeout(() => {
          setStage(isLoggedIn ? 'lobbyLoad' : 'login');
        }, 350);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [stage, loadProgress, isLoggedIn]);

  // Stage 4: Lobby loading bar 0% -> 100% with numeric % underneath
  useEffect(() => {
    if (stage !== 'lobbyLoad') return;
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const pct = Math.min(100, ((now - start) / 2200) * 100);
      setLobbyPct(Math.round(pct));
      if (pct < 100) {
        raf = requestAnimationFrame(step);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [stage]);

  const handleSelectAccount = (
    provider: 'google' | 'facebook' | 'whatsapp',
    acct: { name: string; handle: string }
  ) => {
    soundEngine.unlock();
    soundEngine.playPickup();
    onLogin(provider, acct.name, acct.handle);
    if (!nameInput.trim()) {
      setNameInput(acct.name.split(' ')[0]);
    }
    setLobbyPct(0);
    setStage('lobbyLoad');
  };

  const handleEnterLobby = () => {
    if (lobbyPct < 100) return;
    const cleanName = nameInput.trim() || 'Tariq';
    onChangeName(cleanName);
    soundEngine.unlock();
    soundEngine.playPubgTitleSound();
    onComplete();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center overflow-hidden select-none">
      {/* STAGE 1: 10 SECONDS BLACK BACKGROUND, ONLY WHITE NINJA STUDIO + SMALLER TARIQ SHEIKH */}
      {stage === 'studio' && (
        <div className="flex flex-col items-center justify-center text-center px-6 animate-ninja-intro">
          <h1 className="font-display text-4xl sm:text-6xl font-bold tracking-[0.22em] text-white uppercase">
            Ninja Studio
          </h1>
          <p className="mt-3 text-xs sm:text-sm tracking-[0.3em] text-white/85 font-medium">
            Tariq Sheikh
          </p>
        </div>
      )}

      {/* STAGE 2: LEVEL-3 HELMET ON UAZ + RESOURCE LINE + SOUND LINE */}
      {stage === 'download' && (
        <div className="relative w-full h-full flex flex-col justify-end py-4 sm:pb-12 px-4 sm:px-12 overflow-y-auto">
          <img
            src="/src/assets/images/uaz_helmet_loading_1796184335421.jpg"
            alt="Soldier with Level 3 Helmet on UAZ"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-black/30" />

          <div className="relative z-10 max-w-xl w-full mx-auto mt-auto space-y-2.5 sm:space-y-4">
            <div className="flex flex-col items-center text-center mb-1 sm:mb-2">
              <img
                src="/src/assets/images/pubg_aim_logo_1796349778805.jpg"
                alt="PUBG AIM Logo"
                referrerPolicy="no-referrer"
                className="w-12 h-12 sm:w-20 sm:h-20 rounded-lg object-cover border-2 border-amber-400 shadow-lg mb-1.5 sm:mb-2"
              />
              <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-[0.16em] text-amber-400 uppercase drop-shadow">
                PUBG AIM
              </h2>
            </div>

            {/* Line 1: Resources */}
            <div>
              <div className="flex justify-between text-xs font-semibold text-zinc-200 mb-1">
                <span>Downloading Resources...</span>
                <span className="font-mono-num text-amber-400">{resPct}%</span>
              </div>
              <div className="w-full h-2.5 bg-zinc-900/90 border border-white/15 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-600 to-amber-400 transition-all duration-75"
                  style={{ width: `${resPct}%` }}
                />
              </div>
            </div>

            {/* Line 2: Sounds */}
            <div>
              <div className="flex justify-between text-xs font-semibold text-zinc-200 mb-1">
                <span>Downloading Sounds...</span>
                <span className="font-mono-num text-sky-400">{sndPct}%</span>
              </div>
              <div className="w-full h-2.5 bg-zinc-900/90 border border-white/15 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-sky-600 to-sky-400 transition-all duration-75"
                  style={{ width: `${sndPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STAGE 3: SOCIAL LOGIN (GOOGLE / FACEBOOK / WHATSAPP -> DEVICE ACCOUNTS) */}
      {stage === 'login' && (
        <div className="relative w-full h-full flex flex-col items-center py-3 px-4 overflow-y-auto">
          <img
            src="/src/assets/images/uaz_helmet_loading_1796184335421.jpg"
            alt="Login Background"
            referrerPolicy="no-referrer"
            className="fixed inset-0 w-full h-full object-cover pointer-events-none"
          />
          <div className="fixed inset-0 bg-black/75 pointer-events-none" />

          <div className="relative z-10 my-auto w-full max-w-md bg-zinc-950/92 border border-white/15 rounded-lg p-4 sm:p-6 shadow-2xl">
            <div className="flex justify-center mb-2">
              <img
                src="/src/assets/images/pubg_aim_logo_1796349778805.jpg"
                alt="PUBG AIM Logo"
                referrerPolicy="no-referrer"
                className="w-11 h-11 sm:w-14 sm:h-14 rounded-lg object-cover border-2 border-amber-400/80 shadow"
              />
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-amber-400 tracking-wider uppercase text-center">
              PUBG AIM LOGIN
            </h2>
            <p className="text-xs text-zinc-400 text-center mt-0.5 mb-3 sm:mb-5">
              Sign in to sync your squad, skins & rank
            </p>

            {!selectedProvider ? (
              <div className="space-y-2 sm:space-y-3">
                <button
                  type="button"
                  onClick={() => setSelectedProvider('google')}
                  className="w-full py-2.5 sm:py-3 px-4 rounded bg-white hover:bg-zinc-100 text-zinc-900 font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 cursor-pointer transition-colors"
                >
                  <span className="font-extrabold text-red-600">G</span>
                  <span>Continue with Google</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedProvider('facebook')}
                  className="w-full py-2.5 sm:py-3 px-4 rounded bg-[#1877F2] hover:bg-[#166fe5] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 cursor-pointer transition-colors"
                >
                  <span className="font-extrabold">f</span>
                  <span>Continue with Facebook</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedProvider('whatsapp')}
                  className="w-full py-2.5 sm:py-3 px-4 rounded bg-[#25D366] hover:bg-[#22c35e] text-black font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 cursor-pointer transition-colors"
                >
                  <span className="font-extrabold">WA</span>
                  <span>Continue with WhatsApp</span>
                </button>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                    Choose {selectedProvider} Account on Device
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedProvider(null)}
                    className="text-xs text-zinc-400 hover:text-white underline cursor-pointer"
                  >
                    Back
                  </button>
                </div>

                <div className="space-y-2">
                  {DEVICE_LOGIN_ACCOUNTS[selectedProvider].map((acct) => (
                    <button
                      key={acct.handle}
                      type="button"
                      onClick={() => handleSelectAccount(selectedProvider, acct)}
                      className="w-full flex items-center gap-3 p-3 rounded bg-zinc-900 hover:bg-zinc-800 border border-white/10 hover:border-amber-400/60 text-left transition-colors cursor-pointer"
                    >
                      <div className="w-9 h-9 rounded-full bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-300 font-bold text-sm">
                        {acct.name[0]}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-white truncate">{acct.name}</div>
                        <div className="text-xs text-zinc-400 truncate">{acct.handle}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* STAGE 4: DUO M416 + SCAR-L BACKGROUND + LOBBY LOADING BAR WITH % + NAME INPUT */}
      {stage === 'lobbyLoad' && (
        <div className="relative w-full h-full flex flex-col py-3 sm:pb-10 px-4 sm:px-6 overflow-y-auto">
          <img
            src="/src/assets/images/duo_m416_scarl_1796184335120.jpg"
            alt="Soldiers with M416 and SCAR-L"
            referrerPolicy="no-referrer"
            className="fixed inset-0 w-full h-full object-cover pointer-events-none"
          />
          <div className="fixed inset-0 bg-gradient-to-t from-black/95 via-black/35 to-black/25 pointer-events-none" />

          <div className="relative z-10 max-w-lg w-full mx-auto mt-auto mb-auto sm:mb-0 bg-zinc-950/88 border border-white/15 rounded-lg p-4 sm:p-5 space-y-3 sm:space-y-4">
            <div>
              <label
                htmlFor="intro-player-name"
                className="block text-xs font-semibold uppercase tracking-wider text-amber-400 mb-1.5"
              >
                Enter Your Player Name
              </label>
              <input
                id="intro-player-name"
                type="text"
                maxLength={16}
                value={nameInput}
                onChange={(e) => {
                  setNameInput(e.target.value);
                  onChangeName(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && lobbyPct >= 100) {
                    handleEnterLobby();
                  }
                }}
                placeholder="Enter Player Name..."
                className="w-full px-3.5 py-2.5 rounded bg-zinc-900 border border-white/20 focus:border-amber-400 text-white font-semibold text-sm outline-none"
              />
            </div>

            {/* Loading bar toward Lobby with numeric % underneath */}
            <div>
              <div className="w-full h-3 bg-zinc-900 border border-amber-500/35 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-600 via-amber-400 to-yellow-300 transition-all duration-75"
                  style={{ width: `${lobbyPct}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-xs font-mono-num text-amber-300">
                <span>LOADING LOBBY</span>
                <span>{lobbyPct}%</span>
              </div>
            </div>

            <button
              type="button"
              disabled={lobbyPct < 100}
              onClick={handleEnterLobby}
              className="w-full py-3 rounded bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:opacity-40 text-black font-display font-bold text-sm tracking-[0.18em] uppercase cursor-pointer transition-all"
            >
              {lobbyPct >= 100 ? 'ENTER LOBBY' : `PREPARING LOBBY (${lobbyPct}%)`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
