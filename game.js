// 도망가는 볼링핀 (RUNAWAY BOWL) - Core Game Engine & 2.5D Renderer
(function () {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // UI elements
  const throwsTrackEl = document.getElementById("throwsTrack");
  const scoreValueEl = document.getElementById("scoreValue");
  const rackValueEl = document.getElementById("rackValue");
  const remainingPinsTextEl = document.getElementById("remainingPinsText");
  const commentaryTextEl = document.getElementById("commentaryText");
  const phaseHintEl = document.getElementById("phaseHint");
  const startOverlayEl = document.getElementById("startOverlay");
  const resultOverlayEl = document.getElementById("resultOverlay");
  const startBtn = document.getElementById("startBtn");
  const playAgainBtn = document.getElementById("playAgainBtn");
  const restartBtn = document.getElementById("restartBtn");
  const soundBtn = document.getElementById("soundBtn");

  // Result modal elements
  const resultRankEl = document.getElementById("resultRank");
  const resultTitleEl = document.getElementById("resultTitle");
  const resultCommentEl = document.getElementById("resultComment");
  const finalScoreEl = document.getElementById("finalScore");
  const finalPinsEl = document.getElementById("finalPins");
  const finalClearsEl = document.getElementById("finalClears");
  const finalMaxComboEl = document.getElementById("finalMaxCombo");

  const sound = new window.SoundEngine();

  // Logical canvas dimensions
  const W = 760;
  const H = 820;
  const CENTER_X = W / 2;
  const LANE_BOTTOM_Y = 724;
  const LANE_TOP_Y = 128;
  const HALF_W_BOTTOM = 266;
  const HALF_W_TOP = 176;
  const GUTTER_OUTER = 1.19;

  // Game constants
  const MAX_THROWS = 5;
  const BALL_RADIUS = 0.088;
  const PIN_RADIUS = 0.056;
  const HEAVY_PIN_RADIUS = 0.066;

  // Perspective projection helpers
  function mapYDepth(y) {
    const clamped = Math.max(-0.18, Math.min(1.18, y));
    return (clamped * 1.18) / (1 + 0.18 * clamped);
  }

  function halfWidthAtU(u) {
    return HALF_W_BOTTOM + (HALF_W_TOP - HALF_W_BOTTOM) * u;
  }

  function project(x, y, z = 0) {
    const u = mapYDepth(y);
    const hw = halfWidthAtU(u);
    const scale = 1 - u * 0.34;
    const sx = CENTER_X + x * hw;
    const sy = LANE_BOTTOM_Y - u * (LANE_BOTTOM_Y - LANE_TOP_Y) - z * 250 * scale;
    return { x: sx, y: sy, scale, hw, u };
  }

  function screenToLaneX(screenX, y = 0) {
    const u = mapYDepth(y);
    const hw = halfWidthAtU(u);
    return (screenX - CENTER_X) / hw;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function randRange(a, b) {
    return a + Math.random() * (b - a);
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  // Pin personality metadata
  const PIN_META = {
    coward: {
      name: "겁쟁이 핀",
      bandColor: "#ffd23f",
      accentColor: "#ff9f1c",
      mass: 0.85,
      radius: PIN_RADIUS,
      preQuotes: ["으악 무서워!", "나 보지 마!", "온다 온다!", "도망칠 준비..."],
      reactQuotes: ["앗!", "피해!!", "히익!", "옆으로 점프!"],
      recoverQuotes: ["헉헉...", "아휴 살았...", "다리 풀려..."],
    },
    cluster: {
      name: "뭉치기 핀",
      bandColor: "#38bdff",
      accentColor: "#0077ff",
      mass: 1.0,
      radius: PIN_RADIUS,
      preQuotes: ["모여모여!", "붙어 있어!", "작전대로...", "하나 둘..."],
      reactQuotes: ["산개!!", "흩어져!!", "지금이야!", "각자 도생!"],
      recoverQuotes: ["휴...", "다시 뭉쳐!", "성공!"],
    },
    heavy: {
      name: "묵직한 핀",
      bandColor: "#ff4d6d",
      accentColor: "#c9184a",
      mass: 2.15,
      radius: HEAVY_PIN_RADIUS,
      preQuotes: ["덤벼봐", "난 안 뛰어", "느긋하게...", "묵직하다"],
      reactQuotes: ["뒷걸음질...", "천천히~", "끙차...", "비켜줄까?"],
      bumpQuotes: ["끄떡없음!", "간지럽네!", "어이쿠!"],
    },
    normal: {
      name: "일반 핀",
      bandColor: "#ff5c5c",
      accentColor: "#d62828",
      mass: 1.0,
      radius: PIN_RADIUS,
      preQuotes: ["어디로 오지?", "설마 나야?", "떨린다...", "제발 빗나가라"],
      reactQuotes: ["어어어!", "잠깐만!", "으아악!", "살려줘!"],
      recoverQuotes: ["휴...", "아찔했다", "살았다!"],
    },
  };

  // Classic 10-pin rack layout
  const RACK_SLOTS = [
    { x: 0.0, y: 0.69 },
    { x: -0.17, y: 0.755 },
    { x: 0.17, y: 0.755 },
    { x: -0.34, y: 0.82 },
    { x: 0.0, y: 0.82 },
    { x: 0.34, y: 0.82 },
    { x: -0.51, y: 0.885 },
    { x: -0.17, y: 0.885 },
    { x: 0.17, y: 0.885 },
    { x: 0.51, y: 0.885 },
  ];

  const RACK_PATTERNS = [
    // Rack 1: Balanced showcase of all 4 types
    ["coward", "normal", "normal", "cluster", "heavy", "cluster", "coward", "cluster", "normal", "coward"],
    // Rack 2: Heavy vanguard + cluster core + nimble wings
    ["heavy", "cluster", "cluster", "coward", "cluster", "coward", "heavy", "coward", "normal", "coward"],
    // Rack 3: Full runaway all-stars
    ["coward", "heavy", "heavy", "cluster", "coward", "cluster", "coward", "cluster", "cluster", "coward"],
  ];

  // Global Game State
  const state = {
    phase: "TITLE", // TITLE, AIMING, CHARGING, ROLLING, SETTLING, GAMEOVER
    score: 0,
    rack: 1,
    throwIndex: 0, // 0..4
    rackThrows: 0, // throws used on current rack
    throwResults: Array(MAX_THROWS).fill(null),
    totalPinsKnocked: 0,
    strikes: 0,
    clears: 0,
    bestCombo: 0,

    // Per-throw trackers
    throwKnocked: 0,
    throwCombo: 0,
    throwCurveUsed: 0,
    hadGutter: false,
    settleTimer: 0,

    // Charge state
    chargeVal: 0.5,
    chargeDir: 1,
    chargeTickAccum: 0,

    // Camera juice
    hitstop: 0,
    shakeTime: 0,
    shakeMag: 0,
    banner: null, // { text, sub, color, timer, duration }
    time: 0,

    // Entities
    ball: null,
    pins: [],
    particles: [],
    popups: [],
    trail: [],
    floorMarks: [],

    // Input
    keys: { left: false, right: false, space: false },
    pointer: {
      active: false,
      down: false,
      canvasX: CENTER_X,
      canvasY: 500,
      movedRecently: 0,
      steeredThisRoll: false,
      releaseX: CENTER_X,
    },
    pendingTimeout: null,
  };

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
    };
  }

  function createRack(rackNum) {
    const pattern = RACK_PATTERNS[(rackNum - 1) % RACK_PATTERNS.length];
    const speedBoost = 1 + Math.min(0.28, (rackNum - 1) * 0.1);
    const pins = RACK_SLOTS.map((slot, idx) => {
      const type = pattern[idx];
      const meta = PIN_META[type];
      return {
        id: idx,
        type,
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
        state: "idle", // idle, reacting, recovering, knocked, celebrating
        reacted: false,
        scatterTriggered: false,
        stateTimer: 0,
        staggerTimer: 0,
        wobbleAngle: 0,
        tiltX: 0,
        tiltY: 0,
        fallAngle: 0,
        fallSpin: 0,
        hopPhase: Math.random() * Math.PI * 2,
        tremble: 0,
        sweatPhase: Math.random() * Math.PI * 2,
        speech: "",
        speechTimer: 0,
        quoteCooldown: randRange(0.8, 3.2),
        isWreckingBall: false,
        knockedAt: 0,
        fadeAlpha: 1,
      };
    });
    return pins;
  }

  // UI helpers
  function setCommentary(text) {
    commentaryTextEl.textContent = text;
  }

  function setHint(text) {
    phaseHintEl.textContent = text;
  }

  function updateHud() {
    scoreValueEl.textContent = state.score.toLocaleString();
    rackValueEl.textContent = state.rack;
    const standing = state.pins.filter((p) => p.state !== "knocked").length;
    remainingPinsTextEl.textContent = `남은 핀 ${standing} / 10`;

    // Update live remaining counts in the pin guide cards
    const typeCounts = { coward: 0, cluster: 0, heavy: 0, normal: 0 };
    state.pins.forEach((p) => {
      if (p.state !== "knocked") typeCounts[p.type] += 1;
    });
    document.querySelectorAll(".pin-item[data-type]").forEach((el) => {
      const t = el.getAttribute("data-type");
      const count = typeCounts[t] || 0;
      el.classList.toggle("depleted", count === 0);
      let badge = el.querySelector(".pin-live-count");
      if (!badge) {
        badge = document.createElement("span");
        badge.className = "pin-live-count";
        el.querySelector(".pin-name-row").appendChild(badge);
      }
      badge.textContent = `x${count}`;
    });

    // Render 5-throw scorecard
    throwsTrackEl.innerHTML = "";
    for (let i = 0; i < MAX_THROWS; i++) {
      const res = state.throwResults[i];
      const slot = document.createElement("div");
      slot.className = "throw-slot";
      if (i === state.throwIndex && state.phase !== "GAMEOVER" && state.phase !== "TITLE") {
        slot.classList.add("active");
      }
      if (res) {
        if (res.tag === "X") slot.classList.add("strike");
        else if (res.tag === "/") slot.classList.add("clear");
      }
      const numSpan = document.createElement("span");
      numSpan.className = "slot-num";
      numSpan.textContent = `${i + 1}구`;

      const resSpan = document.createElement("span");
      resSpan.className = "slot-res";
      resSpan.textContent = res ? res.label : "·";

      slot.appendChild(numSpan);
      slot.appendChild(resSpan);
      throwsTrackEl.appendChild(slot);
    }
  }

  function showBanner(text, sub, color = "#ffbe3b", duration = 1.45) {
    state.banner = { text, sub, color, timer: duration, duration };
  }

  function triggerShake(mag, time = 0.22) {
    state.shakeMag = Math.max(state.shakeMag, mag);
    state.shakeTime = Math.max(state.shakeTime, time);
  }

  function addPopup(x, y, z, text, color = "#ffffff", scale = 1) {
    state.popups.push({
      x,
      y,
      z: z + 0.08,
      text,
      color,
      scale,
      life: 1.0,
      maxLife: 1.0,
    });
  }

  function spawnParticles(x, y, z, count, color, speed = 0.6, size = 5) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = randRange(0.2, 1.0) * speed;
      state.particles.push({
        x,
        y,
        z: z + randRange(0.01, 0.06),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.7,
        vz: randRange(0.25, 0.75),
        color,
        size: randRange(size * 0.6, size * 1.25),
        life: randRange(0.32, 0.65),
        maxLife: 0.65,
      });
    }
  }

  function pinSay(pin, text, duration = 1.15) {
    pin.speech = text;
    pin.speechTimer = duration;
  }

  // Lifecycle
  function startNewGame() {
    if (state.pendingTimeout) {
      clearTimeout(state.pendingTimeout);
      state.pendingTimeout = null;
    }
    sound.init();
    sound.stopRollLoop();
    sound.playUiClick();

    state.phase = "AIMING";
    state.score = 0;
    state.rack = 1;
    state.throwIndex = 0;
    state.rackThrows = 0;
    state.throwResults = Array(MAX_THROWS).fill(null);
    state.totalPinsKnocked = 0;
    state.strikes = 0;
    state.clears = 0;
    state.bestCombo = 0;
    state.throwKnocked = 0;
    state.throwCombo = 0;
    state.throwCurveUsed = 0;
    state.hadGutter = false;
    state.hitstop = 0;
    state.shakeTime = 0;
    state.banner = null;
    state.particles = [];
    state.popups = [];
    state.trail = [];
    state.floorMarks = [];

    state.ball = createBall(0);
    state.pins = createRack(1);

    startOverlayEl.classList.remove("active");
    resultOverlayEl.classList.remove("active");

    setCommentary("1구 준비! 겁먹은 핀들이 공의 움직임을 눈으로 쫓고 있습니다!");
    setHint("마우스 또는 ← → 로 위치 조준 · 클릭/Space 홀드로 파워 충전 후 투구!");
    showBanner("RACK 1 START!", "핀들의 도망 패턴을 읽고 커브로 잡으세요", "#38e8ff", 1.3);
    updateHud();
  }

  function prepareNextThrow(resetRack = false) {
    sound.stopRollLoop();
    state.throwKnocked = 0;
    state.throwCombo = 0;
    state.throwCurveUsed = 0;
    state.hadGutter = false;
    state.trail = [];
    state.chargeVal = 0.5;
    state.chargeDir = 1;
    state.ball = createBall(0);

    if (resetRack) {
      state.rack += 1;
      state.rackThrows = 0;
      state.pins = createRack(state.rack);
      showBanner(`RACK ${state.rack}!`, "더 빨라진 도망핀 군단 등장!", "#38e8ff", 1.35);
      setCommentary(`새로운 ${state.rack}번째 랙 등장! 핀들이 작전을 짜며 자리를 잡고 있습니다!`);
    } else {
      // Keep surviving pins; let them regroup slightly toward safe inner deck
      state.pins = state.pins.filter((p) => p.state !== "knocked");
      state.pins.forEach((p) => {
        p.state = "idle";
        p.reacted = false;
        p.scatterTriggered = false;
        p.vx = 0;
        p.vy = 0;
        p.vz = 0;
        p.z = 0;
        p.tiltX = 0;
        p.tiltY = 0;
        p.staggerTimer = 0;
        // Clamp nicely inside pin deck
        p.x = clamp(p.x, -0.84, 0.84);
        p.y = clamp(p.y, 0.64, 0.91);
        p.homeX = p.x;
        p.homeY = p.y;
      });
      const leftCount = state.pins.length;
      setCommentary(`${state.throwIndex + 1}구 준비! 살아남은 ${leftCount}개의 핀이 바짝 긴장하고 있습니다!`);
    }

    state.phase = "AIMING";
    setHint("마우스 또는 ← → 로 조준 · 클릭/Space 홀드 후 떼서 투구!");
    updateHud();
  }

  function finishGame() {
    sound.stopRollLoop();
    state.phase = "GAMEOVER";

    let rank = "C";
    let title = "핀들이 비웃고 있어요...";
    let comment = "다음 판엔 페이크 조준 후 반대 방향 커브를 노려보세요!";
    let badgeBg = "linear-gradient(135deg, #9aa8cc, #64748b)";

    if (state.score >= 3000 || state.strikes >= 2) {
      rank = "S";
      title = "전설의 핀 사냥꾼!";
      comment = "어디로 도망쳐도 소용없습니다! 완벽한 커브 마스터!";
      badgeBg = "linear-gradient(135deg, #ffe066, #ff8a00)";
    } else if (state.score >= 2000) {
      rank = "A";
      title = "커브의 마술사!";
      comment = "핀들의 개성을 완벽히 간파하고 낚아챘습니다!";
      badgeBg = "linear-gradient(135deg, #38e8ff, #0088ff)";
    } else if (state.score >= 1150) {
      rank = "B";
      title = "끈질긴 추격자!";
      comment = "도망가는 핀들을 제법 많이 잡았습니다. 조금만 더 과감한 커브를!";
      badgeBg = "linear-gradient(135deg, #66f598, #16a34a)";
    }

    resultRankEl.textContent = rank;
    resultRankEl.style.background = badgeBg;
    resultTitleEl.textContent = title;
    resultCommentEl.textContent = comment;
    finalScoreEl.textContent = state.score.toLocaleString();
    finalPinsEl.textContent = `${state.totalPinsKnocked}개`;
    finalClearsEl.textContent = `${state.strikes} / ${state.clears}`;
    finalMaxComboEl.textContent = `${state.bestCombo}연쇄`;

    resultOverlayEl.classList.add("active");
    updateHud();
  }

  // Begin charging power
  function beginCharge() {
    if (state.phase !== "AIMING") return;
    sound.init();
    state.phase = "CHARGING";
    state.chargeVal = 0.25;
    state.chargeDir = 1;
    state.chargeTickAccum = 0;
    setHint("타이밍에 맞춰 떼세요! (황금 구간 = 최대 파워 & 스핀 보너스!)");
    setCommentary("파워 충전 중! 핀들이 공포에 질려 덜덜 떨기 시작합니다!");

    // Make 1-2 pins yell in fear when charging starts
    const standing = state.pins.filter((p) => p.state !== "knocked");
    if (standing.length > 0) {
      const scared = pick(standing);
      pinSay(scared, pick(PIN_META[scared.type].preQuotes), 1.1);
    }
  }

  // Release ball
  function releaseBall() {
    if (state.phase !== "CHARGING") return;
    const p = state.chargeVal;
    const isSweet = p >= 0.78 && p <= 0.96;

    state.ball.active = true;
    state.ball.power = p;
    state.ball.sweetSpot = isSweet;
    state.ball.vy = 0.72 + p * 0.44 + (isSweet ? 0.08 : 0);
    state.ball.vx = 0;
    state.ball.maxSpinEnergy = isSweet ? 1.25 : 1.0;
    state.ball.spinEnergy = state.ball.maxSpinEnergy;
    state.rackThrows += 1;

    state.phase = "ROLLING";
    state.pointer.steeredThisRoll = false;
    state.pointer.releaseX = state.pointer.canvasX;
    sound.playThrow(p);
    sound.startRollLoop();

    if (isSweet) {
      addPopup(state.ball.x, 0.14, 0.05, "MAX SPIN!", "#ffd23f", 1.15);
      spawnParticles(state.ball.x, 0.06, 0.03, 14, "#ffd23f", 0.5, 4.5);
    }

    setHint("🌀 굴러가는 중! ← → / A D 또는 마우스 좌우로 공을 밀어 커브하세요!");
    setCommentary("투구 완료! 지금 바로 공을 좌우로 밀어 도망가는 핀들을 추격하세요!");
  }

  // Update Pre-roll Pin Personalities (trembling, subtle shifting, huddling)
  function updatePreRollPins(dt) {
    const ballX = state.ball.x;
    const isCharging = state.phase === "CHARGING";
    const fearBase = isCharging ? 0.45 + state.chargeVal * 0.95 : 0.2;

    // Compute cluster centroid for cluster pins
    const clusterPins = state.pins.filter((p) => p.type === "cluster" && p.state !== "knocked");
    let cx = 0;
    let cy = 0;
    if (clusterPins.length > 0) {
      clusterPins.forEach((p) => {
        cx += p.x;
        cy += p.y;
      });
      cx /= clusterPins.length;
      cy /= clusterPins.length;
    }

    for (const pin of state.pins) {
      if (pin.state === "knocked") continue;

      const xDist = Math.abs(pin.x - ballX);
      const targeted = Math.max(0, 1 - xDist / 0.55);
      pin.tremble = fearBase * (0.45 + targeted * 1.1);
      pin.sweatPhase += dt * (4 + pin.tremble * 6);

      // Subtle pre-roll shifting based on personality
      if (pin.type === "coward") {
        // Coward nervously edges slightly away from aim line & occasionally does tiny panicked hops
        const pushDir = pin.x >= ballX ? 1 : -1;
        const targetX = clamp(pin.homeX + pushDir * targeted * 0.075, -0.88, 0.88);
        pin.x += (targetX - pin.x) * Math.min(1, dt * 3.5);
        pin.hopPhase += dt * (isCharging ? 16 : 7);
        pin.z = isCharging && targeted > 0.35 ? Math.abs(Math.sin(pin.hopPhase)) * 0.025 : 0;
      } else if (pin.type === "cluster" && clusterPins.length > 1) {
        // Cluster pins gently huddle closer together before the roll
        const huddleTargetX = pin.homeX + (cx - pin.homeX) * 0.24;
        const huddleTargetY = pin.homeY + (cy - pin.homeY) * 0.2;
        pin.x += (huddleTargetX - pin.x) * Math.min(1, dt * 1.4);
        pin.y += (huddleTargetY - pin.y) * Math.min(1, dt * 1.4);
        pin.z = 0;
      } else if (pin.type === "heavy") {
        // Heavy pin braces and slowly shifts 1-2 steps back
        const braceY = clamp(pin.homeY + (isCharging ? 0.028 : 0.01), 0.65, 0.93);
        pin.y += (braceY - pin.y) * Math.min(1, dt * 1.6);
        pin.z = 0;
      } else {
        // Normal pin gently shivers in place
        pin.hopPhase += dt * 10;
        pin.z = isCharging && targeted > 0.55 ? Math.abs(Math.sin(pin.hopPhase)) * 0.012 : 0;
      }

      // Speech bubbles before throw
      if (pin.speechTimer > 0) {
        pin.speechTimer -= dt;
      } else {
        pin.quoteCooldown -= dt * (isCharging ? 2.2 : 1.0);
        if (pin.quoteCooldown <= 0) {
          pin.quoteCooldown = randRange(3.2, 7.0);
          // Only speak if few other pins are speaking
          const speakingCount = state.pins.filter((p) => p.speechTimer > 0).length;
          if (speakingCount < 2 && (targeted > 0.3 || Math.random() < 0.3)) {
            pinSay(pin, pick(PIN_META[pin.type].preQuotes), 1.15);
          }
        }
      }
    }
  }

  // Update Pin AI during ball roll
  function updateRollingPinsAI(dt) {
    const ball = state.ball;
    const standingClusters = state.pins.filter((p) => p.type === "cluster" && p.state !== "knocked");

    // Cluster centroid & shared scatter check
    let clCx = 0;
    let clCy = 0;
    let shouldScatterAll = false;
    if (standingClusters.length > 0) {
      for (const cp of standingClusters) {
        clCx += cp.x;
        clCy += cp.y;
        const dy = cp.y - ball.y;
        const dx = Math.abs(cp.x - ball.x);
        if (!cp.scatterTriggered && !ball.inGutter && dy > -0.05 && dy < 0.25 && dx < 0.42) {
          shouldScatterAll = true;
        }
      }
      clCx /= standingClusters.length;
      clCy /= standingClusters.length;
    }

    if (shouldScatterAll) {
      sound.playPinPanic("cluster");
      setCommentary("뭉치기 핀들이 막판에 사방으로 산개합니다!!");
      standingClusters.forEach((cp, idx) => {
        cp.scatterTriggered = true;
        cp.state = "reacting";
        cp.stateTimer = 0.52;
        let dx = cp.x - clCx;
        let dy = cp.y - clCy;
        const len = Math.hypot(dx, dy);
        if (len < 0.02) {
          const ang = (idx / Math.max(1, standingClusters.length)) * Math.PI * 2 + 0.4;
          dx = Math.cos(ang);
          dy = Math.sin(ang) * 0.6;
        } else {
          dx /= len;
          dy /= len;
        }
        // Bias slightly away from ball X too
        const awayBall = cp.x >= ball.x ? 0.45 : -0.45;
        const spd = 0.78 * cp.speedBoost;
        cp.vx = (dx * 0.8 + awayBall) * spd;
        cp.vy = (dy * 0.45 + 0.16) * spd;
        cp.vz = 0.36;
        spawnParticles(cp.x, cp.y, 0.02, 6, "#38bdff", 0.35, 3.5);
        if (idx === 0) pinSay(cp, pick(PIN_META.cluster.reactQuotes), 1.0);
      });
    }

    // Predict where ball will be shortly
    const predBallX = clamp(ball.x + ball.vx * 0.22, -1.0, 1.0);

    for (const pin of state.pins) {
      if (pin.state === "knocked") continue;
      if (pin.speechTimer > 0) pin.speechTimer -= dt;
      if (pin.staggerTimer > 0) {
        pin.staggerTimer -= dt;
        pin.wobbleAngle = Math.sin(pin.staggerTimer * 28) * 0.38;
      } else {
        pin.wobbleAngle *= 0.85;
      }

      const dy = pin.y - ball.y;
      const dxPred = pin.x - predBallX;
      const absDx = Math.abs(dxPred);

      pin.tremble = ball.inGutter ? 0.1 : clamp(1.2 - Math.abs(dy), 0.2, 1.3);
      pin.sweatPhase += dt * 11;

      if (ball.inGutter) {
        // Ball fell into gutter! Pins stop fleeing and mock the player!
        pin.vx *= 0.88;
        pin.vy *= 0.88;
        if (pin.state !== "celebrating") {
          pin.state = "celebrating";
          pin.vz = randRange(0.2, 0.35);
          if (Math.random() < 0.35) {
            pinSay(pin, pick(["ㅋㅋㅋ", "휴 살았다!", "도랑행~", "메롱~"]), 1.3);
          }
        }
      } else if (pin.type === "coward") {
        // COWARD: Jumps sideways as soon as ball approaches medium range, then has landing recovery!
        if (!pin.reacted && ball.y > 0.22 && dy > 0.04 && dy < 0.44 && absDx < 0.48) {
          pin.reacted = true;
          pin.state = "reacting";
          pin.stateTimer = 0.42;

          // Choose side with more room away from ball
          let jumpDir = dxPred >= 0 ? 1 : -1;
          if (pin.x > 0.68) jumpDir = -1;
          else if (pin.x < -0.68) jumpDir = 1;

          pin.vx = jumpDir * 0.94 * pin.speedBoost;
          pin.vy = randRange(-0.06, 0.12);
          pin.vz = 0.56;
          sound.playPinPanic("coward");
          pinSay(pin, pick(PIN_META.coward.reactQuotes), 0.9);
          spawnParticles(pin.x, pin.y, 0.01, 7, "#ffd23f", 0.35, 3.5);
        } else if (pin.state === "reacting") {
          pin.stateTimer -= dt;
          if (pin.stateTimer <= 0 && pin.z <= 0.001) {
            pin.state = "recovering";
            pin.stateTimer = 0.65;
            pin.vx *= 0.25;
            pin.vy *= 0.25;
            if (Math.random() < 0.45) pinSay(pin, pick(PIN_META.coward.recoverQuotes), 0.8);
          }
        } else if (pin.state === "recovering") {
          pin.stateTimer -= dt;
          pin.vx *= Math.pow(0.08, dt);
          pin.vy *= Math.pow(0.08, dt);
        }
      } else if (pin.type === "cluster") {
        if (!pin.scatterTriggered) {
          // Huddle together & shuffle as one squad while ball is approaching
          if (ball.y > 0.14 && dy > 0.2) {
            const awayDir = clCx >= predBallX ? 1 : -1;
            const targetVx = (clCx - pin.x) * 1.6 + awayDir * 0.26 * pin.speedBoost;
            const targetVy = (clCy - pin.y) * 1.4;
            pin.vx += (targetVx - pin.vx) * Math.min(1, dt * 6);
            pin.vy += (targetVy - pin.vy) * Math.min(1, dt * 6);
            pin.hopPhase += dt * 16;
            if (pin.z <= 0.001) pin.z = Math.abs(Math.sin(pin.hopPhase)) * 0.016;
          }
        } else {
          // Scattered: decelerate smoothly after burst
          pin.vx *= Math.pow(0.18, dt);
          pin.vy *= Math.pow(0.18, dt);
        }
      } else if (pin.type === "heavy") {
        // HEAVY: Slowly backpedals straight toward back wall with stubborn stomps!
        if (ball.y > 0.14 && dy > -0.05) {
          if (!pin.reacted) {
            pin.reacted = true;
            sound.playPinPanic("heavy");
            pinSay(pin, pick(PIN_META.heavy.reactQuotes), 1.0);
          }
          const slightAway = absDx < 0.3 ? (dxPred >= 0 ? 1 : -1) * 0.12 : 0;
          const targetVy = 0.24 * pin.speedBoost;
          pin.vx += (slightAway - pin.vx) * Math.min(1, dt * 4);
          pin.vy += (targetVy - pin.vy) * Math.min(1, dt * 4);
          pin.hopPhase += dt * 8.5;
          pin.tiltX = Math.sin(pin.hopPhase) * 0.14;
        }
      } else {
        // NORMAL: Reacts late with clumsy waddle
        if (!pin.reacted && ball.y > 0.35 && dy > 0.02 && dy < 0.28 && absDx < 0.36) {
          pin.reacted = true;
          pin.state = "reacting";
          const dir = dxPred >= 0 ? 1 : -1;
          pin.vx = dir * 0.44 * pin.speedBoost;
          pin.vy = 0.08;
          pin.vz = 0.24;
          sound.playPinPanic("normal");
          if (Math.random() < 0.55) pinSay(pin, pick(PIN_META.normal.reactQuotes), 0.9);
        } else if (pin.reacted) {
          pin.vx *= Math.pow(0.35, dt);
          pin.vy *= Math.pow(0.35, dt);
        }
      }

      // Integrate standing pin position & hop gravity
      pin.x += pin.vx * dt;
      pin.y += pin.vy * dt;

      if (pin.z > 0 || pin.vz !== 0) {
        pin.vz -= 2.35 * dt;
        pin.z += pin.vz * dt;
        if (pin.z <= 0) {
          pin.z = 0;
          pin.vz = 0;
        }
      }

      // Running tilt lean
      if (pin.type !== "heavy") {
        pin.tiltX += (clamp(pin.vx * 0.32, -0.35, 0.35) - pin.tiltX) * Math.min(1, dt * 10);
      }

      // Keep fleeing pins inside the lane boundaries (they refuse to jump into the gutter!)
      if (pin.x < -0.9) {
        pin.x = -0.9;
        pin.vx = Math.abs(pin.vx) * 0.45;
      } else if (pin.x > 0.9) {
        pin.x = 0.9;
        pin.vx = -Math.abs(pin.vx) * 0.45;
      }
      if (pin.y < 0.52) {
        pin.y = 0.52;
        pin.vy = Math.abs(pin.vy) * 0.3;
      } else if (pin.y > 0.955) {
        pin.y = 0.955;
        pin.vy = -Math.abs(pin.vy) * 0.25;
      }
    }

    // Soft separation between standing pins so they don't stack on top of each other
    for (let i = 0; i < state.pins.length; i++) {
      const a = state.pins[i];
      if (a.state === "knocked") continue;
      for (let j = i + 1; j < state.pins.length; j++) {
        const b = state.pins[j];
        if (b.state === "knocked") continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.radius + b.radius + 0.012;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.0001 && dist < minDist) {
          const push = (minDist - dist) * 0.5;
          const nx = dx / dist;
          const ny = dy / dist;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  // Knock a pin down & award points
  function knockPin(pin, impactVx, impactVy, isChain = false, fromHeavy = false) {
    if (pin.state === "knocked") return;

    pin.state = "knocked";
    pin.knockedAt = state.time;
    pin.vx = impactVx;
    pin.vy = impactVy;
    pin.vz = randRange(0.42, 0.78) * (pin.type === "heavy" ? 0.78 : 1.0);
    pin.fallSpin = (impactVx >= 0 ? 1 : -1) * randRange(8, 15);
    pin.isWreckingBall = pin.type === "heavy";
    pin.speech = pick(["으아악!", "당했다!", "꽥!", "살려줘!"]);
    pin.speechTimer = 0.65;

    state.throwKnocked += 1;
    state.throwCombo += 1;
    state.totalPinsKnocked += 1;
    if (state.throwCombo > state.bestCombo) {
      state.bestCombo = state.throwCombo;
    }

    // Scoring
    let pts = 100;
    const comboBonus = state.throwCombo > 1 ? (state.throwCombo - 1) * 30 : 0;
    const curveBonus = state.throwCurveUsed > 0.16 ? 35 : 0;
    const heavyBonus = pin.type === "heavy" ? 60 : 0;
    pts += comboBonus + curveBonus + heavyBonus;
    state.score += pts;

    // Feedback
    const intensity = clamp(Math.hypot(impactVx, impactVy) / 1.4, 0.6, 1.3);
    sound.playPinHit(intensity, state.throwCombo, pin.type === "heavy");
    spawnParticles(pin.x, pin.y, 0.05, pin.type === "heavy" ? 16 : 10, PIN_META[pin.type].bandColor, 0.75, 5);
    spawnParticles(pin.x, pin.y, 0.06, 6, "#ffffff", 0.55, 3.5);

    if (fromHeavy) {
      addPopup(pin.x, pin.y, 0.1, `묵직 연쇄! +${pts}`, "#ff5678", 1.15);
      triggerShake(9, 0.24);
    } else if (isChain && state.throwCombo >= 2) {
      addPopup(pin.x, pin.y, 0.1, `연쇄 x${state.throwCombo}! +${pts}`, "#38e8ff", 1.1);
      triggerShake(6.5, 0.18);
    } else if (curveBonus > 0) {
      addPopup(pin.x, pin.y, 0.1, `커브 캐치! +${pts}`, "#ffd23f", 1.05);
      triggerShake(5.5, 0.15);
    } else {
      addPopup(pin.x, pin.y, 0.08, `+${pts}`, "#ffffff", 0.95);
      triggerShake(4.5, 0.14);
    }

    // Brief crunchy hitstop on first hit or heavy pin knock
    if (state.throwKnocked === 1 || pin.type === "heavy") {
      state.hitstop = Math.max(state.hitstop, pin.type === "heavy" ? 0.042 : 0.024);
    }

    updateHud();
  }

  // Physics step for ball and knocked pins + collisions
  function updatePhysics(dt) {
    const ball = state.ball;

    // Ball movement & mid-roll curve steering
    if (ball.active && state.phase === "ROLLING") {
      if (!ball.inGutter) {
        let steerInput = 0;
        if (state.keys.left) steerInput -= 1;
        if (state.keys.right) steerInput += 1;

        if (steerInput !== 0) {
          state.pointer.steeredThisRoll = false;
        } else if (state.pointer.active && state.pointer.steeredThisRoll) {
          const pointerLaneX = screenToLaneX(state.pointer.canvasX, ball.y);
          const diff = pointerLaneX - ball.x;
          if (Math.abs(diff) > 0.035) {
            steerInput = clamp(diff * 3.6, -1, 1);
          }
        }

        if (Math.abs(steerInput) > 0.05 && ball.spinEnergy > 0.01) {
          const applied = steerInput * Math.min(1, ball.spinEnergy * 3.5);
          ball.curveForce = applied;
          // Responsive lateral push force
          ball.vx += applied * 3.55 * dt;
          ball.vx = clamp(ball.vx, -1.32, 1.32);
          ball.spinX = applied;
          const drain = Math.abs(applied) * 0.56 * dt;
          ball.spinEnergy = Math.max(0, ball.spinEnergy - drain);
          state.throwCurveUsed += Math.abs(applied) * dt;

          // Curve sparks along lane
          if (Math.random() < 0.65) {
            state.particles.push({
              x: ball.x - Math.sign(applied) * 0.04,
              y: ball.y - 0.02,
              z: 0.01,
              vx: -applied * randRange(0.25, 0.65),
              vy: -randRange(0.1, 0.35),
              vz: randRange(0.08, 0.25),
              color: ball.sweetSpot ? "#ffd23f" : "#38e8ff",
              size: randRange(2.5, 4.5),
              life: 0.24,
              maxLife: 0.24,
            });
          }
        } else {
          ball.curveForce *= 0.82;
          ball.spinX *= 0.9;
          // Gentle lateral lane grip damping so the ball tracks predictably when you stop steering
          ball.vx *= Math.pow(0.42, dt);
        }

        // Move ball
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;
        ball.vy = Math.max(0.45, ball.vy - 0.08 * dt);
        ball.rollAngle += ball.vy * 14 * dt;

        // Check gutter drop
        if (Math.abs(ball.x) > 1.015) {
          ball.inGutter = true;
          ball.gutterSide = Math.sign(ball.x);
          ball.x = ball.gutterSide * 1.11;
          ball.vx = 0;
          ball.curveForce = 0;
          state.hadGutter = true;
          sound.playGutter();
          sound.playTaunt();
          triggerShake(5, 0.16);
          addPopup(ball.x * 0.9, ball.y, 0.08, "도랑행!", "#ff5678", 1.1);
          setCommentary("아이고! 공이 도랑으로 빠졌습니다! 핀들이 신나서 웃고 있어요!");
        }
      } else {
        // Gutter rolling straight to the back
        ball.x = ball.gutterSide * 1.11;
        ball.y += ball.vy * 0.92 * dt;
        ball.rollAngle += ball.vy * 12 * dt;
      }

      // Update roll audio
      sound.updateRollLoop(ball.vy, ball.curveForce, ball.inGutter);

      // Trail points
      state.trail.push({
        x: ball.x,
        y: ball.y,
        curve: Math.abs(ball.curveForce),
        sweet: ball.sweetSpot,
        life: 0.38,
      });

      // Ball -> Standing Pin collisions
      if (!ball.inGutter) {
        for (const pin of state.pins) {
          if (pin.state === "knocked") continue;
          const dx = pin.x - ball.x;
          const dy = pin.y - ball.y;
          const minDist = BALL_RADIUS + pin.radius;
          const dist = Math.hypot(dx, dy);

          if (dist < minDist && dist > 0.0001) {
            const nx = dx / dist;
            const ny = dy / dist;
            const ballSpd = Math.hypot(ball.vx, ball.vy);

            // Check alignment (directness of hit)
            const vDotN = Math.max(0.2, (ball.vx * nx + ball.vy * ny) / Math.max(0.1, ballSpd));
            const impactPower = ballSpd * (0.45 + vDotN * 0.85);

            if (pin.type === "heavy" && impactPower < 0.62 && pin.staggerTimer <= 0) {
              // Weak glancing graze on Heavy pin: nudges & wobbles without falling!
              pin.staggerTimer = 0.55;
              pin.vx += nx * 0.45;
              pin.vy += ny * 0.35;
              ball.vx -= nx * 0.25;
              sound.playHeavyBump();
              pinSay(pin, pick(PIN_META.heavy.bumpQuotes), 0.85);
              addPopup(pin.x, pin.y, 0.09, "묵직!", "#ff5678", 0.95);
              triggerShake(4, 0.12);
            } else {
              // Solid knock!
              const knockSpeed = (1.15 + ballSpd * 0.72) / Math.sqrt(pin.mass);
              const ivx = nx * knockSpeed + ball.vx * 0.58 + randRange(-0.18, 0.18);
              const ivy = Math.max(0.35, ny * knockSpeed + ball.vy * 0.52);

              knockPin(pin, ivx, ivy, false, false);

              // Ball deflection (heavier pins deflect the ball more!)
              const deflect = pin.type === "heavy" ? 0.26 : 0.08;
              ball.vx -= nx * deflect;
              ball.vy = Math.max(0.42, ball.vy - (pin.type === "heavy" ? 0.14 : 0.04));
            }
          }
        }
      }

      // Check if ball reached the back pit
      if (ball.y > 1.07) {
        ball.active = false;
        sound.stopRollLoop();
        state.phase = "SETTLING";
        state.settleTimer = 0.82;
      }
    }

    // Knocked pins flying / tumbling & hitting standing pins (DOMINO CHAIN!)
    for (const pin of state.pins) {
      if (pin.state !== "knocked") continue;

      pin.x += pin.vx * dt;
      pin.y += pin.vy * dt;
      pin.vx *= Math.pow(0.28, dt);
      pin.vy *= Math.pow(0.28, dt);
      pin.fallAngle += pin.fallSpin * dt;

      pin.vz -= 2.6 * dt;
      pin.z += pin.vz * dt;
      if (pin.z < 0) {
        pin.z = 0;
        if (Math.abs(pin.vz) > 0.18) {
          pin.vz = -pin.vz * 0.36;
          pin.fallSpin *= 0.75;
        } else {
          pin.vz = 0;
          pin.fallSpin *= 0.85;
        }
      }

      if (pin.speechTimer > 0) pin.speechTimer -= dt;

      // Ricochet off back wall slightly for fun corner dominoes
      if (pin.y > 1.02) {
        pin.y = 1.02;
        pin.vy = -Math.abs(pin.vy) * 0.42;
      }

      // Domino collision with standing pins!
      const pinSpd = Math.hypot(pin.vx, pin.vy);
      if (pinSpd > 0.24 && pin.z < 0.26) {
        for (const other of state.pins) {
          if (other.state === "knocked") continue;
          const dx = other.x - pin.x;
          const dy = other.y - pin.y;
          const minDist = pin.radius + other.radius + (pin.isWreckingBall ? 0.025 : 0.008);
          const dist = Math.hypot(dx, dy);
          if (dist < minDist && dist > 0.0001) {
            const nx = dx / dist;
            const ny = dy / dist;
            const boost = pin.isWreckingBall ? 1.35 : 0.92;
            const ivx = nx * pinSpd * boost + pin.vx * 0.45;
            const ivy = ny * pinSpd * boost + pin.vy * 0.45;
            knockPin(other, ivx, ivy, true, pin.isWreckingBall);
            // Slight slowdown on hitting pin
            pin.vx *= 0.72;
            pin.vy *= 0.72;
          }
        }
      }
    }

    // Trail decay
    for (let i = state.trail.length - 1; i >= 0; i--) {
      state.trail[i].life -= dt;
      if (state.trail[i].life <= 0) state.trail.splice(i, 1);
    }
  }

  // Resolve throw after settling
  function resolveThrow() {
    const standing = state.pins.filter((p) => p.state !== "knocked").length;
    const clearedAll = standing === 0;
    const isStrike = clearedAll && state.rackThrows === 1;

    let label = String(state.throwKnocked);
    let tag = "";

    if (isStrike) {
      label = "X";
      tag = "X";
      state.strikes += 1;
      state.clears += 1;
      state.score += 500;
      sound.playStrike();
      showBanner("STRIKE!!", "원샷 올킬! 보너스 +500점!", "#ffd23f", 1.55);
      setCommentary("스트라이크!! 도망칠 틈조차 주지 않는 완벽한 일격입니다! (+500)");
      spawnParticles(0, 0.78, 0.12, 32, "#ffd23f", 1.1, 6);
      spawnParticles(0, 0.78, 0.14, 24, "#38e8ff", 0.95, 5);
    } else if (clearedAll) {
      label = "/";
      tag = "/";
      state.clears += 1;
      state.score += 250;
      sound.playClear();
      showBanner("ALL CLEAR!", "남은 핀 소탕 완료! 보너스 +250점!", "#66f598", 1.4);
      setCommentary("올클리어! 끝까지 도망치던 핀들을 전부 잡아냈습니다! (+250)");
      spawnParticles(0, 0.8, 0.1, 24, "#66f598", 0.9, 5.5);
    } else if (state.throwKnocked === 0) {
      label = state.hadGutter ? "G" : "-";
      if (!state.hadGutter) {
        sound.playTaunt();
        showBanner("MISS...", "핀들이 요리조리 다 피해버렸습니다!", "#ff5678", 1.15);
        setCommentary("완벽하게 피해버렸습니다! 핀들이 신나서 약 올리고 있네요!");
      }
      // Surviving pins jump & cheer
      state.pins.forEach((p) => {
        if (p.state !== "knocked") {
          p.vz = randRange(0.22, 0.36);
          if (Math.random() < 0.4) pinSay(p, pick(["피했다!", "약오르지~", "휴!", "ㅋㅋㅋ"]), 1.1);
        }
      });
    } else {
      setCommentary(`${state.throwKnocked}개 명중! 남은 ${standing}개의 핀이 숨을 고르며 긴장합니다.`);
    }

    state.throwResults[state.throwIndex] = { label, tag, knocked: state.throwKnocked };
    state.throwIndex += 1;
    updateHud();

    if (state.throwIndex >= MAX_THROWS) {
      state.settleTimer = 999;
      state.pendingTimeout = setTimeout(() => {
        state.pendingTimeout = null;
        if (state.phase === "SETTLING") finishGame();
      }, clearedAll ? 1250 : 750);
    } else {
      const delayMs = clearedAll ? 1250 : 650;
      state.settleTimer = 999;
      state.pendingTimeout = setTimeout(() => {
        state.pendingTimeout = null;
        if (state.phase === "SETTLING") {
          prepareNextThrow(clearedAll);
        }
      }, delayMs);
    }
  }

  // Main Update Loop
  function update(dt) {
    state.time += dt;

    if (state.hitstop > 0) {
      state.hitstop -= dt;
      return;
    }

    if (state.shakeTime > 0) {
      state.shakeTime = Math.max(0, state.shakeTime - dt);
    }

    if (state.banner) {
      state.banner.timer -= dt;
      if (state.banner.timer <= 0) state.banner = null;
    }

    // Particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vz -= 1.8 * dt;
      pt.z = Math.max(0, pt.z + pt.vz * dt);
    }

    // Popups
    for (let i = state.popups.length - 1; i >= 0; i--) {
      const pop = state.popups[i];
      pop.life -= dt;
      pop.z += 0.14 * dt;
      if (pop.life <= 0) state.popups.splice(i, 1);
    }

    // Phase-specific logic
    if (state.phase === "AIMING" || state.phase === "CHARGING") {
      // Position ball horizontally
      const moveSpeed = 1.45;
      if (state.keys.left) {
        state.ball.x = clamp(state.ball.x - moveSpeed * dt, -0.84, 0.84);
      } else if (state.keys.right) {
        state.ball.x = clamp(state.ball.x + moveSpeed * dt, -0.84, 0.84);
      } else if (state.pointer.active && state.pointer.movedRecently > 0) {
        const targetX = clamp(screenToLaneX(state.pointer.canvasX, 0.03), -0.84, 0.84);
        state.ball.x += (targetX - state.ball.x) * Math.min(1, dt * 18);
      }
      state.pointer.movedRecently = Math.max(0, state.pointer.movedRecently - dt);

      if (state.phase === "CHARGING") {
        state.chargeVal += state.chargeDir * 1.18 * dt;
        if (state.chargeVal >= 1.0) {
          state.chargeVal = 1.0;
          state.chargeDir = -1;
        } else if (state.chargeVal <= 0.25) {
          state.chargeVal = 0.25;
          state.chargeDir = 1;
        }
        state.chargeTickAccum += dt;
        if (state.chargeTickAccum > 0.085) {
          state.chargeTickAccum = 0;
          sound.playChargeTick(state.chargeVal);
        }
      }

      updatePreRollPins(dt);
    } else if (state.phase === "ROLLING") {
      updateRollingPinsAI(dt);
      updatePhysics(dt);
    } else if (state.phase === "SETTLING") {
      updatePhysics(dt);
      // Let remaining pins finish tiny celebration hops
      for (const pin of state.pins) {
        if (pin.state !== "knocked") {
          if (pin.z > 0 || pin.vz !== 0) {
            pin.vz -= 2.35 * dt;
            pin.z = Math.max(0, pin.z + pin.vz * dt);
            if (pin.z === 0) pin.vz = 0;
          }
          if (pin.speechTimer > 0) pin.speechTimer -= dt;
        }
      }
      if (state.settleTimer < 900) {
        state.settleTimer -= dt;
        if (state.settleTimer <= 0) {
          resolveThrow();
        }
      }
    } else if (state.phase === "TITLE") {
      // Idle lively pin animation behind title screen
      if (state.pins.length === 0) state.pins = createRack(1);
      if (!state.ball) state.ball = createBall(0);
      state.ball.x = Math.sin(state.time * 1.2) * 0.45;
      updatePreRollPins(dt);
    }
  }

  // ==================== RENDERING ====================
  function drawBackgroundAndLane() {
    // Deep bowling alley backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, "#12162e");
    bgGrad.addColorStop(0.28, "#1b2142");
    bgGrad.addColorStop(1, "#0d1020");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Neon Header Backdrop behind the pin deck
    const wallTop = 28;
    const wallBottom = LANE_TOP_Y + 6;
    const wallGrad = ctx.createLinearGradient(0, wallTop, 0, wallBottom);
    wallGrad.addColorStop(0, "#0d1024");
    wallGrad.addColorStop(1, "#1e2752");
    ctx.fillStyle = wallGrad;
    ctx.fillRect(CENTER_X - HALF_W_TOP - 46, wallTop, (HALF_W_TOP + 46) * 2, wallBottom - wallTop);

    // Neon sign frame
    ctx.save();
    ctx.strokeStyle = "rgba(56, 232, 255, 0.55)";
    ctx.lineWidth = 2.5;
    ctx.shadowColor = "#38e8ff";
    ctx.shadowBlur = 14;
    ctx.strokeRect(CENTER_X - 150, 40, 300, 52);

    ctx.fillStyle = "#eafcff";
    ctx.font = "900 22px Pretendard, 'Malgun Gothic', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("RUNAWAY BOWL", CENTER_X, 66);

    // Subtle animated neon accent lights
    const pulse = 0.6 + 0.4 * Math.sin(state.time * 3.5);
    ctx.shadowColor = "#ff5678";
    ctx.shadowBlur = 12 * pulse;
    ctx.fillStyle = `rgba(255, 86, 120, ${0.7 + 0.3 * pulse})`;
    ctx.beginPath();
    ctx.arc(CENTER_X - 172, 66, 6, 0, Math.PI * 2);
    ctx.arc(CENTER_X + 172, 66, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Gutters (outer trapezoid)
    const pBL = project(-GUTTER_OUTER, -0.05);
    const pBR = project(GUTTER_OUTER, -0.05);
    const pTR = project(GUTTER_OUTER, 1.03);
    const pTL = project(-GUTTER_OUTER, 1.03);

    ctx.beginPath();
    ctx.moveTo(pBL.x, pBL.y);
    ctx.lineTo(pBR.x, pBR.y);
    ctx.lineTo(pTR.x, pTR.y);
    ctx.lineTo(pTL.x, pTL.y);
    ctx.closePath();
    const gutterGrad = ctx.createLinearGradient(0, LANE_TOP_Y, 0, LANE_BOTTOM_Y);
    gutterGrad.addColorStop(0, "#101425");
    gutterGrad.addColorStop(1, "#1e243d");
    ctx.fillStyle = gutterGrad;
    ctx.fill();

    // Neon side bumper trim
    ctx.save();
    ctx.strokeStyle = "rgba(255, 86, 120, 0.55)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(pBL.x, pBL.y);
    ctx.lineTo(pTL.x, pTL.y);
    ctx.moveTo(pBR.x, pBR.y);
    ctx.lineTo(pTR.x, pTR.y);
    ctx.stroke();
    ctx.restore();

    // Main Wooden Bowling Lane
    const lBL = project(-1.0, -0.05);
    const lBR = project(1.0, -0.05);
    const lTR = project(1.0, 1.03);
    const lTL = project(-1.0, 1.03);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(lBL.x, lBL.y);
    ctx.lineTo(lBR.x, lBR.y);
    ctx.lineTo(lTR.x, lTR.y);
    ctx.lineTo(lTL.x, lTL.y);
    ctx.closePath();

    const woodGrad = ctx.createLinearGradient(0, LANE_TOP_Y, 0, LANE_BOTTOM_Y);
    woodGrad.addColorStop(0, "#b97a45");
    woodGrad.addColorStop(0.28, "#d99b5e");
    woodGrad.addColorStop(0.75, "#e6b073");
    woodGrad.addColorStop(1, "#cfa067");
    ctx.fillStyle = woodGrad;
    ctx.fill();
    ctx.clip();

    // Wood planks radiating in perspective
    const plankCount = 16;
    for (let i = 0; i <= plankCount; i++) {
      const lx = -1 + (i / plankCount) * 2;
      const bPt = project(lx, -0.05);
      const tPt = project(lx, 1.03);

      // Alternate faint plank shading
      if (i < plankCount && i % 2 === 0) {
        const nextLx = -1 + ((i + 1) / plankCount) * 2;
        const nbPt = project(nextLx, -0.05);
        const ntPt = project(nextLx, 1.03);
        ctx.fillStyle = "rgba(120, 62, 20, 0.065)";
        ctx.beginPath();
        ctx.moveTo(bPt.x, bPt.y);
        ctx.lineTo(nbPt.x, nbPt.y);
        ctx.lineTo(ntPt.x, ntPt.y);
        ctx.lineTo(tPt.x, tPt.y);
        ctx.closePath();
        ctx.fill();
      }

      ctx.strokeStyle = "rgba(92, 46, 14, 0.16)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bPt.x, bPt.y);
      ctx.lineTo(tPt.x, tPt.y);
      ctx.stroke();
    }

    // Subtle gloss reflection down the lane center
    const glossGrad = ctx.createLinearGradient(CENTER_X - 180, 0, CENTER_X + 180, 0);
    glossGrad.addColorStop(0, "rgba(255,255,255,0)");
    glossGrad.addColorStop(0.5, "rgba(255,248,225,0.16)");
    glossGrad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = glossGrad;
    ctx.fillRect(0, LANE_TOP_Y, W, LANE_BOTTOM_Y - LANE_TOP_Y + 60);

    // Pin deck highlight zone (y = 0.56..1.0)
    const deckB1 = project(-1, 0.55);
    const deckB2 = project(1, 0.55);
    const deckT2 = project(1, 1.03);
    const deckT1 = project(-1, 1.03);
    ctx.fillStyle = "rgba(255, 240, 210, 0.12)";
    ctx.beginPath();
    ctx.moveTo(deckB1.x, deckB1.y);
    ctx.lineTo(deckB2.x, deckB2.y);
    ctx.lineTo(deckT2.x, deckT2.y);
    ctx.lineTo(deckT1.x, deckT1.y);
    ctx.closePath();
    ctx.fill();

    // Bowling lane guide arrows (7 classic arrows)
    const arrowXs = [-0.66, -0.44, -0.22, 0, 0.22, 0.44, 0.66];
    const arrowYs = [0.23, 0.26, 0.29, 0.32, 0.29, 0.26, 0.23];
    ctx.fillStyle = "rgba(90, 44, 15, 0.52)";
    arrowXs.forEach((ax, idx) => {
      const tip = project(ax, arrowYs[idx] + 0.042);
      const bl = project(ax - 0.036, arrowYs[idx]);
      const br = project(ax + 0.036, arrowYs[idx]);
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(bl.x, bl.y);
      ctx.lineTo(br.x, br.y);
      ctx.closePath();
      ctx.fill();
    });

    // Foul line
    const flL = project(-1, 0.0);
    const flR = project(1, 0.0);
    ctx.strokeStyle = "#d92b4b";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(flL.x, flL.y);
    ctx.lineTo(flR.x, flR.y);
    ctx.stroke();

    // Approach dots
    ctx.fillStyle = "rgba(70, 35, 12, 0.55)";
    for (let dx = -0.75; dx <= 0.76; dx += 0.25) {
      const dp = project(dx, -0.025);
      ctx.beginPath();
      ctx.arc(dp.x, dp.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Subtle dark pit shadow at back of lane
    const pitL = project(-1.02, 1.01);
    const pitR = project(1.02, 1.01);
    const pitGrad = ctx.createLinearGradient(0, pitL.y - 16, 0, pitL.y + 12);
    pitGrad.addColorStop(0, "rgba(6, 9, 20, 0.95)");
    pitGrad.addColorStop(1, "rgba(6, 9, 20, 0)");
    ctx.fillStyle = pitGrad;
    ctx.fillRect(pitL.x, pitL.y - 16, pitR.x - pitL.x, 28);
  }

  function drawAimGuide() {
    if (state.phase !== "AIMING" && state.phase !== "CHARGING") return;
    const bx = state.ball.x;

    // Dotted aim sight line
    ctx.save();
    const startP = project(bx, 0.07);
    const endP = project(bx, 0.64);
    ctx.strokeStyle = state.phase === "CHARGING" ? "rgba(255, 210, 63, 0.65)" : "rgba(56, 232, 255, 0.5)";
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 9]);
    ctx.lineDashOffset = -state.time * 42;
    ctx.beginPath();
    ctx.moveTo(startP.x, startP.y);
    ctx.lineTo(endP.x, endP.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Arrowhead at end of sight
    ctx.fillStyle = state.phase === "CHARGING" ? "#ffd23f" : "#38e8ff";
    ctx.beginPath();
    ctx.moveTo(endP.x, endP.y - 10);
    ctx.lineTo(endP.x - 7, endP.y + 4);
    ctx.lineTo(endP.x + 7, endP.y + 4);
    ctx.closePath();
    ctx.fill();

    // Power Gauge next to the ball when charging
    if (state.phase === "CHARGING") {
      const bp = project(bx, 0.03);
      const gx = clamp(bp.x + 48, 86, W - 44);
      const gy = bp.y - 44;
      const gh = 92;
      const gw = 16;

      // Gauge frame
      ctx.fillStyle = "rgba(10, 14, 28, 0.88)";
      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(gx, gy, gw, gh, 8);
      ctx.fill();
      ctx.stroke();

      // Sweet spot indicator (0.78..0.96)
      const sweetTop = gy + gh * (1 - 0.96);
      const sweetH = gh * (0.96 - 0.78);
      ctx.fillStyle = "rgba(255, 210, 63, 0.35)";
      ctx.fillRect(gx + 2, sweetTop, gw - 4, sweetH);

      // Fill bar
      const fillH = gh * state.chargeVal;
      const isSweet = state.chargeVal >= 0.78 && state.chargeVal <= 0.96;
      const barGrad = ctx.createLinearGradient(0, gy + gh, 0, gy);
      barGrad.addColorStop(0, "#38e8ff");
      barGrad.addColorStop(0.7, "#66f598");
      barGrad.addColorStop(1, "#ffbe3b");
      ctx.fillStyle = isSweet ? "#ffd23f" : barGrad;
      ctx.beginPath();
      ctx.roundRect(gx + 2, gy + gh - fillH + 2, gw - 4, Math.max(4, fillH - 4), 5);
      ctx.fill();

      // Label
      ctx.fillStyle = isSweet ? "#ffd23f" : "#ffffff";
      ctx.font = "800 11px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(isSweet ? "MAX!" : `${Math.round(state.chargeVal * 100)}%`, gx + gw / 2, gy - 8);
    }

    ctx.restore();
  }

  function drawBallTrail() {
    if (state.trail.length < 2) return;
    ctx.save();
    for (let i = 1; i < state.trail.length; i++) {
      const prev = state.trail[i - 1];
      const curr = state.trail[i];
      const p1 = project(prev.x, prev.y, 0.01);
      const p2 = project(curr.x, curr.y, 0.01);
      const alpha = clamp(curr.life / 0.38, 0, 1) * 0.55;
      ctx.strokeStyle = curr.sweet
        ? `rgba(255, 210, 63, ${alpha})`
        : curr.curve > 0.15
        ? `rgba(56, 232, 255, ${alpha})`
        : `rgba(255, 255, 255, ${alpha * 0.55})`;
      ctx.lineWidth = Math.max(2, 22 * p2.scale * (curr.life / 0.38));
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPin(pin) {
    const meta = PIN_META[pin.type];
    const ground = project(pin.x, pin.y, 0);
    const pos = project(pin.x, pin.y, pin.z);
    const s = pos.scale;

    const isHeavy = pin.type === "heavy";
    const widthScale = isHeavy ? 1.24 : 1.0;
    const h = (isHeavy ? 60 : 58) * s;
    const w = 22 * s * widthScale;

    // Ground shadow (shrinks slightly as pin jumps)
    ctx.save();
    const shadowScale = clamp(1 - pin.z * 1.4, 0.45, 1);
    ctx.fillStyle = "rgba(15, 10, 5, 0.32)";
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y + 3 * s, w * 0.72 * shadowScale, w * 0.32 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    // Apply subtle tremble jitter before roll
    const jitterX = pin.state !== "knocked" ? Math.sin(state.time * 48 + pin.id * 3) * pin.tremble * 2.4 * s : 0;
    ctx.translate(pos.x + jitterX, pos.y);

    if (pin.state === "knocked") {
      ctx.translate(0, -h * 0.35);
      ctx.rotate(pin.fallAngle);
      ctx.translate(0, h * 0.35);
    } else {
      ctx.rotate(pin.tiltX + pin.wobbleAngle);
    }

    // Little cartoon feet when running or hopping!
    const isMoving = Math.hypot(pin.vx, pin.vy) > 0.08 || pin.z > 0.01;
    if (pin.state !== "knocked" && isMoving) {
      const legSwing = Math.sin(state.time * 28 + pin.id) * 4 * s;
      ctx.strokeStyle = "#2b2d42";
      ctx.lineWidth = Math.max(2, 3 * s);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-w * 0.25, -2 * s);
      ctx.lineTo(-w * 0.38 - legSwing, 6 * s);
      ctx.moveTo(w * 0.25, -2 * s);
      ctx.lineTo(w * 0.38 + legSwing, 6 * s);
      ctx.stroke();
    }

    // Bowling pin body silhouette (classic curvy pin shape)
    ctx.beginPath();
    ctx.moveTo(-w * 0.42, 0);
    ctx.bezierCurveTo(-w * 0.78, -h * 0.22, -w * 0.76, -h * 0.5, -w * 0.36, -h * 0.66);
    ctx.bezierCurveTo(-w * 0.26, -h * 0.74, -w * 0.46, -h * 0.84, -w * 0.42, -h * 0.94);
    ctx.bezierCurveTo(-w * 0.34, -h * 1.06, w * 0.34, -h * 1.06, w * 0.42, -h * 0.94);
    ctx.bezierCurveTo(w * 0.46, -h * 0.84, w * 0.26, -h * 0.74, w * 0.36, -h * 0.66);
    ctx.bezierCurveTo(w * 0.76, -h * 0.5, w * 0.78, -h * 0.22, w * 0.42, 0);
    ctx.closePath();

    const bodyGrad = ctx.createLinearGradient(-w * 0.6, -h, w * 0.6, 0);
    bodyGrad.addColorStop(0, "#ffffff");
    bodyGrad.addColorStop(0.62, "#f2f4fb");
    bodyGrad.addColorStop(1, "#cfd7eb");
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    ctx.strokeStyle = "rgba(25, 32, 58, 0.5)";
    ctx.lineWidth = Math.max(1.2, 1.8 * s);
    ctx.stroke();

    // Personality visual accessories!
    if (pin.type === "coward") {
      // Yellow sweatband / headband around forehead
      ctx.fillStyle = meta.bandColor;
      ctx.fillRect(-w * 0.41, -h * 0.94, w * 0.82, h * 0.09);
      ctx.fillStyle = meta.accentColor;
      ctx.fillRect(-w * 0.33, -h * 0.67, w * 0.66, h * 0.06);
    } else if (pin.type === "cluster") {
      // Blue squad double stripe + team badge dot
      ctx.fillStyle = meta.bandColor;
      ctx.fillRect(-w * 0.34, -h * 0.69, w * 0.68, h * 0.08);
      ctx.fillStyle = meta.accentColor;
      ctx.fillRect(-w * 0.58, -h * 0.34, w * 1.16, h * 0.08);
    } else if (pin.type === "heavy") {
      // Wide red sumo/power belt around belly + gold buckle
      ctx.fillStyle = meta.bandColor;
      ctx.fillRect(-w * 0.68, -h * 0.42, w * 1.36, h * 0.16);
      ctx.fillStyle = "#ffd23f";
      ctx.fillRect(-w * 0.22, -h * 0.40, w * 0.44, h * 0.12);
    } else {
      // Classic red twin neck stripes
      ctx.fillStyle = meta.bandColor;
      ctx.fillRect(-w * 0.33, -h * 0.69, w * 0.66, h * 0.055);
      ctx.fillRect(-w * 0.37, -h * 0.60, w * 0.74, h * 0.055);
    }

    // Expressive Face on the pin's head!
    const faceY = -h * 0.82;
    const eyeSpan = w * 0.19;
    const eyeR = (pin.type === "coward" ? 3.5 : 2.9) * s;

    // Eye tracking toward ball
    const lookDx = state.ball ? clamp((state.ball.x - pin.x) * 2.2, -1, 1) * 1.3 * s : 0;
    const lookDy = state.ball ? clamp((pin.y - state.ball.y) * 1.5, -1, 1) * 1.0 * s : 0;

    if (pin.state === "knocked") {
      // X_X knocked out eyes
      ctx.strokeStyle = "#181d33";
      ctx.lineWidth = Math.max(1.5, 2 * s);
      [-eyeSpan, eyeSpan].forEach((ex) => {
        ctx.beginPath();
        ctx.moveTo(ex - 2.4 * s, faceY - 2.4 * s);
        ctx.lineTo(ex + 2.4 * s, faceY + 2.4 * s);
        ctx.moveTo(ex + 2.4 * s, faceY - 2.4 * s);
        ctx.lineTo(ex - 2.4 * s, faceY + 2.4 * s);
        ctx.stroke();
      });
      // Dizzy O mouth
      ctx.beginPath();
      ctx.arc(0, faceY + 5.5 * s, 2.6 * s, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // White sclera + tracking pupils
      [-eyeSpan, eyeSpan].forEach((ex) => {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(ex, faceY, eyeR * 1.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#181d33";
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = "#11162a";
        ctx.beginPath();
        ctx.arc(ex + lookDx, faceY + lookDy, eyeR * 0.56, 0, Math.PI * 2);
        ctx.fill();
      });

      // Personality eyebrows & mouths
      if (pin.type === "heavy") {
        // Thick determined eyebrows
        ctx.strokeStyle = "#181d33";
        ctx.lineWidth = Math.max(2, 2.8 * s);
        ctx.beginPath();
        ctx.moveTo(-eyeSpan - 3 * s, faceY - 4.5 * s);
        ctx.lineTo(-eyeSpan + 3 * s, faceY - 2.5 * s);
        ctx.moveTo(eyeSpan + 3 * s, faceY - 4.5 * s);
        ctx.lineTo(eyeSpan - 3 * s, faceY - 2.5 * s);
        ctx.stroke();
      } else if (pin.state === "celebrating") {
        // Cheeky smile
        ctx.strokeStyle = "#181d33";
        ctx.lineWidth = 1.6 * s;
        ctx.beginPath();
        ctx.arc(0, faceY + 3.5 * s, 3.2 * s, 0.1, Math.PI - 0.1);
        ctx.stroke();
      } else if (pin.tremble > 0.55 || pin.state === "reacting") {
        // Panicked open mouth!
        ctx.fillStyle = "#181d33";
        ctx.beginPath();
        ctx.ellipse(0, faceY + 5.5 * s, 2.6 * s, 3.5 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Worried little squiggle mouth
        ctx.strokeStyle = "#181d33";
        ctx.lineWidth = 1.4 * s;
        ctx.beginPath();
        ctx.moveTo(-2.5 * s, faceY + 5.2 * s);
        ctx.quadraticCurveTo(0, faceY + 3.8 * s, 2.5 * s, faceY + 5.2 * s);
        ctx.stroke();
      }

      // Animated sweat drop when scared!
      if (pin.tremble > 0.45 && pin.type !== "heavy") {
        const dropY = faceY - 6 * s + (pin.sweatPhase % 1) * 8 * s;
        ctx.fillStyle = "#38e8ff";
        ctx.beginPath();
        ctx.arc(w * 0.46, dropY, 2.4 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();

    // Comic speech bubble above pin
    if (pin.speechTimer > 0 && pin.speech) {
      ctx.save();
      const bx = pos.x;
      const by = pos.y - h - 14 * s;
      ctx.font = `800 ${Math.round(12 * clamp(s + 0.15, 0.85, 1.05))}px Pretendard, 'Malgun Gothic', sans-serif`;
      const tw = ctx.measureText(pin.speech).width;
      const padX = 8;
      const bw = tw + padX * 2;
      const bh = 22;

      ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
      ctx.strokeStyle = meta.accentColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bx - bw / 2, by - bh / 2, bw, bh, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#14192e";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(pin.speech, bx, by + 0.5);
      ctx.restore();
    }
  }

  function drawBall() {
    const ball = state.ball;
    if (!ball) return;
    if (state.phase === "SETTLING" && !ball.active) return;

    const pos = project(ball.x, ball.y, ball.z);
    const r = BALL_RADIUS * pos.hw;

    // Ground shadow
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + r * 0.72, r * 0.92, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Curve force indicator chevrons + spin energy arc during rolling!
    if (state.phase === "ROLLING" && !ball.inGutter) {
      ctx.save();
      // Spin energy ring around bottom of ball
      const energyRatio = clamp(ball.spinEnergy / ball.maxSpinEnergy, 0, 1);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r + 9, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();

      ctx.strokeStyle = energyRatio > 0.25 ? (ball.sweetSpot ? "#ffd23f" : "#38e8ff") : "#ff5678";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r + 9, Math.PI * 0.15, Math.PI * (0.15 + 0.7 * energyRatio));
      ctx.stroke();

      // Dynamic push arrows when curving left/right
      if (Math.abs(ball.curveForce) > 0.12) {
        const dir = Math.sign(ball.curveForce);
        const mag = Math.min(1, Math.abs(ball.curveForce));
        ctx.strokeStyle = ball.sweetSpot ? "#ffd23f" : "#38e8ff";
        ctx.lineWidth = 3.5;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        for (let k = 0; k < 2; k++) {
          const ox = pos.x + dir * (r + 14 + k * 10);
          ctx.globalAlpha = (1 - k * 0.38) * mag;
          ctx.beginPath();
          ctx.moveTo(ox - dir * 5, pos.y - 8);
          ctx.lineTo(ox + dir * 4, pos.y);
          ctx.lineTo(ox - dir * 5, pos.y + 8);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Bowling ball glossy sphere
    ctx.save();
    ctx.translate(pos.x, pos.y - r * 0.15);

    const ballGrad = ctx.createRadialGradient(-r * 0.35, -r * 0.38, r * 0.1, 0, 0, r);
    if (ball.sweetSpot && state.phase === "ROLLING") {
      ballGrad.addColorStop(0, "#5e72ff");
      ballGrad.addColorStop(0.55, "#1f2a7a");
      ballGrad.addColorStop(1, "#0c1033");
    } else {
      ballGrad.addColorStop(0, "#3a4b8c");
      ballGrad.addColorStop(0.55, "#171f42");
      ballGrad.addColorStop(1, "#090c1c");
    }

    ctx.fillStyle = ballGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Neon rim highlight
    ctx.strokeStyle = Math.abs(ball.curveForce) > 0.15 ? "#38e8ff" : "rgba(255, 255, 255, 0.25)";
    ctx.lineWidth = Math.abs(ball.curveForce) > 0.15 ? 2.5 : 1.5;
    ctx.stroke();

    // Animated rolling finger holes (classic 3 holes)
    const holePhase = (ball.rollAngle % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    const holeVis = Math.sin(holePhase);
    if (holeVis > -0.25) {
      const hy = -Math.cos(holePhase) * r * 0.55;
      const hx = ball.spinX * r * 0.26;
      const holeScale = Math.max(0.25, (holeVis + 0.3) * 0.85);
      ctx.fillStyle = "#05070f";
      const holes = [
        { dx: -r * 0.16, dy: -r * 0.12 },
        { dx: r * 0.16, dy: -r * 0.12 },
        { dx: 0, dy: r * 0.16 },
      ];
      holes.forEach((hPos) => {
        ctx.beginPath();
        ctx.ellipse(hx + hPos.dx, hy + hPos.dy * holeScale, r * 0.11, r * 0.11 * holeScale, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Specular shine
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    ctx.beginPath();
    ctx.ellipse(-r * 0.32, -r * 0.35, r * 0.26, r * 0.15, -0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawParticlesAndPopups() {
    // Particles
    for (const pt of state.particles) {
      const p = project(pt.x, pt.y, pt.z);
      const alpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pt.size * p.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating score / combo popups
    for (const pop of state.popups) {
      const p = project(pop.x, pop.y, pop.z);
      const alpha = clamp(pop.life / pop.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${Math.round(18 * pop.scale)}px Pretendard, 'Malgun Gothic', sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(10, 14, 28, 0.88)";
      ctx.strokeText(pop.text, p.x, p.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, p.x, p.y);
      ctx.restore();
    }
  }

  function drawBanner() {
    if (!state.banner) return;
    const b = state.banner;
    const t = 1 - b.timer / b.duration;
    const alpha = t < 0.12 ? t / 0.12 : t > 0.8 ? (1 - t) / 0.2 : 1;
    const popScale = t < 0.14 ? 0.78 + (t / 0.14) * 0.26 : 1.0;

    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.translate(CENTER_X, H * 0.42);
    ctx.scale(popScale, popScale);

    // Banner strip
    ctx.fillStyle = "rgba(12, 16, 34, 0.88)";
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 3;
    ctx.shadowColor = b.color;
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.roundRect(-210, -48, 420, 96, 18);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = b.color;
    ctx.font = "900 34px Pretendard, 'Malgun Gothic', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(b.text, 0, -10);

    ctx.fillStyle = "#eaf0ff";
    ctx.font = "700 14px Pretendard, 'Malgun Gothic', sans-serif";
    ctx.fillText(b.sub, 0, 24);

    ctx.restore();
  }

  function render() {
    ctx.save();

    // Screen shake offset
    if (state.shakeTime > 0) {
      const mag = state.shakeMag * (state.shakeTime / 0.24);
      ctx.translate(randRange(-mag, mag), randRange(-mag, mag));
    }

    drawBackgroundAndLane();
    drawAimGuide();
    drawBallTrail();

    // Depth-sort pins and ball (farther y drawn first, closer y drawn on top!)
    const drawList = [];
    for (const pin of state.pins) {
      drawList.push({ y: pin.y, kind: "pin", obj: pin });
    }
    if (state.ball) {
      drawList.push({ y: state.ball.y, kind: "ball", obj: state.ball });
    }
    drawList.sort((a, b) => b.y - a.y);

    for (const item of drawList) {
      if (item.kind === "pin") drawPin(item.obj);
      else drawBall();
    }

    drawParticlesAndPopups();
    drawBanner();

    ctx.restore();
  }

  // ==================== INPUT HANDLING ====================
  function getCanvasCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = W / rect.width;
    const scaleY = H / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  canvas.addEventListener("pointermove", (e) => {
    const pt = getCanvasCoords(e.clientX, e.clientY);
    state.pointer.active = true;
    state.pointer.canvasX = pt.x;
    state.pointer.canvasY = pt.y;
    state.pointer.movedRecently = 0.25;
    if (state.phase === "ROLLING" && Math.abs(pt.x - state.pointer.releaseX) > 14) {
      state.pointer.steeredThisRoll = true;
    }
  });

  canvas.addEventListener("pointerdown", (e) => {
    const pt = getCanvasCoords(e.clientX, e.clientY);
    state.pointer.active = true;
    state.pointer.down = true;
    state.pointer.canvasX = pt.x;
    state.pointer.canvasY = pt.y;
    state.pointer.movedRecently = 0.25;

    if (state.phase === "AIMING") {
      beginCharge();
    }
  });

  window.addEventListener("pointerup", () => {
    state.pointer.down = false;
    if (state.phase === "CHARGING") {
      releaseBall();
    }
  });

  window.addEventListener("keydown", (e) => {
    if (["ArrowLeft", "ArrowRight", "Space", " "].includes(e.key) || e.code === "Space") {
      e.preventDefault();
    }

    if (e.code === "ArrowLeft" || e.code === "KeyA") state.keys.left = true;
    if (e.code === "ArrowRight" || e.code === "KeyD") state.keys.right = true;

    if (e.code === "KeyR" && (state.phase !== "TITLE")) {
      startNewGame();
      return;
    }

    if ((e.code === "Space" || e.code === "Enter") && (state.phase === "TITLE" || state.phase === "GAMEOVER")) {
      startNewGame();
      return;
    }

    if (e.code === "Space" && !state.keys.space) {
      state.keys.space = true;
      if (state.phase === "AIMING") {
        beginCharge();
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") state.keys.left = false;
    if (e.code === "ArrowRight" || e.code === "KeyD") state.keys.right = false;

    if (e.code === "Space") {
      state.keys.space = false;
      if (state.phase === "CHARGING") {
        releaseBall();
      }
    }
  });

  startBtn.addEventListener("click", startNewGame);
  playAgainBtn.addEventListener("click", startNewGame);
  restartBtn.addEventListener("click", startNewGame);

  soundBtn.addEventListener("click", () => {
    const on = sound.toggle();
    soundBtn.textContent = on ? "🔊" : "🔇";
    if (on) sound.playUiClick();
  });

  // Main animation loop
  let lastTs = performance.now();
  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Initial setup
  state.ball = createBall(0);
  state.pins = createRack(1);
  updateHud();
  requestAnimationFrame(loop);
})();
