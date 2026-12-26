// Realistic physical-modeling Web Audio bowling alley sound engine for RUNAWAY BOWL
(function (root, factory) {
  const exported = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  root.SoundEngine = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  class SoundEngine {
    constructor(initialEnabled = true) {
      this.ctx = null;
      this.enabled = Boolean(initialEnabled);
      this.rollNodes = null;
      this.whiteNoiseBuffer = null;
      this.woodRollBuffer = null;
      this.reverbNode = null;
      this.masterGain = null;
      this.dryGain = null;
      this.wetGain = null;
      this.lastBounceTime = 0;
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();

        // Master bus + limiter-style compressor so impacts hit with full punch without harsh clipping
        const compressor = this.ctx.createDynamicsCompressor();
        compressor.threshold.value = -6;
        compressor.knee.value = 10;
        compressor.ratio.value = 6;
        compressor.attack.value = 0.0015;
        compressor.release.value = 0.12;

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 1.0;

        this.dryGain = this.ctx.createGain();
        this.dryGain.gain.value = 0.96;

        this.wetGain = this.ctx.createGain();
        this.wetGain.gain.value = 0.44;

        // Soft-clipping punch shaper for explosive bowling pin cracks (cuts clearly through phone speakers!)
        this.impactShaper = this.ctx.createWaveShaper();
        this.impactShaper.curve = this._createSoftClipCurve(2.6);
        this.impactShaper.oversample = "2x";

        this.impactGain = this.ctx.createGain();
        this.impactGain.gain.value = 1.25;

        this.reverbNode = this.ctx.createConvolver();
        this.reverbNode.buffer = this._createAlleyImpulse(1.05);

        this.dryGain.connect(compressor);
        this.impactShaper.connect(this.impactGain);
        this.impactGain.connect(compressor);
        this.reverbNode.connect(this.wetGain);
        this.wetGain.connect(compressor);
        compressor.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        this.whiteNoiseBuffer = this._createWhiteNoiseBuffer(2.0);
        this.woodRollBuffer = this._createWoodRollBuffer(3.0);
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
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

    // Route a sound node to dry + optional alley hall reverb
    _route(node, reverbSend = 0.35, useImpactBus = false) {
      node.connect(useImpactBus && this.impactShaper ? this.impactShaper : this.dryGain);
      if (reverbSend > 0 && this.reverbNode) {
        const send = this.ctx.createGain();
        send.gain.value = reverbSend;
        node.connect(send);
        send.connect(this.reverbNode);
      }
    }

    _createSoftClipCurve(drive = 2.5) {
      const samples = 1024;
      const curve = new Float32Array(samples);
      for (let i = 0; i < samples; i++) {
        const x = (i * 2) / samples - 1;
        curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
      }
      return curve;
    }

    _createWhiteNoiseBuffer(durationSec) {
      const rate = this.ctx.sampleRate;
      const length = Math.floor(rate * durationSec);
      const buffer = this.ctx.createBuffer(1, length, rate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    // Warm pink/brown-weighted noise with subtle wood-plank grain micro-texture for authentic ball rolling
    _createWoodRollBuffer(durationSec) {
      const rate = this.ctx.sampleRate;
      const length = Math.floor(rate * durationSec);
      const buffer = this.ctx.createBuffer(2, length, rate);

      for (let ch = 0; ch < 2; ch++) {
        const data = buffer.getChannelData(ch);
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        let brown = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.95 * b2 + white * 0.048;
          const pink = b0 + b1 + b2 + white * 0.025;
          brown = (brown + 0.045 * white) / 1.045;
          // Blend warm deep rumble + mid wood grain texture
          data[i] = Math.max(-1, Math.min(1, brown * 1.45 + pink * 0.65));
        }
        // Seamless loop crossfade over last 40ms
        const fadeSamples = Math.min(Math.floor(rate * 0.04), Math.floor(length / 4));
        for (let i = 0; i < fadeSamples; i++) {
          const t = i / fadeSamples;
          data[length - fadeSamples + i] = data[length - fadeSamples + i] * (1 - t) + data[i] * t;
        }
      }
      return buffer;
    }

    // Synthesize stereo bowling-alley acoustic impulse response (maple deck + high ceiling hall)
    _createAlleyImpulse(durationSec) {
      const rate = this.ctx.sampleRate;
      const length = Math.floor(rate * durationSec);
      const impulse = this.ctx.createBuffer(2, length, rate);

      // Early reflection tap times (seconds) typical of a bowling alley lane hall
      const earlyTaps = [
        { t: 0.014, g: 0.42 },
        { t: 0.029, g: 0.31 },
        { t: 0.047, g: 0.24 },
        { t: 0.071, g: 0.17 },
      ];

      for (let ch = 0; ch < 2; ch++) {
        const data = impulse.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < length; i++) {
          const sec = i / rate;
          const env = Math.pow(1 - i / length, 2.8) * Math.exp(-sec * 3.4);
          const n = Math.random() * 2 - 1;
          // Low-pass the late tail slightly for natural acoustic absorption
          lp = lp * 0.62 + n * 0.38;
          data[i] = lp * env * 0.45;
        }
        earlyTaps.forEach((tap, idx) => {
          const offset = Math.floor((tap.t + (ch === 1 ? 0.003 * (idx + 1) : 0)) * rate);
          if (offset < length) {
            data[offset] += tap.g * (idx % 2 === 0 ? 1 : -0.85);
          }
        });
      }
      return impulse;
    }

    playUiClick() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.055);
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(gain);
      this._route(gain, 0.08);
      osc.start(now);
      osc.stop(now + 0.07);
    }

    playCountdownBeep(isGo = false) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = isGo ? "triangle" : "sine";
      const freq = isGo ? 880 : 440;
      osc.frequency.setValueAtTime(freq, now);
      if (isGo) {
        osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.12);
      }
      gain.gain.setValueAtTime(isGo ? 0.15 : 0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.28 : 0.14));
      osc.connect(gain);
      this._route(gain, 0.25);
      osc.start(now);
      osc.stop(now + (isGo ? 0.3 : 0.15));
    }

    playChargeTick(ratio) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(260 + ratio * 420, now);
      gain.gain.setValueAtTime(0.032, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.connect(gain);
      this._route(gain, 0.05);
      osc.start(now);
      osc.stop(now + 0.05);
    }

    // Authentic heavy bowling ball landing thud onto hollow maple lane planks
    playThrow(power) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const strength = 0.7 + power * 0.45;

      // 1. Sub-bass hollow lane floor thump (58Hz -> 38Hz)
      const subOsc = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      subOsc.type = "sine";
      subOsc.frequency.setValueAtTime(92 + power * 24, now);
      subOsc.frequency.exponentialRampToValueAtTime(40, now + 0.16);
      subGain.gain.setValueAtTime(0.38 * strength, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      subOsc.connect(subGain);
      this._route(subGain, 0.45);
      subOsc.start(now);
      subOsc.stop(now + 0.24);

      // 2. Maple plank hollow slap resonance (~175Hz)
      const deckOsc = this.ctx.createOscillator();
      const deckGain = this.ctx.createGain();
      deckOsc.type = "triangle";
      deckOsc.frequency.setValueAtTime(195, now);
      deckOsc.frequency.exponentialRampToValueAtTime(112, now + 0.085);
      deckGain.gain.setValueAtTime(0.18 * strength, now);
      deckGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      deckOsc.connect(deckGain);
      this._route(deckGain, 0.35);
      deckOsc.start(now);
      deckOsc.stop(now + 0.11);

      // 3. Brief ball-drop surface contact burst
      if (this.whiteNoiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.whiteNoiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(340, now);
        bp.Q.value = 1.6;
        const nGain = this.ctx.createGain();
        nGain.gain.setValueAtTime(0.22 * strength, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
        src.connect(bp);
        bp.connect(nGain);
        this._route(nGain, 0.38);
        src.start(now);
        src.stop(now + 0.085);
      }
    }

    // Authentic continuous maple-wood bowling lane rolling sound (multi-band wood floor acoustics)
    startRollLoop() {
      if (!this._ready()) return;
      this.stopRollLoop();
      if (!this.woodRollBuffer) return;

      const src = this.ctx.createBufferSource();
      src.buffer = this.woodRollBuffer;
      src.loop = true;

      // Band 1: Deep hollow sub-deck rumble (55-110 Hz)
      const subFilter = this.ctx.createBiquadFilter();
      subFilter.type = "lowpass";
      subFilter.frequency.value = 105;
      subFilter.Q.value = 1.6;
      const subGain = this.ctx.createGain();
      subGain.gain.value = 0.001;

      // Band 2: Maple board resonance (165-280 Hz)
      const woodFilter = this.ctx.createBiquadFilter();
      woodFilter.type = "bandpass";
      woodFilter.frequency.value = 195;
      woodFilter.Q.value = 2.1;
      const woodGain = this.ctx.createGain();
      woodGain.gain.value = 0.001;

      // Band 3: Urethane-on-oil / curve friction surface hiss (500-1150 Hz)
      const surfaceFilter = this.ctx.createBiquadFilter();
      surfaceFilter.type = "bandpass";
      surfaceFilter.frequency.value = 680;
      surfaceFilter.Q.value = 1.8;
      const surfaceGain = this.ctx.createGain();
      surfaceGain.gain.value = 0.0005;

      // Subtle board-seam rolling modulation LFO (creates real rolling cadence)
      const seamLfo = this.ctx.createOscillator();
      seamLfo.type = "sine";
      seamLfo.frequency.value = 8.5;
      const seamDepth = this.ctx.createGain();
      seamDepth.gain.value = 26;
      seamLfo.connect(seamDepth);
      seamDepth.connect(woodFilter.frequency);

      // Sum rolling channels
      const rollBus = this.ctx.createGain();
      rollBus.gain.value = 1.0;

      src.connect(subFilter).connect(subGain).connect(rollBus);
      src.connect(woodFilter).connect(woodGain).connect(rollBus);
      src.connect(surfaceFilter).connect(surfaceGain).connect(rollBus);

      this._route(rollBus, 0.42);

      src.start();
      seamLfo.start();

      this.rollNodes = {
        src,
        seamLfo,
        subFilter,
        subGain,
        woodFilter,
        woodGain,
        surfaceFilter,
        surfaceGain,
        rollBus,
      };
    }

    updateRollLoop(speedNorm, curveNorm, inGutter) {
      if (!this.rollNodes || !this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const spd = Math.max(0, Math.min(1.5, speedNorm));
      const curve = Math.min(1, Math.abs(curveNorm));

      if (inGutter) {
        // Hollow plastic gutter channel sound
        this.rollNodes.subGain.gain.setTargetAtTime(spd * 0.14, now, 0.04);
        this.rollNodes.woodFilter.frequency.setTargetAtTime(240 + spd * 60, now, 0.05);
        this.rollNodes.woodGain.gain.setTargetAtTime(spd * 0.18, now, 0.04);
        this.rollNodes.surfaceFilter.frequency.setTargetAtTime(520, now, 0.05);
        this.rollNodes.surfaceGain.gain.setTargetAtTime(spd * 0.08, now, 0.04);
        this.rollNodes.seamLfo.frequency.setTargetAtTime(5.0 + spd * 4, now, 0.05);
      } else {
        // Real maple-lane rolling acoustics: deep rumble + board resonance + hook friction
        this.rollNodes.subFilter.frequency.setTargetAtTime(88 + spd * 38, now, 0.05);
        this.rollNodes.subGain.gain.setTargetAtTime(spd * 0.44, now, 0.04);

        this.rollNodes.woodFilter.frequency.setTargetAtTime(165 + spd * 95 + curve * 55, now, 0.05);
        this.rollNodes.woodGain.gain.setTargetAtTime(spd * (0.28 + curve * 0.12), now, 0.04);

        // Curving increases realistic ball-on-wood friction bite
        this.rollNodes.surfaceFilter.frequency.setTargetAtTime(580 + spd * 220 + curve * 460, now, 0.04);
        this.rollNodes.surfaceGain.gain.setTargetAtTime(spd * (0.045 + curve * 0.14), now, 0.04);

        this.rollNodes.seamLfo.frequency.setTargetAtTime(6.5 + spd * 8.5, now, 0.05);
      }
    }

    stopRollLoop() {
      if (!this.rollNodes) return;
      try {
        this.rollNodes.src.stop();
        this.rollNodes.seamLfo.stop();
        this.rollNodes.rollBus.disconnect();
      } catch (_) {}
      this.rollNodes = null;
    }

    // Internal helper: synthesize one high-impact hard-rock maple pin wooden crash at time `t`
    _triggerMapleClack(t, volume, pitchJitter = 1.0, isHeavy = false, includeCoreThump = false) {
      const heavyScale = isHeavy ? 0.72 : 1.0;

      // 1. Explosive broadband whip-crack transient (cuts hard on both speakers & phones!)
      if (this.whiteNoiseBuffer) {
        // High-snap Surlyn/maple crack (2.6-4.8 kHz)
        const crackSrc = this.ctx.createBufferSource();
        crackSrc.buffer = this.whiteNoiseBuffer;

        const crackBp = this.ctx.createBiquadFilter();
        crackBp.type = "bandpass";
        crackBp.frequency.setValueAtTime((isHeavy ? 1800 : 3000) * pitchJitter, t);
        crackBp.Q.value = 1.2;

        const crackGain = this.ctx.createGain();
        crackGain.gain.setValueAtTime(0.0001, t);
        crackGain.gain.linearRampToValueAtTime(volume * 1.15, t + 0.0012);
        crackGain.gain.exponentialRampToValueAtTime(0.001, t + 0.048);

        crackSrc.connect(crackBp).connect(crackGain);
        this._route(crackGain, 0.72, true);
        crackSrc.start(t);
        crackSrc.stop(t + 0.055);

        // Mid-wood crunch body burst (900-1700 Hz)
        const crunchSrc = this.ctx.createBufferSource();
        crunchSrc.buffer = this.whiteNoiseBuffer;

        const crunchBp = this.ctx.createBiquadFilter();
        crunchBp.type = "bandpass";
        crunchBp.frequency.setValueAtTime((isHeavy ? 820 : 1280) * pitchJitter, t);
        crunchBp.Q.value = 1.4;

        const crunchGain = this.ctx.createGain();
        crunchGain.gain.setValueAtTime(0.0001, t);
        crunchGain.gain.linearRampToValueAtTime(volume * 0.9, t + 0.002);
        crunchGain.gain.exponentialRampToValueAtTime(0.001, t + 0.068);

        crunchSrc.connect(crunchBp).connect(crunchGain);
        this._route(crunchGain, 0.65, true);
        crunchSrc.start(t);
        crunchSrc.stop(t + 0.075);
      }

      // 2. Hardwood maple cylinder modal resonances (loud, crisp inharmonic wood partials!)
      const modes = [
        { f: 790, amp: 0.42, decay: 0.11 },
        { f: 1295, amp: 0.38, decay: 0.092 },
        { f: 1960, amp: 0.32, decay: 0.074 },
        { f: 2880, amp: 0.24, decay: 0.054 },
        { f: 4250, amp: 0.16, decay: 0.038 },
      ];

      modes.forEach((m, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = idx < 2 ? "triangle" : "sine";
        const freq = m.f * heavyScale * pitchJitter * (0.96 + Math.random() * 0.08);
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.94, t + m.decay);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(volume * m.amp, t + 0.0014);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + m.decay);

        osc.connect(gain);
        this._route(gain, 0.75, true);
        osc.start(t);
        osc.stop(t + m.decay + 0.012);
      });

      // 3. Heavy 15lb bowling ball chest-slam impact (sub + punchy mid-bass so phones feel it too!)
      if (includeCoreThump) {
        // Punchy upper-bass slam (240Hz -> 88Hz, audible on mobile speakers!)
        const punch = this.ctx.createOscillator();
        const punchGain = this.ctx.createGain();
        punch.type = "triangle";
        punch.frequency.setValueAtTime(isHeavy ? 185 : 245, t);
        punch.frequency.exponentialRampToValueAtTime(84, t + 0.085);
        punchGain.gain.setValueAtTime(volume * 0.78, t);
        punchGain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        punch.connect(punchGain);
        this._route(punchGain, 0.55, true);
        punch.start(t);
        punch.stop(t + 0.12);

        // Deep sub-bass boom (120Hz -> 44Hz)
        const sub = this.ctx.createOscillator();
        const subGain = this.ctx.createGain();
        sub.type = "sine";
        sub.frequency.setValueAtTime(isHeavy ? 105 : 132, t);
        sub.frequency.exponentialRampToValueAtTime(44, t + 0.12);
        subGain.gain.setValueAtTime(volume * 0.72, t);
        subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        sub.connect(subGain);
        this._route(subGain, 0.45, true);
        sub.start(t);
        sub.stop(t + 0.16);
      }
    }

    // Explosive bowling pin strike/crash sound with dramatic wooden scatter cascade
    playPinHit(intensity = 1, combo = 1, isHeavy = false, isChain = false) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const comboBoost = Math.min(1.38, 1 + (combo - 1) * 0.07);
      const vol = Math.min(1.55, Math.max(0.75, intensity * 1.18)) * comboBoost;
      const baseJitter = 0.92 + Math.random() * 0.16;

      // Primary explosive maple impact crash + ball slam
      this._triggerMapleClack(now, vol, baseJitter, isHeavy, !isChain || combo <= 2);

      // Rich bowling-pin scatter explosion: staggered loud clacks echoing down the pin deck
      const scatterCount = isChain ? 2 : Math.min(5, 2 + Math.floor(intensity * 2.2));
      for (let i = 0; i < scatterCount; i++) {
        const delay = 0.015 + i * 0.021 + Math.random() * 0.018;
        const subVol = vol * (0.68 - i * 0.1);
        const jitter = 0.85 + Math.random() * 0.32;
        if (subVol > 0.12) {
          this._triggerMapleClack(now + delay, subVol, jitter, isHeavy && i === 0, false);
        }
      }
    }

    // Crisp wooden deck bounce clack when a knocked pin slaps the maple lane floor
    playPinBounce(intensity = 0.5, isHeavy = false) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      if (now - this.lastBounceTime < 0.016) return;
      this.lastBounceTime = now;
      const vol = Math.min(0.85, Math.max(0.24, intensity * 0.76));
      const jitter = 0.85 + Math.random() * 0.3;
      this._triggerMapleClack(now, vol, jitter, isHeavy, false);
    }

    playPinPanic(type) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      if (type === "coward") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(1120, now + 0.085);
        osc.frequency.exponentialRampToValueAtTime(760, now + 0.13);
        gain.gain.setValueAtTime(0.065, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(gain);
        this._route(gain, 0.2);
        osc.start(now);
        osc.stop(now + 0.15);
      } else if (type === "cluster") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(640, now);
        osc.frequency.setValueAtTime(860, now + 0.04);
        osc.frequency.setValueAtTime(1040, now + 0.08);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.connect(gain);
        this._route(gain, 0.2);
        osc.start(now);
        osc.stop(now + 0.14);
      } else if (type === "heavy") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(125, now);
        osc.frequency.exponentialRampToValueAtTime(72, now + 0.12);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.connect(gain);
        this._route(gain, 0.22);
        osc.start(now);
        osc.stop(now + 0.14);
      } else {
        osc.type = "sine";
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(600, now + 0.07);
        gain.gain.setValueAtTime(0.045, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.connect(gain);
        this._route(gain, 0.15);
        osc.start(now);
        osc.stop(now + 0.09);
      }
    }

    playHeavyBump() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      this._triggerMapleClack(now, 0.65, 0.72, true, true);
    }

    playGutter() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.exponentialRampToValueAtTime(74, now + 0.2);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
      osc.connect(gain);
      this._route(gain, 0.45);
      osc.start(now);
      osc.stop(now + 0.25);
    }

    playNearMiss() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.09);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      this._route(gain, 0.25);
      osc.start(now);
      osc.stop(now + 0.15);
    }

    playShieldPickup() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      [523.25, 659.25, 987.77].forEach((freq, i) => {
        const t = now + i * 0.05;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.1, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        osc.connect(gain);
        this._route(gain, 0.28);
        osc.start(t);
        osc.stop(t + 0.2);
      });
    }

    playShieldBounce() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(680, now + 0.14);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      this._route(gain, 0.35);
      osc.start(now);
      osc.stop(now + 0.2);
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
        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
        osc.connect(gain);
        this._route(gain, 0.38);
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
        gain.gain.setValueAtTime(0.11, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(gain);
        this._route(gain, 0.32);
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
        filter.frequency.value = 880;
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.linearRampToValueAtTime(freq * 0.94, t + 0.1);
        gain.gain.setValueAtTime(0.06, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        osc.connect(filter).connect(gain);
        this._route(gain, 0.2);
        osc.start(t);
        osc.stop(t + 0.15);
      });
    }
  }

  return SoundEngine;
});
