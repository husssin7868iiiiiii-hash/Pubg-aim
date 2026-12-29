import { WeaponId } from './types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private planeGain: GainNode | null = null;
  private planeOsc: OscillatorNode | null = null;
  private windGain: GainNode | null = null;
  private windSrc: AudioBufferSourceNode | null = null;
  private lastZoneBeep = 0;
  private lobbyMusicTimer: number | null = null;
  private lobbyMusicStep = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock() {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (m) {
      this.stopAmbientLoops();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public playNinjaIntroSound() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Cinematic sub-bass impact
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(36, now + 1.8);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.45, now + 0.08);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 2.4);
    sub.connect(subGain).connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 2.5);

    // Golden harmonic swell (D2 - A2 - D3 - F#3)
    const freqs = [146.83, 220.0, 293.66, 369.99];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f * 0.98, now);
      osc.frequency.linearRampToValueAtTime(f, now + 1.2);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(300, now);
      filter.frequency.exponentialRampToValueAtTime(2400, now + 1.4);
      filter.frequency.exponentialRampToValueAtTime(500, now + 2.8);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.7);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.9);

      osc.connect(filter).connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 3.0);
    });

    // Metallic katana shimmer chime
    const chime = ctx.createOscillator();
    const chimeGain = ctx.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(1760, now + 0.35);
    chime.frequency.exponentialRampToValueAtTime(2349.3, now + 0.5);
    chimeGain.gain.setValueAtTime(0.001, now + 0.35);
    chimeGain.gain.linearRampToValueAtTime(0.08, now + 0.42);
    chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
    chime.connect(chimeGain).connect(ctx.destination);
    chime.start(now + 0.35);
    chime.stop(now + 1.9);
  }

  public playPubgTitleSound() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Dramatic action drum + brass chord
    const impact = ctx.createOscillator();
    const impGain = ctx.createGain();
    impact.type = 'triangle';
    impact.frequency.setValueAtTime(160, now);
    impact.frequency.exponentialRampToValueAtTime(40, now + 0.45);
    impGain.gain.setValueAtTime(0.5, now);
    impGain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    impact.connect(impGain).connect(ctx.destination);
    impact.start(now);
    impact.stop(now + 0.85);

    [110, 164.81, 220, 329.63].forEach((freq) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const f = ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      f.type = 'lowpass';
      f.frequency.setValueAtTime(1800, now);
      f.frequency.exponentialRampToValueAtTime(420, now + 1.6);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.08, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.7);
      osc.connect(f).connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.75);
    });
  }

  public playGunshot(weaponId: WeaponId, distance = 0) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    if (distance > 350) return;

    const atten = Math.max(0.04, 1 - distance / 350);
    const now = ctx.currentTime;

    if (weaponId === 'pan') {
      this.playPanClang(atten);
      return;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';

    const gain = ctx.createGain();

    let dur = 0.16;
    let freq = 1400;
    let q = 0.8;
    let vol = 0.35 * atten;
    let punchFreq = 180;

    if (weaponId === 'awm') {
      dur = 0.45;
      freq = 900;
      q = 0.6;
      vol = 0.55 * atten;
      punchFreq = 120;
    } else if (weaponId === 'kar98') {
      dur = 0.36;
      freq = 1020;
      q = 0.68;
      vol = 0.5 * atten;
      punchFreq = 135;
    } else if (weaponId === 'dp28') {
      dur = 0.22;
      freq = 940;
      q = 0.72;
      vol = 0.44 * atten;
      punchFreq = 148;
    } else if (weaponId === 'akm') {
      dur = 0.2;
      freq = 1050;
      q = 0.75;
      vol = 0.42 * atten;
      punchFreq = 155;
    } else if (weaponId === 'p90') {
      dur = 0.095;
      freq = 1980;
      q = 1.05;
      vol = 0.25 * atten;
      punchFreq = 225;
    } else if (weaponId === 'uzi') {
      dur = 0.08;
      freq = 2250;
      q = 1.15;
      vol = 0.23 * atten;
      punchFreq = 250;
    } else if (weaponId === 'ump') {
      dur = 0.11;
      freq = 1850;
      q = 1.0;
      vol = 0.28 * atten;
      punchFreq = 210;
    } else if (weaponId === 'pistol') {
      dur = 0.12;
      freq = 2100;
      q = 1.1;
      vol = 0.26 * atten;
      punchFreq = 240;
    }

    filter.frequency.setValueAtTime(freq, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + dur);
    filter.Q.value = q;

    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + dur + 0.02);

    // Low mechanical punch
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(punchFreq, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + dur * 0.65);
    oscGain.gain.setValueAtTime(vol * 0.75, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.65);
    osc.connect(oscGain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur * 0.7);
  }

  public playPanClang(atten = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [520, 785, 1180].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.18 * atten, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.48);
    });
  }

  public playExplosion(distance = 0) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const atten = Math.max(0.08, 1 - distance / 500);
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(850, now);
    filter.frequency.exponentialRampToValueAtTime(80, now + 1.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.6 * atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.3);
    noise.connect(filter).connect(g).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 1.35);

    const boom = ctx.createOscillator();
    const bg = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(95, now);
    boom.frequency.exponentialRampToValueAtTime(24, now + 0.8);
    bg.gain.setValueAtTime(0.65 * atten, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    boom.connect(bg).connect(ctx.destination);
    boom.start(now);
    boom.stop(now + 0.9);
  }

  public playReload() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.45, 0.95].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(i === 2 ? 960 : 620, now + offset);
      osc.frequency.exponentialRampToValueAtTime(220, now + offset + 0.04);
      g.gain.setValueAtTime(0.08, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.05);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.06);
    });
  }

  public playHitmarker(headshot: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(headshot ? 1650 : 1120, now);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 920 : 640, now + 0.06);
    g.gain.setValueAtTime(headshot ? 0.22 : 0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playKillConfirm() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1318.5].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.07);
      g.gain.setValueAtTime(0.16, now + idx * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.18);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.2);
    });
  }

  public playPickup() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.06);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playFootstep(surface: 'grass' | 'concrete' | 'water' | 'wood') {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = surface === 'water' ? 'bandpass' : 'lowpass';
    filter.frequency.value =
      surface === 'concrete' ? 950 : surface === 'water' ? 1300 : surface === 'wood' ? 750 : 520;

    const g = ctx.createGain();
    g.gain.setValueAtTime(surface === 'water' ? 0.09 : 0.055, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (surface === 'water' ? 0.14 : 0.075));

    src.connect(filter).connect(g).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.16);
  }

  public playZoneWarning() {
    const nowMs = performance.now();
    if (nowMs - this.lastZoneBeep < 1400) return;
    this.lastZoneBeep = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(310, now);
    osc.frequency.linearRampToValueAtTime(240, now + 0.18);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public setPlaneLoop(active: boolean) {
    if (!active || this.muted) {
      if (this.planeOsc) {
        try {
          this.planeOsc.stop();
          this.planeOsc.disconnect();
        } catch {}
        this.planeOsc = null;
      }
      if (this.planeGain) {
        this.planeGain.disconnect();
        this.planeGain = null;
      }
      return;
    }
    if (this.planeOsc) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 68;
    filter.type = 'lowpass';
    filter.frequency.value = 210;
    gain.gain.value = 0.075;
    osc.connect(filter).connect(gain).connect(ctx.destination);
    osc.start();
    this.planeOsc = osc;
    this.planeGain = gain;
  }

  public setParachuteWind(active: boolean) {
    if (!active || this.muted) {
      if (this.windSrc) {
        try {
          this.windSrc.stop();
          this.windSrc.disconnect();
        } catch {}
        this.windSrc = null;
      }
      if (this.windGain) {
        this.windGain.disconnect();
        this.windGain = null;
      }
      return;
    }
    if (this.windSrc) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.value = 0.08;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
    this.windSrc = src;
    this.windGain = gain;
  }

  public setLobbyMusic(active: boolean) {
    if (!active || this.muted) {
      if (this.lobbyMusicTimer !== null) {
        window.clearInterval(this.lobbyMusicTimer);
        this.lobbyMusicTimer = null;
      }
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.lobbyMusicTimer !== null) return;

    // 96 BPM -> 312 ms per eighth-note step (32 steps = 4 bars phrase)
    // Expressive Grand Piano Lobby Tune (Em -> C -> G/D -> B7) with warm echo + soft pulse
    const melodyHz: (number | null)[] = [
      // Bar 1 (Em)
      329.63, 392.0, 493.88, 659.25, 493.88, 392.0, 493.88, 329.63,
      // Bar 2 (C)
      261.63, 329.63, 392.0, 587.33, 523.25, 392.0, 493.88, 392.0,
      // Bar 3 (G -> D)
      293.66, 392.0, 493.88, 739.99, 587.33, 440.0, 587.33, 493.88,
      // Bar 4 (B -> Em turnaround)
      246.94, 311.13, 369.99, 493.88, 440.0, 392.0, 369.99, 329.63,
    ];

    const chordPadHz: Record<number, number[]> = {
      0: [164.81, 196.0, 246.94], // Em
      8: [130.81, 164.81, 196.0], // C
      16: [196.0, 246.94, 293.66], // G
      20: [146.83, 185.0, 220.0], // D
      24: [123.47, 155.56, 185.0], // B
    };

    const bassRoots: Record<number, number> = {
      0: 82.41, // E2
      8: 65.41, // C2
      16: 98.0, // G2
      20: 73.42, // D2
      24: 61.74, // B1
    };

    const stepMs = 312;
    const playStep = () => {
      if (this.muted) {
        this.setLobbyMusic(false);
        return;
      }
      const c = this.ctx;
      if (!c || c.state !== 'running') return;
      const now = c.currentTime + 0.02;
      const step = this.lobbyMusicStep % 32;
      const barStep = step % 8;
      this.lobbyMusicStep = (this.lobbyMusicStep + 1) % 32;

      // Left-hand warm grand piano bass octave
      const rootHz = bassRoots[step];
      if (rootHz) {
        this.playPianoNote(c, rootHz, now, 1.9, 0.14);
        this.playPianoNote(c, rootHz * 2, now, 1.5, 0.095);
      }

      // Soft grand piano rolled chord accompaniment on bar changes
      const chord = chordPadHz[step];
      if (chord) {
        chord.forEach((hz, idx) => {
          this.playPianoNote(c, hz, now + idx * 0.035, 1.75, 0.055);
        });
      }

      // Right-hand expressive piano melody with gentle echo repeat
      const noteHz = melodyHz[step];
      if (noteHz) {
        const accent = barStep === 0 || barStep === 3 ? 0.17 : 0.125;
        this.playPianoNote(c, noteHz, now, barStep === 3 ? 1.15 : 0.78, accent);
        // Subtle hall echo tail
        this.playPianoNote(c, noteHz, now + 0.24, 0.55, accent * 0.24);
      }

      // Soft Tactical Beat under the piano melody
      if (barStep === 0 || barStep === 4) {
        this.playLobbyKick(c, now, barStep === 0 ? 0.17 : 0.11);
      }
      if (barStep === 2 || barStep === 6) {
        this.playLobbySnare(c, now);
      }
      this.playLobbyHiHat(c, now, barStep % 2 === 1 ? 0.018 : 0.01);
    };

    this.lobbyMusicStep = 0;
    playStep();
    this.lobbyMusicTimer = window.setInterval(playStep, stepMs);
  }

  private playPianoNote(ctx: AudioContext, freq: number, when: number, dur: number, vel: number) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(4800, freq * 7.2), when);
    filter.frequency.exponentialRampToValueAtTime(Math.max(220, freq * 1.45), when + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0008, when);
    env.gain.linearRampToValueAtTime(vel, when + 0.01);
    env.gain.exponentialRampToValueAtTime(vel * 0.48, when + dur * 0.28);
    env.gain.exponentialRampToValueAtTime(0.0008, when + dur);

    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, when);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, when);
    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.26;

    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 3, when);
    const harm3Gain = ctx.createGain();
    harm3Gain.gain.value = 0.07;

    osc1.connect(filter);
    osc2.connect(harmGain).connect(filter);
    osc3.connect(harm3Gain).connect(filter);
    filter.connect(env).connect(ctx.destination);

    osc1.start(when);
    osc2.start(when);
    osc3.start(when);
    osc1.stop(when + dur + 0.05);
    osc2.stop(when + dur + 0.05);
    osc3.stop(when + dur + 0.05);
  }

  private playLobbyKick(ctx: AudioContext, when: number, vol: number) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, when);
    osc.frequency.exponentialRampToValueAtTime(42, when + 0.16);
    g.gain.setValueAtTime(vol, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.2);
    osc.connect(g).connect(ctx.destination);
    osc.start(when);
    osc.stop(when + 0.22);
  }

  private playLobbySnare(ctx: AudioContext, when: number) {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1750;
    bp.Q.value = 1.2;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.055, when);
    ng.gain.exponentialRampToValueAtTime(0.001, when + 0.09);
    src.connect(bp).connect(ng).connect(ctx.destination);
    src.start(when);
    src.stop(when + 0.11);

    const tone = ctx.createOscillator();
    const tg = ctx.createGain();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(205, when);
    tone.frequency.exponentialRampToValueAtTime(115, when + 0.06);
    tg.gain.setValueAtTime(0.05, when);
    tg.gain.exponentialRampToValueAtTime(0.001, when + 0.075);
    tone.connect(tg).connect(ctx.destination);
    tone.start(when);
    tone.stop(when + 0.085);
  }

  private playLobbyHiHat(ctx: AudioContext, when: number, vol: number) {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.045);
    src.connect(hp).connect(g).connect(ctx.destination);
    src.start(when);
    src.stop(when + 0.055);
  }

  public stopAmbientLoops() {
    this.setPlaneLoop(false);
    this.setParachuteWind(false);
    this.setLobbyMusic(false);
  }

  public playVictoryFanfare() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [261.63, 329.63, 392.0, 523.25, 659.25];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.11);
      g.gain.setValueAtTime(0.001, now + idx * 0.11);
      g.gain.linearRampToValueAtTime(0.14, now + idx * 0.11 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.85);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.9);
    });
  }

  public playDefeatTone() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [220, 196, 164.81].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.16);
      g.gain.setValueAtTime(0.11, now + idx * 0.16);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.5);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.55);
    });
  }
}

export const soundEngine = new SoundEngine();
