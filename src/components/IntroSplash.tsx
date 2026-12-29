import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import { DEVICE_LOGIN_ACCOUNTS } from '../game/constants';

export type IntroStage = 'studio' | 'download' | 'login' | 'lobbyLoad';

type LoginProvider = 'google' | 'facebook' | 'guest' | 'whatsapp';
type AccountEntry = { name: string; handle: string };

const SAVED_ACCOUNTS_KEY = 'pubg_aim_saved_accounts_v1';
const GUEST_ACCOUNT_KEY = 'pubg_aim_guest_account_v1';

function loadSavedCustomAccounts(): Record<'google' | 'facebook', AccountEntry[]> {
  try {
    const raw = localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return { google: [], facebook: [] };
    const parsed = JSON.parse(raw) as Partial<Record<'google' | 'facebook', AccountEntry[]>>;
    return {
      google: Array.isArray(parsed.google) ? parsed.google : [],
      facebook: Array.isArray(parsed.facebook) ? parsed.facebook : [],
    };
  } catch {
    return { google: [], facebook: [] };
  }
}

function getOrCreateGuestAccount(): AccountEntry {
  try {
    const raw = localStorage.getItem(GUEST_ACCOUNT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AccountEntry;
      if (parsed?.name && parsed?.handle) return parsed;
    }
  } catch {}
  const suffix = String(Math.floor(100000 + Math.random() * 900000));
  const guest: AccountEntry = {
    name: `Guest_${suffix.slice(-4)}`,
    handle: `guest_${suffix}@pubgaim.local`,
  };
  try {
    localStorage.setItem(GUEST_ACCOUNT_KEY, JSON.stringify(guest));
  } catch {}
  return guest;
}

interface IntroSplashProps {
  loadProgress: number;
  initialStage?: IntroStage;
  isLoggedIn: boolean;
  playerName: string;
  onLogin: (provider: LoginProvider, accountName: string, accountHandle: string) => void;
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
  const [selectedProvider, setSelectedProvider] = useState<'google' | 'facebook' | null>(null);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [policyModal, setPolicyModal] = useState<'privacy' | 'terms' | null>(null);
  const [customAccounts, setCustomAccounts] = useState<Record<'google' | 'facebook', AccountEntry[]>>(
    () => loadSavedCustomAccounts()
  );
  const [showAddForm, setShowAddForm] = useState(false);
  const [newAcctName, setNewAcctName] = useState('');
  const [newAcctHandle, setNewAcctHandle] = useState('');
  const [addAcctError, setAddAcctError] = useState<string | null>(null);
  const [lobbyPct, setLobbyPct] = useState(0);
  const [nameInput, setNameInput] = useState(playerName || 'Tariq');
  const introPlayedRef = useRef(false);

