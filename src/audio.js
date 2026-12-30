// Real studio-recorded bowling alley sound engine + procedural Synthwave Arcade BGM (normal & Fever tempo)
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

  // Upbeat retro-neon synthwave bass & arpeggio pattern (C minor pentatonic / arcade funk)
  const BASS_SEQ = [130.81, 130.81, 155.56, 130.81, 174.61, 174.61, 196.0, 174.61, 116.54, 116.54, 130.81, 155.56, 196.0, 174.61, 155.56, 146.83];
  const ARP_SEQ = [523.25, 0, 622.25, 783.99, 698.46, 0, 783.99, 1046.5, 932.33, 0, 783.99, 698.46, 622.25, 783.99, 698.46, 523.25];

  class SoundEngine {
    constructor(initialEnabled = true, initialBgmEnabled = true) {
      this.ctx = null;
      this.enabled = Boolean(initialEnabled);
      this.bgmEnabled = Boolean(initialBgmEnabled);
      this.bgmFever = false;
      this.bgmPlaying = false;
      this.bgmStep = 0;
      this.bgmTimer = null;
      this.bgmGain = null;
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

        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.value = this.bgmEnabled && this.enabled ? 0.24 : 0.0;
        this.bgmGain.connect(compressor);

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
        this.stopBgm();
      } else if (this.bgmEnabled && this.bgmPlaying) {
        this.startBgm();
      }
      this._syncBgmGain();
      return this.enabled;
    }

    toggle() {
      return this.setEnabled(!this.enabled);
    }

    setBgmEnabled(enabled) {
      this.bgmEnabled = Boolean(enabled);
      this._syncBgmGain();
      if (!this.bgmEnabled) {
        this.stopBgm();
      } else if (this.enabled) {
        this.startBgm();
      }
      return this.bgmEnabled;
    }

    toggleBgm() {
      return this.setBgmEnabled(!this.bgmEnabled);
    }

    setBgmFever(isFever) {
      this.bgmFever = Boolean(isFever);
    }

    _syncBgmGain() {
      if (!this.bgmGain || !this.ctx) return;
      const target = this.enabled && this.bgmEnabled ? 0.24 : 0.0;
      this.bgmGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    }

    startBgm() {
      if (!this.enabled || !this.bgmEnabled) return;
      this.init();
      if (!this.ctx) return;
      this._syncBgmGain();
      if (this.bgmTimer) return;
      this.bgmPlaying = true;
      const tick = () => {
        if (!this.enabled || !this.bgmEnabled || !this.bgmPlaying) {
          this.bgmTimer = null;
          return;
        }
        this._playBgmStep(this.bgmStep);
        this.bgmStep = (this.bgmStep + 1) % 16;
        const bpm = this.bgmFever ? 138 : 120;
        const stepMs = (60 / bpm / 2) * 1000; // 8th-note groove
        this.bgmTimer = setTimeout(tick, stepMs);
      };
      tick();
    }

    stopBgm() {
      this.bgmPlaying = false;
      if (this.bgmTimer) {
        clearTimeout(this.bgmTimer);
        this.bgmTimer = null;
      }
    }

    _playBgmStep(step) {
      if (!this.ctx || !this.bgmGain || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const feverMult = this.bgmFever ? 1.122 : 1.0; // +2 semitones energy lift in Fever!

      // Kick drum on 0, 4, 8, 12
      if (step % 4 === 0) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(128, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
        g.gain.setValueAtTime(0.42, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.connect(g).connect(this.bgmGain);
        osc.start(now);
        osc.stop(now + 0.14);
      }

      // Crisp offbeat hi-hat on odd steps
      if (step % 2 === 1) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(this.bgmFever ? 5600 : 4400, now);
        g.gain.setValueAtTime(0.045, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
        osc.connect(g).connect(this.bgmGain);
        osc.start(now);
        osc.stop(now + 0.035);
      }

      // Synthwave driving bass
      const bassFreq = BASS_SEQ[step] * feverMult;
      if (bassFreq > 0) {
        const osc = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(bassFreq, now);
        filt.type = "lowpass";
        filt.frequency.setValueAtTime(this.bgmFever ? 780 : 520, now);
        g.gain.setValueAtTime(0.18, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        osc.connect(filt).connect(g).connect(this.bgmGain);
        osc.start(now);
        osc.stop(now + 0.18);
      }

      // Shimmering neon lead arpeggio
      const arpFreq = ARP_SEQ[step] * feverMult;
      if (arpFreq > 0) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(arpFreq, now);
        g.gain.setValueAtTime(this.bgmFever ? 0.13 : 0.09, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(g).connect(this.bgmGain);
        osc.start(now);
        osc.stop(now + 0.17);
      }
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

    playBallSwap(ballType) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      const f1 = ballType === "titan" ? 210 : ballType === "ricochet" ? 480 : 360;
      const f2 = ballType === "titan" ? 130 : ballType === "ricochet" ? 860 : 620;
      osc.frequency.setValueAtTime(f1, now);
      osc.frequency.exponentialRampToValueAtTime(f2, now + 0.09);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      this._route(gain);
      osc.start(now);
      osc.stop(now + 0.12);
    }

    playBoostPad() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.16);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      this._route(gain);
      osc.start(now);
      osc.stop(now + 0.19);
    }

    playBonusRing() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      [659.25, 987.77, 1318.5].forEach((freq, i) => {
        const t = now + i * 0.045;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.09, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        osc.connect(gain);
        this._route(gain);
        osc.start(t);
        osc.stop(t + 0.19);
      });
    }

    playAmbushAlert() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      [440, 311.13, 440].forEach((freq, i) => {
        const t = now + i * 0.08;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.08, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
        osc.connect(gain);
        this._route(gain);
        osc.start(t);
        osc.stop(t + 0.08);
      });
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

    playThrow(power) {
      if (!this._ready()) return;
      const vol = 0.72 + power * 0.35;
      const rate = 0.94 + power * 0.12;
      this._playSample("ballDrop", vol, rate, SAMPLE_URLS.ballDrop);
    }

    startRollLoop() {
      if (!this._ready()) return;
      this.stopRollLoop();

      const buf = this.buffers.get("ballRoll");
      if (!buf) {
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

    playPinHit(intensity = 1, combo = 1, isHeavy = false, isChain = false) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;

      if (!isChain && now - this.lastStrikeTime > 0.26) {
        this.lastStrikeTime = now;
        const vol = Math.min(1.3, 0.92 + intensity * 0.25);
        const rate = isHeavy ? 0.9 : 0.96 + Math.random() * 0.08;
        this._playSample("pinStrike", vol, rate, SAMPLE_URLS.pinStrike);
        return;
      }

      if (now - this.lastHitTime > 0.11) {
        this.lastHitTime = now;
        const vol = Math.min(0.95, 0.55 + intensity * 0.25);
        const rate = (isHeavy ? 0.88 : 0.96) + Math.random() * 0.12;
        this._playSample("pinHit", vol, rate, SAMPLE_URLS.pinHit);
      }
    }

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
