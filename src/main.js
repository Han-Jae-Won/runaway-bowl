// Main orchestrator for 도망가는 볼링핀 (RUNAWAY BOWL)
(function () {
  const Config = window.RunawayConfig;
  const Storage = window.RunawayStorage;
  const Rules = window.RunawayRules;
  const PinAI = window.RunawayPinAI;
  const Physics = window.RunawayPhysics;
  const Renderer = window.RunawayRenderer;
  const Input = window.RunawayInput;

  const { GAME, PHYSICS, PIN_META } = Config;
  const { clamp, randRange, pick, screenToLaneX } = Rules;

  // DOM Elements
  const canvas = document.getElementById("gameCanvas");
  const throwsTrackEl = document.getElementById("throwsTrack");
  const scoreValueEl = document.getElementById("scoreValue");
  const bestScoreValueEl = document.getElementById("bestScoreValue");
  const rackValueEl = document.getElementById("rackValue");
  const modeStatusBadgeEl = document.getElementById("modeStatusBadge");
  const remainingPinsTextEl = document.getElementById("remainingPinsText");
  const commentaryTextEl = document.getElementById("commentaryText");
  const phaseHintEl = document.getElementById("phaseHint");

  // Overlays & core action buttons
  const startOverlayEl = document.getElementById("startOverlay");
  const pauseOverlayEl = document.getElementById("pauseOverlay");
  const resultOverlayEl = document.getElementById("resultOverlay");
  const startBtn = document.getElementById("startBtn");
  const resumeBtn = document.getElementById("resumeBtn");
  const pauseRestartBtn = document.getElementById("pauseRestartBtn");
  const pauseMenuBtn = document.getElementById("pauseMenuBtn");
  const playAgainBtn = document.getElementById("playAgainBtn");
  const resultMenuBtn = document.getElementById("resultMenuBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const restartBtn = document.getElementById("restartBtn");
  const soundBtn = document.getElementById("soundBtn");

  // Options controls (Start modal + Quick sidebar sync)
  const speedButtons = Array.from(document.querySelectorAll("[data-speed]"));
  const skinButtons = Array.from(document.querySelectorAll("[data-skin]"));
  const stressFreeChecks = Array.from(document.querySelectorAll("[data-stress-toggle]"));
  const faceUploadInputs = Array.from(document.querySelectorAll("[data-face-upload]"));
  const faceResetButtons = Array.from(document.querySelectorAll("[data-face-reset]"));
  const faceTargetSelects = Array.from(document.querySelectorAll("[data-face-target]"));
  const facePreviewImgs = Array.from(document.querySelectorAll("[data-face-preview]"));
  const faceStatusTexts = Array.from(document.querySelectorAll("[data-face-status]"));

  // Result modal elements
  const resultRankEl = document.getElementById("resultRank");
  const resultNewBestEl = document.getElementById("resultNewBest");
  const resultTitleEl = document.getElementById("resultTitle");
  const resultCommentEl = document.getElementById("resultComment");
  const finalScoreEl = document.getElementById("finalScore");
  const finalBestEl = document.getElementById("finalBest");
  const finalPinsEl = document.getElementById("finalPins");
  const finalClearsEl = document.getElementById("finalClears");
  const finalMaxComboEl = document.getElementById("finalMaxCombo");
  const finalNearMissEl = document.getElementById("finalNearMiss");
  const resultThrowsRowEl = document.getElementById("resultThrowsRow");

  // Load persisted settings & reduced motion preference
  const saved = Storage.loadSettings();
  const reducedMotionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

  const sound = new window.SoundEngine(saved.soundEnabled);
  const voiceEngine = new window.RunawayVoices.CuteVoiceEngine(sound);
  voiceEngine.setEnabled(saved.soundEnabled);
  const renderer = new Renderer(canvas);
  const state = Rules.createInitialState({
    bestScore: saved.bestScore,
    speedPreset: saved.speedPreset,
    ballSkin: saved.ballSkin,
    stressFreeMode: saved.stressFreeMode,
    pinFaceTarget: saved.pinFaceTarget,
    reducedMotion: reducedMotionQuery ? reducedMotionQuery.matches : false,
  });

  if (reducedMotionQuery && reducedMotionQuery.addEventListener) {
    reducedMotionQuery.addEventListener("change", (ev) => {
      state.reducedMotion = ev.matches;
    });
  }

  // ==================== CUSTOM PIN HEAD PHOTO LOADER ====================
  let currentFaceDataUrl = saved.pinFaceData || "";

  function applyFaceImageFromDataUrl(dataUrl, persist = false) {
    currentFaceDataUrl = dataUrl || "";
    if (!dataUrl) {
      renderer.setCustomFaceImage(null);
      facePreviewImgs.forEach((img) => {
        img.src = "";
        img.classList.remove("visible");
      });
      faceStatusTexts.forEach((el) => {
        el.textContent = "기본 캐릭터 얼굴";
      });
      if (persist) Storage.savePinFace("", state.pinFaceTarget);
      return;
    }

    const img = new Image();
    img.onload = () => {
      renderer.setCustomFaceImage(img);
      facePreviewImgs.forEach((el) => {
        el.src = dataUrl;
        el.classList.add("visible");
      });
      faceStatusTexts.forEach((el) => {
        el.textContent = "사진 적용 완료!";
      });
      if (persist) {
        Storage.savePinFace(dataUrl, state.pinFaceTarget);
      }
    };
    img.onerror = () => {
      faceStatusTexts.forEach((el) => {
        el.textContent = "이미지 불러오기 실패";
      });
    };
    img.src = dataUrl;
  }

  function handleFaceFileUpload(file) {
    if (!file || !file.type.startsWith("image/")) {
      faceStatusTexts.forEach((el) => {
        el.textContent = "이미지 파일(JPG/PNG/WebP)만 선택해 주세요";
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const rawImg = new Image();
      rawImg.onload = () => {
        // Center-upper square crop (great for human portrait faces!) + resize to 160x160
        const outSize = 160;
        const off = document.createElement("canvas");
        off.width = outSize;
        off.height = outSize;
        const octx = off.getContext("2d");

        const minSide = Math.min(rawImg.width, rawImg.height);
        const sx = (rawImg.width - minSide) * 0.5;
        // Bias slightly upward on tall portrait photos so head/face stays centered
        const sy = rawImg.height > rawImg.width ? (rawImg.height - minSide) * 0.22 : (rawImg.height - minSide) * 0.5;

        octx.drawImage(rawImg, sx, sy, minSide, minSide, 0, 0, outSize, outSize);
        const compressedDataUrl = off.toDataURL("image/jpeg", 0.82);
        applyFaceImageFromDataUrl(compressedDataUrl, true);
        setCommentary("핀 머리에 사진이 적용되었습니다! 스트레스 날릴 준비 완료!");
      };
      rawImg.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  // Restore saved pin head photo if present
  if (saved.pinFaceData) {
    applyFaceImageFromDataUrl(saved.pinFaceData, false);
  }

  // ==================== UI HELPERS ====================
  function setCommentary(text) {
    commentaryTextEl.textContent = text;
  }

  function setHint(text) {
    phaseHintEl.textContent = text;
  }

  function syncSoundButton() {
    soundBtn.textContent = sound.enabled ? "🔊" : "🔇";
    soundBtn.setAttribute("aria-pressed", String(sound.enabled));
  }

  function syncPauseButton() {
    pauseBtn.textContent = state.paused ? "▶" : "⏸";
    pauseBtn.setAttribute("aria-pressed", String(state.paused));
    pauseBtn.disabled = state.phase === "TITLE" || state.phase === "GAMEOVER";
  }

  function syncOptionControls() {
    speedButtons.forEach((btn) => {
      const active = btn.getAttribute("data-speed") === state.speedPreset;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    skinButtons.forEach((btn) => {
      const active = btn.getAttribute("data-skin") === state.ballSkin;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    stressFreeChecks.forEach((chk) => {
      chk.checked = state.stressFreeMode;
    });
    faceTargetSelects.forEach((sel) => {
      sel.value = state.pinFaceTarget;
    });
  }

  function updateHud() {
    scoreValueEl.textContent = state.score.toLocaleString();
    bestScoreValueEl.textContent = state.bestScore.toLocaleString();
    rackValueEl.textContent = state.rack;

    const standing = Rules.getStandingPins(state.pins).length;
    remainingPinsTextEl.textContent = `남은 핀 ${standing} / 10`;

    // Status badges (stress-free mode & active gutter shield)
    const badges = [];
    if (state.stressFreeMode) badges.push("🧘 핀 고정");
    if (state.gutterShield) badges.push("🛡️ 가드 ON");
    modeStatusBadgeEl.textContent = badges.join(" · ");
    modeStatusBadgeEl.hidden = badges.length === 0;

    // Remaining counts per pin type in guide
    const typeCounts = { coward: 0, sprinter: 0, cluster: 0, heavy: 0, normal: 0 };
    state.pins.forEach((p) => {
      if (p.state !== "knocked") typeCounts[p.type] = (typeCounts[p.type] || 0) + 1;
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

    // 5-throw scorecard
    throwsTrackEl.innerHTML = "";
    for (let i = 0; i < GAME.MAX_THROWS; i++) {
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

    syncPauseButton();
  }

  function showBanner(text, sub, color = "#ffbe3b", duration = 1.45) {
    state.banner = { text, sub, color, timer: duration, duration };
  }

  function triggerShake(mag, time = 0.22) {
    if (state.reducedMotion) return;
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
    const actualCount = state.reducedMotion ? Math.max(2, Math.floor(count * 0.35)) : count;
    for (let i = 0; i < actualCount; i++) {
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

  // ==================== PAUSE & LIFECYCLE ====================
  function clearPendingTimer() {
    if (state.pendingTimeout) {
      clearTimeout(state.pendingTimeout);
      state.pendingTimeout = null;
    }
  }

  function setPaused(paused) {
    if (state.phase === "TITLE" || state.phase === "GAMEOVER") return;
    state.paused = paused;
    if (paused) {
      sound.stopRollLoop();
      voiceEngine.stop();
      pauseOverlayEl.classList.add("active");
    } else {
      pauseOverlayEl.classList.remove("active");
      if (state.phase === "ROLLING" && state.ball && state.ball.active) {
        sound.startRollLoop();
      }
    }
    syncPauseButton();
  }

  function openTitleMenu() {
    clearPendingTimer();
    sound.stopRollLoop();
    state.paused = false;
    state.phase = "TITLE";
    state.ball = Rules.createBall(0);
    state.pins = Rules.createRack(1);
    pauseOverlayEl.classList.remove("active");
    resultOverlayEl.classList.remove("active");
    startOverlayEl.classList.add("active");
    syncOptionControls();
    updateHud();
  }

  function startNewGame() {
    clearPendingTimer();
    sound.init();
    sound.stopRollLoop();
    voiceEngine.unlock();
    voiceEngine.stop();
    sound.playUiClick();

    state.paused = false;
    state.score = 0;
    state.sessionStartBest = state.bestScore;
    state.newBestAchieved = false;
    state.rack = 1;
    state.throwIndex = 0;
    state.rackThrows = 0;
    state.throwResults = Array(GAME.MAX_THROWS).fill(null);
    state.totalPinsKnocked = 0;
    state.strikes = 0;
    state.clears = 0;
    state.bestCombo = 0;
    state.nearMissCount = 0;
    state.shieldSaves = 0;
    state.throwKnocked = 0;
    state.throwCombo = 0;
    state.throwCurveUsed = 0;
    state.hadGutter = false;
    state.gutterShield = false;
    state.shieldPickup = Rules.createShieldPickup(0, false);
    state.hitstop = 0;
    state.slowMoTimer = 0;
    state.slowMoTriggeredThisThrow = false;
    state.shakeTime = 0;
    state.banner = null;
    state.particles = [];
    state.popups = [];
    state.trail = [];

    state.ball = Rules.createBall(0);
    state.pins = Rules.createRack(1);

    startOverlayEl.classList.remove("active");
    pauseOverlayEl.classList.remove("active");
    resultOverlayEl.classList.remove("active");

    // Mario Kart-style 3-2-1-BOWL countdown!
    state.phase = "COUNTDOWN";
    state.countdownStage = 3;
    state.countdownTimer = GAME.COUNTDOWN_STEP_SEC;
    sound.playCountdownBeep(false);

    const speedLabel = Rules.getSpeedPreset(state.speedPreset).label;
    setCommentary(
      state.stressFreeMode
        ? `스트레스 해소 모드(${speedLabel})! 핀들이 꼼짝도 못 하고 기다립니다!`
        : `카운트다운 시작(${speedLabel})! 곧 핀들이 도망칠 준비를 합니다!`
    );
    setHint("준비하세요! 3 · 2 · 1 신호 직후 바로 조준할 수 있어요.");
    updateHud();
  }

  function prepareNextThrow(resetRack = false) {
    sound.stopRollLoop();
    state.throwKnocked = 0;
    state.throwCombo = 0;
    state.throwCurveUsed = 0;
    state.hadGutter = false;
    state.slowMoTimer = 0;
    state.slowMoTriggeredThisThrow = false;
    state.trail = [];
    state.chargeVal = 0.5;
    state.chargeDir = 1;
    state.ball = Rules.createBall(0);
    state.shieldPickup = Rules.createShieldPickup(state.throwIndex, state.gutterShield);

    if (resetRack) {
      state.rack += 1;
      state.rackThrows = 0;
      state.pins = Rules.createRack(state.rack);
      const theme = Rules.getStageTheme(state.rack);
      showBanner(`RACK ${state.rack}!`, `${theme.name} · 난이도 상승!`, theme.neonSign, 1.35);
      setCommentary(`새로운 ${state.rack}번째 랙(${theme.name}) 등장! 레인 분위기와 패턴이 바뀌었습니다!`);
    } else {
      state.pins = state.pins.filter((p) => p.state !== "knocked");
      state.pins.forEach((p) => {
        p.state = "idle";
        p.reacted = false;
        p.scatterTriggered = false;
        p.nearMissAwarded = false;
        p.telegraphDir = 0;
        p.telegraphTimer = 0;
        p.vx = 0;
        p.vy = 0;
        p.vz = 0;
        p.z = 0;
        p.tiltX = 0;
        p.tiltY = 0;
        p.staggerTimer = 0;
        p.x = clamp(p.x, -0.84, 0.84);
        p.y = clamp(p.y, 0.64, 0.91);
        p.homeX = p.x;
        p.homeY = p.y;
      });
      const leftCount = state.pins.length;
      setCommentary(`${state.throwIndex + 1}구 준비! 남은 ${leftCount}개의 핀을 마저 쓰러뜨리세요!`);
    }

    state.phase = "AIMING";
    setHint("마우스·터치 또는 ← → 조준 · 클릭/Space 홀드 후 떼서 투구!");
    updateHud();
  }

  function finishGame() {
    sound.stopRollLoop();
    state.phase = "GAMEOVER";
    state.paused = false;
    Storage.saveBestScore(state.bestScore);

    const rankInfo = Rules.evaluateRank(state.score, state.strikes);
    resultRankEl.textContent = rankInfo.rank;
    resultRankEl.style.background = rankInfo.badgeBg;
    resultNewBestEl.hidden = !state.newBestAchieved;
    resultTitleEl.textContent = rankInfo.title;
    resultCommentEl.textContent = rankInfo.comment;

    finalScoreEl.textContent = state.score.toLocaleString();
    finalBestEl.textContent = state.bestScore.toLocaleString();
    finalPinsEl.textContent = `${state.totalPinsKnocked}개`;
    finalClearsEl.textContent = `${state.strikes} / ${state.clears}`;
    finalMaxComboEl.textContent = `${state.bestCombo}연쇄`;
    finalNearMissEl.textContent = `${state.nearMissCount}회`;

    // Render 5-throw summary strip inside Result modal
    resultThrowsRowEl.innerHTML = "";
    state.throwResults.forEach((res, idx) => {
      const chip = document.createElement("span");
      chip.className = "result-throw-chip";
      if (res && res.tag === "X") chip.classList.add("strike");
      else if (res && res.tag === "/") chip.classList.add("clear");
      chip.textContent = `${idx + 1}구: ${res ? res.label : "-"}`;
      resultThrowsRowEl.appendChild(chip);
    });

    resultOverlayEl.classList.add("active");
    updateHud();
  }

  function beginCharge() {
    if (state.phase !== "AIMING" || state.paused) return;
    sound.init();
    voiceEngine.unlock();
    state.phase = "CHARGING";
    state.chargeVal = PHYSICS.CHARGE_MIN;
    state.chargeDir = 1;
    state.chargeTickAccum = 0;
    setHint("황금 구간에 맞춰 떼세요! (MAX SPIN 보너스!)");
    setCommentary(
      state.stressFreeMode
        ? "풀파워 충전 중! 스트레스 해소 일격을 날려주세요!"
        : "파워 충전 중! 핀들이 공포에 질려 덜덜 떨기 시작합니다!"
    );

    const standing = Rules.getStandingPins(state.pins);
    if (standing.length > 0) {
      const scared = pick(standing);
      const quotes = state.stressFreeMode
        ? ["살려줘요!", "움직일 수 없어!", "제발 살살..."]
        : PIN_META[scared.type].preQuotes;
      PinAI.pinSay(scared, pick(quotes), 1.1);
    }
  }

  function releaseBall() {
    if (state.phase !== "CHARGING" || state.paused) return;
    const p = state.chargeVal;
    const isSweet = Rules.isSweetSpot(p);
    const speedPreset = Rules.getSpeedPreset(state.speedPreset);

    state.ball.active = true;
    state.ball.power = p;
    state.ball.sweetSpot = isSweet;
    state.ball.vy = (PHYSICS.BALL_BASE_VY + p * PHYSICS.BALL_POWER_VY + (isSweet ? PHYSICS.BALL_SWEET_VY_BONUS : 0)) * speedPreset.ballSpeedMult;
    state.ball.vx = 0;
    state.ball.maxSpinEnergy = isSweet ? 1.25 : 1.0;
    state.ball.spinEnergy = state.ball.maxSpinEnergy;
    state.rackThrows += 1;
    state.sparkAccum = 0;

    state.phase = "ROLLING";
    state.pointer.steeredThisRoll = false;
    state.pointer.releaseX = state.pointer.canvasX;

    sound.playThrow(p);
    sound.startRollLoop();

    if (isSweet) {
      addPopup(state.ball.x, 0.14, 0.05, "MAX SPIN!", "#ffd23f", 1.15);
      spawnParticles(state.ball.x, 0.06, 0.03, 14, "#ffd23f", 0.5, 4.5);
    }

    setHint("🌀 굴러가는 중! ← → / 마우스 / 터치 드래그로 좌우 커브!");
    setCommentary("투구 완료! 공이 메이플 레인 위를 힘차게 굴러갑니다!");
  }

  function resolveThrow() {
    const outcome = Rules.resolveThrowOutcome(state);
    Storage.saveBestScore(state.bestScore);

    if (outcome.kind === "strike") {
      sound.playStrike();
      showBanner("STRIKE!!", `원샷 올킬! 보너스 +${outcome.bonus}점!`, "#ffd23f", 1.55);
      setCommentary(`스트라이크!! 완벽한 일격으로 10핀을 휩쓸었습니다! (+${outcome.bonus})`);
      spawnParticles(0, 0.78, 0.12, 32, "#ffd23f", 1.1, 6);
      spawnParticles(0, 0.78, 0.14, 24, "#38e8ff", 0.95, 5);
    } else if (outcome.kind === "clear") {
      sound.playClear();
      showBanner("ALL CLEAR!", `남은 핀 소탕 완료! 보너스 +${outcome.bonus}점!`, "#66f598", 1.4);
      setCommentary(`올클리어! 남은 핀을 모두 정리했습니다! (+${outcome.bonus})`);
      spawnParticles(0, 0.8, 0.1, 24, "#66f598", 0.9, 5.5);
    } else if (outcome.kind === "miss") {
      sound.playTaunt();
      showBanner("MISS...", "핀들이 요리조리 다 피해버렸습니다!", "#ff5678", 1.15);
      setCommentary("아쉽게 빗나갔습니다! 핀들이 신나서 약 올리고 있네요!");
      state.pins.forEach((p) => {
        if (p.state !== "knocked") {
          p.vz = randRange(0.22, 0.36);
          if (Math.random() < 0.4) PinAI.pinSay(p, pick(["피했다!", "약오르지~", "휴!", "ㅋㅋㅋ"]), 1.1);
        }
      });
    } else if (outcome.kind !== "gutter") {
      setCommentary(`${state.throwKnocked}개 명중! 남은 ${outcome.standing}개의 핀이 긴장하고 있습니다.`);
    }

    updateHud();

    const delayMs = outcome.clearedAll ? GAME.CLEAR_DELAY_MS : GAME.NEXT_THROW_DELAY_MS;
    state.settleTimer = 999;
    state.pendingTimeout = setTimeout(() => {
      state.pendingTimeout = null;
      if (state.phase === "SETTLING") {
        if (outcome.isGameOver) finishGame();
        else prepareNextThrow(outcome.clearedAll);
      }
    }, delayMs);
  }

  // Shared callbacks for PinAI & Physics
  const simCallbacks = {
    onPinPanic: (type) => sound.playPinPanic(type),
    onPinHit: (intensity, combo, isHeavy, isChain) => sound.playPinHit(intensity, combo, isHeavy, isChain),
    onPinVoice: (pinType) => voiceEngine.speakHit(pinType),
    onPinBounce: (intensity, isHeavy) => sound.playPinBounce(intensity, isHeavy),
    onHeavyBump: () => sound.playHeavyBump(),
    onGutter: () => {
      sound.playGutter();
      sound.playTaunt();
    },
    onNearMiss: () => sound.playNearMiss(),
    onShieldCollect: () => sound.playShieldPickup(),
    onShieldBounce: () => sound.playShieldBounce(),
    onRollAudio: (vy, curve, inGutter) => sound.updateRollLoop(vy, curve, inGutter),
    onBallPit: () => sound.stopRollLoop(),
    onCommentary: setCommentary,
    onPopup: addPopup,
    onShake: triggerShake,
    onSpawnParticles: spawnParticles,
    onHudUpdate: updateHud,
    onCurveSpark: (ball, applied) => {
      const skin = Config.BALL_SKINS[state.ballSkin] || Config.BALL_SKINS.neonBlue;
      state.particles.push({
        x: ball.x - Math.sign(applied) * 0.04,
        y: ball.y - 0.02,
        z: 0.01,
        vx: -applied * randRange(0.25, 0.65),
        vy: -randRange(0.1, 0.35),
        vz: randRange(0.08, 0.25),
        color: ball.sweetSpot ? "#ffd23f" : skin.accent,
        size: randRange(2.5, 4.5),
        life: 0.24,
        maxLife: 0.24,
      });
    },
  };

  // ==================== MAIN UPDATE LOOP ====================
  function update(rawDt) {
    if (state.paused) return;

    // Rocket League-style brief slow-motion scaling
    let dt = rawDt;
    if (state.slowMoTimer > 0) {
      state.slowMoTimer = Math.max(0, state.slowMoTimer - rawDt);
      dt = rawDt * GAME.SLOWMO_TIME_SCALE;
    }

    state.time += dt;

    if (state.hitstop > 0) {
      state.hitstop -= rawDt;
      return;
    }

    if (state.shakeTime > 0) {
      state.shakeTime = Math.max(0, state.shakeTime - rawDt);
    }

    if (state.banner) {
      state.banner.timer -= rawDt;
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
      pop.life -= rawDt;
      pop.z += 0.14 * rawDt;
      if (pop.life <= 0) state.popups.splice(i, 1);
    }

    // Phase logic
    if (state.phase === "COUNTDOWN") {
      state.countdownTimer -= rawDt;
      if (state.countdownTimer <= 0) {
        if (state.countdownStage > 1) {
          state.countdownStage -= 1;
          state.countdownTimer = GAME.COUNTDOWN_STEP_SEC;
          sound.playCountdownBeep(false);
        } else if (state.countdownStage === 1) {
          state.countdownStage = 0;
          state.countdownTimer = GAME.COUNTDOWN_GO_SEC;
          sound.playCountdownBeep(true);
        } else {
          state.phase = "AIMING";
          setHint("마우스·터치 또는 ← → 조준 · 클릭/Space 홀드 후 떼서 투구!");
          setCommentary(
            state.stressFreeMode
              ? "1구 준비! 고정된 핀들을 시원하게 날려버리세요!"
              : "1구 준비! 겁먹은 핀들이 공의 움직임을 눈으로 쫓고 있습니다!"
          );
          updateHud();
        }
      }
      PinAI.updatePreRollPins(state, dt);
    } else if (state.phase === "AIMING" || state.phase === "CHARGING") {
      const speedPreset = Rules.getSpeedPreset(state.speedPreset);
      if (state.keys.left) {
        state.ball.x = clamp(state.ball.x - PHYSICS.AIM_MOVE_SPEED * dt, -PHYSICS.AIM_LIMIT_X, PHYSICS.AIM_LIMIT_X);
      } else if (state.keys.right) {
        state.ball.x = clamp(state.ball.x + PHYSICS.AIM_MOVE_SPEED * dt, -PHYSICS.AIM_LIMIT_X, PHYSICS.AIM_LIMIT_X);
      } else if (state.pointer.active && state.pointer.movedRecently > 0) {
        const targetX = clamp(screenToLaneX(state.pointer.canvasX, 0.03), -PHYSICS.AIM_LIMIT_X, PHYSICS.AIM_LIMIT_X);
        state.ball.x += (targetX - state.ball.x) * Math.min(1, dt * 18);
      }
      state.pointer.movedRecently = Math.max(0, state.pointer.movedRecently - dt);

      if (state.phase === "CHARGING") {
        state.chargeVal += state.chargeDir * PHYSICS.CHARGE_RATE * speedPreset.chargeSpeedMult * dt;
        if (state.chargeVal >= PHYSICS.CHARGE_MAX) {
          state.chargeVal = PHYSICS.CHARGE_MAX;
          state.chargeDir = -1;
        } else if (state.chargeVal <= PHYSICS.CHARGE_MIN) {
          state.chargeVal = PHYSICS.CHARGE_MIN;
          state.chargeDir = 1;
        }
        state.chargeTickAccum += dt;
        if (state.chargeTickAccum > 0.085) {
          state.chargeTickAccum = 0;
          sound.playChargeTick(state.chargeVal);
        }
      }

      PinAI.updatePreRollPins(state, dt);
    } else if (state.phase === "ROLLING") {
      PinAI.updateRollingPinsAI(state, dt, simCallbacks);
      Physics.updatePhysics(state, dt, simCallbacks);
    } else if (state.phase === "SETTLING") {
      Physics.updatePhysics(state, dt, simCallbacks);
      for (const pin of state.pins) {
        if (pin.state !== "knocked") {
          if (pin.z > 0 || pin.vz !== 0) {
            pin.vz -= PHYSICS.PIN_GRAVITY * dt;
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
      state.ball.x = Math.sin(state.time * 1.2) * 0.45;
      PinAI.updatePreRollPins(state, dt);
    }
  }

  // ==================== EVENT WIRING ====================
  Input.attachInput(canvas, state, {
    onStart: startNewGame,
    onRestart: startNewGame,
    onBeginCharge: beginCharge,
    onReleaseBall: releaseBall,
    onTogglePause: () => setPaused(!state.paused),
    onCancelCharge: () => {
      setHint("마우스·터치 또는 ← → 조준 · 클릭/Space 홀드 후 떼서 투구!");
    },
    onInterrupt: (reason) => {
      sound.stopRollLoop();
      voiceEngine.stop();
      if ((reason === "blur" || reason === "hidden") && state.phase !== "TITLE" && state.phase !== "GAMEOVER") {
        setPaused(true);
      }
    },
  });

  startBtn.addEventListener("click", startNewGame);
  playAgainBtn.addEventListener("click", startNewGame);
  restartBtn.addEventListener("click", startNewGame);
  pauseBtn.addEventListener("click", () => setPaused(!state.paused));
  resumeBtn.addEventListener("click", () => setPaused(false));
  pauseRestartBtn.addEventListener("click", startNewGame);
  pauseMenuBtn.addEventListener("click", openTitleMenu);
  resultMenuBtn.addEventListener("click", openTitleMenu);

  soundBtn.addEventListener("click", () => {
    const on = sound.toggle();
    voiceEngine.setEnabled(on);
    Storage.saveSoundEnabled(on);
    syncSoundButton();
    if (on) {
      voiceEngine.unlock();
      sound.playUiClick();
    }
  });

  // Speed preset buttons
  speedButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-speed");
      if (!Config.SPEED_PRESETS[id]) return;
      state.speedPreset = id;
      Storage.saveSpeedPreset(id);
      syncOptionControls();
      sound.playUiClick();
    });
  });

  // Ball skin buttons
  skinButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-skin");
      if (!Config.BALL_SKINS[id]) return;
      state.ballSkin = id;
      Storage.saveBallSkin(id);
      syncOptionControls();
      sound.playUiClick();
    });
  });

  // Stress-relief stationary pin mode toggles (synced across Start screen & Sidebar)
  stressFreeChecks.forEach((chk) => {
    chk.addEventListener("change", () => {
      state.stressFreeMode = chk.checked;
      Storage.saveStressFreeMode(state.stressFreeMode);
      syncOptionControls();
      updateHud();
      sound.playUiClick();
      setCommentary(
        state.stressFreeMode
          ? "🧘 스트레스 해소 모드 ON! 이제 볼링핀이 도망치지 않고 가만히 서 있습니다!"
          : "🏃 도망핀 모드 ON! 핀들이 다시 공을 피해 이리저리 도망칩니다!"
      );
    });
  });

  // Custom pin head photo upload / target / reset
  faceUploadInputs.forEach((input) => {
    input.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) handleFaceFileUpload(file);
      e.target.value = "";
    });
  });

  faceResetButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      applyFaceImageFromDataUrl("", true);
      sound.playUiClick();
      setCommentary("핀 머리를 기본 캐릭터 얼굴로 되돌렸습니다.");
    });
  });

  faceTargetSelects.forEach((sel) => {
    sel.addEventListener("change", () => {
      state.pinFaceTarget = sel.value === "heavy" ? "heavy" : "all";
      Storage.savePinFace(currentFaceDataUrl, state.pinFaceTarget);
      syncOptionControls();
      sound.playUiClick();
    });
  });

  // Keep canvas DPR crisp on window resize
  window.addEventListener("resize", () => {
    renderer.syncResolution();
  });

  // Main animation loop
  let lastTs = performance.now();
  function loop(ts) {
    const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;

    update(dt);
    renderer.render(state);
    requestAnimationFrame(loop);
  }

  // Initial UI sync & kick-off
  syncSoundButton();
  syncOptionControls();
  updateHud();
  requestAnimationFrame(loop);
})();