  // Sync external initialStage changes (e.g., on Logout)
  useEffect(() => {
    setStage(initialStage);
    if (initialStage === 'login') {
      setSelectedProvider(null);
      setShowAddForm(false);
      setConsentError(null);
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
    }, 4700);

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

  const requirePermissions = (): boolean => {
    if (!acceptedPrivacy || !acceptedTerms) {
      setConsentError('Please tick both Privacy Policy & User Agreement checkboxes first.');
      soundEngine.playPickup();
      return false;
    }
    setConsentError(null);
    return true;
  };

  const handleOpenProvider = (provider: 'google' | 'facebook') => {
    if (!requirePermissions()) return;
    setShowAddForm(false);
    setAddAcctError(null);
    setNewAcctName('');
    setNewAcctHandle('');
    setSelectedProvider(provider);
  };

  const handleGuestLogin = () => {
    if (!requirePermissions()) return;
    const guest = getOrCreateGuestAccount();
    handleSelectAccount('guest', guest);
  };

  const handleSelectAccount = (
    provider: LoginProvider,
    acct: AccountEntry
  ) => {
    soundEngine.unlock();
    soundEngine.playPickup();
    onLogin(provider, acct.name, acct.handle);
    setNameInput(provider === 'guest' ? acct.name : acct.name.split(' ')[0] || acct.name);
    setLobbyPct(0);
    setStage('lobbyLoad');
  };

  const handleAddCustomAccount = () => {
    if (!selectedProvider) return;
    const cleanName = newAcctName.trim();
    const cleanHandle = newAcctHandle.trim();
    if (!cleanName) {
      setAddAcctError('Enter account display name.');
      return;
    }
    if (!cleanHandle) {
      setAddAcctError(selectedProvider === 'google' ? 'Enter Gmail address.' : 'Enter Facebook name or ID.');
      return;
    }
    const handle =
      selectedProvider === 'google' && !cleanHandle.includes('@')
        ? `${cleanHandle}@gmail.com`
        : cleanHandle;
    const entry: AccountEntry = { name: cleanName, handle };
    const nextList = [
      entry,
      ...customAccounts[selectedProvider].filter((a) => a.handle.toLowerCase() !== handle.toLowerCase()),
    ].slice(0, 8);
    const updated = { ...customAccounts, [selectedProvider]: nextList };
    setCustomAccounts(updated);
    try {
      localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(updated));
    } catch {}
    handleSelectAccount(selectedProvider, entry);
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
      {/* STAGE 1: BLACK BACKGROUND, WHITE "X DANGER STUDIO" SEQUENTIAL LETTER SHINE */}
      {stage === 'studio' && (
        <div className="flex flex-col items-center justify-center text-center px-6 animate-danger-intro">
          <h1
            className="font-display text-3xl sm:text-6xl font-bold tracking-[0.18em] text-white uppercase flex flex-wrap items-center justify-center gap-x-[0.06em]"
            aria-label="X DANGER STUDIO"
          >
            {(() => {
              const title = 'X DANGER STUDIO';
              let letterIdx = 0;
              return title.split('').map((ch, i) => {
                if (ch === ' ') {
                  return <span key={`sp-${i}`} className="inline-block w-3 sm:w-6" aria-hidden="true" />;
                }
                const delay = 0.22 + letterIdx * 0.27;
                letterIdx++;
                return (
                  <span
                    key={`ch-${i}`}
                    className="animate-danger-letter"
                    style={{ animationDelay: `${delay.toFixed(2)}s` }}
                  >
                    {ch}
                  </span>
                );
              });
            })()}
          </h1>
          <p className="mt-4 text-xs sm:text-sm tracking-[0.3em] text-white/85 font-medium">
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

      {/* STAGE 3: PUBG-STYLE LOGIN (GOOGLE / FACEBOOK / GUEST + 2 REQUIRED PERMISSIONS) */}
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
            <p className="text-xs text-zinc-400 text-center mt-0.5 mb-3 sm:mb-4">
              Sign in with Google, Facebook or Guest to play
            </p>

            {!selectedProvider ? (
              <div className="space-y-3">
                <div className="space-y-2 sm:space-y-2.5">
                  <button
                    type="button"
                    onClick={() => handleOpenProvider('google')}
                    className={`w-full py-2.5 sm:py-3 px-4 rounded bg-white hover:bg-zinc-100 text-zinc-900 font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 cursor-pointer transition-all ${
                      !acceptedPrivacy || !acceptedTerms ? 'opacity-65' : ''
                    }`}
                  >
                    <span className="font-extrabold text-red-600 text-base leading-none">G</span>
                    <span>Continue with Google</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenProvider('facebook')}
                    className={`w-full py-2.5 sm:py-3 px-4 rounded bg-[#1877F2] hover:bg-[#166fe5] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 cursor-pointer transition-all ${
                      !acceptedPrivacy || !acceptedTerms ? 'opacity-65' : ''
                    }`}
                  >
                    <span className="font-extrabold text-base leading-none">f</span>
                    <span>Continue with Facebook</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleGuestLogin}
                    className={`w-full py-2.5 sm:py-3 px-4 rounded bg-zinc-800 hover:bg-zinc-700 border border-white/20 text-zinc-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 cursor-pointer transition-all ${
                      !acceptedPrivacy || !acceptedTerms ? 'opacity-65' : ''
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-amber-400/20 border border-amber-400/60 text-amber-300 text-[11px] font-black flex items-center justify-center">
                      ?
                    </span>
                    <span>Guest Login</span>
                  </button>
                </div>

                {/* 2 REQUIRED PERMISSIONS LIKE PUBG MOBILE */}
                <div
                  className={`mt-3 pt-3 border-t space-y-2 rounded transition-colors ${
                    consentError ? 'border-red-500/70 bg-red-950/25 p-2.5' : 'border-white/10'
                  }`}
                >
                  <label className="flex items-start gap-2.5 text-[11px] sm:text-xs text-zinc-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptedPrivacy}
                      onChange={(e) => {
                        setAcceptedPrivacy(e.target.checked);
                        if (e.target.checked && acceptedTerms) setConsentError(null);
                      }}
                      className="mt-0.5 w-4 h-4 accent-amber-400 cursor-pointer shrink-0"
                    />
                    <span>
                      I have read and agree to the{' '}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          setPolicyModal('privacy');
                        }}
                        className="text-amber-400 hover:text-amber-300 underline font-semibold cursor-pointer"
                      >
                        Privacy Policy
                      </button>
                      .
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 text-[11px] sm:text-xs text-zinc-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => {
                        setAcceptedTerms(e.target.checked);
                        if (e.target.checked && acceptedPrivacy) setConsentError(null);
                      }}
                      className="mt-0.5 w-4 h-4 accent-amber-400 cursor-pointer shrink-0"
                    />
                    <span>
                      I have read and agree to the{' '}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          setPolicyModal('terms');
                        }}
                        className="text-amber-400 hover:text-amber-300 underline font-semibold cursor-pointer"
                      >
                        User Agreement & Account Policy
                      </button>
                      .
                    </span>
                  </label>

                  {consentError && (
                    <p className="text-[11px] font-semibold text-red-400 pt-0.5">{consentError}</p>
                  )}
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                    Choose {selectedProvider === 'google' ? 'Google' : 'Facebook'} Account
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProvider(null);
                      setShowAddForm(false);
                    }}
                    className="text-xs text-zinc-400 hover:text-white underline cursor-pointer"
                  >
                    Back
                  </button>
                </div>

                {!showAddForm ? (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                    {[
                      ...customAccounts[selectedProvider],
                      ...DEVICE_LOGIN_ACCOUNTS[selectedProvider].filter(
                        (d) =>
                          !customAccounts[selectedProvider].some(
                            (c) => c.handle.toLowerCase() === d.handle.toLowerCase()
                          )
                      ),
                    ].map((acct) => (
                      <button
                        key={acct.handle}
                        type="button"
                        onClick={() => handleSelectAccount(selectedProvider, acct)}
                        className="w-full flex items-center gap-3 p-3 rounded bg-zinc-900 hover:bg-zinc-800 border border-white/10 hover:border-amber-400/60 text-left transition-colors cursor-pointer"
                      >
                        <div
                          className={`w-9 h-9 rounded-full border flex items-center justify-center font-bold text-sm shrink-0 ${
                            selectedProvider === 'google'
                              ? 'bg-red-500/20 border-red-400/50 text-red-300'
                              : 'bg-blue-500/20 border-blue-400/50 text-blue-300'
                          }`}
                        >
                          {acct.name[0]?.toUpperCase() || 'P'}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-bold text-white truncate">{acct.name}</div>
                          <div className="text-xs text-zinc-400 truncate">{acct.handle}</div>
                        </div>
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={() => {
                        setShowAddForm(true);
                        setAddAcctError(null);
                      }}
                      className="w-full p-2.5 rounded border border-dashed border-amber-400/50 hover:border-amber-300 text-amber-300 hover:text-amber-200 text-xs font-bold cursor-pointer transition-colors"
                    >
                      + Use another {selectedProvider === 'google' ? 'Google' : 'Facebook'} account
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                        Account Name
                      </label>
                      <input
                        type="text"
                        maxLength={24}
                        value={newAcctName}
                        onChange={(e) => setNewAcctName(e.target.value)}
                        placeholder={selectedProvider === 'google' ? 'e.g. Tariq Sheikh' : 'e.g. Tariq Gaming'}
                        className="w-full px-3 py-2 rounded bg-zinc-900 border border-white/20 focus:border-amber-400 text-white text-sm outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                        {selectedProvider === 'google' ? 'Gmail Address' : 'Facebook Username / ID'}
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={newAcctHandle}
                        onChange={(e) => setNewAcctHandle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleAddCustomAccount();
                        }}
                        placeholder={
                          selectedProvider === 'google' ? 'example@gmail.com' : 'fb.com/your.id'
                        }
                        className="w-full px-3 py-2 rounded bg-zinc-900 border border-white/20 focus:border-amber-400 text-white text-sm outline-none"
                      />
                    </div>
                    {addAcctError && <p className="text-[11px] text-red-400 font-semibold">{addAcctError}</p>}
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowAddForm(false)}
                        className="flex-1 py-2 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleAddCustomAccount}
                        className="flex-1 py-2 rounded bg-amber-400 hover:bg-amber-300 text-black text-xs font-bold cursor-pointer"
                      >
                        Add & Sign In
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* POLICY / USER AGREEMENT MODAL */}
          {policyModal && (
            <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
              <div className="bg-zinc-950 border border-amber-400/50 rounded-lg max-w-md w-full p-5 space-y-3 shadow-2xl">
                <h3 className="font-display text-lg font-bold text-amber-400 uppercase">
                  {policyModal === 'privacy' ? 'Privacy Policy' : 'User Agreement & Account Policy'}
                </h3>
                <div className="text-xs text-zinc-300 leading-relaxed space-y-2 max-h-56 overflow-y-auto pr-1">
                  {policyModal === 'privacy' ? (
                    <>
                      <p>
                        PUBG AIM stores your player profile, generated UID, friend list, skins, rank points,
                        and saved login accounts locally on your device so your progress persists between sessions.
                      </p>
                      <p>
                        We do not read your device&apos;s private passwords or share your personal details with third parties.
                      </p>
                    </>
                  ) : (
                    <>
                      <p>
                        By signing in with Google, Facebook, or Guest mode, you agree to play fairly, respect other
                        players, and keep your UID and friend invites friendly and safe.
                      </p>
                      <p>
                        Guest accounts stay saved in this browser until site storage is cleared. Use a named Google
                        or Facebook account entry to switch accounts or add friends by UID.
                      </p>
                    </>
                  )}
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPolicyModal(null)}
                    className="px-4 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (policyModal === 'privacy') setAcceptedPrivacy(true);
                      else setAcceptedTerms(true);
                      if (
                        (policyModal === 'privacy' && acceptedTerms) ||
                        (policyModal === 'terms' && acceptedPrivacy)
                      ) {
                        setConsentError(null);
                      }
                      setPolicyModal(null);
                    }}
                    className="px-4 py-1.5 rounded bg-amber-400 hover:bg-amber-300 text-black text-xs font-bold cursor-pointer"
                  >
                    Agree
                  </button>
                </div>
              </div>
            </div>
          )}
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
