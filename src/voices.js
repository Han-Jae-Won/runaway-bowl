// 100 cute natural Korean neural voice MP3 clips (assets/voices/v00.mp3 .. v99.mp3)
(function (root, factory) {
  const exported = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  root.RunawayVoices = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  // Exactly 100 distinct cute & funny Korean reactions when pins get hit!
  const PIN_VOICE_LINES = [
    "아파!",
    "아야!",
    "아얏!",
    "으아악!",
    "살려줘!",
    "내 머리!",
    "어지러워!",
    "넘어간다!",
    "아이쿠!",
    "너무 세요!",
    "힝구!",
    "으앙!",
    "억울해!",
    "반칙이야!",
    "별이 보여!",
    "하늘을 난다!",
    "잠깐만요!",
    "도망칠걸!",
    "깜짝이야!",
    "으악 아파!",
    "내 허리!",
    "빙글빙글!",
    "날아간다!",
    "살살 쳐줘!",
    "너무해!",
    "미워!",
    "으에엥!",
    "끼야악!",
    "당했다!",
    "앗 따가워!",
    "어머나!",
    "큰일 났다!",
    "피할 수 있었는데!",
    "으갹!",
    "꾸엑!",
    "나 떨어져요!",
    "엄마야!",
    "아이고 내 팔자!",
    "정신이 혼미해!",
    "눈이 핑핑 돌아!",
    "아파요 아파!",
    "또 맞았어!",
    "그만 때려요!",
    "내 다리!",
    "공이 너무 커!",
    "훅이 반칙이야!",
    "커브 싫어!",
    "으악 깜짝아!",
    "어푸어푸!",
    "데굴데굴!",
    "굴러가요!",
    "나 좀 잡아줘!",
    "삐용삐용!",
    "호두과자 됐어!",
    "납작해졌어!",
    "우주까지 날아가!",
    "기절 직전!",
    "헤롱헤롱!",
    "으하앙!",
    "왜 나만 때려!",
    "옆 핀 때리지!",
    "나 아직 준비 안 됐어!",
    "잠시만 타임!",
    "아구구!",
    "아야야야!",
    "으아 아파라!",
    "머리가 띵해!",
    "종소리 들려!",
    "치사해!",
    "다음엔 피할 거야!",
    "복수할 거야!",
    "으으 분하다!",
    "심장 떨어졌어!",
    "간 떨어지겠네!",
    "깜놀!",
    "후덜덜!",
    "나 비싼 핀인데!",
    "페인트 벗겨져!",
    "나무 아파요!",
    "스트라이크 안 돼!",
    "제발 한 개만 살려줘!",
    "나는 무죄야!",
    "으아앙 엄마!",
    "눈물 찔끔!",
    "코 찡긋!",
    "엉덩이 아파!",
    "바닥 딱딱해!",
    "어깨 뭉쳤어!",
    "병원 가야 해!",
    "반창고 붙여줘!",
    "호 해줘요!",
    "으앙 아야!",
    "너무 빨라요!",
    "브레이크 좀 밟아!",
    "풍선처럼 날아가!",
    "어디로 가는 거야!",
    "도랑으로 가라니까!",
    "에이 몰라 누울래!",
    "오늘 장사 끝!",
    "완벽하게 당했네!",
  ];

  function getVoiceClipUrl(index) {
    const padded = String(index).padStart(2, "0");
    return `assets/voices/v${padded}.mp3`;
  }

  class CuteVoiceEngine {
    constructor(audioEngine) {
      this.audio = audioEngine || null;
      this.enabled = true;
      this.lastSpokenAt = 0;
      this.minIntervalMs = 950;
      this.bag = [];
      this.lastIndex = -1;
      this.bufferCache = new Map();
      this.pendingFetches = new Map();
      this.activeSource = null;
      this.activeHtmlAudio = null;
      this.pendingTimer = null;
      this._refillBag();
    }

    _refillBag(rng = Math.random) {
      this.bag = Array.from({ length: PIN_VOICE_LINES.length }, (_, i) => i);
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = this.bag[i];
        this.bag[i] = this.bag[j];
        this.bag[j] = tmp;
      }
      if (this.bag[this.bag.length - 1] === this.lastIndex && this.bag.length > 1) {
        const tmp = this.bag[0];
        this.bag[0] = this.bag[this.bag.length - 1];
        this.bag[this.bag.length - 1] = tmp;
      }
    }

    setEnabled(enabled) {
      this.enabled = Boolean(enabled);
      if (!this.enabled) {
        this.stop();
      }
    }

    unlock() {
      if (this.audio && this.audio.init) {
        this.audio.init();
      }
      this.preloadUpcoming(4);
    }

    stop() {
      if (this.pendingTimer) {
        clearTimeout(this.pendingTimer);
        this.pendingTimer = null;
      }
      if (this.activeSource) {
        try {
          this.activeSource.stop();
        } catch (_) {}
        this.activeSource = null;
      }
      if (this.activeHtmlAudio) {
        try {
          this.activeHtmlAudio.pause();
          this.activeHtmlAudio.currentTime = 0;
        } catch (_) {}
        this.activeHtmlAudio = null;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
        } catch (_) {}
      }
    }

    pickRandomEntry(rng = Math.random) {
      if (this.bag.length === 0) {
        this._refillBag(rng);
      }
      const index = this.bag.pop();
      this.lastIndex = index;
      return {
        index,
        text: PIN_VOICE_LINES[index],
        url: getVoiceClipUrl(index),
      };
    }

    _loadBuffer(index) {
      if (typeof fetch === "undefined" || !this.audio || !this.audio.ctx) {
        return Promise.resolve(null);
      }
      if (this.bufferCache.has(index)) {
        return Promise.resolve(this.bufferCache.get(index));
      }
      if (this.pendingFetches.has(index)) {
        return this.pendingFetches.get(index);
      }

      const url = getVoiceClipUrl(index);
      const promise = fetch(url)
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.arrayBuffer();
        })
        .then((arr) => this.audio.ctx.decodeAudioData(arr))
        .then((decoded) => {
          this.bufferCache.set(index, decoded);
          this.pendingFetches.delete(index);
          return decoded;
        })
        .catch(() => {
          this.pendingFetches.delete(index);
          return null;
        });

      this.pendingFetches.set(index, promise);
      return promise;
    }

    preloadUpcoming(count = 3) {
      if (typeof fetch === "undefined" || !this.audio || !this.audio.ctx) return;
      const len = this.bag.length;
      for (let i = 0; i < Math.min(count, len); i++) {
        const idx = this.bag[len - 1 - i];
        this._loadBuffer(idx);
      }
    }

    _playDecodedBuffer(buffer) {
      if (!this.enabled || !this.audio || !this.audio._ready || !this.audio._ready()) return;
      this.stop();
      const ctx = this.audio.ctx;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      // Keep natural 1.0 playback rate so human vocal formants stay 100% natural!
      src.playbackRate.value = 1.0;

      const gain = ctx.createGain();
      gain.gain.value = 1.0;

      src.connect(gain);
      this.audio._route(gain);
      src.onended = () => {
        if (this.activeSource === src) this.activeSource = null;
      };
      this.activeSource = src;
      src.start();
    }

    _playHtmlAudioFallback(url, text) {
      if (typeof Audio === "undefined") return;
      try {
        this.stop();
        const el = new Audio(url);
        el.volume = 0.95;
        this.activeHtmlAudio = el;
        el.play().catch(() => {
          this._playNaturalTtsFallback(text);
        });
      } catch (_) {
        this._playNaturalTtsFallback(text);
      }
    }

    _playNaturalTtsFallback(text) {
      if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = "ko-KR";
        // Natural pitch & rate if fallback is ever needed (never distorted chipmunk!)
        utter.pitch = 1.15;
        utter.rate = 1.08;
        utter.volume = 0.9;
        window.speechSynthesis.speak(utter);
      } catch (_) {}
    }

    speakHit() {
      const entry = this.pickRandomEntry();
      this.preloadUpcoming(3);

      if (!this.enabled) return entry.text;

      // Don't interrupt an already-speaking pin mid-word during the same impact burst!
      const nowMs = Date.now();
      if (this.activeSource || this.pendingTimer || nowMs - this.lastSpokenAt < this.minIntervalMs) {
        return entry.text;
      }
      this.lastSpokenAt = nowMs;

      // Brief 110ms beat so the real bowling strike crash hits first, then the cute voice pops clearly on top!
      const triggerPlay = () => {
        this.pendingTimer = null;
        if (!this.enabled) return;
        const cached = this.bufferCache.get(entry.index);
        if (cached) {
          this._playDecodedBuffer(cached);
          return;
        }
        if (this.audio && this.audio.ctx && typeof fetch !== "undefined") {
          this._loadBuffer(entry.index).then((decoded) => {
            if (decoded && this.enabled) {
              this._playDecodedBuffer(decoded);
            } else if (this.enabled) {
              this._playHtmlAudioFallback(entry.url, entry.text);
            }
          });
        } else {
          this._playHtmlAudioFallback(entry.url, entry.text);
        }
      };

      this.pendingTimer = setTimeout(triggerPlay, 110);
      return entry.text;
    }
  }

  return {
    PIN_VOICE_LINES,
    getVoiceClipUrl,
    CuteVoiceEngine,
  };
});
