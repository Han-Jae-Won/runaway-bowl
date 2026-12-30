// Main orchestrator for RUNAWAY BOWL v3.0 (Bilingual EN/KO + 3 Ball Arsenal + Lane Gadgets + Serverless Online 1v1)
(function () {
  const I18n = window.RunawayI18n;
  const Config = window.RunawayConfig;
  const Storage = window.RunawayStorage;
  const Rules = window.RunawayRules;
  const PinAI = window.RunawayPinAI;
  const Physics = window.RunawayPhysics;
  const Renderer = window.RunawayRenderer;
  const Input = window.RunawayInput;
  const FacePresets = window.RunawayFacePresets;
  const ShareCard = window.RunawayShareCard;
  const Multiplayer = window.RunawayMultiplayer;

  const { GAME, PHYSICS, PIN_META } = Config;
  const { clamp, randRange, pick, screenToLaneX } = Rules;

  // DOM Elements
  const canvas = document.getElementById("gameCanvas");
  const rivalMiniCanvas = document.getElementById("rivalMiniCanvas");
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
  const multiplayerOverlayEl = document.getElementById("multiplayerOverlay");
  const pauseOverlayEl = document.getElementById("pauseOverlay");
  const resultOverlayEl = document.getElementById("resultOverlay");
  const startBtn = document.getElementById("startBtn");
  const onlineBtn = document.getElementById("onlineBtn");
  const resumeBtn = document.getElementById("resumeBtn");
  const pauseRestartBtn = document.getElementById("pauseRestartBtn");
  const pauseMenuBtn = document.getElementById("pauseMenuBtn");
  const playAgainBtn = document.getElementById("playAgainBtn");
  const rematchBtn = document.getElementById("rematchBtn");
  const shareCardBtn = document.getElementById("shareCardBtn");
  const resultMenuBtn = document.getElementById("resultMenuBtn");
  const langBtn = document.getElementById("langBtn");
  const bgmBtn = document.getElementById("bgmBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const restartBtn = document.getElementById("restartBtn");
  const soundBtn = document.getElementById("soundBtn");
  const achievementToastEl = document.getElementById("achievementToast");
  const achToastIconEl = document.getElementById("achToastIcon");
  const achToastTitleEl = document.getElementById("achToastTitle");
  const achToastDescEl = document.getElementById("achToastDesc");
  const hallOfFameListEl = document.getElementById("hallOfFameList");

  // Online 1v1 DOM elements
  const mpNameInput = document.getElementById("mpNameInput");
  const mpQuickBtn = document.getElementById("mpQuickBtn");
  const mpCreateBtn = document.getElementById("mpCreateBtn");
  const mpBotBtn = document.getElementById("mpBotBtn");
  const mpCodeInput = document.getElementById("mpCodeInput");
  const mpJoinBtn = document.getElementById("mpJoinBtn");
  const mpRoomBox = document.getElementById("mpRoomBox");
  const mpRoomCodeVal = document.getElementById("mpRoomCodeVal");
  const mpCopyCodeBtn = document.getElementById("mpCopyCodeBtn");
  const mpCopyLinkBtn = document.getElementById("mpCopyLinkBtn");
  const mpStatusText = document.getElementById("mpStatusText");
  const mpCancelBtn = document.getElementById("mpCancelBtn");
  const rivalBattleCard = document.getElementById("rivalBattleCard");
  const leaveRoomBtn = document.getElementById("leaveRoomBtn");
  const rivalNameLabel = document.getElementById("rivalNameLabel");
  const vsMyScoreEl = document.getElementById("vsMyScore");
  const vsRivalScoreEl = document.getElementById("vsRivalScore");
  const laneVsHudEl = document.getElementById("laneVsHud");
  const laneMyScoreEl = document.getElementById("laneMyScore");
  const laneRivalNameEl = document.getElementById("laneRivalName");
  const laneRivalScoreEl = document.getElementById("laneRivalScore");
  const resultVersusBannerEl = document.getElementById("resultVersusBanner");
  const emoteButtons = Array.from(document.querySelectorAll("[data-emote]"));

  // Options controls
  const ballTypeButtons = Array.from(document.querySelectorAll("[data-ball-type]"));
  const speedButtons = Array.from(document.querySelectorAll("[data-speed]"));
  const skinButtons = Array.from(document.querySelectorAll("[data-skin]"));
  const stressFreeChecks = Array.from(document.querySelectorAll("[data-stress-toggle]"));
  const faceUploadInputs = Array.from(document.querySelectorAll("[data-face-upload]"));
  const faceResetButtons = Array.from(document.querySelectorAll("[data-face-reset]"));
  const faceTargetSelects = Array.from(document.querySelectorAll("[data-face-target]"));
  const facePresetButtons = Array.from(document.querySelectorAll("[data-face-preset]"));
  const facePreviewImgs = Array.from(document.querySelectorAll("[data-face-preview]"));
  const faceStatusTexts = Array.from(document.querySelectorAll("[data-face-status]"));
  const sideTabs = Array.from(document.querySelectorAll("[data-side-tab]"));
  const sideTabPanes = Array.from(document.querySelectorAll("[data-tab-pane]"));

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
  const resultAchRowEl = document.getElementById("resultAchRow");

  // Load persisted settings & set language (EN default for global jam)
  const saved = Storage.loadSettings();
  I18n.setLang(saved.language || "en");

  const reducedMotionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  const sound = new window.SoundEngine(saved.soundEnabled, saved.bgmEnabled);
  const voiceEngine = new window.RunawayVoices.CuteVoiceEngine(sound);
  voiceEngine.setEnabled(saved.soundEnabled);
  const renderer = new Renderer(canvas);
  const state = Rules.createInitialState({
    bestScore: saved.bestScore,
    speedPreset: saved.speedPreset,
    ballSkin: saved.ballSkin,
    ballType: saved.ballType,
    stressFreeMode: saved.stressFreeMode,
    pinFaceTarget: saved.pinFaceTarget,
    pinFacePreset: saved.pinFacePreset,
    reducedMotion: reducedMotionQuery ? reducedMotionQuery.matches : false,
  });

  if (mpNameInput) {
    mpNameInput.value = saved.playerName || `Bowler${Math.floor(10 + Math.random() * 89)}`;
  }

  let topScoresCache = saved.topScores || [];
  let toastTimer = null;
  let matchRng = Math.random;
  let mpSyncAccum = 0;

  if (reducedMotionQuery && reducedMotionQuery.addEventListener) {
    reducedMotionQuery.addEventListener("change", (ev) => {
      state.reducedMotion = ev.matches;
    });
  }

  // ==================== BILINGUAL I18N DOM SYNC ====================
  function applyI18nToDom() {
    document.documentElement.lang = I18n.getLang();
    if (langBtn) {
      langBtn.textContent = I18n.getLang() === "en" ? "EN" : "한";
    }
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      const val = I18n.t(key);
      if (typeof val === "string") el.textContent = val;
    });
    const pinsBundle = I18n.getBundle().pins || {};
    Object.keys(pinsBundle).forEach((type) => {
      const info = pinsBundle[type];
      const nameEl = document.querySelector(`[data-pin-name="${type}"]`);
      const tagEl = document.querySelector(`[data-pin-tag="${type}"]`);
      const descEl = document.querySelector(`[data-pin-desc="${type}"]`);
      if (nameEl) nameEl.textContent = info.name;
      if (tagEl) tagEl.textContent = info.tag;
      if (descEl) descEl.textContent = info.desc;
    });
    if (mpCodeInput) {
      mpCodeInput.placeholder = I18n.t("mpCodePlaceholder");
    }
    if (state.phase === "TITLE") {
      setCommentary(I18n.t("commentGoRun"));
      setHint(I18n.t("hintAim"));
    }
    renderHallOfFame(topScoresCache);
    updateHud();
  }

  // ==================== ONLINE 1v1 MULTIPLAYER CLIENT ====================
  const mpClient = Multiplayer
    ? new Multiplayer.OnlineBattleClient({
        onStatus: (key, arg) => {
          if (mpStatusText) mpStatusText.textContent = I18n.t(key, arg);
        },
        onRoomCode: (code) => {
          if (mpRoomCodeVal) mpRoomCodeVal.textContent = code;
          if (mpRoomBox) mpRoomBox.hidden = false;
        },
        onMatchStart: (info) => {
          state.onlineMode = true;
          state.onlineSeed = info.seed;
          matchRng = Rules.createSeededRng(info.seed);
          const rName = info.rivalName || I18n.t("mpRival");
          if (rivalBattleCard) rivalBattleCard.hidden = false;
          if (rivalNameLabel) rivalNameLabel.textContent = rName;
          if (vsRivalScoreEl) vsRivalScoreEl.textContent = "0";
          if (laneVsHudEl) laneVsHudEl.hidden = false;
          if (laneRivalNameEl) laneRivalNameEl.textContent = rName;
          if (laneRivalScoreEl) laneRivalScoreEl.textContent = "0";
          if (laneMyScoreEl) laneMyScoreEl.textContent = "0";
          if (multiplayerOverlayEl) multiplayerOverlayEl.classList.remove("active");
          Renderer.renderMiniLane(rivalMiniCanvas, null);
          startNewGame(true);
        },
        onRivalState: (snap) => {
          const rScore = (snap.score || 0).toLocaleString();
          if (vsRivalScoreEl) vsRivalScoreEl.textContent = rScore;
          if (laneRivalScoreEl) laneRivalScoreEl.textContent = rScore;
          Renderer.renderMiniLane(rivalMiniCanvas, snap);
          if (state.onlineMode && state.phase === "GAMEOVER" && !mpClient.rivalFinished) {
            renderOnlineMatchVerdict();
          }
        },
        onAttackReceived: (count) => {
          if (!state.onlineMode || state.phase === "GAMEOVER") return;
          state.pendingAmbushPins += count;
          sound.playAmbushAlert();
          showBanner(I18n.t("bannerAmbushTitle"), I18n.t("bannerAmbushSub"), "#ff5678", 1.5);
          setCommentary(I18n.t("commentAmbushRecv", count));
          if (state.phase === "AIMING" || state.phase === "CHARGING") {
            const added = Rules.spawnAmbushPins(state, state.pendingAmbushPins);
            state.pendingAmbushPins = 0;
            added.forEach((p) => spawnParticles(p.x, p.y, 0.25, 10, "#ff5678", 0.6, 4.5));
            updateHud();
          }
        },
        onEmoteReceived: (emoji) => {
          state.floatingEmotes.push({
            emoji,
            x: randRange(160, Config.CANVAS.WIDTH - 160),
            y: 360,
            phase: Math.random() * Math.PI * 2,
            life: 1.8,
            maxLife: 1.8,
          });
          sound.playUiClick();
        },
        onRivalFinished: (rivalScore) => {
          const formatted = rivalScore.toLocaleString();
          if (vsRivalScoreEl) vsRivalScoreEl.textContent = formatted;
          if (laneRivalScoreEl) laneRivalScoreEl.textContent = formatted;
          if (state.onlineMode && state.phase === "GAMEOVER") {
            renderOnlineMatchVerdict();
          }
        },
        onRivalRematch: () => {
          if (rematchBtn && !mpClient.localRematch) {
            rematchBtn.textContent = `${I18n.t("mpRematchBtn")} (1/2)`;
          }
        },
        onDisconnected: () => {
          if (state.onlineMode) {
            setCommentary(I18n.t("mpStatusDisconnected"));
            if (mpStatusText) mpStatusText.textContent = I18n.t("mpStatusDisconnected");
            if (rematchBtn) rematchBtn.hidden = true;
          }
        },
      })
    : null;

  function renderOnlineMatchVerdict() {
    if (!state.onlineMode || !mpClient || !resultVersusBannerEl) return;
    resultVersusBannerEl.hidden = false;
    const myScore = state.score;
    const rivalScore = mpClient.rivalFinished
      ? mpClient.rivalFinalScore
      : mpClient.rivalSnapshot
      ? mpClient.rivalSnapshot.score || 0
      : 0;

    if (!mpClient.rivalFinished) {
      resultVersusBannerEl.textContent = `${I18n.t("hintOnlineWait")} (${I18n.t("mpYou")} ${myScore.toLocaleString()} vs ${mpClient.rivalName} ${rivalScore.toLocaleString()})`;
      return;
    }

    let headline = I18n.t("mpDraw");
    if (myScore > rivalScore) {
      headline = I18n.t("mpVictory");
      const ach = Rules.unlockAchievement(state, "rivalry_win");
      if (ach) showAchievementToast(ach);
      spawnConfetti(60);
    } else if (myScore < rivalScore) {
      headline = I18n.t("mpDefeat");
    }
    resultVersusBannerEl.textContent = `${headline} · ${I18n.t("mpYou")} ${myScore.toLocaleString()} vs ${mpClient.rivalName} ${rivalScore.toLocaleString()}`;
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
        el.textContent = I18n.t("faceDefault");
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
        el.textContent = I18n.t("faceApplied");
      });
      if (persist) {
        Storage.savePinFace(dataUrl, state.pinFaceTarget);
      }
    };
    img.onerror = () => {
      faceStatusTexts.forEach((el) => {
        el.textContent = I18n.t("faceError");
      });
    };
    img.src = dataUrl;
  }

  function handleFaceFileUpload(file) {
    if (!file || !file.type.startsWith("image/")) {
      faceStatusTexts.forEach((el) => {
        el.textContent = I18n.t("faceInvalid");
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const rawImg = new Image();
      rawImg.onload = () => {
        const outSize = 160;
        const off = document.createElement("canvas");
        off.width = outSize;
        off.height = outSize;
        const octx = off.getContext("2d");

        const minSide = Math.min(rawImg.width, rawImg.height);
        const sx = (rawImg.width - minSide) * 0.5;
        const sy = rawImg.height > rawImg.width ? (rawImg.height - minSide) * 0.22 : (rawImg.height - minSide) * 0.5;

        octx.drawImage(rawImg, sx, sy, minSide, minSide, 0, 0, outSize, outSize);
        const compressedDataUrl = off.toDataURL("image/jpeg", 0.82);
        applyFaceImageFromDataUrl(compressedDataUrl, true);
        setCommentary(I18n.t("commentPhotoOn"));
      };
      rawImg.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  if (saved.pinFaceData) {
    applyFaceImageFromDataUrl(saved.pinFaceData, false);
  } else if (saved.pinFacePreset && saved.pinFacePreset !== "default" && FacePresets) {
    const presetUrl = FacePresets.createPresetFaceDataUrl(saved.pinFacePreset);
    if (presetUrl) applyFaceImageFromDataUrl(presetUrl, false);
  }

  function applyFacePreset(presetId) {
    state.pinFacePreset = presetId || "default";
    Storage.savePinFacePreset(state.pinFacePreset);
    if (state.pinFacePreset === "default") {
      applyFaceImageFromDataUrl("", true);
    } else if (FacePresets) {
      const url = FacePresets.createPresetFaceDataUrl(state.pinFacePreset);
      applyFaceImageFromDataUrl(url, false);
      Storage.savePinFace("", state.pinFaceTarget);
      const item = FacePresets.PRESET_LIST.find((p) => p.id === state.pinFacePreset);
      faceStatusTexts.forEach((el) => {
        el.textContent = item ? I18n.t("presetApplied", item.emoji, item.label) : I18n.t("faceApplied");
      });
    }
    syncOptionControls();
  }

  // ==================== HOT-SWAP 3 BALL ARSENAL ====================
  function selectBallType(ballTypeId, playFx = true) {
    if (!Config.BALL_TYPES[ballTypeId]) return;
    if (state.ballType === ballTypeId && state.ball && state.ball.ballType === ballTypeId) return;

    state.ballType = ballTypeId;
    Storage.saveBallType(ballTypeId);
    const bt = Rules.getBallType(ballTypeId);

    if (state.ball) {
      state.ball.ballType = bt.id;
      state.ball.swapFlashTimer = 0.28;
      if (state.phase !== "ROLLING") {
        state.ball.ricochetLeft = bt.wallRicochetMax;
      } else if (bt.wallRicochetMax > 0 && state.ball.ricochetLeft === 0 && !state.ball.bouncedThisThrow) {
        // Allow mid-roll swap into Ricochet ball to gain wall bounces!
        state.ball.ricochetLeft = bt.wallRicochetMax;
      }
      if (playFx && (state.phase === "AIMING" || state.phase === "CHARGING" || state.phase === "ROLLING")) {
        sound.playBallSwap(bt.id);
        spawnShockwave(state.ball.x, state.ball.y, bt.accent, 0.9);
        spawnParticles(state.ball.x, state.ball.y, 0.03, 10, bt.accent, 0.5, 4);
        const labelKey = bt.id === "titan" ? "ballTitan" : bt.id === "ricochet" ? "ballRicochet" : "ballCurve";
        setCommentary(I18n.t("commentBallSwap", I18n.t(labelKey)));
      }
    }
    syncOptionControls();
  }

  // ==================== UI HELPERS ====================
  function showAchievementToast(ach) {
    if (!ach || !achievementToastEl) return;
    achToastIconEl.textContent = ach.icon;
    achToastTitleEl.textContent = ach.title;
    achToastDescEl.textContent = ach.desc;
    achievementToastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      achievementToastEl.hidden = true;
      toastTimer = null;
    }, 2400);
  }

  function renderHallOfFame(list) {
    if (!hallOfFameListEl) return;
    hallOfFameListEl.innerHTML = "";
    if (!list || list.length === 0) {
      const empty = document.createElement("li");
      empty.className = "hall-empty";
      empty.textContent = I18n.t("hallEmpty");
      hallOfFameListEl.appendChild(empty);
      return;
    }
    list.forEach((item, idx) => {
      const li = document.createElement("li");
      li.className = "hall-item";
      const medal = idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `${idx + 1}.`;
      li.innerHTML = `<span class="hall-rank-num">${medal}</span><span class="hall-score">${item.score.toLocaleString()}</span><span class="hall-meta">${item.rank} · ${item.pins}P · ${item.mode}</span>`;
      hallOfFameListEl.appendChild(li);
    });
  }

  function setCommentary(text) {
    commentaryTextEl.textContent = text;
  }

  function setHint(text) {
    phaseHintEl.textContent = text;
  }

  function syncSoundButton() {
    soundBtn.textContent = sound.enabled ? "🔊" : "🔇";
    soundBtn.setAttribute("aria-pressed", String(sound.enabled));
    if (bgmBtn) {
      bgmBtn.textContent = sound.bgmEnabled && sound.enabled ? "🎵" : "🔕";
      bgmBtn.setAttribute("aria-pressed", String(sound.bgmEnabled && sound.enabled));
    }
  }

  function syncPauseButton() {
    pauseBtn.textContent = state.paused ? "▶" : "⏸";
    pauseBtn.setAttribute("aria-pressed", String(state.paused));
    pauseBtn.disabled = state.phase === "TITLE" || state.phase === "GAMEOVER" || state.onlineMode;
  }

  function syncOptionControls() {
    ballTypeButtons.forEach((btn) => {
      const active = btn.getAttribute("data-ball-type") === state.ballType;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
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
    facePresetButtons.forEach((btn) => {
      const active = btn.getAttribute("data-face-preset") === state.pinFacePreset;
      btn.classList.toggle("active", active);
    });
  }

  function updateHud() {
    scoreValueEl.textContent = state.score.toLocaleString();
    bestScoreValueEl.textContent = state.bestScore.toLocaleString();
    rackValueEl.textContent = state.rack;
    if (vsMyScoreEl) vsMyScoreEl.textContent = state.score.toLocaleString();
    if (laneMyScoreEl) laneMyScoreEl.textContent = state.score.toLocaleString();

    const standing = Rules.getStandingPins(state.pins).length;
    remainingPinsTextEl.textContent = I18n.t("remainingPins", standing, state.pins.length);

    const badges = [];
    if (state.onlineMode) badges.push(I18n.t("mpModeTag"));
    if (state.feverActive) badges.push("🔥 FEVER x2");
    if (state.stressFreeMode) badges.push("🧘 FROZEN");
    if (state.gutterShield) badges.push("🛡️ GUARD");
    modeStatusBadgeEl.textContent = badges.join(" · ");
    modeStatusBadgeEl.hidden = badges.length === 0;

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
      numSpan.textContent = I18n.t("throwSlot", i + 1);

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

  function spawnShockwave(x, y, color = "#38e8ff", scale = 1) {
    if (state.reducedMotion) return;
    state.shockwaves.push({
      x,
      y,
      color,
      scale,
      life: 0.36,
      maxLife: 0.36,
    });
  }

  function spawnConfetti(count = 40) {
    if (state.reducedMotion) return;
    const colors = ["#ffd23f", "#38e8ff", "#ff5678", "#66f598", "#c77dff", "#ffffff"];
    for (let i = 0; i < count; i++) {
      state.confetti.push({
        x: randRange(60, Config.CANVAS.WIDTH - 60),
        y: randRange(60, 240),
        vx: randRange(-140, 140),
        vy: randRange(-190, -40),
        w: randRange(7, 12),
        h: randRange(4, 8),
        rot: randRange(0, Math.PI * 2),
        rotVel: randRange(-8, 8),
        flip: randRange(0, Math.PI * 2),
        flipVel: randRange(6, 14),
        color: pick(colors),
        life: randRange(1.1, 2.0),
        maxLife: 2.0,
      });
    }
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
    if (state.phase === "TITLE" || state.phase === "GAMEOVER" || state.onlineMode) return;
    state.paused = paused;
    if (paused) {
      sound.stopRollLoop();
      sound.stopBgm();
      voiceEngine.stop();
      pauseOverlayEl.classList.add("active");
    } else {
      pauseOverlayEl.classList.remove("active");
      sound.startBgm();
      if (state.phase === "ROLLING" && state.ball && state.ball.active) {
        sound.startRollLoop();
      }
    }
    syncPauseButton();
  }

  function leaveOnlineRoom() {
    if (mpClient) mpClient.disconnect(true);
    state.onlineMode = false;
    state.pendingAmbushPins = 0;
    matchRng = Math.random;
    if (rivalBattleCard) rivalBattleCard.hidden = true;
    if (laneVsHudEl) laneVsHudEl.hidden = true;
    if (resultVersusBannerEl) resultVersusBannerEl.hidden = true;
    if (rematchBtn) rematchBtn.hidden = true;
  }

  function openTitleMenu() {
    clearPendingTimer();
    leaveOnlineRoom();
    sound.stopRollLoop();
    sound.stopBgm();
    state.paused = false;
    state.phase = "TITLE";
    state.ball = Rules.createBall(0, state.ballType);
    state.pins = Rules.createRack(1);
    const g = Rules.createLaneGadgets(1, 0);
    state.boostPads = g.boostPads;
    state.bonusRings = g.bonusRings;
    pauseOverlayEl.classList.remove("active");
    resultOverlayEl.classList.remove("active");
    if (multiplayerOverlayEl) multiplayerOverlayEl.classList.remove("active");
    startOverlayEl.classList.add("active");
    syncOptionControls();
    updateHud();
  }

  function startNewGame(isOnline = false) {
    clearPendingTimer();
    if (!isOnline) {
      leaveOnlineRoom();
      matchRng = Math.random;
    }
    sound.init();
    sound.stopRollLoop();
    sound.setBgmFever(false);
    sound.startBgm();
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
    state.kingPinsKnocked = 0;
    state.bankShots = 0;
    state.bossKills = 0;
    state.pendingAmbushPins = 0;
    state.attacksSent = 0;
    state.feverMeter = 0;
    state.feverActive = false;
    state.feverThrowsLeft = 0;
    state.unlockedAchievements = [];
    state.throwKnocked = 0;
    state.throwCombo = 0;
    state.throwCurveUsed = 0;
    state.hadGutter = false;
    state.gutterShield = false;
    state.shieldPickup = Rules.createShieldPickup(0, false, matchRng);
    const gadgets = Rules.createLaneGadgets(1, 0, matchRng);
    state.boostPads = gadgets.boostPads;
    state.bonusRings = gadgets.bonusRings;
    state.hitstop = 0;
    state.slowMoTimer = 0;
    state.slowMoTriggeredThisThrow = false;
    state.shakeTime = 0;
    state.zoomPunch = 0;
    state.pinsetterTimer = GAME.PINSETTER_DURATION_SEC;
    state.banner = null;
    state.particles = [];
    state.confetti = [];
    state.shockwaves = [];
    state.popups = [];
    state.trail = [];
    state.floatingEmotes = [];

    // Online 1v1 always enforces fair Runaway physics & Normal pace!
    if (state.onlineMode) {
      state.stressFreeMode = false;
      state.speedPreset = "normal";
      syncOptionControls();
    }

    state.ball = Rules.createBall(0, state.ballType);
    state.pins = Rules.createRack(1, matchRng);

    startOverlayEl.classList.remove("active");
    pauseOverlayEl.classList.remove("active");
    resultOverlayEl.classList.remove("active");
    if (multiplayerOverlayEl) multiplayerOverlayEl.classList.remove("active");

    state.phase = "COUNTDOWN";
    state.countdownStage = 3;
    state.countdownTimer = GAME.COUNTDOWN_STEP_SEC;
    sound.playCountdownBeep(false);

    const speedKey = state.speedPreset === "slow" ? "speedSlow" : state.speedPreset === "fast" ? "speedFast" : "speedNormal";
    const speedLabel = I18n.t(speedKey).replace(/^[^\s]+\s+/, "");
    setCommentary(state.stressFreeMode ? I18n.t("commentStartStress", speedLabel) : I18n.t("commentStartRun", speedLabel));
    setHint(I18n.t("hintCountdown"));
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
    state.ball = Rules.createBall(0, state.ballType);
    state.shieldPickup = Rules.createShieldPickup(state.throwIndex, state.gutterShield, matchRng);

    if (state.feverActive) {
      state.feverThrowsLeft -= 1;
      if (state.feverThrowsLeft <= 0) {
        state.feverActive = false;
        state.feverMeter = 0;
        sound.setBgmFever(false);
      }
    }

    if (resetRack) {
      state.rack += 1;
      state.rackThrows = 0;
      state.pins = Rules.createRack(state.rack, matchRng);
      state.pinsetterTimer = GAME.PINSETTER_DURATION_SEC;
      const theme = Rules.getStageTheme(state.rack);
      showBanner(`RACK ${state.rack}!`, I18n.t("bannerRackSub", theme.name), theme.neonSign, 1.35);
      setCommentary(I18n.t("commentNewRack", state.rack, theme.name));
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
      setCommentary(I18n.t("commentNextThrow", state.throwIndex + 1, state.pins.length));
    }

    // Spawn fresh lane gadgets for this throw
    const gadgets = Rules.createLaneGadgets(state.rack, state.throwIndex, matchRng);
    state.boostPads = gadgets.boostPads;
    state.bonusRings = gadgets.bonusRings;

    // Drop any queued Online 1v1 Rival Ambush pins!
    if (state.pendingAmbushPins > 0) {
      const added = Rules.spawnAmbushPins(state, state.pendingAmbushPins);
      state.pendingAmbushPins = 0;
      added.forEach((p) => spawnParticles(p.x, p.y, 0.25, 10, "#ff5678", 0.6, 4.5));
    }

    state.phase = "AIMING";
    setHint(I18n.t("hintAim"));
    updateHud();
  }

  function finishGame() {
    sound.stopRollLoop();
    sound.setBgmFever(false);
    state.phase = "GAMEOVER";
    state.paused = false;
    Storage.saveBestScore(state.bestScore);

    const rankInfo = Rules.evaluateRank(state.score, state.strikes);
    topScoresCache = Storage.recordTopScore({
      score: state.score,
      rank: rankInfo.rank,
      pins: state.totalPinsKnocked,
      strikes: state.strikes,
      stressFreeMode: state.stressFreeMode,
      modeLabel: state.onlineMode ? "1v1" : state.stressFreeMode ? I18n.t("modeStress") : I18n.t("modeRunaway"),
    });
    renderHallOfFame(topScoresCache);

    resultRankEl.textContent = rankInfo.rank;
    resultRankEl.style.background = rankInfo.badgeBg;
    resultNewBestEl.hidden = !state.newBestAchieved;
    resultTitleEl.textContent = rankInfo.title;
    resultCommentEl.textContent = rankInfo.comment;

    finalScoreEl.textContent = state.score.toLocaleString();
    finalBestEl.textContent = state.bestScore.toLocaleString();
    finalPinsEl.textContent = I18n.t("pinsUnit", state.totalPinsKnocked);
    finalClearsEl.textContent = `${state.strikes} / ${state.clears}`;
    finalMaxComboEl.textContent = I18n.t("comboUnit", state.bestCombo);
    finalNearMissEl.textContent = I18n.t("timesUnit", state.nearMissCount);

    resultThrowsRowEl.innerHTML = "";
    state.throwResults.forEach((res, idx) => {
      const chip = document.createElement("span");
      chip.className = "result-throw-chip";
      if (res && res.tag === "X") chip.classList.add("strike");
      else if (res && res.tag === "/") chip.classList.add("clear");
      chip.textContent = `${I18n.t("throwSlot", idx + 1)}: ${res ? res.label : "-"}`;
      resultThrowsRowEl.appendChild(chip);
    });

    resultAchRowEl.innerHTML = "";
    if (state.unlockedAchievements.length > 0) {
      resultAchRowEl.hidden = false;
      state.unlockedAchievements.forEach((id) => {
        const meta = Config.ACHIEVEMENTS[id];
        if (!meta) return;
        const loc = I18n.getBundle().achievements && I18n.getBundle().achievements[id];
        const badge = document.createElement("span");
        badge.className = "result-ach-badge";
        badge.textContent = `${meta.icon} ${loc ? loc.title : meta.title}`;
        resultAchRowEl.appendChild(badge);
      });
    } else {
      resultAchRowEl.hidden = true;
    }

    if (shareCardBtn) {
      shareCardBtn.textContent = I18n.t("shareCardBtn");
      shareCardBtn.disabled = false;
    }

    if (state.onlineMode && mpClient && mpClient.connected) {
      mpClient.sendFinished(state.score);
      renderOnlineMatchVerdict();
      if (rematchBtn) {
        rematchBtn.hidden = false;
        rematchBtn.disabled = false;
        rematchBtn.textContent = I18n.t("mpRematchBtn");
      }
      if (playAgainBtn) playAgainBtn.hidden = true;
    } else {
      if (resultVersusBannerEl) resultVersusBannerEl.hidden = true;
      if (rematchBtn) rematchBtn.hidden = true;
      if (playAgainBtn) playAgainBtn.hidden = false;
    }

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
    setHint(I18n.t("hintCharge"));
    setCommentary(state.stressFreeMode ? I18n.t("commentChargingStress") : I18n.t("commentChargingRun"));

    const standing = Rules.getStandingPins(state.pins);
    if (standing.length > 0) {
      const scared = pick(standing);
      const qBundle = I18n.getBundle().pinQuotes;
      const quotes = state.stressFreeMode
        ? qBundle.stationary
        : qBundle[`${scared.type}Pre`] || PIN_META[scared.type].preQuotes;
      PinAI.pinSay(scared, pick(quotes), 1.1);
    }
  }

  function releaseBall() {
    if (state.phase !== "CHARGING" || state.paused) return;
    const p = state.chargeVal;
    const isSweet = Rules.isSweetSpot(p);
    const speedPreset = Rules.getSpeedPreset(state.speedPreset);
    const bt = Rules.getBallType(state.ballType);

    state.ball.active = true;
    state.ball.ballType = bt.id;
    state.ball.ricochetLeft = bt.wallRicochetMax;
    state.ball.bouncedThisThrow = false;
    state.ball.power = p;
    state.ball.sweetSpot = isSweet;
    state.ball.vy =
      (PHYSICS.BALL_BASE_VY + p * PHYSICS.BALL_POWER_VY + (isSweet ? PHYSICS.BALL_SWEET_VY_BONUS : 0)) *
      speedPreset.ballSpeedMult *
      bt.speedMult;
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

    setHint(I18n.t("hintRolling"));
    setCommentary(I18n.t("commentRolled"));
  }

  function sendOnlineAmbush(reason) {
    if (!state.onlineMode || !mpClient || !mpClient.connected) return;
    state.attacksSent += 1;
    mpClient.sendAttack(2, reason);
    setCommentary(I18n.t("commentAmbushSent"));
  }

  function resolveThrow() {
    const outcome = Rules.resolveThrowOutcome(state);
    Storage.saveBestScore(state.bestScore);

    if (outcome.kind === "strike") {
      sound.playStrike();
      state.zoomPunch = 0.065;
      const strikeAch = Rules.unlockAchievement(state, "strike_ace");
      if (strikeAch) showAchievementToast(strikeAch);
      if (Rules.addFeverProgress(state, 100)) {
        sound.setBgmFever(true);
        const feverAch = Rules.unlockAchievement(state, "fever_time");
        if (feverAch) showAchievementToast(feverAch);
      }
      sendOnlineAmbush("strike");
      showBanner(I18n.t("bannerStrikeTitle"), I18n.t("bannerStrikeSub", outcome.bonus), "#ffd23f", 1.65);
      setCommentary(I18n.t("commentStrike", outcome.bonus));
      spawnConfetti(58);
      spawnShockwave(0, 0.76, "#ffd23f", 2.0);
      spawnParticles(0, 0.78, 0.12, 32, "#ffd23f", 1.1, 6);
      spawnParticles(0, 0.78, 0.14, 24, "#38e8ff", 0.95, 5);
    } else if (outcome.kind === "clear") {
      sound.playClear();
      showBanner(I18n.t("bannerClearTitle"), I18n.t("bannerClearSub", outcome.bonus), "#66f598", 1.45);
      setCommentary(I18n.t("commentClear", outcome.bonus));
      spawnConfetti(36);
      spawnShockwave(0, 0.78, "#66f598", 1.6);
      spawnParticles(0, 0.8, 0.1, 24, "#66f598", 0.9, 5.5);
    } else if (outcome.kind === "miss") {
      sound.playTaunt();
      showBanner(I18n.t("bannerMissTitle"), I18n.t("bannerMissSub"), "#ff5678", 1.15);
      setCommentary(I18n.t("commentMiss"));
      const taunts = I18n.getBundle().pinQuotes.missTaunt;
      state.pins.forEach((p) => {
        if (p.state !== "knocked") {
          p.vz = randRange(0.22, 0.36);
          if (Math.random() < 0.4) PinAI.pinSay(p, pick(taunts), 1.1);
        }
      });
    } else if (outcome.kind !== "gutter") {
      setCommentary(I18n.t("commentHit", state.throwKnocked, outcome.standing));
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
    onBoostPad: () => sound.playBoostPad(),
    onBonusRing: () => sound.playBonusRing(),
    onCombatMilestone: (reason) => sendOnlineAmbush(reason),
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
    onShockwave: spawnShockwave,
    onConfetti: spawnConfetti,
    onAchievement: showAchievementToast,
    onFeverStart: () => {
      sound.playStrike();
      sound.setBgmFever(true);
      showBanner(I18n.t("bannerFeverTitle"), I18n.t("bannerFeverSub"), "#ff5678", 1.45);
      spawnConfetti(42);
      setCommentary(I18n.t("commentFever"));
    },
    onSpawnParticles: spawnParticles,
    onHudUpdate: updateHud,
    onCurveSpark: (ball, applied) => {
      const bt = Rules.getBallType(ball.ballType);
      state.particles.push({
        x: ball.x - Math.sign(applied) * 0.04,
        y: ball.y - 0.02,
        z: 0.01,
        vx: -applied * randRange(0.25, 0.65),
        vy: -randRange(0.1, 0.35),
        vz: randRange(0.08, 0.25),
        color: ball.sweetSpot ? "#ffd23f" : bt.accent,
        size: randRange(2.5, 4.5),
        life: 0.24,
        maxLife: 0.24,
      });
    },
  };

  // ==================== MAIN UPDATE LOOP ====================
  function update(rawDt) {
    if (state.paused) return;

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

    if (state.zoomPunch > 0) {
      state.zoomPunch = Math.max(0, state.zoomPunch - rawDt * 0.28);
    }

    if (state.pinsetterTimer > 0) {
      state.pinsetterTimer = Math.max(0, state.pinsetterTimer - rawDt);
    }

    if (state.banner) {
      state.banner.timer -= rawDt;
      if (state.banner.timer <= 0) state.banner = null;
    }

    for (let i = state.shockwaves.length - 1; i >= 0; i--) {
      state.shockwaves[i].life -= rawDt;
      if (state.shockwaves[i].life <= 0) state.shockwaves.splice(i, 1);
    }

    for (let i = state.floatingEmotes.length - 1; i >= 0; i--) {
      state.floatingEmotes[i].life -= rawDt;
      if (state.floatingEmotes[i].life <= 0) state.floatingEmotes.splice(i, 1);
    }

    for (let i = state.confetti.length - 1; i >= 0; i--) {
      const cf = state.confetti[i];
      cf.life -= rawDt;
      if (cf.life <= 0) {
        state.confetti.splice(i, 1);
        continue;
      }
      cf.vy += 320 * rawDt;
      cf.x += cf.vx * rawDt;
      cf.y += cf.vy * rawDt;
      cf.rot += cf.rotVel * rawDt;
      cf.flip += cf.flipVel * rawDt;
    }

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

    for (let i = state.popups.length - 1; i >= 0; i--) {
      const pop = state.popups[i];
      pop.life -= rawDt;
      pop.z += 0.14 * rawDt;
      if (pop.life <= 0) state.popups.splice(i, 1);
    }

    // Stream state snapshot at ~15Hz during Online 1v1
    if (state.onlineMode && mpClient && mpClient.connected) {
      mpSyncAccum += rawDt;
      if (mpSyncAccum >= 0.068) {
        mpSyncAccum = 0;
        mpClient.sendState(state);
      }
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
          setHint(I18n.t("hintAim"));
          setCommentary(state.stressFreeMode ? I18n.t("commentGoStress") : I18n.t("commentGoRun"));
          updateHud();
        }
      }
      PinAI.updatePreRollPins(state, dt);
    } else if (state.phase === "AIMING" || state.phase === "CHARGING") {
      const speedPreset = Rules.getSpeedPreset(state.speedPreset);
      if (state.ball && state.ball.swapFlashTimer > 0) {
        state.ball.swapFlashTimer = Math.max(0, state.ball.swapFlashTimer - dt);
      }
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
      state.ball.x = Math.sin(state.time * 1.45) * 0.55;
      PinAI.updatePreRollPins(state, dt);
    }
  }

  // ==================== EVENT WIRING ====================
  Input.attachInput(canvas, state, {
    onStart: () => startNewGame(false),
    onRestart: () => startNewGame(false),
    onBeginCharge: beginCharge,
    onReleaseBall: releaseBall,
    onSelectBallType: (typeId) => selectBallType(typeId, true),
    onTogglePause: () => setPaused(!state.paused),
    onCancelCharge: () => {
      setHint(I18n.t("hintAim"));
    },
    onInterrupt: (reason) => {
      sound.stopRollLoop();
      voiceEngine.stop();
      if ((reason === "blur" || reason === "hidden") && !state.onlineMode && state.phase !== "TITLE" && state.phase !== "GAMEOVER") {
        setPaused(true);
      }
    },
  });

  startBtn.addEventListener("click", () => startNewGame(false));
  playAgainBtn.addEventListener("click", () => startNewGame(false));
  restartBtn.addEventListener("click", () => {
    if (state.onlineMode) openTitleMenu();
    else startNewGame(false);
  });
  pauseBtn.addEventListener("click", () => setPaused(!state.paused));
  resumeBtn.addEventListener("click", () => setPaused(false));
  pauseRestartBtn.addEventListener("click", () => startNewGame(false));
  pauseMenuBtn.addEventListener("click", openTitleMenu);
  resultMenuBtn.addEventListener("click", openTitleMenu);

  // Language toggle (EN / KO)
  if (langBtn) {
    langBtn.addEventListener("click", () => {
      const next = I18n.getLang() === "en" ? "ko" : "en";
      I18n.setLang(next);
      Storage.saveLanguage(next);
      applyI18nToDom();
      sound.playUiClick();
    });
  }

  // BGM toggle
  if (bgmBtn) {
    bgmBtn.addEventListener("click", () => {
      const on = sound.toggleBgm();
      Storage.saveBgmEnabled(on);
      syncSoundButton();
      sound.playUiClick();
    });
  }

  // Master SFX toggle
  soundBtn.addEventListener("click", () => {
    const on = sound.toggle();
    voiceEngine.setEnabled(on);
    Storage.saveSoundEnabled(on);
    syncSoundButton();
    if (on) {
      voiceEngine.unlock();
      if (state.phase !== "TITLE" && !state.paused) sound.startBgm();
      sound.playUiClick();
    }
  });

  // 3-Ball Arsenal Dock buttons
  ballTypeButtons.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      selectBallType(btn.getAttribute("data-ball-type"), true);
    });
  });

  // Sidebar Tabs
  sideTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.getAttribute("data-side-tab");
      sideTabs.forEach((t) => {
        const active = t === tab;
        t.classList.toggle("active", active);
        t.setAttribute("aria-selected", String(active));
      });
      sideTabPanes.forEach((pane) => {
        pane.classList.toggle("active", pane.getAttribute("data-tab-pane") === target);
      });
      sound.playUiClick();
    });
  });

  // Online 1v1 Lobby Wiring
  function openMultiplayerLobby(prefillCode = "") {
    sound.init();
    sound.playUiClick();
    startOverlayEl.classList.remove("active");
    resultOverlayEl.classList.remove("active");
    if (multiplayerOverlayEl) multiplayerOverlayEl.classList.add("active");
    if (mpRoomBox) mpRoomBox.hidden = true;
    if (mpStatusText) mpStatusText.textContent = I18n.t("mpStatusIdle");
    if (prefillCode && mpCodeInput) {
      mpCodeInput.value = Multiplayer.normalizeRoomCode(prefillCode);
    }
  }

  if (onlineBtn) {
    onlineBtn.addEventListener("click", () => openMultiplayerLobby());
  }
  if (mpCancelBtn) {
    mpCancelBtn.addEventListener("click", () => {
      if (mpClient) mpClient.disconnect(true);
      if (multiplayerOverlayEl) multiplayerOverlayEl.classList.remove("active");
      startOverlayEl.classList.add("active");
      sound.playUiClick();
    });
  }
  if (mpNameInput) {
    mpNameInput.addEventListener("input", () => Storage.savePlayerName(mpNameInput.value));
  }
  if (mpCreateBtn && mpClient) {
    mpCreateBtn.addEventListener("click", () => {
      sound.playUiClick();
      const name = mpNameInput ? mpNameInput.value : "Bowler";
      if (mpRoomBox) mpRoomBox.hidden = true;
      mpClient.createRoom(name);
    });
  }
  if (mpJoinBtn && mpClient) {
    const triggerJoin = () => {
      sound.playUiClick();
      const name = mpNameInput ? mpNameInput.value : "Bowler";
      const code = mpCodeInput ? mpCodeInput.value : "";
      if (mpRoomBox) mpRoomBox.hidden = true;
      mpClient.joinRoom(code, name);
    };
    mpJoinBtn.addEventListener("click", triggerJoin);
    if (mpCodeInput) {
      mpCodeInput.addEventListener("input", () => {
        mpCodeInput.value = Multiplayer.normalizeRoomCode(mpCodeInput.value);
      });
      mpCodeInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          triggerJoin();
        }
      });
    }
  }
  if (mpQuickBtn && mpClient) {
    mpQuickBtn.addEventListener("click", () => {
      sound.playUiClick();
      const name = mpNameInput ? mpNameInput.value : "Bowler";
      if (mpRoomBox) mpRoomBox.hidden = true;
      mpClient.quickMatch(name);
    });
  }
  if (mpBotBtn && mpClient) {
    mpBotBtn.addEventListener("click", () => {
      sound.playUiClick();
      const name = mpNameInput ? mpNameInput.value : "Bowler";
      if (mpRoomBox) mpRoomBox.hidden = true;
      mpClient.startBotMatch(name);
    });
  }
  if (mpCopyCodeBtn) {
    mpCopyCodeBtn.addEventListener("click", () => {
      const code = mpRoomCodeVal ? mpRoomCodeVal.textContent : "";
      if (navigator.clipboard && code) navigator.clipboard.writeText(code).catch(() => {});
      mpCopyCodeBtn.textContent = I18n.t("mpCopied");
      setTimeout(() => (mpCopyCodeBtn.textContent = I18n.t("mpCopyCode")), 1400);
    });
  }
  if (mpCopyLinkBtn) {
    mpCopyLinkBtn.addEventListener("click", () => {
      const code = mpRoomCodeVal ? mpRoomCodeVal.textContent : "";
      const url = `${window.location.origin}${window.location.pathname}?room=${code}`;
      if (navigator.clipboard && code) navigator.clipboard.writeText(url).catch(() => {});
      mpCopyLinkBtn.textContent = I18n.t("mpCopied");
      setTimeout(() => (mpCopyLinkBtn.textContent = I18n.t("mpCopyLink")), 1400);
    });
  }
  if (leaveRoomBtn) {
    leaveRoomBtn.addEventListener("click", () => {
      sound.playUiClick();
      openTitleMenu();
    });
  }
  if (rematchBtn && mpClient) {
    rematchBtn.addEventListener("click", () => {
      sound.playUiClick();
      rematchBtn.disabled = true;
      rematchBtn.textContent = I18n.t("mpRematchWaiting");
      mpClient.requestRematch();
    });
  }
  emoteButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const emoji = btn.getAttribute("data-emote");
      if (mpClient && mpClient.connected) {
        mpClient.sendEmote(emoji);
        state.floatingEmotes.push({
          emoji,
          x: Config.CANVAS.WIDTH - 90,
          y: 420,
          phase: Math.random() * Math.PI * 2,
          life: 1.4,
          maxLife: 1.4,
        });
        sound.playUiClick();
      }
    });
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

  // Stress-relief stationary pin mode toggles
  stressFreeChecks.forEach((chk) => {
    chk.addEventListener("change", () => {
      state.stressFreeMode = chk.checked;
      Storage.saveStressFreeMode(state.stressFreeMode);
      syncOptionControls();
      updateHud();
      sound.playUiClick();
      setCommentary(state.stressFreeMode ? I18n.t("commentStressOn") : I18n.t("commentStressOff"));
    });
  });

  // Custom pin head photo upload / target / reset
  faceUploadInputs.forEach((input) => {
    input.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) {
        state.pinFacePreset = "custom";
        Storage.savePinFacePreset("custom");
        syncOptionControls();
        handleFaceFileUpload(file);
      }
      e.target.value = "";
    });
  });

  faceResetButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      applyFacePreset("default");
      sound.playUiClick();
      setCommentary(I18n.t("commentFaceReset"));
    });
  });

  facePresetButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const presetId = btn.getAttribute("data-face-preset");
      applyFacePreset(presetId);
      sound.playUiClick();
      setCommentary(I18n.t("commentPresetOn"));
    });
  });

  if (shareCardBtn && ShareCard) {
    shareCardBtn.addEventListener("click", async () => {
      sound.playUiClick();
      shareCardBtn.disabled = true;
      shareCardBtn.textContent = I18n.t("shareCreating");
      const res = await ShareCard.shareOrDownloadResultCard(state);
      if (res === "shared") shareCardBtn.textContent = I18n.t("shareDone");
      else if (res === "downloaded") shareCardBtn.textContent = I18n.t("shareSaved");
      else shareCardBtn.textContent = I18n.t("shareCardBtn");
      setTimeout(() => {
        shareCardBtn.disabled = false;
        shareCardBtn.textContent = I18n.t("shareCardBtn");
      }, 1800);
    });
  }

  faceTargetSelects.forEach((sel) => {
    sel.addEventListener("change", () => {
      state.pinFaceTarget = sel.value === "heavy" ? "heavy" : "all";
      Storage.savePinFace(currentFaceDataUrl, state.pinFaceTarget);
      syncOptionControls();
      sound.playUiClick();
    });
  });

  window.addEventListener("resize", () => {
    renderer.syncResolution();
  });

  // Auto-open Online Lobby if launched via ?room=XXXX invite link
  try {
    const params = new URLSearchParams(window.location.search);
    const inviteRoom = params.get("room");
    if (inviteRoom && Multiplayer) {
      openMultiplayerLobby(inviteRoom);
    }
  } catch (_) {}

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
  applyI18nToDom();
  requestAnimationFrame(loop);
})();
