// Pure Web Audio API synthesizer for Focus Soundscapes & subtle UI/Pomodoro chimes
// Zero external audio files required — works 100% offline & smoothly on GitHub Pages.

export type AmbientSoundType = 'off' | 'rain' | 'waves' | 'brown';

class StudySoundEngine {
  private ctx: AudioContext | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientLfo: OscillatorNode | null = null;
  private currentAmbient: AmbientSoundType = 'off';
  private volume = 0.35;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public stopAmbient(): void {
    try {
      this.ambientSource?.stop();
    } catch {
      // Ignore
    }
    try {
      this.ambientLfo?.stop();
    } catch {
      // Ignore
    }
    this.ambientSource?.disconnect();
    this.ambientLfo?.disconnect();
    this.ambientGain?.disconnect();
    this.ambientSource = null;
    this.ambientLfo = null;
    this.ambientGain = null;
    this.currentAmbient = 'off';
  }

  public setAmbient(type: AmbientSoundType, volume = this.volume): void {
    this.volume = Math.max(0.05, Math.min(1, volume));
    if (type === 'off') {
      this.stopAmbient();
      return;
    }

    if (this.currentAmbient === type && this.ambientGain) {
      this.setAmbientVolume(this.volume);
      return;
    }

    this.stopAmbient();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const sampleRate = ctx.sampleRate;
    const durationSec = 4;
    const bufferSize = sampleRate * durationSec;
    const buffer = ctx.createBuffer(1, bufferSize, sampleRate);
    const data = buffer.getChannelData(0);

    if (type === 'rain') {
      // Soft filtered pink-ish noise
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.03) * 0.5;
      }
    } else {
      // Warm deep brown noise for waves & focus brown noise
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 2.8;
      }
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = type === 'rain' ? 'bandpass' : 'lowpass';
    filter.frequency.value = type === 'rain' ? 1150 : type === 'waves' ? 420 : 320;
    filter.Q.value = type === 'rain' ? 0.55 : 0.7;

    const gain = ctx.createGain();
    const baseLevel = type === 'rain' ? 0.22 : 0.34;
    gain.gain.value = baseLevel * this.volume;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'waves') {
      // Gentle slow ocean swell modulation
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.12;
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
      this.ambientLfo = lfo;
    }

    source.start();
    this.ambientSource = source;
    this.ambientGain = gain;
    this.currentAmbient = type;
  }

  public setAmbientVolume(volume: number): void {
    this.volume = Math.max(0.05, Math.min(1, volume));
    if (this.ambientGain && this.ctx) {
      const baseLevel = this.currentAmbient === 'rain' ? 0.22 : 0.34;
      this.ambientGain.gain.setTargetAtTime(baseLevel * this.volume, this.ctx.currentTime, 0.08);
    }
  }

  public playPomodoroBell(isBreakStart: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = isBreakStart ? [523.25, 659.25, 783.99] : [440, 554.37, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = now + idx * 0.16;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.95);
    });
  }

  public playAnswerFeedback(correct: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (correct) {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(880, now + 0.075);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.11, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(165, now + 0.16);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.1, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    }
  }
}

export const studySound = new StudySoundEngine();
