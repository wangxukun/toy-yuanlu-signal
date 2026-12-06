/**
 * Dual-Track Audio Engine for Signal: Yuanlu
 * Track 1: Speech playback with pitch preservation, rate modulation, word-sweep sync & optional radio static floor
 * Track 2: Zero-asset procedural 8-bit Web Audio SFX synthesizer (ZzFX-inspired)
 */

class DualAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private preferredVoice: SpeechSynthesisVoice | null = null;
  private sweepTimer: number | null = null;
  private noiseNode: AudioBufferSourceNode | null = null;
  private noiseGain: GainNode | null = null;
  private speechToken = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlockAudio(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    this.pickVoice();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = () => {
        this.pickVoice();
      };
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopSpeech();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private pickVoice(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return;

    const priorityMatch = [
      (v: SpeechSynthesisVoice) => /en[-_]US/i.test(v.lang) && /Natural|Aria|Guy|Samantha|Google US English/i.test(v.name),
      (v: SpeechSynthesisVoice) => /en[-_]US/i.test(v.lang),
      (v: SpeechSynthesisVoice) => /en[-_]GB/i.test(v.lang),
      (v: SpeechSynthesisVoice) => /^en/i.test(v.lang),
    ];

    for (const matcher of priorityMatch) {
      const found = voices.find(matcher);
      if (found) {
        this.preferredVoice = found;
        return;
      }
    }
  }

  private startStaticFloor(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.stopStaticFloor();

    try {
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.08) * 0.35;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1400;
      filter.Q.value = 1.2;

      const gain = ctx.createGain();
      gain.gain.value = 0.045;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();

      this.noiseNode = source;
      this.noiseGain = gain;
    } catch {
      // ignore audio graph errors
    }
  }

  private stopStaticFloor(): void {
    try {
      if (this.noiseNode) {
        this.noiseNode.stop();
        this.noiseNode.disconnect();
        this.noiseNode = null;
      }
      if (this.noiseGain) {
        this.noiseGain.disconnect();
        this.noiseGain = null;
      }
    } catch {
      // ignore
    }
  }

  public stopSpeech(): void {
    this.speechToken += 1;
    if (this.sweepTimer !== null) {
      window.clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    this.stopStaticFloor();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  /**
   * Speaks an English sentence with rate control and synchronized word-sweep callbacks
   */
  public speakSentence(
    text: string,
    options: {
      rate?: number;
      withStaticNoise?: boolean;
      onWordIndex?: (index: number) => void;
      onStart?: () => void;
      onEnd?: () => void;
    } = {}
  ): void {
    this.stopSpeech();
    const token = this.speechToken;
    const rate = options.rate ?? 1.0;
    const words = text.trim().split(/\s+/);

    // Character-weighted word start timestamps as universal fallback
    const totalWeight = words.reduce((acc, w) => acc + Math.max(2, w.length), 0);
    const estDurationMs = Math.max(1200, ((words.length * 390) / Math.max(0.6, rate)));
    const startTime = performance.now();

    let boundaryFired = false;

    const clearSweep = () => {
      if (this.sweepTimer !== null) {
        window.clearInterval(this.sweepTimer);
        this.sweepTimer = null;
      }
    };

    const startFallbackSweep = () => {
      clearSweep();
      this.sweepTimer = window.setInterval(() => {
        if (this.speechToken !== token) {
          clearSweep();
          return;
        }
        if (boundaryFired) return;
        const elapsed = performance.now() - startTime;
        const progress = Math.min(1, elapsed / estDurationMs);
        let acc = 0;
        let idx = words.length - 1;
        for (let i = 0; i < words.length; i++) {
          acc += Math.max(2, words[i].length) / totalWeight;
          if (progress <= acc) {
            idx = i;
            break;
          }
        }
        options.onWordIndex?.(idx);
        if (progress >= 1 && (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window))) {
          clearSweep();
          this.stopStaticFloor();
          options.onWordIndex?.(-1);
          options.onEnd?.();
        }
      }, 65);
    };

    if (options.withStaticNoise && !this.muted) {
      this.startStaticFloor();
    }

    options.onStart?.();
    options.onWordIndex?.(0);
    startFallbackSweep();

    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }

    try {
      this.pickVoice();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = Math.max(0.65, Math.min(1.35, rate));
      utterance.pitch = 1.0;
      if (this.preferredVoice) {
        utterance.voice = this.preferredVoice;
      }

      utterance.onboundary = (event) => {
        if (this.speechToken !== token) return;
        if (event.name === 'word' || typeof event.charIndex === 'number') {
          boundaryFired = true;
          const prefix = text.slice(0, event.charIndex).trim();
          const idx = prefix ? prefix.split(/\s+/).length : 0;
          options.onWordIndex?.(Math.min(words.length - 1, idx));
        }
      };

      utterance.onend = () => {
        if (this.speechToken !== token) return;
        clearSweep();
        this.stopStaticFloor();
        options.onWordIndex?.(-1);
        options.onEnd?.();
      };

      utterance.onerror = () => {
        if (this.speechToken !== token) return;
        clearSweep();
        this.stopStaticFloor();
        options.onWordIndex?.(-1);
        options.onEnd?.();
      };

      window.speechSynthesis.speak(utterance);
    } catch {
      // fallback sweep continues cleanly
    }
  }

  public speakWord(word: string, rate = 0.85): void {
    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      this.pickVoice();
      const u = new SpeechSynthesisUtterance(word);
      u.lang = 'en-US';
      u.rate = rate;
      u.pitch = 1.0;
      if (this.preferredVoice) u.voice = this.preferredVoice;
      window.speechSynthesis.speak(u);
    } catch {
      // ignore
    }
  }

  // --- Track 2: 8-bit Procedural SFX ---

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'square',
    volume = 0.09,
    slideToFreq?: number,
    delaySec = 0
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const start = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (slideToFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideToFreq), start + durationSec);
      }

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(volume, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + durationSec + 0.02);
    } catch {
      // ignore
    }
  }

  public playBoot(): void {
    this.playTone(261.6, 0.09, 'square', 0.07, undefined, 0);
    this.playTone(329.6, 0.09, 'square', 0.07, undefined, 0.08);
    this.playTone(392.0, 0.09, 'square', 0.07, undefined, 0.16);
    this.playTone(523.3, 0.22, 'triangle', 0.1, undefined, 0.24);
  }

  public playDialClick(): void {
    this.playTone(760, 0.035, 'square', 0.05, 420);
  }

  public playKeyTick(step = 0): void {
    const base = 520 + (step % 6) * 45;
    this.playTone(base, 0.045, 'square', 0.055);
  }

  public playCorrect(combo = 1): void {
    const semitoneBoost = Math.min(8, combo - 1);
    const ratio = Math.pow(2, semitoneBoost / 12);
    this.playTone(440 * ratio, 0.08, 'square', 0.08, undefined, 0);
    this.playTone(554.4 * ratio, 0.08, 'square', 0.08, undefined, 0.07);
    this.playTone(659.3 * ratio, 0.16, 'triangle', 0.1, undefined, 0.14);
  }

  public playOverdrive(): void {
    const notes = [523.3, 659.3, 784.0, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.12, 'square', 0.085, undefined, idx * 0.065);
    });
  }

  public playWrong(): void {
    this.playTone(210, 0.14, 'sawtooth', 0.09, 110, 0);
    this.playTone(145, 0.18, 'sawtooth', 0.08, 78, 0.11);
  }

  public playShieldBlock(): void {
    this.playTone(620, 0.09, 'triangle', 0.09, 980, 0);
    this.playTone(880, 0.14, 'sine', 0.09, 1320, 0.07);
  }

  public playBossAlarm(): void {
    this.playTone(310, 0.12, 'sawtooth', 0.07, 460, 0);
    this.playTone(310, 0.12, 'sawtooth', 0.07, 460, 0.16);
  }

  public playVictory(): void {
    const melody = [523.3, 659.3, 784.0, 659.3, 1046.5];
    const delays = [0, 0.09, 0.18, 0.28, 0.37];
    melody.forEach((f, i) => {
      this.playTone(f, i === melody.length - 1 ? 0.32 : 0.09, 'square', 0.08, undefined, delays[i]);
    });
  }
}

export const audioEngine = new DualAudioEngine();
