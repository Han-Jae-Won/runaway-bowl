// Ball physics, curve steering, realistic 3D-like pin toppling, near-miss, and shield pickup
(function (root, factory) {
  const Config = root.RunawayConfig || (typeof require !== "undefined" ? require("./config.js") : null);
  const Rules = root.RunawayRules || (typeof require !== "undefined" ? require("./rules.js") : null);
  const PinAI = root.RunawayPinAI || (typeof require !== "undefined" ? require("./pinAi.js") : null);
  const exported = factory(Config, Rules, PinAI);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  root.RunawayPhysics = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config, Rules, PinAI) {
  const { GAME, PHYSICS, SCORING, PIN_META } = Config;
  const { clamp, randRange, pick, damp, screenToLaneX, calculatePinKnockPoints } = Rules;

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
    pin.knockedAt = state.time;
    pin.vx = impactVx;
    pin.vy = impactVy;

    const impactSpeed = Math.hypot(impactVx, impactVy);
    const massFactor = pin.type === "heavy" ? 0.72 : pin.type === "sprinter" ? 1.18 : 1.0;

    // Realistic 3D-like toppling initialization
    pin.vz = clamp(0.24 + impactSpeed * 0.28, 0.26, 0.72) * massFactor;
    pin.fallYaw = Math.atan2(impactVy, impactVx) + randRange(-0.22, 0.22);
    pin.fallPitch = 0.16; // initial lean from impact
    pin.fallPitchVel = clamp(5.8 + impactSpeed * 4.4, 6.0, 15.5) * massFactor;
    pin.fallRoll = randRange(0, Math.PI * 2);
    pin.fallRollVel = (impactVx >= 0 ? 1 : -1) * clamp(3.5 + impactSpeed * 3.8, 3.5, 13);
    pin.bounceCount = 0;
    pin.telegraphDir = 0;
    pin.telegraphTimer = 0;
    pin.isWreckingBall = pin.type === "heavy";
    const spokenLine = callbacks.onPinVoice ? callbacks.onPinVoice(pin.type) : "";
    pin.speech = spokenLine || pick(["아파!", "아야!", "으아악!", "살려줘!"]);
    pin.speechTimer = 0.95;

    state.throwKnocked += 1;
    state.throwCombo += 1;
    state.totalPinsKnocked += 1;
    if (state.throwCombo > state.bestCombo) {
      state.bestCombo = state.throwCombo;
    }

    const scoreBreakdown = calculatePinKnockPoints(pin.type, state.throwCombo, state.throwCurveUsed, {
      isGoldenKing: pin.isGoldenKing,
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

    // Charge Fever gauge & check live Fever activation!
    let feverGain = SCORING.FEVER_PER_PIN;
    if (scoreBreakdown.curveBonus > 0) feverGain += SCORING.FEVER_CURVE_EXTRA;
    if (pin.isGoldenKing) feverGain += SCORING.FEVER_KING_EXTRA;
    const feverJustActivated = Rules.addFeverProgress(state, feverGain);
    if (feverJustActivated && callbacks.onFeverStart) {
      callbacks.onFeverStart();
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
      if (feverJustActivated) {
        const ach = Rules.unlockAchievement(state, "fever_time");
        if (ach) callbacks.onAchievement(ach);
      }
    }

    const intensity = clamp(impactSpeed / 1.4, 0.6, 1.35);
    if (callbacks.onPinHit) {
      callbacks.onPinHit(intensity, state.throwCombo, pin.type === "heavy", isChain);
    }
    if (callbacks.onShockwave) {
      callbacks.onShockwave(
        pin.x,
        pin.y,
        pin.isGoldenKing ? "#ffd23f" : state.feverActive ? "#ff5678" : PIN_META[pin.type].bandColor,
        pin.isGoldenKing ? 1.5 : isChain ? 0.85 : 1.15
      );
    }
    if (pin.isGoldenKing && callbacks.onConfetti) {
      callbacks.onConfetti(28);
    }
    if (callbacks.onSpawnParticles) {
      callbacks.onSpawnParticles(pin.x, pin.y, 0.05, pin.type === "heavy" || pin.isGoldenKing ? 18 : 10, pin.isGoldenKing ? "#ffd23f" : PIN_META[pin.type].bandColor, 0.75, 5);
      callbacks.onSpawnParticles(pin.x, pin.y, 0.06, 6, "#ffffff", 0.55, 3.5);
    }

    const pts = scoreBreakdown.total;
    const feverTag = state.feverActive ? " x2" : "";
    if (callbacks.onPopup && callbacks.onShake) {
      if (pin.isGoldenKing) {
        callbacks.onPopup(pin.x, pin.y, 0.14, `👑 킹핀 격파! +${pts}${feverTag}`, "#ffd23f", 1.28);
        callbacks.onShake(10, 0.28);
      } else if (fromHeavy) {
        callbacks.onPopup(pin.x, pin.y, 0.1, `묵직 연쇄! +${pts}${feverTag}`, "#ff5678", 1.15);
        callbacks.onShake(9, 0.24);
      } else if (isChain && state.throwCombo >= 2) {
        callbacks.onPopup(pin.x, pin.y, 0.1, `연쇄 x${state.throwCombo}! +${pts}${feverTag}`, "#38e8ff", 1.1);
        callbacks.onShake(6.5, 0.18);
      } else if (pin.type === "sprinter") {
        callbacks.onPopup(pin.x, pin.y, 0.1, `미니핀 캐치! +${pts}${feverTag}`, "#66f598", 1.1);
        callbacks.onShake(5.5, 0.16);
      } else if (scoreBreakdown.curveBonus > 0) {
        callbacks.onPopup(pin.x, pin.y, 0.1, `커브 캐치! +${pts}${feverTag}`, "#ffd23f", 1.05);
        callbacks.onShake(5.5, 0.15);
      } else {
        callbacks.onPopup(pin.x, pin.y, 0.08, `+${pts}${feverTag}`, "#ffffff", 0.95);
        callbacks.onShake(4.5, 0.14);
      }
    }

    if (!state.reducedMotion && (state.throwKnocked === 1 || pin.type === "heavy")) {
      state.hitstop = Math.max(state.hitstop, pin.type === "heavy" ? 0.038 : 0.02);
    }

    triggerSlowMo(state);

    if (callbacks.onHudUpdate) callbacks.onHudUpdate();
  }

  function updatePhysics(state, dt, callbacks = {}) {
    const ball = state.ball;
    if (!ball) return;

    const speedPreset = Rules.getSpeedPreset(state.speedPreset);
    const curveForceDecay = damp(PHYSICS.CURVE_FORCE_DAMP_60, dt);
    const spinXDecay = damp(PHYSICS.SPIN_X_DAMP_60, dt);
    const groundSpinDecay = damp(PHYSICS.FALL_SPIN_GROUND_DAMP_60, dt);

    // Ball movement & mid-roll curve steering
    if (ball.active && state.phase === "ROLLING") {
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
          ball.vx += applied * PHYSICS.STEER_ACCEL * dt;
          ball.vx = clamp(ball.vx, -PHYSICS.BALL_MAX_VX, PHYSICS.BALL_MAX_VX);
          ball.spinX = applied;
          const drain = Math.abs(applied) * PHYSICS.SPIN_DRAIN_RATE * dt;
          ball.spinEnergy = Math.max(0, ball.spinEnergy - drain);
          state.throwCurveUsed += Math.abs(applied) * dt;

          // dt-based curve sparks (frame-rate independent)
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
        ball.vy = Math.max(PHYSICS.BALL_MIN_VY * speedPreset.ballSpeedMult, ball.vy - PHYSICS.BALL_DRAG_VY * dt);
        ball.rollAngle += ball.vy * 14 * dt;

        // Shield pickup check
        if (state.shieldPickup && !state.shieldPickup.collected) {
          state.shieldPickup.pulsePhase += dt * 5;
          const sDist = Math.hypot(ball.x - state.shieldPickup.x, ball.y - state.shieldPickup.y);
          if (sDist < PHYSICS.BALL_RADIUS + state.shieldPickup.radius) {
            state.shieldPickup.collected = true;
            state.gutterShield = true;
            if (callbacks.onShieldCollect) callbacks.onShieldCollect(state.shieldPickup);
            if (callbacks.onPopup) callbacks.onPopup(ball.x, ball.y, 0.1, "🛡️ 거터 가드 획득!", "#38e8ff", 1.12);
            if (callbacks.onSpawnParticles) callbacks.onSpawnParticles(ball.x, ball.y, 0.04, 16, "#38e8ff", 0.65, 4.5);
            if (callbacks.onCommentary) callbacks.onCommentary("거터 가드 획득! 한 번은 도랑에 빠져도 튕겨 돌아옵니다!");
            if (callbacks.onHudUpdate) callbacks.onHudUpdate();
          }
        }

        // Edge Near-Miss tracking (gliding close to gutter edge & recovering inward)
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
          if (callbacks.onPopup) callbacks.onPopup(ball.x, ball.y, 0.09, `아슬아슬 세이브! +${SCORING.NEAR_MISS_EDGE_BONUS}`, "#66f598", 1.05);
          if (callbacks.onSpawnParticles) callbacks.onSpawnParticles(ball.x, ball.y, 0.03, 10, "#66f598", 0.45, 3.5);
          if (callbacks.onHudUpdate) callbacks.onHudUpdate();
        }

        // Check gutter drop (with Gutter Shield save!)
        if (Math.abs(ball.x) > PHYSICS.GUTTER_THRESHOLD_X) {
          const side = Math.sign(ball.x);
          if (state.gutterShield) {
            // Shield blocks gutter failure once!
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
            if (callbacks.onPopup) callbacks.onPopup(ball.x, ball.y, 0.1, `🛡️ 가드 발동! +${SCORING.SHIELD_SAVE_BONUS}`, "#38e8ff", 1.18);
            if (callbacks.onSpawnParticles) callbacks.onSpawnParticles(ball.x, ball.y, 0.04, 18, "#38e8ff", 0.75, 5);
            if (callbacks.onCommentary) callbacks.onCommentary("거터 가드 발동!! 도랑 위기에서 멋지게 튕겨 복귀했습니다!");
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
            if (callbacks.onPopup) callbacks.onPopup(ball.x * 0.9, ball.y, 0.08, "도랑행!", "#ff5678", 1.1);
            if (callbacks.onCommentary) callbacks.onCommentary("아이고! 공이 도랑으로 빠졌습니다! 핀들이 신나서 웃고 있어요!");
            triggerSlowMo(state);
          }
        }
      } else {
        ball.x = ball.gutterSide * PHYSICS.GUTTER_LANE_X;
        ball.y += ball.vy * 0.92 * dt;
        ball.rollAngle += ball.vy * 12 * dt;
      }

      if (callbacks.onRollAudio) {
        callbacks.onRollAudio(ball.vy, ball.curveForce, ball.inGutter);
      }

      state.trail.push({
        x: ball.x,
        y: ball.y,
        curve: Math.abs(ball.curveForce),
        sweet: ball.sweetSpot,
        life: 0.38,
      });

      // Ball -> Standing Pin collisions + Near-miss graze bonus
      if (!ball.inGutter) {
        for (const pin of state.pins) {
          if (pin.state === "knocked") continue;
          const dx = pin.x - ball.x;
          const dy = pin.y - ball.y;
          const minDist = PHYSICS.BALL_RADIUS + pin.radius;
          const dist = Math.hypot(dx, dy);

          if (dist < minDist && dist > 0.0001) {
            const nx = dx / dist;
            const ny = dy / dist;
            const ballSpd = Math.hypot(ball.vx, ball.vy);
            const vDotN = Math.max(0.2, (ball.vx * nx + ball.vy * ny) / Math.max(0.1, ballSpd));
            const impactPower = ballSpd * (0.45 + vDotN * 0.85);

            if (pin.type === "heavy" && !state.stressFreeMode && impactPower < 0.62 && pin.staggerTimer <= 0) {
              pin.staggerTimer = 0.55;
              pin.vx += nx * 0.45;
              pin.vy += ny * 0.35;
              ball.vx -= nx * 0.25;
              if (callbacks.onHeavyBump) callbacks.onHeavyBump();
              PinAI.pinSay(pin, pick(PIN_META.heavy.bumpQuotes), 0.85);
              if (callbacks.onPopup) callbacks.onPopup(pin.x, pin.y, 0.09, "묵직!", "#ff5678", 0.95);
              if (callbacks.onShake) callbacks.onShake(4, 0.12);
            } else {
              const knockSpeed = (1.15 + ballSpd * 0.72) / Math.sqrt(pin.mass);
              const ivx = nx * knockSpeed + ball.vx * 0.58 + randRange(-0.16, 0.16);
              const ivy = Math.max(0.35, ny * knockSpeed + ball.vy * 0.52);

              knockPin(state, pin, ivx, ivy, { isChain: false, fromHeavy: false }, callbacks);

              const deflect = pin.type === "heavy" ? 0.26 : 0.08;
              ball.vx -= nx * deflect;
              ball.vy = Math.max(0.42, ball.vy - (pin.type === "heavy" ? 0.14 : 0.04));
            }
          } else if (
            !pin.nearMissAwarded &&
            !state.stressFreeMode &&
            dist >= minDist &&
            dist < minDist + PHYSICS.NEAR_MISS_PIN_MARGIN &&
            ball.y >= pin.y - 0.02
          ) {
            // Razor-close graze past a fleeing pin!
            pin.nearMissAwarded = true;
            state.nearMissCount += 1;
            state.score += SCORING.NEAR_MISS_PIN_BONUS;
            if (state.score > state.bestScore) {
              state.bestScore = state.score;
              state.newBestAchieved = true;
            }
            if (callbacks.onNearMiss) callbacks.onNearMiss("pin");
            if (callbacks.onPopup) callbacks.onPopup(pin.x, pin.y, 0.1, `아슬아슬! +${SCORING.NEAR_MISS_PIN_BONUS}`, "#ffe066", 1.0);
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

    // Knocked pins: realistic 3D-like toppling, bouncing, rolling & domino chain!
    for (const pin of state.pins) {
      if (pin.state !== "knocked") continue;

      pin.x += pin.vx * dt;
      pin.y += pin.vy * dt;

      const onGround = pin.z <= 0.002;
      const dragPerSec = onGround ? 0.16 : PHYSICS.KNOCKED_DRAG_PER_SEC;
      pin.vx *= Math.pow(dragPerSec, dt);
      pin.vy *= Math.pow(dragPerSec, dt);

      // Gravity torque accelerates tipping toward lying flat (PI/2)
      const gravityTorque = Math.sin(pin.fallPitch) * 9.5;
      pin.fallPitchVel += gravityTorque * dt;
      pin.fallPitch += pin.fallPitchVel * dt;

      // Rolling around long axis once tilted
      pin.fallRoll += pin.fallRollVel * dt;

      // Vertical bounce physics
      pin.vz -= PHYSICS.KNOCKED_GRAVITY * dt;
      pin.z += pin.vz * dt;

      if (pin.z <= 0) {
        pin.z = 0;
        const impactVz = Math.abs(pin.vz);
        if (impactVz > 0.16) {
          pin.vz = impactVz * 0.34;
          pin.bounceCount += 1;
          // Pin slaps the wooden deck: damp pitch spin & trigger authentic wood clack!
          pin.fallPitchVel *= 0.52;
          pin.fallRollVel *= 0.84;
          if (pin.bounceCount <= 3 && callbacks.onPinBounce) {
            callbacks.onPinBounce(clamp(impactVz * 1.4, 0.2, 1.0), pin.type === "heavy");
          }
          if (callbacks.onSpawnParticles && pin.bounceCount === 1) {
            callbacks.onSpawnParticles(pin.x, pin.y, 0.01, 4, "#f4d9b0", 0.25, 2.5);
          }
        } else {
          pin.vz = 0;
          // Settle flat onto the lane at the nearest odd multiple of PI/2 without snapping backwards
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
