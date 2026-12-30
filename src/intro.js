// 4-Scene Realistic In-Engine Cinematic Trailer Director for RUNAWAY BOWL
// Runs live 2.5D physics, fleeing pin AI, mid-roll curving, 3-ball morphing, and slow-mo Fever Strikes on the Title Screen!
(function (root, factory) {
  const Config = root.RunawayConfig || (typeof require !== "undefined" ? require("./config.js") : null);
  const Rules = root.RunawayRules || (typeof require !== "undefined" ? require("./rules.js") : null);
  const PinAI = root.RunawayPinAI || (typeof require !== "undefined" ? require("./pinAi.js") : null);
  const Physics = root.RunawayPhysics || (typeof require !== "undefined" ? require("./physics.js") : null);
  const I18n = root.RunawayI18n || (typeof require !== "undefined" ? require("./i18n.js") : null);
  const exported = factory(Config, Rules, PinAI, Physics, I18n);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  root.RunawayIntro = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config, Rules, PinAI, Physics, I18n) {
  const { PHYSICS } = Config;

  const SCENES = [
    {
      id: "runaway",
      duration: 3.6,
      rack: 1,
      accent: "#38e8ff",
      badgeEn: "01 · RUNAWAY PINS",
      badgeKo: "01 · 도망가는 핀",
      titleEn: "WAIT... THE PINS RUN AWAY?!",
      titleKo: "잠깐... 볼링핀이 도망친다고?!",
      subEn: "Sprinters bolt, Cowards leap & Clusters scatter before impact!",
      subKo: "미니핀은 돌진, 겁쟁이는 점프, 뭉치기 핀은 막판에 사방 산개!",
    },
    {
      id: "curve",
      duration: 3.6,
      rack: 1,
      accent: "#ffd23f",
      badgeEn: "02 · MID-ROLL CURVE",
      badgeKo: "02 · 실시간 커브 추적",
      titleEn: "CURVE MID-ROLL TO HUNT THEM!",
      titleKo: "굴러가는 중 커브로 끝까지 추적!",
      subEn: "Fake one way, then hook hard mid-roll to catch fleeing pins!",
      subKo: "페이크 조준 후 반대 방향 커브로 도망치는 핀을 낚아채세요!",
    },
    {
      id: "arsenal",
      duration: 3.8,
      rack: 2,
      accent: "#c77dff",
      badgeEn: "03 · 3-BALL MORPH",
      badgeKo: "03 · 3종 볼 실시간 변신",
      titleEn: "RICOCHET WALLS → TITAN SMASH!",
      titleKo: "벽 튕기기 리코셰 → 타이탄 광폭 변신!",
      subEn: "Bank off gutters, hit Turbo Pads & swap to Titan Ball mid-roll!",
      subKo: "거터 벽 반사 + 터보 패드 가속 + 핀 직전 타이탄 볼 변신!",
    },
    {
      id: "fever",
      duration: 3.8,
      rack: 4,
      accent: "#ff5678",
      badgeEn: "04 · KING PIN & FEVER x2",
      badgeKo: "04 · 황금 킹핀 & 피버 2배",
      titleEn: "SMASH KING PIN · IGNITE FEVER!",
      titleKo: "황금 킹핀 격파 · 피버 2배 대폭발!",
      subEn: "Slow-mo strike explosions, 6 cheering mascots & custom pin faces!",
      subKo: "슬로우모션 스트라이크 대폭발 · 6인치어 마스코트 · 핀 얼굴 커스텀!",
    },
  ];

  const TOTAL_DURATION = SCENES.reduce((sum, s) => sum + s.duration, 0);

  function createIntroDirector() {
    let sceneIdx = 0;
    let sceneTime = 0;
    let launched = false;
    let swappedToTitan = false;
    let strikeBannerShown = false;
    let paused = false;

    function setupScene(state, idx, callbacks = {}) {
      sceneIdx = ((idx % SCENES.length) + SCENES.length) % SCENES.length;
      sceneTime = 0;
      launched = false;
      swappedToTitan = false;
      strikeBannerShown = false;

      const sc = SCENES[sceneIdx];
      // Use deterministic per-scene RNG so the cinematic trailer hits its dramatic beats every time!
      const rng = Rules.createSeededRng(20261230 + sceneIdx * 777);

      state.rack = sc.rack;
      state.pins = Rules.createRack(sc.rack, rng);
      state.particles = [];
      state.confetti = [];
      state.shockwaves = [];
      state.popups = [];
      state.trail = [];
      state.banner = null;
      state.shieldPickup = null;
      state.boostPads = [];
      state.bonusRings = [];
      state.throwKnocked = 0;
      state.throwCombo = 0;
      state.throwCurveUsed = 0;
      state.hadGutter = false;
      state.gutterShield = false;
      state.slowMoTimer = 0;
      state.slowMoTriggeredThisThrow = false;
      state.hitstop = 0;
      state.shakeTime = 0;
      state.zoomPunch = 0;
      state.feverActive = sc.id === "fever";
      state.feverMeter = sc.id === "fever" ? 100 : 45;
      state.keys.left = false;
      state.keys.right = false;

      // Temporarily force fleeing AI during trailer scenes so viewers always see the signature runaway pins
      state._introStressBackup = state.stressFreeMode;
      state.stressFreeMode = false;

      if (sc.id === "runaway") {
        state.ball = Rules.createBall(0.0, "curve");
        state.ballType = "curve";
        if (state.pins[0]) {
          PinAI.pinSay(state.pins[0], I18n && I18n.getLang() === "ko" ? "온다 온다!" : "HERE IT COMES!", 0.9);
        }
      } else if (sc.id === "curve") {
        state.ball = Rules.createBall(-0.34, "curve");
        state.ballType = "curve";
        if (state.pins[2]) {
          PinAI.pinSay(state.pins[2], I18n && I18n.getLang() === "ko" ? "못 잡지~" : "CAN'T CATCH ME!", 0.95);
        }
      } else if (sc.id === "arsenal") {
        state.ball = Rules.createBall(0.46, "ricochet");
        state.ballType = "ricochet";
        state.boostPads = [{ x: -0.05, y: 0.44, w: PHYSICS.BOOST_PAD_W, h: PHYSICS.BOOST_PAD_H, used: false, pulse: 0 }];
        state.bonusRings = [{ x: -0.1, y: 0.54, radius: PHYSICS.BONUS_RING_RADIUS, collected: false, pulse: 0 }];
      } else if (sc.id === "fever") {
        state.ball = Rules.createBall(0.0, "titan");
        state.ballType = "titan";
        // Put Golden King Pin front-and-center for maximum visual drama!
        state.pins.forEach((p, i) => {
          p.isGoldenKing = i === 1 || i === 4;
        });
      }

      if (callbacks.onSceneChange) {
        callbacks.onSceneChange(sceneIdx, sc);
      }
    }

    function computeCamera(sc, t) {
      // Smooth Pixar/arcade-style dynamic camera framing (zoom & subtle pan)
      let zoom = 1.0;
      let panY = 0;
      if (sc.id === "runaway") {
        zoom = 1.0 + Math.min(1, t / 2.2) * 0.12;
        panY = -Math.min(1, t / 2.2) * 55;
      } else if (sc.id === "curve") {
        zoom = 1.02 + Math.sin(Math.min(1, t / 2.6) * Math.PI) * 0.1;
        panY = -Math.min(1, t / 2.0) * 42;
      } else if (sc.id === "arsenal") {
        zoom = 1.02 + Math.min(1, Math.max(0, t - 0.8) / 1.4) * 0.11;
        panY = -Math.min(1, t / 2.4) * 48;
      } else if (sc.id === "fever") {
        const hitBoost = t > 0.95 ? Math.min(1, (t - 0.95) / 0.35) * 0.08 : 0;
        zoom = 1.03 + Math.min(1, t / 1.6) * 0.08 + hitBoost;
        panY = -Math.min(1, t / 1.8) * 58;
      }
      // Crossfade alpha at scene start/end
      const fadeIn = Math.min(1, t / 0.28);
      const fadeOut = Math.min(1, (sc.duration - t) / 0.3);
      return { zoom, panY, fadeAlpha: Math.min(fadeIn, fadeOut) };
    }

    function update(state, rawDt, callbacks = {}) {
      if (paused) return;
      const sc = SCENES[sceneIdx];

      // Preserve user's real score/best/achievements while trailer runs live physics!
      const savedScore = state.score;
      const savedBest = state.bestScore;
      const savedNewBest = state.newBestAchieved;
      const savedTotalPins = state.totalPinsKnocked;
      const savedStrikes = state.strikes;
      const savedClears = state.clears;
      const savedBestCombo = state.bestCombo;
      const savedNearMiss = state.nearMissCount;
      const savedKingPins = state.kingPinsKnocked;
      const savedAch = state.unlockedAchievements.slice();

      let dt = rawDt;
      if (state.slowMoTimer > 0) {
        state.slowMoTimer = Math.max(0, state.slowMoTimer - rawDt);
        dt = rawDt * 0.36;
      }
      sceneTime += rawDt;

      // Silent visual-only callbacks (never trigger real achievements/HUD score pollution, optional subtle FX)
      const introSimCb = {
        onPopup: callbacks.onPopup,
        onShake: callbacks.onShake,
        onShockwave: callbacks.onShockwave,
        onConfetti: callbacks.onConfetti,
        onSpawnParticles: callbacks.onSpawnParticles,
        onCurveSpark: callbacks.onCurveSpark,
        onPinHit: callbacks.onPinHit,
        onShieldBounce: callbacks.onShieldBounce,
        onBoostPad: callbacks.onBoostPad,
        onBonusRing: callbacks.onBonusRing,
      };

      // Choreography triggers per scene
      if (!launched && sceneTime >= 0.48) {
        launched = true;
        const b = state.ball;
        b.active = true;
        b.maxSpinEnergy = 1.35;
        b.spinEnergy = 1.35;

        if (sc.id === "runaway") {
          b.vy = 0.88;
          b.vx = 0;
          b.sweetSpot = false;
        } else if (sc.id === "curve") {
          b.vy = 0.94;
          b.vx = -0.18;
          b.sweetSpot = true;
          if (callbacks.onPopup) callbacks.onPopup(b.x, 0.14, 0.05, "MAX SPIN!", "#ffd23f", 1.15);
          if (callbacks.onSpawnParticles) callbacks.onSpawnParticles(b.x, 0.06, 0.03, 14, "#ffd23f", 0.5, 4.5);
        } else if (sc.id === "arsenal") {
          b.vy = 0.96;
          b.vx = 1.18; // Deliberate angled bank shot into right gutter wall!
          b.ricochetLeft = 3;
          b.sweetSpot = true;
        } else if (sc.id === "fever") {
          b.vy = 1.18;
          b.vx = 0;
          b.sweetSpot = true;
          if (callbacks.onPopup) callbacks.onPopup(0, 0.14, 0.05, "🔥 FEVER SHOT!", "#ff5678", 1.22);
        }
      }

      // Mid-roll steering & ball morph beats
      if (launched && state.ball && state.ball.active) {
        if (sc.id === "curve") {
          // Whip a dramatic sharp right curve right as pins try to escape!
          state.keys.right = state.ball.y > 0.2 && state.ball.y < 0.72;
          state.keys.left = false;
        } else if (sc.id === "arsenal") {
          state.keys.left = false;
          state.keys.right = false;
          // Mid-roll live morph into TITAN BALL right after the wall ricochet!
          if (!swappedToTitan && state.ball.bouncedThisThrow && state.ball.y > 0.42) {
            swappedToTitan = true;
            state.ball.ballType = "titan";
            state.ballType = "titan";
            state.ball.swapFlashTimer = 0.28;
            if (callbacks.onBallSwap) callbacks.onBallSwap("titan");
            if (callbacks.onShockwave) callbacks.onShockwave(state.ball.x, state.ball.y, "#ff6b35", 1.35);
            if (callbacks.onSpawnParticles) callbacks.onSpawnParticles(state.ball.x, state.ball.y, 0.04, 18, "#ff6b35", 0.65, 5);
            if (callbacks.onPopup) {
              const txt = I18n && I18n.getLang() === "ko" ? "💥 타이탄 변신!" : "💥 TITAN MORPH!";
              callbacks.onPopup(state.ball.x, state.ball.y, 0.12, txt, "#ff6b35", 1.2);
            }
          }
        } else if (sc.id === "fever") {
          if (!strikeBannerShown && state.throwKnocked >= 5) {
            strikeBannerShown = true;
            state.slowMoTimer = 0.75;
            state.zoomPunch = 0.08;
            if (callbacks.onConfetti) callbacks.onConfetti(54);
            if (callbacks.onShockwave) callbacks.onShockwave(0, 0.74, "#ffd23f", 2.2);
            state.banner = {
              text: "STRIKE!!",
              sub: I18n && I18n.getLang() === "ko" ? "🔥 피버 2배 대폭발!" : "🔥 FEVER x2 WIPEOUT!",
              color: "#ffd23f",
              timer: 1.5,
              duration: 1.5,
            };
          }
        }
      }

      // Step authentic PinAI + Physics inside TITLE mode!
      const prevPhase = state.phase;
      if (!launched) {
        state.phase = sceneTime > 0.18 ? "CHARGING" : "AIMING";
        state.chargeVal = Rules.clamp(0.35 + (sceneTime / 0.48) * 0.56, 0.35, 0.92);
        PinAI.updatePreRollPins(state, dt);
      } else {
        state.phase = "ROLLING";
        PinAI.updateRollingPinsAI(state, dt, introSimCb);
        Physics.updatePhysics(state, dt, introSimCb);
      }
      state.phase = prevPhase; // Restore "TITLE"

      // Restore protected player stats
      state.score = savedScore;
      state.bestScore = savedBest;
      state.newBestAchieved = savedNewBest;
      state.totalPinsKnocked = savedTotalPins;
      state.strikes = savedStrikes;
      state.clears = savedClears;
      state.bestCombo = savedBestCombo;
      state.nearMissCount = savedNearMiss;
      state.kingPinsKnocked = savedKingPins;
      state.unlockedAchievements = savedAch;
      if (state._introStressBackup !== undefined) {
        state.stressFreeMode = state._introStressBackup;
      }

      // Attach camera & HUD metadata for Renderer
      const cam = computeCamera(sc, sceneTime);
      state.introMeta = {
        active: true,
        sceneIndex: sceneIdx,
        sceneCount: SCENES.length,
        sceneId: sc.id,
        sceneProgress: Rules.clamp(sceneTime / sc.duration, 0, 1),
        accent: sc.accent,
        zoom: cam.zoom,
        panY: cam.panY,
        fadeAlpha: cam.fadeAlpha,
        badge: I18n && I18n.getLang() === "ko" ? sc.badgeKo : sc.badgeEn,
        title: I18n && I18n.getLang() === "ko" ? sc.titleKo : sc.titleEn,
        sub: I18n && I18n.getLang() === "ko" ? sc.subKo : sc.subEn,
      };

      // Advance to next cinematic scene seamlessly!
      if (sceneTime >= sc.duration) {
        setupScene(state, (sceneIdx + 1) % SCENES.length, callbacks);
      }
    }

    function stop(state) {
      if (state._introStressBackup !== undefined) {
        state.stressFreeMode = state._introStressBackup;
        delete state._introStressBackup;
      }
      state.introMeta = null;
      state.keys.left = false;
      state.keys.right = false;
    }

    return {
      start: (state, callbacks) => setupScene(state, 0, callbacks),
      jumpToScene: (state, idx, callbacks) => setupScene(state, idx, callbacks),
      update,
      stop,
      getSceneIndex: () => sceneIdx,
      setPaused: (v) => {
        paused = Boolean(v);
      },
      isPaused: () => paused,
    };
  }

  return {
    SCENES,
    TOTAL_DURATION,
    createIntroDirector,
  };
});
