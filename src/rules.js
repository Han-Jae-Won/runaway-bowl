// Pure DOM-free game rules, coordinate math, scoring, formations, gadgets, and state transitions
(function (root, factory) {
  const Config = root.RunawayConfig || (typeof require !== "undefined" ? require("./config.js") : null);
  const I18n = root.RunawayI18n || (typeof require !== "undefined" ? require("./i18n.js") : null);
  const exported = factory(Config, I18n);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  root.RunawayRules = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config, I18n) {
  const { CANVAS, GAME, PHYSICS, BALL_TYPES, SCORING, SPEED_PRESETS, STAGE_THEMES, PIN_META, RACK_SLOTS, RACK_FORMATIONS, RACK_PATTERNS } = Config;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function randRange(a, b, rng = Math.random) {
    return a + rng() * (b - a);
  }

  function pick(arr, rng = Math.random) {
    return arr[Math.floor(rng() * arr.length)];
  }

  // Mulberry32 deterministic PRNG for synchronized 1v1 online matches
  function createSeededRng(seed) {
    let a = (Number(seed) || 1) >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Frame-rate-independent damping: equivalent to multiplying by `perFrame60` each frame at 60Hz
  function damp(perFrame60, dt) {
    if (dt <= 0) return 1;
    return Math.pow(perFrame60, dt * 60);
  }

  // Perspective projection helpers
  function mapYDepth(y) {
    const clamped = clamp(y, -0.18, 1.18);
    return (clamped * 1.18) / (1 + 0.18 * clamped);
  }

  function halfWidthAtU(u) {
    return CANVAS.HALF_W_BOTTOM + (CANVAS.HALF_W_TOP - CANVAS.HALF_W_BOTTOM) * u;
  }

  function project(x, y, z = 0) {
    const u = mapYDepth(y);
    const hw = halfWidthAtU(u);
    const scale = 1 - u * 0.34;
    const sx = CANVAS.CENTER_X + x * hw;
    const sy = CANVAS.LANE_BOTTOM_Y - u * (CANVAS.LANE_BOTTOM_Y - CANVAS.LANE_TOP_Y) - z * 250 * scale;
    return { x: sx, y: sy, scale, hw, u };
  }

  function screenToLaneX(screenX, y = 0) {
    const u = mapYDepth(y);
    const hw = halfWidthAtU(u);
    return (screenX - CANVAS.CENTER_X) / hw;
  }

  // Accurate mapping from client coordinates to logical canvas coordinates,
  // accounting for `object-fit: contain` letterboxing / pillarboxing.
  function mapClientToCanvas(clientX, clientY, rect, logicalW = CANVAS.WIDTH, logicalH = CANVAS.HEIGHT) {
    const rectW = Math.max(1, rect.width);
    const rectH = Math.max(1, rect.height);
    const rectAspect = rectW / rectH;
    const logicalAspect = logicalW / logicalH;

    let renderW = rectW;
    let renderH = rectH;
    let offsetX = 0;
    let offsetY = 0;

    if (rectAspect > logicalAspect) {
      renderH = rectH;
      renderW = rectH * logicalAspect;
      offsetX = (rectW - renderW) * 0.5;
    } else if (rectAspect < logicalAspect) {
      renderW = rectW;
      renderH = rectW / logicalAspect;
      offsetY = (rectH - renderH) * 0.5;
    }

    const localX = clientX - rect.left - offsetX;
    const localY = clientY - rect.top - offsetY;

    return {
      x: (localX / renderW) * logicalW,
      y: (localY / renderH) * logicalH,
      inBounds: localX >= 0 && localX <= renderW && localY >= 0 && localY <= renderH,
      renderWidth: renderW,
      renderHeight: renderH,
      offsetX,
      offsetY,
    };
  }

  function getSpeedPreset(speedId) {
    return SPEED_PRESETS[speedId] || SPEED_PRESETS.normal;
  }

  function getBallType(ballTypeId) {
    return (BALL_TYPES && BALL_TYPES[ballTypeId]) || BALL_TYPES.curve;
  }

  function getStageTheme(rackNum) {
    const idx = Math.max(0, (rackNum - 1) % STAGE_THEMES.length);
    const base = STAGE_THEMES[idx];
    const localizedName = I18n && I18n.getBundle().stages && I18n.getBundle().stages[idx];
    return localizedName ? { ...base, name: localizedName } : base;
  }

  function getStandingPins(pins) {
    return pins.filter((p) => p.state !== "knocked");
  }

  function isSweetSpot(chargeVal) {
    return chargeVal >= PHYSICS.SWEET_MIN && chargeVal <= PHYSICS.SWEET_MAX;
  }

  function createBall(x = 0, ballType = "curve") {
    const bt = getBallType(ballType);
    return {
      x,
      y: 0.03,
      z: 0,
      vx: 0,
      vy: 0,
      spinX: 0,
      rollAngle: 0,
      spinEnergy: 1.0,
      maxSpinEnergy: 1.0,
      curveForce: 0,
      inGutter: false,
      gutterSide: 0,
      active: false,
      power: 0.75,
      sweetSpot: false,
      ballType: bt.id,
      ricochetLeft: bt.wallRicochetMax,
      bouncedThisThrow: false,
      swapFlashTimer: 0,
      edgeRiskActive: false,
      edgeNearMissAwarded: false,
    };
  }

  function createRack(rackNum, rng = Math.random) {
    const rNum = Math.max(1, rackNum);
    const formations = RACK_FORMATIONS || [RACK_SLOTS];
    const slots = formations[(rNum - 1) % formations.length];
    const pattern = RACK_PATTERNS[(rNum - 1) % RACK_PATTERNS.length];
    const speedBoost = 1 + Math.min(0.32, (rNum - 1) * 0.11);
    const reactWindowBoost = Math.min(0.12, (rNum - 1) * 0.04);

    // Pick Golden King Pin (Rack 1: center slot 4; Rack 5+: Giant Armored Boss King Pin at slot 0!)
    const isBossRack = rNum >= 5 || (rNum > 1 && rNum % 5 === 0);
    const kingSlotIdx = isBossRack ? 0 : rNum === 1 ? 4 : (rNum * 3) % slots.length;

    return slots.map((slot, idx) => {
      const type = pattern[idx % pattern.length];
      const meta = PIN_META[type];
      const isGoldenKing = idx === kingSlotIdx;
      const isBossKing = isBossRack && idx === 0;
      return {
        id: idx,
        type,
        isGoldenKing,
        isBossKing,
        hp: isBossKing ? 2 : 1,
        maxHp: isBossKing ? 2 : 1,
        homeX: slot.x,
        homeY: slot.y,
        x: slot.x,
        y: slot.y,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: isBossKing ? PHYSICS.BOSS_PIN_RADIUS : meta.radius,
        mass: isBossKing ? 2.8 : meta.mass,
        speedBoost,
        reactWindowBoost,
        state: "idle", // idle, reacting, recovering, knocked, celebrating
        reacted: false,
        scatterTriggered: false,
        stateTimer: 0,
        staggerTimer: 0,
        wobbleAngle: 0,
        tiltX: 0,
        tiltY: 0,
        fallPitch: 0,
        fallPitchVel: 0,
        fallYaw: 0,
        fallRoll: 0,
        fallRollVel: 0,
        bounceCount: 0,
        telegraphDir: 0,
        telegraphTimer: 0,
        nearMissAwarded: false,
        hopPhase: rng() * Math.PI * 2,
        tremble: 0,
        sweatPhase: rng() * Math.PI * 2,
        speech: "",
        speechTimer: 0,
        quoteCooldown: randRange(0.8, 3.2, rng),
        isWreckingBall: false,
        isAmbush: false,
        knockedAt: 0,
        fadeAlpha: 1,
      };
    });
  }

  // Spawn interactive arcade lane gadgets (Turbo Oil Boost Pads & Bonus Rings)
  function createLaneGadgets(rackNum, throwIndex, rng = Math.random) {
    const boostPads = [];
    const bonusRings = [];

    // Turbo Oil Boost Pad: spawns on every throw (alternating left/right/center flanks)
    const padX = randRange(-0.56, 0.56, rng);
    const padY = randRange(0.24, 0.42, rng);
    boostPads.push({
      x: padX,
      y: padY,
      w: PHYSICS.BOOST_PAD_W,
      h: PHYSICS.BOOST_PAD_H,
      used: false,
      pulse: rng() * Math.PI * 2,
    });

    // Bonus Gold Ring: spawns from throw 2+ or Rack 2+
    if (rackNum >= 2 || throwIndex >= 1) {
      const ringX = clamp(-padX * 0.75 + randRange(-0.18, 0.18, rng), -0.62, 0.62);
      const ringY = randRange(0.36, 0.52, rng);
      bonusRings.push({
        x: ringX,
        y: ringY,
        radius: PHYSICS.BONUS_RING_RADIUS,
        collected: false,
        pulse: rng() * Math.PI * 2,
      });
    }

    return { boostPads, bonusRings };
  }

  // Online 1v1 PvP Attack: parachute extra fleeing pins onto the rival's lane!
  function spawnAmbushPins(state, count = 2, rng = Math.random) {
    const added = [];
    const baseId = state.pins.reduce((m, p) => Math.max(m, p.id), 10) + 1;
    for (let i = 0; i < count; i++) {
      const type = i % 2 === 0 ? "sprinter" : "coward";
      const meta = PIN_META[type];
      const side = i % 2 === 0 ? -1 : 1;
      const x = clamp(side * randRange(0.28, 0.68, rng), -0.78, 0.78);
      const y = randRange(0.56, 0.66, rng);
      const pin = {
        id: baseId + i,
        type,
        isGoldenKing: false,
        isBossKing: false,
        hp: 1,
        maxHp: 1,
        homeX: x,
        homeY: y,
        x,
        y,
        z: 0.48,
        vx: 0,
        vy: 0,
        vz: -0.2,
        radius: meta.radius,
        mass: meta.mass,
        speedBoost: 1.12,
        reactWindowBoost: 0.05,
        state: "idle",
        reacted: false,
        scatterTriggered: false,
        stateTimer: 0,
        staggerTimer: 0,
        wobbleAngle: 0,
        tiltX: 0,
        tiltY: 0,
        fallPitch: 0,
        fallPitchVel: 0,
        fallYaw: 0,
        fallRoll: 0,
        fallRollVel: 0,
        bounceCount: 0,
        telegraphDir: 0,
        telegraphTimer: 0,
        nearMissAwarded: false,
        hopPhase: rng() * Math.PI * 2,
        tremble: 0.5,
        sweatPhase: rng() * Math.PI * 2,
        speech: "AMBUSH!",
        speechTimer: 1.3,
        quoteCooldown: 2.0,
        isWreckingBall: false,
        isAmbush: true,
        knockedAt: 0,
        fadeAlpha: 1,
      };
      state.pins.push(pin);
      added.push(pin);
    }
    return added;
  }

  function createShieldPickup(throwIndex, hasShieldAlready, rng = Math.random) {
    if (hasShieldAlready) return null;
    const chance = throwIndex === 1 ? 0.65 : PHYSICS.SHIELD_SPAWN_CHANCE;
    if (rng() > chance) return null;
    return {
      x: randRange(-0.58, 0.58, rng),
      y: randRange(0.32, 0.5, rng),
      radius: PHYSICS.SHIELD_RADIUS,
      collected: false,
      pulsePhase: rng() * Math.PI * 2,
    };
  }

  function createInitialState(options = {}) {
    const ballType = (BALL_TYPES && BALL_TYPES[options.ballType]) ? options.ballType : "curve";
    const gadgets = createLaneGadgets(1, 0);
    return {
      phase: "TITLE", // TITLE, COUNTDOWN, AIMING, CHARGING, ROLLING, SETTLING, GAMEOVER
      paused: false,
      score: 0,
      bestScore: options.bestScore || 0,
      sessionStartBest: options.bestScore || 0,
      newBestAchieved: false,
      rack: 1,
      throwIndex: 0,
      rackThrows: 0,
      throwResults: Array(GAME.MAX_THROWS).fill(null),
      totalPinsKnocked: 0,
      strikes: 0,
      clears: 0,
      bestCombo: 0,
      nearMissCount: 0,
      shieldSaves: 0,
      kingPinsKnocked: 0,
      bankShots: 0,
      bossKills: 0,

      // Fever mode & live achievements
      feverMeter: 0,
      feverActive: false,
      feverThrowsLeft: 0,
      unlockedAchievements: [],

      // User options
      speedPreset: options.speedPreset || "normal",
      ballSkin: options.ballSkin || "neonBlue",
      ballType,
      stressFreeMode: Boolean(options.stressFreeMode),
      pinFaceTarget: options.pinFaceTarget || "all",
      pinFacePreset: options.pinFacePreset || "default",
      reducedMotion: Boolean(options.reducedMotion),

      // Online 1v1 Multiplayer state
      onlineMode: false,
      onlineSeed: 0,
      pendingAmbushPins: 0,
      attacksSent: 0,
      floatingEmotes: [],

      // Countdown & mechanical pinsetter sweep state
      countdownStage: 0,
      countdownTimer: 0,
      pinsetterTimer: 0,

      // Per-throw trackers
      throwKnocked: 0,
      throwCombo: 0,
      throwCurveUsed: 0,
      hadGutter: false,
      settleTimer: 0,
      sparkAccum: 0,

      // Protection shield & lane gadgets
      gutterShield: false,
      shieldPickup: null,
      boostPads: gadgets.boostPads,
      bonusRings: gadgets.bonusRings,

      // Charge state
      chargeVal: 0.5,
      chargeDir: 1,
      chargeTickAccum: 0,

      // Camera juice & Slow-mo
      hitstop: 0,
      slowMoTimer: 0,
      slowMoTriggeredThisThrow: false,
      shakeTime: 0,
      shakeMag: 0,
      zoomPunch: 0,
      banner: null,
      time: 0,

      // Entities & visual FX
      ball: createBall(0, ballType),
      pins: createRack(1),
      particles: [],
      confetti: [],
      shockwaves: [],
      popups: [],
      trail: [],

      // Input state
      keys: { left: false, right: false, space: false },
      pointer: {
        active: false,
        down: false,
        pointerType: "mouse",
        canvasX: CANVAS.CENTER_X,
        canvasY: 500,
        movedRecently: 0,
        steeredThisRoll: false,
        releaseX: CANVAS.CENTER_X,
      },
      pendingTimeout: null,
    };
  }

  function calculatePinKnockPoints(pinType, throwCombo, throwCurveUsed, opts = {}) {
    const isGoldenKing = Boolean(opts.isGoldenKing);
    const isBossKing = Boolean(opts.isBossKing);
    const feverActive = Boolean(opts.feverActive);

    let pts = SCORING.BASE_PIN;
    const comboBonus = throwCombo > 1 ? (throwCombo - 1) * SCORING.COMBO_STEP : 0;
    const curveBonus = throwCurveUsed > SCORING.CURVE_THRESHOLD ? SCORING.CURVE_BONUS : 0;
    let typeBonus = 0;
    if (pinType === "heavy") typeBonus = SCORING.HEAVY_BONUS;
    else if (pinType === "sprinter") typeBonus = SCORING.SPRINTER_BONUS;
    const kingBonus = isBossKing ? SCORING.BOSS_PIN_BONUS : isGoldenKing ? SCORING.KING_PIN_BONUS : 0;

    pts += comboBonus + curveBonus + typeBonus + kingBonus;
    const multiplier = feverActive ? SCORING.FEVER_MULTIPLIER : 1;
    const total = pts * multiplier;

    return {
      total,
      comboBonus,
      curveBonus,
      typeBonus,
      kingBonus,
      multiplier,
    };
  }

  function addFeverProgress(state, amount) {
    if (state.feverActive) return false;
    state.feverMeter = clamp(state.feverMeter + amount, 0, 100);
    if (state.feverMeter >= 100) {
      state.feverActive = true;
      state.feverThrowsLeft = 2;
      return true;
    }
    return false;
  }

  function unlockAchievement(state, achievementId) {
    const meta = Config.ACHIEVEMENTS[achievementId];
    if (!meta) return null;
    if (state.unlockedAchievements.includes(achievementId)) return null;
    state.unlockedAchievements.push(achievementId);
    const loc = I18n && I18n.getBundle().achievements && I18n.getBundle().achievements[achievementId];
    return loc ? { ...meta, title: loc.title, desc: loc.desc } : meta;
  }

  function evaluateRank(score, strikes) {
    const locRanks = I18n && I18n.getBundle().ranks;
    if (score >= SCORING.RANK_S_SCORE || strikes >= SCORING.RANK_S_STRIKES) {
      return {
        rank: "S",
        title: locRanks ? locRanks.S.title : "전설의 핀 사냥꾼!",
        comment: locRanks ? locRanks.S.comment : "어디로 도망쳐도 소용없습니다! 완벽한 커브 마스터!",
        badgeBg: "linear-gradient(135deg, #ffe066, #ff8a00)",
      };
    }
    if (score >= SCORING.RANK_A_SCORE) {
      return {
        rank: "A",
        title: locRanks ? locRanks.A.title : "커브의 마술사!",
        comment: locRanks ? locRanks.A.comment : "핀들의 개성을 완벽히 간파하고 낚아챘습니다!",
        badgeBg: "linear-gradient(135deg, #38e8ff, #0088ff)",
      };
    }
    if (score >= SCORING.RANK_B_SCORE) {
      return {
        rank: "B",
        title: locRanks ? locRanks.B.title : "끈질긴 추격자!",
        comment: locRanks ? locRanks.B.comment : "도망가는 핀들을 제법 많이 잡았습니다. 조금만 더 과감한 커브를!",
        badgeBg: "linear-gradient(135deg, #66f598, #16a34a)",
      };
    }
    return {
      rank: "C",
      title: locRanks ? locRanks.C.title : "핀들이 비웃고 있어요...",
      comment: locRanks ? locRanks.C.comment : "다음 판엔 페이크 조준 후 반대 방향 커브를 노려보세요!",
      badgeBg: "linear-gradient(135deg, #9aa8cc, #64748b)",
    };
  }

  function resolveThrowOutcome(state) {
    const standing = getStandingPins(state.pins).length;
    const clearedAll = standing === 0;
    const isStrike = clearedAll && state.rackThrows === 1;

    let label = String(state.throwKnocked);
    let tag = "";
    let bonus = 0;
    let kind = "normal";

    if (isStrike) {
      label = "X";
      tag = "X";
      bonus = SCORING.STRIKE_BONUS;
      kind = "strike";
      state.strikes += 1;
      state.clears += 1;
      state.score += bonus;
    } else if (clearedAll) {
      label = "/";
      tag = "/";
      bonus = SCORING.CLEAR_BONUS;
      kind = "clear";
      state.clears += 1;
      state.score += bonus;
    } else if (state.throwKnocked === 0) {
      label = state.hadGutter ? "G" : "-";
      kind = state.hadGutter ? "gutter" : "miss";
    }

    if (state.score > state.bestScore) {
      state.bestScore = state.score;
      state.newBestAchieved = true;
    }

    state.throwResults[state.throwIndex] = { label, tag, knocked: state.throwKnocked };
    state.throwIndex += 1;

    const isGameOver = state.throwIndex >= GAME.MAX_THROWS;

    return {
      standing,
      clearedAll,
      isStrike,
      label,
      tag,
      bonus,
      kind,
      isGameOver,
    };
  }

  function computeBestProgress(score, previousBest) {
    const target = Math.max(GAME.DEFAULT_GOAL_SCORE, previousBest || 0);
    const ratio = clamp(score / target, 0, 1);
    const bestRatio = previousBest > 0 ? clamp(previousBest / target, 0, 1) : 1;
    const passedBest = previousBest > 0 && score > previousBest;
    const remaining = Math.max(0, target - score);
    return { target, ratio, bestRatio, passedBest, remaining };
  }

  return {
    clamp,
    randRange,
    pick,
    createSeededRng,
    damp,
    mapYDepth,
    halfWidthAtU,
    project,
    screenToLaneX,
    mapClientToCanvas,
    getSpeedPreset,
    getBallType,
    getStageTheme,
    getStandingPins,
    isSweetSpot,
    createBall,
    createRack,
    createLaneGadgets,
    spawnAmbushPins,
    createShieldPickup,
    createInitialState,
    calculatePinKnockPoints,
    addFeverProgress,
    unlockAchievement,
    evaluateRank,
    resolveThrowOutcome,
    computeBestProgress,
  };
});
