// Ball physics, 3 ball types, lane gadgets, sub-stepped collisions, realistic 3D toppling, near-miss, and shield pickup
(function (root, factory) {
  const Config = root.RunawayConfig || (typeof require !== "undefined" ? require("./config.js") : null);
  const Rules = root.RunawayRules || (typeof require !== "undefined" ? require("./rules.js") : null);
  const PinAI = root.RunawayPinAI || (typeof require !== "undefined" ? require("./pinAi.js") : null);
  const I18n = root.RunawayI18n || (typeof require !== "undefined" ? require("./i18n.js") : null);
  const exported = factory(Config, Rules, PinAI, I18n);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  root.RunawayPhysics = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config, Rules, PinAI, I18n) {
  const { GAME, PHYSICS, SCORING, PIN_META } = Config;
  const { clamp, randRange, pick, damp, screenToLaneX, calculatePinKnockPoints, getBallType } = Rules;

  function tr(key, ...args) {
    return I18n ? I18n.t(key, ...args) : key;
  }

  function triggerSlowMo(state) {
    if (state.reducedMotion) return;
    if (state.slowMoTriggeredThisThrow) return;
    const isFinalThrow = state.throwIndex === GAME.MAX_THROWS - 1;
    const standingLeft = Rules.getStandingPins(state.pins).length;
    if (isFinalThrow || standingLeft === 0) {
      state.slowMoTriggeredThisThrow = true;
      state.slowMoTimer = GAME.SLOWMO_DURATION_SEC;
    }
  }

  function knockPin(state, pin, impactVx, impactVy, opts = {}, callbacks = {}) {
    if (pin.state === "knocked") return;

    const { isChain = false, fromHeavy = false } = opts;

    pin.state = "knocked";
    pin.hp = 0;
    pin.knockedAt = state.time;
    pin.vx = impactVx;
    pin.vy = impactVy;

    const impactSpeed = Math.hypot(impactVx, impactVy);
    const massFactor = pin.type === "heavy" || pin.isBossKing ? 0.72 : pin.type === "sprinter" ? 1.18 : 1.0;

    // Realistic 3D-like toppling initialization
    pin.vz = clamp(0.24 + impactSpeed * 0.28, 0.26, 0.72) * massFactor;
    pin.fallYaw = Math.atan2(impactVy, impactVx) + randRange(-0.22, 0.22);
    pin.fallPitch = 0.16;
    pin.fallPitchVel = clamp(5.8 + impactSpeed * 4.4, 6.0, 15.5) * massFactor;
    pin.fallRoll = randRange(0, Math.PI * 2);
    pin.fallRollVel = (impactVx >= 0 ? 1 : -1) * clamp(3.5 + impactSpeed * 3.8, 3.5, 13);
    pin.bounceCount = 0;
    pin.telegraphDir = 0;
    pin.telegraphTimer = 0;
    pin.isWreckingBall = pin.type === "heavy" || pin.isBossKing;

    const spokenLine = callbacks.onPinVoice ? callbacks.onPinVoice(pin.type) : "";
    const fallbackLines = I18n && I18n.getBundle().pinQuotes ? I18n.getBundle().pinQuotes.hitLines : ["OW!", "BONK!"];
    pin.speech = (I18n && I18n.getLang() === "en") ? pick(fallbackLines) : (spokenLine || pick(fallbackLines));
    pin.speechTimer = 0.95;

    state.throwKnocked += 1;
    state.throwCombo += 1;
    state.totalPinsKnocked += 1;
    if (state.throwCombo > state.bestCombo) {
      state.bestCombo = state.throwCombo;
    }

    const scoreBreakdown = calculatePinKnockPoints(pin.type, state.throwCombo, state.throwCurveUsed, {
      isGoldenKing: pin.isGoldenKing,
      isBossKing: pin.isBossKing,
      feverActive: state.feverActive,
    });
    state.score += scoreBreakdown.total;
    if (state.score > state.bestScore) {
      state.bestScore = state.score;
      state.newBestAchieved = true;
    }

    if (pin.isGoldenKing) {
      state.kingPinsKnocked += 1;
    }
    if (pin.isBossKing) {
      state.bossKills += 1;
      state.zoomPunch = Math.max(state.zoomPunch || 0, 0.08);
    }

    // Charge Fever gauge & check live Fever activation!
    let feverGain = SCORING.FEVER_PER_PIN;
    if (scoreBreakdown.curveBonus > 0) feverGain += SCORING.FEVER_CURVE_EXTRA;
    if (pin.isGoldenKing || pin.isBossKing) feverGain += SCORING.FEVER_KING_EXTRA;
    const feverJustActivated = Rules.addFeverProgress(state, feverGain);
    if (feverJustActivated && callbacks.onFeverStart) {
      callbacks.onFeverStart();
    }

    // Trigger Online 1v1 Ambush attack on King Pin KO or 4x Chain!
    if (callbacks.onCombatMilestone) {
      if (pin.isGoldenKing || pin.isBossKing) {
        callbacks.onCombatMilestone("king");
      } else if (state.throwCombo === 4) {
        callbacks.onCombatMilestone("chain4");
      }
    }

    // Check live achievement unlocks
    if (callbacks.onAchievement) {
      if (scoreBreakdown.curveBonus > 0) {
        const ach = Rules.unlockAchievement(state, "first_curve");
        if (ach) callbacks.onAchievement(ach);
      }
      if (state.throwCombo >= 4) {
        const ach = Rules.unlockAchievement(state, "chain_master");
        if (ach) callbacks.onAchievement(ach);
      }
      if (pin.isGoldenKing) {
        const ach = Rules.unlockAchievement(state, "king_hunter");
        if (ach) callbacks.onAchievement(ach);
      }
      if (pin.isBossKing) {
        const ach = Rules.unlockAchievement(state, "boss_slayer");
        if (ach) callbacks.onAchievement(ach);
      }
      if (state.ball && state.ball.bouncedThisThrow) {
        const ach = Rules.unlockAchievement(state, "bank_shot");
        if (ach) callbacks.onAchievement(ach);
      }
      if (feverJustActivated) {
        const ach = Rules.unlockAchievement(state, "fever_time");
        if (ach) callbacks.onAchievement(ach);
      }
    }

    const intensity = clamp(impactSpeed / 1.4, 0.6, 1.35);
    if (callbacks.onPinHit) {
      callbacks.onPinHit(intensity, state.throwCombo, pin.type === "heavy" || pin.isBossKing, isChain);
    }
    if (callbacks.onShockwave) {
      callbacks.onShockwave(
        pin.x,
        pin.y,
        pin.isBossKing ? "#ff5678" : pin.isGoldenKing ? "#ffd23f" : state.feverActive ? "#ff5678" : PIN_META[pin.type].bandColor,
        pin.isBossKing ? 2.1 : pin.isGoldenKing ? 1.5 : isChain ? 0.85 : 1.15
      );
    }
    if ((pin.isGoldenKing || pin.isBossKing) && callbacks.onConfetti) {
      callbacks.onConfetti(pin.isBossKing ? 44 : 28);
    }
    if (callbacks.onSpawnParticles) {
      callbacks.onSpawnParticles(
        pin.x,
        pin.y,
        0.05,
        pin.isBossKing ? 26 : pin.type === "heavy" || pin.isGoldenKing ? 18 : 10,
        pin.isGoldenKing || pin.isBossKing ? "#ffd23f" : PIN_META[pin.type].bandColor,
        pin.isBossKing ? 1.0 : 0.75,
        5
      );
      callbacks.onSpawnParticles(pin.x, pin.y, 0.06, 6, "#ffffff", 0.55, 3.5);
    }

    // Boss King Pin death shockwave knocks adjacent pins!
    if (pin.isBossKing) {
      if (callbacks.onCommentary) callbacks.onCommentary(tr("commentBossKo"));
      for (const other of state.pins) {
        if (other.state === "knocked" || other === pin) continue;
        const dx = other.x - pin.x;
        const dy = other.y - pin.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.42 && dist > 0.001) {
          knockPin(state, other, (dx / dist) * 1.4, (dy / dist) * 1.4 + 0.4, { isChain: true, fromHeavy: true }, callbacks);
        }
      }
    }

    const pts = scoreBreakdown.total;
    const feverTag = state.feverActive ? " x2" : "";
    if (callbacks.onPopup && callbacks.onShake) {
      if (pin.isBossKing) {
        callbacks.onPopup(pin.x, pin.y, 0.16, tr("popupBossKo", pts, feverTag), "#ffd23f", 1.4);
        callbacks.onShake(13, 0.34);
      } else if (pin.isGoldenKing) {
        callbacks.onPopup(pin.x, pin.y, 0.14, tr("popupKingKo", pts, feverTag), "#ffd23f", 1.28);
        callbacks.onShake(10, 0.28);
      } else if (fromHeavy) {
        callbacks.onPopup(pin.x, pin.y, 0.1, tr("popupHeavyChain", pts, feverTag), "#ff5678", 1.15);
        callbacks.onShake(9, 0.24);
      } else if (isChain && state.throwCombo >= 2) {
        callbacks.onPopup(pin.x, pin.y, 0.1, tr("popupChain", state.throwCombo, pts, feverTag), "#38e8ff", 1.1);
        callbacks.onShake(6.5, 0.18);
      } else if (pin.type === "sprinter") {
        callbacks.onPopup(pin.x, pin.y, 0.1, tr("popupSprinter", pts, feverTag), "#66f598", 1.1);
        callbacks.onShake(5.5, 0.16);
      } else if (scoreBreakdown.curveBonus > 0) {
        callbacks.onPopup(pin.x, pin.y, 0.1, tr("popupCurve", pts, feverTag), "#ffd23f", 1.05);
        callbacks.onShake(5.5, 0.15);
      } else {
        callbacks.onPopup(pin.x, pin.y, 0.08, `+${pts}${feverTag}`, "#ffffff", 0.95);
        callbacks.onShake(4.5, 0.14);
      }
    }

    if (!state.reducedMotion && (state.throwKnocked === 1 || pin.type === "heavy" || pin.isBossKing)) {
      state.hitstop = Math.max(state.hitstop, pin.isBossKing ? 0.055 : pin.type === "heavy" ? 0.038 : 0.02);
    }

    triggerSlowMo(state);

    if (callbacks.onHudUpdate) callbacks.onHudUpdate();
  }

  function stepBallAndCollisions(state, dt, callbacks) {
    const ball = state.ball;
    if (!ball || !ball.active || state.phase !== "ROLLING") return;

    const speedPreset = Rules.getSpeedPreset(state.speedPreset);
    const bt = getBallType(ball.ballType);
    const ballRadius = PHYSICS.BALL_RADIUS * bt.radiusMult;
    const curveForceDecay = damp(PHYSICS.CURVE_FORCE_DAMP_60, dt);
    const spinXDecay = damp(PHYSICS.SPIN_X_DAMP_60, dt);

    if (ball.swapFlashTimer > 0) {
      ball.swapFlashTimer = Math.max(0, ball.swapFlashTimer - dt);
    }

    if (!ball.inGutter) {
      let steerInput = 0;
      if (state.keys.left) steerInput -= 1;
      if (state.keys.right) steerInput += 1;

      if (steerInput !== 0) {
        state.pointer.steeredThisRoll = false;
      } else if (
        state.pointer.active &&
        state.pointer.steeredThisRoll &&
        (state.pointer.pointerType !== "touch" || state.pointer.down)
      ) {
        const pointerLaneX = screenToLaneX(state.pointer.canvasX, ball.y);
        const diff = pointerLaneX - ball.x;
        if (Math.abs(diff) > 0.035) {
          steerInput = clamp(diff * 3.6, -1, 1);
        }
      }

      if (Math.abs(steerInput) > 0.05 && ball.spinEnergy > 0.01) {
        const applied = steerInput * Math.min(1, ball.spinEnergy * 3.5);
        ball.curveForce = applied;
        ball.vx += applied * PHYSICS.STEER_ACCEL * bt.steerMult * dt;
        ball.vx = clamp(ball.vx, -PHYSICS.BALL_MAX_VX, PHYSICS.BALL_MAX_VX);
        ball.spinX = applied;
        const drain = Math.abs(applied) * PHYSICS.SPIN_DRAIN_RATE * bt.spinDrainMult * dt;
        ball.spinEnergy = Math.max(0, ball.spinEnergy - drain);
        state.throwCurveUsed += Math.abs(applied) * dt;

        state.sparkAccum += dt;
        if (state.sparkAccum >= PHYSICS.SPARK_INTERVAL_SEC) {
          state.sparkAccum -= PHYSICS.SPARK_INTERVAL_SEC;
          if (callbacks.onCurveSpark) {
            callbacks.onCurveSpark(ball, applied);
          }
        }
      } else {
        ball.curveForce *= curveForceDecay;
        ball.spinX *= spinXDecay;
        ball.vx *= Math.pow(PHYSICS.LATERAL_GRIP_PER_SEC, dt);
      }

      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.vy = Math.max(PHYSICS.BALL_MIN_VY * speedPreset.ballSpeedMult * bt.speedMult, ball.vy - PHYSICS.BALL_DRAG_VY * dt);
      ball.rollAngle += ball.vy * 14 * dt;

      // Turbo Oil Boost Pads
      if (state.boostPads) {
        for (const pad of state.boostPads) {
          pad.pulse += dt * 6;
          if (
            !pad.used &&
            Math.abs(ball.x - pad.x) < pad.w * 0.5 + ballRadius * 0.65 &&
            Math.abs(ball.y - pad.y) < pad.h * 0.5 + ballRadius * 0.65
          ) {
            pad.used = true;
            ball.vy = Math.min(1.65, ball.vy + 0.24);
            ball.spinEnergy = Math.min(ball.maxSpinEnergy, ball.spinEnergy + 0.45);
            state.score += SCORING.BOOST_PAD_BONUS;
            if (state.score > state.bestScore) {
              state.bestScore = state.score;
              state.newBestAchieved = true;
            }
            if (callbacks.onBoostPad) callbacks.onBoostPad();
            if (callbacks.onShockwave) callbacks.onShockwave(pad.x, pad.y, "#38e8ff", 1.15);
            if (callbacks.onPopup) callbacks.onPopup(pad.x, pad.y, 0.1, tr("popupBoostPad"), "#38e8ff", 1.12);
            if (callbacks.onSpawnParticles) callbacks.onSpawnParticles(pad.x, pad.y, 0.03, 14, "#38e8ff", 0.65, 4);
            if (callbacks.onCommentary) callbacks.onCommentary(tr("commentBoostPad"));
            if (callbacks.onHudUpdate) callbacks.onHudUpdate();
          }
        }
      }

      // Bonus Gold Rings
      if (state.bonusRings) {
        for (const ring of state.bonusRings) {
          ring.pulse += dt * 5;
          if (!ring.collected && Math.hypot(ball.x - ring.x, ball.y - ring.y) < ballRadius + ring.radius) {
            ring.collected = true;
            state.score += SCORING.BONUS_RING_BONUS;
            if (state.score > state.bestScore) {
              state.bestScore = state.score;
              state.newBestAchieved = true;
            }
            const feverNow = Rules.addFeverProgress(state, 25);
            if (feverNow && callbacks.onFeverStart) callbacks.onFeverStart();
            if (callbacks.onBonusRing) callbacks.onBonusRing();
            if (callbacks.onShockwave) callbacks.onShockwave(ring.x, ring.y, "#ffd23f", 1.3);
            if (callbacks.onPopup) callbacks.onPopup(ring.x, ring.y, 0.11, tr("popupBonusRing"), "#ffd23f", 1.16);
            if (callbacks.onSpawnParticles) callbacks.onSpawnParticles(ring.x, ring.y, 0.04, 16, "#ffd23f", 0.7, 4.5);
            if (callbacks.onCommentary) callbacks.onCommentary(tr("commentBonusRing"));
            if (callbacks.onHudUpdate) callbacks.onHudUpdate();
          }
        }
      }

      // Shield pickup check
      if (state.shieldPickup && !state.shieldPickup.collected) {
        state.shieldPickup.pulsePhase += dt * 5;
        const sDist = Math.hypot(ball.x - state.shieldPickup.x, ball.y - state.shieldPickup.y);
        if (sDist < ballRadius + state.shieldPickup.radius) {
          state.shieldPickup.collected = true;
          state.gutterShield = true;
          if (callbacks.onShieldCollect) callbacks.onShieldCollect(state.shieldPickup);
          if (callbacks.onPopup) callbacks.onPopup(ball.x, ball.y, 0.1, tr("popupShieldGet"), "#38e8ff", 1.12);
          if (callbacks.onSpawnParticles) callbacks.onSpawnParticles(ball.x, ball.y, 0.04, 16, "#38e8ff", 0.65, 4.5);
          if (callbacks.onCommentary) callbacks.onCommentary(tr("commentShieldGet"));
          if (callbacks.onHudUpdate) callbacks.onHudUpdate();
        }
      }

      // Edge Near-Miss tracking
      if (Math.abs(ball.x) >= PHYSICS.NEAR_MISS_EDGE_X && Math.abs(ball.x) <= PHYSICS.GUTTER_THRESHOLD_X) {
        ball.edgeRiskActive = true;
      } else if (ball.edgeRiskActive && !ball.edgeNearMissAwarded && Math.abs(ball.x) < 0.78 && ball.y > 0.24) {
        ball.edgeNearMissAwarded = true;
        ball.edgeRiskActive = false;
        state.nearMissCount += 1;
        state.score += SCORING.NEAR_MISS_EDGE_BONUS;
        if (state.score > state.bestScore) {
          state.bestScore = state.score;
          state.newBestAchieved = true;
        }
        if (callbacks.onNearMiss) callbacks.onNearMiss("edge");
        if (callbacks.onPopup) callbacks.onPopup(ball.x, ball.y, 0.09, tr("popupEdgeSave", SCORING.NEAR_MISS_EDGE_BONUS), "#66f598", 1.05);
        if (callbacks.onSpawnParticles) callbacks.onSpawnParticles(ball.x, ball.y, 0.03, 10, "#66f598", 0.45, 3.5);
        if (callbacks.onHudUpdate) callbacks.onHudUpdate();
      }

      // Check gutter edge (Ricochet Ball wall-bounce -> Gutter Shield save -> Gutter drop!)
      if (Math.abs(ball.x) > PHYSICS.GUTTER_THRESHOLD_X) {
        const side = Math.sign(ball.x);
        if (bt.wallRicochetMax > 0 && ball.ricochetLeft > 0) {
          ball.ricochetLeft -= 1;
          ball.bouncedThisThrow = true;
          state.bankShots = (state.bankShots || 0) + 1;
          ball.x = side * 0.93;
          ball.vx = -side * Math.max(0.76, Math.abs(ball.vx) * 0.95);
          ball.vy = Math.min(1.55, ball.vy + 0.08);
          ball.curveForce = -side * 0.7;
          state.score += SCORING.BANK_SHOT_BONUS;
          if (state.score > state.bestScore) {
            state.bestScore = state.score;
            state.newBestAchieved = true;
          }
          if (callbacks.onShieldBounce) callbacks.onShieldBounce();
          if (callbacks.onShockwave) callbacks.onShockwave(ball.x, ball.y, "#c77dff", 1.25);
          if (callbacks.onShake) callbacks.onShake(5.5, 0.16);
          if (callbacks.onPopup) callbacks.onPopup(ball.x, ball.y, 0.1, tr("popupBankShot"), "#c77dff", 1.14);
          if (callbacks.onSpawnParticles) callbacks.onSpawnParticles(ball.x, ball.y, 0.04, 16, "#c77dff", 0.72, 4.5);
          if (callbacks.onCommentary) callbacks.onCommentary(tr("commentRicochet"));
          if (callbacks.onHudUpdate) callbacks.onHudUpdate();
        } else if (state.gutterShield) {
          state.gutterShield = false;
          state.shieldSaves += 1;
          ball.x = side * 0.92;
          ball.vx = -side * 0.78;
          ball.curveForce = -side * 0.6;
          state.score += SCORING.SHIELD_SAVE_BONUS;
          if (state.score > state.bestScore) {
            state.bestScore = state.score;
            state.newBestAchieved = true;
          }
          if (callbacks.onShieldBounce) callbacks.onShieldBounce();
          if (callbacks.onAchievement) {
            const ach = Rules.unlockAchievement(state, "shield_miracle");
            if (ach) callbacks.onAchievement(ach);
          }
          if (callbacks.onShockwave) callbacks.onShockwave(ball.x, ball.y, "#38e8ff", 1.2);
          if (callbacks.onShake) callbacks.onShake(6, 0.18);
          if (callbacks.onPopup) callbacks.onPopup(ball.x, ball.y, 0.1, tr("popupShieldSave", SCORING.SHIELD_SAVE_BONUS), "#38e8ff", 1.18);
          if (callbacks.onSpawnParticles) callbacks.onSpawnParticles(ball.x, ball.y, 0.04, 18, "#38e8ff", 0.75, 5);
          if (callbacks.onCommentary) callbacks.onCommentary(tr("commentShieldSave"));
          if (callbacks.onHudUpdate) callbacks.onHudUpdate();
        } else {
          ball.inGutter = true;
          ball.gutterSide = side;
          ball.x = side * PHYSICS.GUTTER_LANE_X;
          ball.vx = 0;
          ball.curveForce = 0;
          state.hadGutter = true;
          if (callbacks.onGutter) callbacks.onGutter();
          if (callbacks.onShake) callbacks.onShake(5, 0.16);
          if (callbacks.onPopup) callbacks.onPopup(ball.x * 0.9, ball.y, 0.08, tr("popupGutter"), "#ff5678", 1.1);
          if (callbacks.onCommentary) callbacks.onCommentary(tr("commentGutter"));
          triggerSlowMo(state);
        }
      }
    } else {
      ball.x = ball.gutterSide * PHYSICS.GUTTER_LANE_X;
      ball.y += ball.vy * 0.92 * dt;
      ball.rollAngle += ball.vy * 12 * dt;
    }

    // Ball -> Standing Pin collisions + Near-miss graze bonus
    if (!ball.inGutter) {
      for (const pin of state.pins) {
        if (pin.state === "knocked") continue;
        if (pin.armorInvulnTimer > 0) {
          pin.armorInvulnTimer = Math.max(0, pin.armorInvulnTimer - dt);
        }
        const dx = pin.x - ball.x;
        const dy = pin.y - ball.y;
        const minDist = ballRadius + pin.radius;
        const dist = Math.hypot(dx, dy);

        if (dist < minDist && dist > 0.0001) {
          if (pin.isBossKing && pin.armorInvulnTimer > 0 && !bt.pierceHeavy) {
            continue;
          }
          const nx = dx / dist;
          const ny = dy / dist;
          const ballSpd = Math.hypot(ball.vx, ball.vy);
          const vDotN = Math.max(0.2, (ball.vx * nx + ball.vy * ny) / Math.max(0.1, ballSpd));
          const impactPower = ballSpd * (0.45 + vDotN * 0.85);

          // Armored Boss King Pin (2 HP unless hit by Titan Ball or Fever!)
          if (pin.isBossKing && pin.hp > 1 && !bt.pierceHeavy && !state.feverActive) {
            pin.hp -= 1;
            pin.armorInvulnTimer = 0.45;
            pin.staggerTimer = 0.6;
            pin.vx += nx * 0.55;
            pin.vy += ny * 0.45;
            ball.vx -= nx * 0.35;
            if (callbacks.onHeavyBump) callbacks.onHeavyBump();
            if (callbacks.onShockwave) callbacks.onShockwave(pin.x, pin.y, "#ffd23f", 1.4);
            if (callbacks.onPopup) callbacks.onPopup(pin.x, pin.y, 0.14, tr("popupBossCrack"), "#ffd23f", 1.2);
            if (callbacks.onCommentary) callbacks.onCommentary(tr("commentBossArmor"));
            if (callbacks.onShake) callbacks.onShake(8, 0.22);
          } else if (
            pin.type === "heavy" &&
            !bt.pierceHeavy &&
            !state.stressFreeMode &&
            impactPower < 0.62 &&
            pin.staggerTimer <= 0
          ) {
            pin.staggerTimer = 0.55;
            pin.vx += nx * 0.45;
            pin.vy += ny * 0.35;
            ball.vx -= nx * 0.25;
            if (callbacks.onHeavyBump) callbacks.onHeavyBump();
            const bumpQuotes = I18n && I18n.getBundle().pinQuotes ? I18n.getBundle().pinQuotes.heavyBump : PIN_META.heavy.bumpQuotes;
            PinAI.pinSay(pin, pick(bumpQuotes), 0.85);
            if (callbacks.onPopup) callbacks.onPopup(pin.x, pin.y, 0.09, tr("popupHeavyBump"), "#ff5678", 0.95);
            if (callbacks.onShake) callbacks.onShake(4, 0.12);
          } else {
            const knockBoost = bt.pierceHeavy ? 1.32 : 1.0;
            const knockSpeed = ((1.15 + ballSpd * 0.72) * knockBoost) / Math.sqrt(pin.mass);
            const ivx = nx * knockSpeed + ball.vx * 0.58 + randRange(-0.16, 0.16);
            const ivy = Math.max(0.35, ny * knockSpeed + ball.vy * 0.52);

            knockPin(state, pin, ivx, ivy, { isChain: false, fromHeavy: bt.pierceHeavy }, callbacks);

            const deflect = (pin.type === "heavy" ? 0.26 : 0.08) * bt.deflectMult;
            ball.vx -= nx * deflect;
            ball.vy = Math.max(0.42, ball.vy - (pin.type === "heavy" ? 0.14 : 0.04) * bt.deflectMult);
          }
        } else if (
          !pin.nearMissAwarded &&
          !state.stressFreeMode &&
          dist >= minDist &&
          dist < minDist + PHYSICS.NEAR_MISS_PIN_MARGIN &&
          ball.y >= pin.y - 0.02
        ) {
          pin.nearMissAwarded = true;
          state.nearMissCount += 1;
          state.score += SCORING.NEAR_MISS_PIN_BONUS;
          if (state.score > state.bestScore) {
            state.bestScore = state.score;
            state.newBestAchieved = true;
          }
          if (callbacks.onNearMiss) callbacks.onNearMiss("pin");
          if (callbacks.onPopup) callbacks.onPopup(pin.x, pin.y, 0.1, tr("popupNearMiss", SCORING.NEAR_MISS_PIN_BONUS), "#ffe066", 1.0);
          if (callbacks.onSpawnParticles) callbacks.onSpawnParticles(pin.x, pin.y, 0.04, 7, "#ffe066", 0.4, 3);
          if (callbacks.onHudUpdate) callbacks.onHudUpdate();
        }
      }
    }

    if (ball.y > PHYSICS.PIT_BACK_Y) {
      ball.active = false;
      if (callbacks.onBallPit) callbacks.onBallPit();
      state.phase = "SETTLING";
      state.settleTimer = GAME.SETTLE_DURATION_SEC;
    }
  }

  function updatePhysics(state, dt, callbacks = {}) {
    const ball = state.ball;
    if (!ball) return;

    const groundSpinDecay = damp(PHYSICS.FALL_SPIN_GROUND_DAMP_60, dt);

    // Sub-step ball motion & collisions for crisp accuracy against fast mini sprinters
    if (ball.active && state.phase === "ROLLING") {
      const substeps = PHYSICS.SUBSTEPS || 2;
      const subDt = dt / substeps;
      for (let s = 0; s < substeps; s++) {
        stepBallAndCollisions(state, subDt, callbacks);
        if (!ball.active || state.phase !== "ROLLING") break;
      }

      if (callbacks.onRollAudio && ball.active) {
        callbacks.onRollAudio(ball.vy, ball.curveForce, ball.inGutter);
      }

      state.trail.push({
        x: ball.x,
        y: ball.y,
        curve: Math.abs(ball.curveForce),
        sweet: ball.sweetSpot,
        ballType: ball.ballType,
        life: 0.38,
      });
    }

    // Knocked pins: realistic 3D-like toppling, bouncing, rolling & domino chain!
    for (const pin of state.pins) {
      if (pin.state !== "knocked") continue;

      pin.x += pin.vx * dt;
      pin.y += pin.vy * dt;

      const onGround = pin.z <= 0.002;
      const dragPerSec = onGround ? 0.16 : PHYSICS.KNOCKED_DRAG_PER_SEC;
      pin.vx *= Math.pow(dragPerSec, dt);
      pin.vy *= Math.pow(dragPerSec, dt);

      const gravityTorque = Math.sin(pin.fallPitch) * 9.5;
      pin.fallPitchVel += gravityTorque * dt;
      pin.fallPitch += pin.fallPitchVel * dt;

      pin.fallRoll += pin.fallRollVel * dt;

      pin.vz -= PHYSICS.KNOCKED_GRAVITY * dt;
      pin.z += pin.vz * dt;

      if (pin.z <= 0) {
        pin.z = 0;
        const impactVz = Math.abs(pin.vz);
        if (impactVz > 0.16) {
          pin.vz = impactVz * 0.34;
          pin.bounceCount += 1;
          pin.fallPitchVel *= 0.52;
          pin.fallRollVel *= 0.84;
          if (pin.bounceCount <= 3 && callbacks.onPinBounce) {
            callbacks.onPinBounce(clamp(impactVz * 1.4, 0.2, 1.0), pin.type === "heavy" || pin.isBossKing);
          }
          if (callbacks.onSpawnParticles && pin.bounceCount === 1) {
            callbacks.onSpawnParticles(pin.x, pin.y, 0.01, 4, "#f4d9b0", 0.25, 2.5);
          }
        } else {
          pin.vz = 0;
          const nearestFlat = Math.PI * 0.5 + Math.round((pin.fallPitch - Math.PI * 0.5) / Math.PI) * Math.PI;
          pin.fallPitch += (nearestFlat - pin.fallPitch) * Math.min(1, dt * 10);
          pin.fallPitchVel *= groundSpinDecay;
          pin.fallRollVel *= damp(0.92, dt);
        }
      }

      if (pin.speechTimer > 0) pin.speechTimer -= dt;

      // Back wall ricochet
      if (pin.y > 1.02) {
        pin.y = 1.02;
        pin.vy = -Math.abs(pin.vy) * 0.42;
        pin.fallYaw = Math.atan2(pin.vy, pin.vx);
      }

      // Domino collision with standing pins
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
            knockPin(state, other, ivx, ivy, { isChain: true, fromHeavy: pin.isWreckingBall }, callbacks);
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

  return {
    knockPin,
    updatePhysics,
  };
});
