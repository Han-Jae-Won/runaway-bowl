// 100 cute Korean bowling pin hit voice lines & Web Speech / Formant voice engine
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

  class CuteVoiceEngine {
    constructor(audioEngine) {
      this.audio = audioEngine || null;
      this.enabled = true;
      this.koVoice = null;
      this.lastSpokenAt = 0;
      this.minIntervalMs = 520;
      this.bag = [];
      this.lastIndex = -1;
      this._initVoices();
    }

    _initVoices() {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      const pickKoreanVoice = () => {
        try {
          const voices = window.speechSynthesis.getVoices() || [];
          const koVoices = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith("ko"));
          if (koVoices.length > 0) {
            // Prefer brighter/female Korean voices when available for cuter tone
            const preferred =
              koVoices.find((v) => /heami|sunhi|yuna|sora|female|google|kr/i.test(v.name)) || koVoices[0];
            this.koVoice = preferred;
          }
        } catch (_) {}
      };

      pickKoreanVoice();
      if (window.speechSynthesis.addEventListener) {
        window.speechSynthesis.addEventListener("voiceschanged", pickKoreanVoice);
      } else {
        window.speechSynthesis.onvoiceschanged = pickKoreanVoice;
      }
    }

    setEnabled(enabled) {
      this.enabled = Boolean(enabled);
      if (!this.enabled) {
        this.stop();
      }
    }

    // Call on user gesture to warm up mobile speech synthesis permissions cleanly
    unlock() {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      try {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      } catch (_) {}
    }

    stop() {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      try {
        window.speechSynthesis.cancel();
      } catch (_) {}
    }

    // Draw a random voice line index from 0..99 using a Fisher-Yates shuffle bag (no rapid repeats)
    pickRandomEntry(rng = Math.random) {
      if (this.bag.length === 0) {
        this.bag = Array.from({ length: PIN_VOICE_LINES.length }, (_, i) => i);
        for (let i = this.bag.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          const tmp = this.bag[i];
          this.bag[i] = this.bag[j];
          this.bag[j] = tmp;
        }
        // Prevent consecutive repeat across bag refill boundary
        if (this.bag[this.bag.length - 1] === this.lastIndex && this.bag.length > 1) {
          const tmp = this.bag[0];
          this.bag[0] = this.bag[this.bag.length - 1];
          this.bag[this.bag.length - 1] = tmp;
        }
      }
      const index = this.bag.pop();
      this.lastIndex = index;
      return {
        index,
        text: PIN_VOICE_LINES[index],
      };
    }

    // Synthesize a cute cartoon formant chirp fallback if Web Speech API is unavailable
    _playCuteFormantFallback(seedIndex) {
      if (!this.audio || !this.audio._ready || !this.audio._ready()) return;
      const ctx = this.audio.ctx;
      const now = ctx.currentTime;

      // Deterministic cute vowel/pitch contour per index 0..99
      const basePitch = 520 + (seedIndex % 10) * 32;
      const rise = ((seedIndex >> 2) % 5) * 65 + 140;
      const drop = ((seedIndex >> 3) % 4) * 55 + 90;
      const dur = 0.14 + (seedIndex % 4) * 0.03;

      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(basePitch, now);
      osc.frequency.exponentialRampToValueAtTime(basePitch + rise, now + dur * 0.42);
      osc.frequency.exponentialRampToValueAtTime(Math.max(360, basePitch - drop), now + dur);

      // Cute nasal/chipmunk formant bandpass
      const formant = ctx.createBiquadFilter();
      formant.type = "bandpass";
      formant.frequency.setValueAtTime(1450 + (seedIndex % 7) * 140, now);
      formant.Q.value = 2.4;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(formant).connect(gain);
      this.audio._route(gain, 0.25);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    // Speak a cute voice line on pin impact; returns the chosen text so the pin can also display it!
    speakHit(pinType = "normal") {
      const entry = this.pickRandomEntry();
      if (!this.enabled) return entry.text;

      const nowMs = Date.now();
      if (nowMs - this.lastSpokenAt < this.minIntervalMs) {
        return entry.text;
      }
      this.lastSpokenAt = nowMs;

      if (typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined") {
        try {
          // Clear any lingering utterance so voice fires crisply right on pin hit
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(entry.text);
          utter.lang = "ko-KR";
          if (this.koVoice) {
            utter.voice = this.koVoice;
          }

          // Cute high-pitched playful tone (heavy pin slightly deeper-cute, sprinter extra squeaky!)
          if (pinType === "heavy") {
            utter.pitch = 1.32 + Math.random() * 0.22;
            utter.rate = 1.08 + Math.random() * 0.14;
          } else if (pinType === "sprinter") {
            utter.pitch = 1.75 + Math.random() * 0.22;
            utter.rate = 1.3 + Math.random() * 0.16;
          } else {
            utter.pitch = 1.55 + Math.random() * 0.35;
            utter.rate = 1.18 + Math.random() * 0.2;
          }
          utter.volume = 0.95;

          utter.onerror = () => {
            this._playCuteFormantFallback(entry.index);
          };

          window.speechSynthesis.speak(utter);
          return entry.text;
        } catch (_) {
          this._playCuteFormantFallback(entry.index);
          return entry.text;
        }
      }

      this._playCuteFormantFallback(entry.index);
      return entry.text;
    }
  }

  return {
    PIN_VOICE_LINES,
    CuteVoiceEngine,
  };
});
