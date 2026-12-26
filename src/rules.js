// Pure DOM-free game rules, coordinate math, scoring, and state transitions
(function (root, factory) {
  const Config = root.RunawayConfig || (typeof require !== "undefined" ? require("./config.js") : null);
  const exported = factory(Config);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  root.RunawayRules = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config) {
  const { CANVAS, GAME, PHYSICS, SCORING, SPEED_PRESETS, STAGE_THEMES, PIN_META, RACK_SLOTS, RACK_PATTERNS } = Config;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function randRange(a, b, rng = Math.random) {
    return a + rng() * (b - a);
  }

  function pick(arr, rng = Math.random) {
    return arr[Math.floor(rng() * arr.length)];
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
      // Pillarbox (empty horizontal bars left & right)
      renderH = rectH;
      renderW = rectH * logicalAspect;
      offsetX = (rectW - renderW) * 0.5;
    } else if (rectAspect < logicalAspect) {
      // Letterbox (empty vertical bars top & bottom)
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

  function getStageTheme(rackNum) {
    const idx = Math.max(0, (rackNum - 1) % STAGE_THEMES.length);
    return STAGE_THEMES[idx];
  }

  function getStandingPins(pins) {
    return pins.filter((p) => p.state !== "knocked");
  }

  function isSweetSpot(chargeVal) {
    return chargeVal >= PHYSICS.SWEET_MIN && chargeVal <= PHYSICS.SWEET_MAX;
  }

  function createBall(x = 0) {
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
      edgeRiskActive: false,
      edgeNearMissAwarded: false,
    };
  }

  function createRack(rackNum, rng = Math.random) {
    const pattern = RACK_PATTERNS[(Math.max(1, rackNum) - 1) % RACK_PATTERNS.length];
    const speedBoost = 1 + Math.min(0.32, (Math.max(1, rackNum) - 1) * 0.11);
    const reactWindowBoost = Math.min(0.12, (Math.max(1, rackNum) - 1) * 0.04);
    // Pick 1 gleaming Golden King Pin per rack (center heavy/boss slot on rack 1, rotating on higher racks)
    const kingSlotIdx = rackNum === 1 ? 4 : (rackNum * 3) % RACK_SLOTS.length;

    return RACK_SLOTS.map((slot, idx) => {
      const type = pattern[idx];
      const meta = PIN_META[type];
      return {
        id: idx,
        type,
        isGoldenKing: idx === kingSlotIdx,
        homeX: slot.x,
        homeY: slot.y,
        x: slot.x,
        y: slot.y,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: meta.radius,
        mass: meta.mass,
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
        // Realistic 3D-like fall orientation
        fallPitch: 0, // 0 = upright, PI/2 = flat on floor
        fallPitchVel: 0,
        fallYaw: 0, // direction on the lane floor
        fallRoll: 0, // rolling around pin's own axis
        fallRollVel: 0,
        bounceCount: 0,
        // Telegraph indicator before dodging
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
        knockedAt: 0,
        fadeAlpha: 1,
      };
    });
  }

  function createShieldPickup(throwIndex, hasShieldAlready, rng = Math.random) {
    if (hasShieldAlready) return null;
    // Encourage shield spawn on throw 2+ or randomly on any throw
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

      // Fever mode & live achievements
      feverMeter: 0, // 0..100
      feverActive: false,
      feverThrowsLeft: 0,
      unlockedAchievements: [],

      // User options
      speedPreset: options.speedPreset || "normal",
      ballSkin: options.ballSkin || "neonBlue",
      stressFreeMode: Boolean(options.stressFreeMode),
      pinFaceTarget: options.pinFaceTarget || "all",
      pinFacePreset: options.pinFacePreset || "default",
      reducedMotion: Boolean(options.reducedMotion),

      // Countdown & mechanical pinsetter sweep state
      countdownStage: 0, // 3, 2, 1, 0 ("BOWL!")
      countdownTimer: 0,
      pinsetterTimer: 0,

      // Per-throw trackers
      throwKnocked: 0,
      throwCombo: 0,
      throwCurveUsed: 0,
      hadGutter: false,
      settleTimer: 0,
      sparkAccum: 0,

      // Protection shield
      gutterShield: false,
      shieldPickup: null,

      // Charge state
      chargeVal: 0.5,
      chargeDir: 1,
      chargeTickAccum: 0,

      // Camera juice & Rocket League-style slow-mo replay moment
      hitstop: 0,
      slowMoTimer: 0,
      slowMoTriggeredThisThrow: false,
      shakeTime: 0,
      shakeMag: 0,
      banner: null,
      time: 0,

      // Entities & visual FX
      ball: createBall(0),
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
    const feverActive = Boolean(opts.feverActive);

    let pts = SCORING.BASE_PIN;
    const comboBonus = throwCombo > 1 ? (throwCombo - 1) * SCORING.COMBO_STEP : 0;
    const curveBonus = throwCurveUsed > SCORING.CURVE_THRESHOLD ? SCORING.CURVE_BONUS : 0;
    let typeBonus = 0;
    if (pinType === "heavy") typeBonus = SCORING.HEAVY_BONUS;
    else if (pinType === "sprinter") typeBonus = SCORING.SPRINTER_BONUS;
    const kingBonus = isGoldenKing ? SCORING.KING_PIN_BONUS : 0;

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
      return true; // Newly activated!
    }
    return false;
  }

  function unlockAchievement(state, achievementId) {
    const meta = Config.ACHIEVEMENTS[achievementId];
    if (!meta) return null;
    if (state.unlockedAchievements.includes(achievementId)) return null;
    state.unlockedAchievements.push(achievementId);
    return meta;
  }

  function evaluateRank(score, strikes) {
    if (score >= SCORING.RANK_S_SCORE || strikes >= SCORING.RANK_S_STRIKES) {
      return {
        rank: "S",
        title: "전설의 핀 사냥꾼!",
        comment: "어디로 도망쳐도 소용없습니다! 완벽한 커브 마스터!",
        badgeBg: "linear-gradient(135deg, #ffe066, #ff8a00)",
      };
    }
    if (score >= SCORING.RANK_A_SCORE) {
      return {
        rank: "A",
        title: "커브의 마술사!",
        comment: "핀들의 개성을 완벽히 간파하고 낚아챘습니다!",
        badgeBg: "linear-gradient(135deg, #38e8ff, #0088ff)",
      };
    }
    if (score >= SCORING.RANK_B_SCORE) {
      return {
        rank: "B",
        title: "끈질긴 추격자!",
        comment: "도망가는 핀들을 제법 많이 잡았습니다. 조금만 더 과감한 커브를!",
        badgeBg: "linear-gradient(135deg, #66f598, #16a34a)",
      };
    }
    return {
      rank: "C",
      title: "핀들이 비웃고 있어요...",
      comment: "다음 판엔 페이크 조준 후 반대 방향 커브를 노려보세요!",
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
    damp,
    mapYDepth,
    halfWidthAtU,
    project,
    screenToLaneX,
    mapClientToCanvas,
    getSpeedPreset,
    getStageTheme,
    getStandingPins,
    isSweetSpot,
    createBall,
    createRack,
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
