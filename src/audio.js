// Real studio-recorded bowling alley sound engine (MP3 samples + subtle procedural UI fallback)
(function (root, factory) {
  const exported = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  root.SoundEngine = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  const SAMPLE_URLS = {
    ballDrop: "assets/sounds/ball_drop.mp3",
    ballRoll: "assets/sounds/ball_roll.mp3",
    pinStrike: "assets/sounds/pin_strike.mp3",
    pinHit: "assets/sounds/pin_hit.mp3",
    pinBounce1: "assets/sounds/pin_bounce1.mp3",
    pinBounce2: "assets/sounds/pin_bounce2.mp3",
  };

  class SoundEngine {
    constructor(initialEnabled = true) {
      this.ctx = null;
      this.enabled = Boolean(initialEnabled);
      this.masterGain = null;
      this.buffers = new Map();
      this.loadingSamples = false;
      this.rollNodes = null;
      this.lastStrikeTime = 0;
      this.lastHitTime = 0;
      this.lastBounceTime = 0;
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();

        const compressor = this.ctx.createDynamicsCompressor();
        compressor.threshold.value = -8;
        compressor.knee.value = 12;
        compressor.ratio.value = 4;
        compressor.attack.value = 0.002;
        compressor.release.value = 0.14;

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 1.0;

        compressor.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this.outputBus = compressor;

        this._preloadSamples();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    }

    _preloadSamples() {
      if (this.loadingSamples || !this.ctx || typeof fetch === "undefined") return;
      this.loadingSamples = true;

      Object.entries(SAMPLE_URLS).forEach(([key, url]) => {
        fetch(url)
          .then((res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.arrayBuffer();
          })
          .then((arr) => this.ctx.decodeAudioData(arr))
          .then((buf) => {
            this.buffers.set(key, buf);
          })
          .catch(() => {});
      });
    }

    setEnabled(enabled) {
      this.enabled = Boolean(enabled);
      if (!this.enabled) {
        this.stopRollLoop();
      }
      return this.enabled;
    }

    toggle() {
      return this.setEnabled(!this.enabled);
    }

    _ready() {
      if (!this.enabled) return false;
      this.init();
      return !!this.ctx;
    }

    _route(node) {
      node.connect(this.outputBus || this.ctx.destination);
    }

    _playSample(key, volume = 1.0, playbackRate = 1.0, fallbackUrl = null) {
      if (!this._ready()) return false;
      const buf = this.buffers.get(key);
      if (buf) {
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = playbackRate;
        const gain = this.ctx.createGain();
        gain.gain.value = volume;
        src.connect(gain);
        this._route(gain);
        src.start();
        return true;
      }
      if (fallbackUrl && typeof Audio !== "undefined") {
        try {
          const el = new Audio(fallbackUrl);
          el.volume = Math.min(1, volume);
          el.playbackRate = playbackRate;
          el.play().catch(() => {});
          return true;
        } catch (_) {}
      }
      return false;
    }

    playUiClick() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(540, now);
      osc.frequency.exponentialRampToValueAtTime(720, now + 0.045);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(gain);
      this._route(gain);
      osc.start(now);
      osc.stop(now + 0.06);
    }

    playCountdownBeep(isGo = false) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      const freq = isGo ? 880 : 440;
      osc.frequency.setValueAtTime(freq, now);
      if (isGo) {
        osc.frequency.exponentialRampToValueAtTime(1046.5, now + 0.12);
      }
      gain.gain.setValueAtTime(isGo ? 0.12 : 0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.24 : 0.12));
      osc.connect(gain);
      this._route(gain);
      osc.start(now);
      osc.stop(now + (isGo ? 0.26 : 0.13));
    }

    playChargeTick(ratio) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(280 + ratio * 380, now);
      gain.gain.setValueAtTime(0.028, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(gain);
      this._route(gain);
      osc.start(now);
      osc.stop(now + 0.045);
    }

    // Real recorded 15lb bowling ball drop onto wooden alley lane
    playThrow(power) {
      if (!this._ready()) return;
      const vol = 0.72 + power * 0.35;
      const rate = 0.94 + power * 0.12;
      this._playSample("ballDrop", vol, rate, SAMPLE_URLS.ballDrop);
    }

    // Real recorded bowling ball rolling smoothly on wooden lane
    startRollLoop() {
      if (!this._ready()) return;
      this.stopRollLoop();

      const buf = this.buffers.get("ballRoll");
      if (!buf) {
        // Retry slightly later if still decoding, or use HTMLAudio loop fallback
        if (typeof Audio !== "undefined") {
          try {
            const el = new Audio(SAMPLE_URLS.ballRoll);
            el.loop = true;
            el.volume = 0.45;
            el.play().catch(() => {});
            this.rollNodes = { htmlAudio: el };
          } catch (_) {}
        }
        return;
      }

      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 1800;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.01;

      src.connect(filter).connect(gain);
      this._route(gain);
      src.start();

      this.rollNodes = { src, filter, gain };
    }

    updateRollLoop(speedNorm, curveNorm, inGutter) {
      if (!this.rollNodes || !this.enabled) return;
      const spd = Math.max(0, Math.min(1.5, speedNorm));
      const curve = Math.min(1, Math.abs(curveNorm));

      if (this.rollNodes.htmlAudio) {
        this.rollNodes.htmlAudio.volume = Math.min(0.85, spd * (inGutter ? 0.28 : 0.6));
        return;
      }
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      const targetVol = spd * (inGutter ? 0.35 : 0.78);
      const targetFreq = inGutter ? 520 : 1200 + spd * 900 + curve * 850;
      const targetRate = inGutter ? 0.85 : 0.88 + spd * 0.22 + curve * 0.08;

      this.rollNodes.gain.gain.setTargetAtTime(targetVol, now, 0.04);
      this.rollNodes.filter.frequency.setTargetAtTime(targetFreq, now, 0.05);
      this.rollNodes.src.playbackRate.setTargetAtTime(targetRate, now, 0.06);
    }

    stopRollLoop() {
      if (!this.rollNodes) return;
      if (this.rollNodes.htmlAudio) {
        try {
          this.rollNodes.htmlAudio.pause();
          this.rollNodes.htmlAudio.currentTime = 0;
        } catch (_) {}
      } else {
        try {
          this.rollNodes.src.stop();
        } catch (_) {}
      }
      this.rollNodes = null;
    }

    // Real recorded studio bowling strike & single-pin hit sounds (throttled cleanly so they never turn muddy)
    playPinHit(intensity = 1, combo = 1, isHeavy = false, isChain = false) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;

      // Primary ball-to-pin explosive real bowling strike crash (at most once per 260ms burst)
      if (!isChain && now - this.lastStrikeTime > 0.26) {
        this.lastStrikeTime = now;
        const vol = Math.min(1.3, 0.92 + intensity * 0.25);
        const rate = isHeavy ? 0.9 : 0.96 + Math.random() * 0.08;
        this._playSample("pinStrike", vol, rate, SAMPLE_URLS.pinStrike);
        return;
      }

      // Secondary domino chain pin hit (cleanly staggered, never stacked chaotically)
      if (now - this.lastHitTime > 0.11) {
        this.lastHitTime = now;
        const vol = Math.min(0.95, 0.55 + intensity * 0.25);
        const rate = (isHeavy ? 0.88 : 0.96) + Math.random() * 0.12;
        this._playSample("pinHit", vol, rate, SAMPLE_URLS.pinHit);
      }
    }

    // Real recorded wooden maple pin floor bounce clack
    playPinBounce(intensity = 0.5, isHeavy = false) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      if (now - this.lastBounceTime < 0.14) return;
      this.lastBounceTime = now;
      const key = Math.random() < 0.5 ? "pinBounce1" : "pinBounce2";
      const vol = Math.min(0.55, Math.max(0.18, intensity * 0.45));
      const rate = (isHeavy ? 0.86 : 0.95) + Math.random() * 0.14;
      this._playSample(key, vol, rate, SAMPLE_URLS[key]);
    }

    playPinPanic(type) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      if (type === "heavy") {
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(88, now + 0.09);
        gain.gain.setValueAtTime(0.055, now);
      } else {
        osc.frequency.setValueAtTime(460, now);
        osc.frequency.exponentialRampToValueAtTime(680, now + 0.07);
        gain.gain.setValueAtTime(0.038, now);
      }
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      this._route(gain);
      osc.start(now);
      osc.stop(now + 0.1);
    }

    playHeavyBump() {
      if (!this._ready()) return;
      this._playSample("pinBounce1", 0.72, 0.82, SAMPLE_URLS.pinBounce1);
    }

    playGutter() {
      if (!this._ready()) return;
      this._playSample("ballDrop", 0.55, 0.78, SAMPLE_URLS.ballDrop);
    }

    playNearMiss() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.08);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      this._route(gain);
      osc.start(now);
      osc.stop(now + 0.13);
    }

    playShieldPickup() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const t = now + i * 0.05;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.08, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.connect(gain);
        this._route(gain);
        osc.start(t);
        osc.stop(t + 0.18);
      });
    }

    playShieldBounce() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(580, now + 0.12);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      this._route(gain);
      osc.start(now);
      osc.stop(now + 0.18);
    }

    playStrike() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const t = now + i * 0.07;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.09, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
        osc.connect(gain);
        this._route(gain);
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
        gain.gain.setValueAtTime(0.08, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(gain);
        this._route(gain);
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
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.06, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        osc.connect(gain);
        this._route(gain);
        osc.start(t);
        osc.stop(t + 0.16);
      });
    }
  }

  SoundEngine.SAMPLE_URLS = SAMPLE_URLS;
  return SoundEngine;
});
