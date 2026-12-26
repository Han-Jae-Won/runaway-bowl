// Procedural Web Audio API sound engine for 도망가는 볼링핀
(function () {
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.rollNodes = null;
      this.noiseBuffer = null;
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.noiseBuffer = this._createNoiseBuffer(2.0);
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    }

    toggle() {
      this.enabled = !this.enabled;
      if (!this.enabled) {
        this.stopRollLoop();
      }
      return this.enabled;
    }

    _createNoiseBuffer(durationSec) {
      const rate = this.ctx.sampleRate;
      const length = Math.floor(rate * durationSec);
      const buffer = this.ctx.createBuffer(1, length, rate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    _ready() {
      if (!this.enabled) return false;
      this.init();
      return !!this.ctx;
    }

    playUiClick() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.06);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.075);
    }

    playChargeTick(ratio) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      const freq = 260 + ratio * 440;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    }

    playThrow(power) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      // Low thud
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(140 + power * 45, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.16);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);

      // Air whoosh
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(500, now);
        filter.frequency.exponentialRampToValueAtTime(1600, now + 0.14);
        filter.Q.value = 1.4;
        const nGain = this.ctx.createGain();
        nGain.gain.setValueAtTime(0.11, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        src.connect(filter).connect(nGain).connect(this.ctx.destination);
        src.start(now);
        src.stop(now + 0.17);
      }
    }

    startRollLoop() {
      if (!this._ready()) return;
      this.stopRollLoop();
      if (!this.noiseBuffer) return;

      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 180;
      filter.Q.value = 2.2;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.001;

      // Subtle spin whine
      const spinOsc = this.ctx.createOscillator();
      spinOsc.type = "sine";
      spinOsc.frequency.value = 120;
      const spinGain = this.ctx.createGain();
      spinGain.gain.value = 0.0001;

      src.connect(filter).connect(gain).connect(this.ctx.destination);
      spinOsc.connect(spinGain).connect(this.ctx.destination);

      src.start();
      spinOsc.start();

      this.rollNodes = { src, filter, gain, spinOsc, spinGain };
    }

    updateRollLoop(speedNorm, curveNorm, inGutter) {
      if (!this.rollNodes || !this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const clampedSpd = Math.max(0, Math.min(1.5, speedNorm));
      const clampedCurve = Math.min(1, Math.abs(curveNorm));

      const targetVol = clampedSpd * (inGutter ? 0.09 : 0.16);
      const targetFreq = inGutter ? 110 : 140 + clampedSpd * 180 + clampedCurve * 240;

      this.rollNodes.gain.gain.setTargetAtTime(targetVol, now, 0.04);
      this.rollNodes.filter.frequency.setTargetAtTime(targetFreq, now, 0.05);

      const spinVol = inGutter ? 0.0001 : clampedCurve * 0.045 * clampedSpd;
      const spinFreq = 180 + clampedCurve * 280;
      this.rollNodes.spinGain.gain.setTargetAtTime(spinVol, now, 0.04);
      this.rollNodes.spinOsc.frequency.setTargetAtTime(spinFreq, now, 0.04);
    }

    stopRollLoop() {
      if (!this.rollNodes) return;
      try {
        this.rollNodes.src.stop();
        this.rollNodes.spinOsc.stop();
      } catch (_) {}
      this.rollNodes = null;
    }

    playPinPanic(type) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      if (type === "coward") {
        // Cartoon boing/squeak
        osc.type = "sine";
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(1180, now + 0.09);
        osc.frequency.exponentialRampToValueAtTime(760, now + 0.14);
        gain.gain.setValueAtTime(0.085, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.16);
      } else if (type === "cluster") {
        // Quick scatter chirp
        osc.type = "triangle";
        osc.frequency.setValueAtTime(640, now);
        osc.frequency.setValueAtTime(860, now + 0.04);
        osc.frequency.setValueAtTime(1060, now + 0.08);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.14);
      } else if (type === "heavy") {
        // Heavy grunt step
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(125, now);
        osc.frequency.exponentialRampToValueAtTime(75, now + 0.12);
        const filter = this.ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 340;
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.connect(filter).connect(gain).connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.14);
      } else {
        osc.type = "sine";
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(620, now + 0.07);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.09);
      }
    }

    playPinHit(intensity = 1, combo = 1, isHeavy = false) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const pitchBoost = Math.min(1.75, 1 + (combo - 1) * 0.09);

      // Woody bowling pin clack (dual resonant tones)
      const baseFreq = (isHeavy ? 420 : 680) * pitchBoost;
      [baseFreq, baseFreq * 1.48].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = idx === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.62, now + 0.09);
        const vol = (idx === 0 ? 0.18 : 0.1) * Math.min(1.3, intensity);
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.12);
      });

      // Crisp crack transient
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = isHeavy ? 950 : 1850;
        filter.Q.value = 2.0;
        const nGain = this.ctx.createGain();
        nGain.gain.setValueAtTime(0.18 * Math.min(1.2, intensity), now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
        src.connect(filter).connect(nGain).connect(this.ctx.destination);
        src.start(now);
        src.stop(now + 0.07);
      }
    }

    playHeavyBump() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.14);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    }

    playGutter() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(82, now + 0.22);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    }

    playStrike() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((freq, i) => {
        const t = now + i * 0.065;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.36);
      });
    }

    playClear() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((freq, i) => {
        const t = now + i * 0.07;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.3);
      });
    }

    playTaunt() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const notes = [392, 349.23, 311.13];
      notes.forEach((freq, i) => {
        const t = now + i * 0.11;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sawtooth";
        const filter = this.ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 900;
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.linearRampToValueAtTime(freq * 0.94, t + 0.1);
        gain.gain.setValueAtTime(0.07, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        osc.connect(filter).connect(gain).connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.15);
      });
    }
  }

  window.SoundEngine = SoundEngine;
})();
