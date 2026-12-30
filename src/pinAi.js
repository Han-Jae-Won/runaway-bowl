// Bowling pin personalities & evasion AI (bilingual quotes + Stress-Relief stationary mode)
(function (root, factory) {
  const Config = root.RunawayConfig || (typeof require !== "undefined" ? require("./config.js") : null);
  const Rules = root.RunawayRules || (typeof require !== "undefined" ? require("./rules.js") : null);
  const I18n = root.RunawayI18n || (typeof require !== "undefined" ? require("./i18n.js") : null);
  const exported = factory(Config, Rules, I18n);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  root.RunawayPinAI = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config, Rules, I18n) {
  const { PHYSICS, PIN_META } = Config;
  const { clamp, randRange, pick, damp } = Rules;

  function getQuotes(key, fallback) {
    if (I18n && I18n.getBundle().pinQuotes && I18n.getBundle().pinQuotes[key]) {
      return I18n.getBundle().pinQuotes[key];
    }
    return fallback;
  }

  function pinSay(pin, text, duration = 1.15) {
    pin.speech = text;
    pin.speechTimer = duration;
  }

  function updatePreRollPins(state, dt) {
    const ballX = state.ball ? state.ball.x : 0;
    const isCharging = state.phase === "CHARGING";
    const fearBase = isCharging ? 0.45 + state.chargeVal * 0.95 : 0.2;
    const stationary = Boolean(state.stressFreeMode);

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

      // Drop ambush pins smoothly down onto the lane
      if (pin.z > 0 && pin.isAmbush) {
        pin.vz -= PHYSICS.PIN_GRAVITY * dt;
        pin.z = Math.max(0, pin.z + pin.vz * dt);
        if (pin.z === 0) pin.vz = 0;
      }

      const xDist = Math.abs(pin.x - ballX);
      const targeted = Math.max(0, 1 - xDist / 0.55);
      pin.tremble = fearBase * (0.45 + targeted * 1.1);
      pin.sweatPhase += dt * (4 + pin.tremble * 6);
      pin.telegraphDir = 0;
      pin.telegraphTimer = 0;

      if (stationary) {
        pin.x += (pin.homeX - pin.x) * Math.min(1, dt * 8);
        pin.y += (pin.homeY - pin.y) * Math.min(1, dt * 8);
        if (!pin.isAmbush) pin.z = 0;
      } else if (pin.type === "coward") {
        const pushDir = pin.x >= ballX ? 1 : -1;
        const targetX = clamp(pin.homeX + pushDir * targeted * 0.075, -0.88, 0.88);
        pin.x += (targetX - pin.x) * Math.min(1, dt * 3.5);
        pin.hopPhase += dt * (isCharging ? 16 : 7);
        if (!pin.isAmbush || pin.z <= 0.01) {
          pin.z = isCharging && targeted > 0.35 ? Math.abs(Math.sin(pin.hopPhase)) * 0.025 : 0;
        }
      } else if (pin.type === "sprinter") {
        pin.hopPhase += dt * (isCharging ? 22 : 12);
        if (!pin.isAmbush || pin.z <= 0.01) {
          pin.z = Math.abs(Math.sin(pin.hopPhase)) * (isCharging ? 0.032 : 0.014);
        }
      } else if (pin.type === "cluster" && clusterPins.length > 1) {
        const huddleTargetX = pin.homeX + (cx - pin.homeX) * 0.24;
        const huddleTargetY = pin.homeY + (cy - pin.homeY) * 0.2;
        pin.x += (huddleTargetX - pin.x) * Math.min(1, dt * 1.4);
        pin.y += (huddleTargetY - pin.y) * Math.min(1, dt * 1.4);
        pin.z = 0;
      } else if (pin.type === "heavy") {
        const braceY = clamp(pin.homeY + (isCharging ? 0.028 : 0.01), 0.65, 0.93);
        pin.y += (braceY - pin.y) * Math.min(1, dt * 1.6);
        pin.z = 0;
      } else {
        pin.hopPhase += dt * 10;
        pin.z = isCharging && targeted > 0.55 ? Math.abs(Math.sin(pin.hopPhase)) * 0.012 : 0;
      }

      if (pin.speechTimer > 0) {
        pin.speechTimer -= dt;
      } else {
        pin.quoteCooldown -= dt * (isCharging ? 2.2 : 1.0);
        if (pin.quoteCooldown <= 0) {
          pin.quoteCooldown = randRange(3.2, 7.0);
          const speakingCount = state.pins.filter((p) => p.speechTimer > 0).length;
          if (speakingCount < 2 && (targeted > 0.3 || Math.random() < 0.3)) {
            const quotes = stationary
              ? getQuotes("stationary", ["Help!!", "I'm stuck!"])
              : getQuotes(`${pin.type}Pre`, PIN_META[pin.type].preQuotes);
            pinSay(pin, pick(quotes), 1.15);
          }
        }
      }
    }
  }

  function updateRollingPinsAI(state, dt, callbacks = {}) {
    const ball = state.ball;
    if (!ball) return;

    const speedMult = Rules.getSpeedPreset(state.speedPreset).pinSpeedMult;
    const stationary = Boolean(state.stressFreeMode);
    const standingClusters = state.pins.filter((p) => p.type === "cluster" && p.state !== "knocked");

    let clCx = 0;
    let clCy = 0;
    let shouldScatterAll = false;
    if (!stationary && standingClusters.length > 0) {
      for (const cp of standingClusters) {
        clCx += cp.x;
        clCy += cp.y;
        const dy = cp.y - ball.y;
        const dx = Math.abs(cp.x - ball.x);
        const scatterDy = 0.25 + (cp.reactWindowBoost || 0);
        if (!cp.scatterTriggered && !ball.inGutter && dy > -0.05 && dy < scatterDy && dx < 0.42) {
          shouldScatterAll = true;
        }
      }
      clCx /= standingClusters.length;
      clCy /= standingClusters.length;
    }

    if (shouldScatterAll) {
      if (callbacks.onPinPanic) callbacks.onPinPanic("cluster");
      if (callbacks.onCommentary) {
        callbacks.onCommentary(I18n ? I18n.t("commentClusterScatter") : "뭉치기 핀들이 막판에 사방으로 산개합니다!!");
      }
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
        const awayBall = cp.x >= ball.x ? 0.45 : -0.45;
        const spd = 0.78 * cp.speedBoost * speedMult;
        cp.vx = (dx * 0.8 + awayBall) * spd;
        cp.vy = (dy * 0.45 + 0.16) * spd;
        cp.vz = 0.36;
        if (callbacks.onSpawnParticles) callbacks.onSpawnParticles(cp.x, cp.y, 0.02, 6, "#38bdff", 0.35, 3.5);
        if (idx === 0) pinSay(cp, pick(getQuotes("clusterReact", PIN_META.cluster.reactQuotes)), 1.0);
      });
    }

    const predBallX = clamp(ball.x + ball.vx * 0.22, -1.0, 1.0);
    const wobbleDecay = damp(PHYSICS.WOBBLE_DAMP_60, dt);
    const celebrateDecay = damp(PHYSICS.CELEBRATE_DAMP_60, dt);

    for (const pin of state.pins) {
      if (pin.state === "knocked") continue;
      if (pin.speechTimer > 0) pin.speechTimer -= dt;
      if (pin.telegraphTimer > 0) pin.telegraphTimer = Math.max(0, pin.telegraphTimer - dt);

      if (pin.staggerTimer > 0) {
        pin.staggerTimer -= dt;
        pin.wobbleAngle = Math.sin(pin.staggerTimer * 28) * 0.38;
      } else {
        pin.wobbleAngle *= wobbleDecay;
      }

      const dy = pin.y - ball.y;
      const dxPred = pin.x - predBallX;
      const absDx = Math.abs(dxPred);
      const effSpeed = pin.speedBoost * speedMult;

      pin.tremble = ball.inGutter ? 0.1 : clamp(1.2 - Math.abs(dy), 0.2, 1.3);
      pin.sweatPhase += dt * 11;

      if (ball.inGutter) {
        pin.vx *= celebrateDecay;
        pin.vy *= celebrateDecay;
        pin.telegraphDir = 0;
        if (pin.state !== "celebrating") {
          pin.state = "celebrating";
          pin.vz = randRange(0.2, 0.35);
          if (Math.random() < 0.35) {
            pinSay(pin, pick(getQuotes("gutterTaunt", ["LOL!", "Safe!"])), 1.3);
          }
        }
      } else if (stationary) {
        pin.vx *= celebrateDecay;
        pin.vy *= celebrateDecay;
        pin.telegraphDir = 0;
      } else if (pin.type === "sprinter") {
        const triggerDist = 0.48 + (pin.reactWindowBoost || 0);
        if (!pin.reacted && ball.y > 0.16 && dy > 0.05 && dy < triggerDist && absDx < 0.5) {
          let dashDir = dxPred >= 0 ? 1 : -1;
          if (pin.x > 0.62) dashDir = -1;
          else if (pin.x < -0.62) dashDir = 1;

          if (pin.telegraphDir === 0) {
            pin.telegraphDir = dashDir;
            pin.telegraphTimer = 0.16;
          } else if (pin.telegraphTimer <= 0) {
            pin.reacted = true;
            pin.state = "reacting";
            pin.stateTimer = 0.36;
            pin.vx = pin.telegraphDir * 1.28 * effSpeed;
            pin.vy = randRange(-0.08, 0.08);
            pin.vz = 0.44;
            if (callbacks.onPinPanic) callbacks.onPinPanic("coward");
            pinSay(pin, pick(getQuotes("sprinterReact", PIN_META.sprinter.reactQuotes)), 0.85);
            if (callbacks.onSpawnParticles) callbacks.onSpawnParticles(pin.x, pin.y, 0.01, 7, "#66f598", 0.4, 3);
          }
        } else if (pin.state === "reacting") {
          pin.stateTimer -= dt;
          if (pin.stateTimer <= 0 && pin.z <= 0.001) {
            pin.state = "recovering";
            pin.stateTimer = 0.48;
            pin.vx *= 0.3;
            pin.vy *= 0.3;
          }
        } else if (pin.state === "recovering") {
          pin.stateTimer -= dt;
          pin.vx *= Math.pow(0.1, dt);
          pin.vy *= Math.pow(0.1, dt);
        }
      } else if (pin.type === "coward") {
        const triggerDist = 0.44 + (pin.reactWindowBoost || 0);
        if (!pin.reacted && ball.y > 0.2 && dy > 0.04 && dy < triggerDist && absDx < 0.48) {
          let jumpDir = dxPred >= 0 ? 1 : -1;
          if (pin.x > 0.68) jumpDir = -1;
          else if (pin.x < -0.68) jumpDir = 1;

          if (pin.telegraphDir === 0) {
            pin.telegraphDir = jumpDir;
            pin.telegraphTimer = 0.14;
          } else if (pin.telegraphTimer <= 0) {
            pin.reacted = true;
            pin.state = "reacting";
            pin.stateTimer = 0.42;
            pin.vx = pin.telegraphDir * 0.94 * effSpeed;
            pin.vy = randRange(-0.06, 0.12);
            pin.vz = 0.56;
            if (callbacks.onPinPanic) callbacks.onPinPanic("coward");
            pinSay(pin, pick(getQuotes("cowardReact", PIN_META.coward.reactQuotes)), 0.9);
            if (callbacks.onSpawnParticles) callbacks.onSpawnParticles(pin.x, pin.y, 0.01, 7, "#ffd23f", 0.35, 3.5);
          }
        } else if (pin.state === "reacting") {
          pin.stateTimer -= dt;
          if (pin.stateTimer <= 0 && pin.z <= 0.001) {
            pin.state = "recovering";
            pin.stateTimer = 0.65;
            pin.vx *= 0.25;
            pin.vy *= 0.25;
            if (Math.random() < 0.45) pinSay(pin, pick(getQuotes("cowardRecover", PIN_META.coward.recoverQuotes)), 0.8);
          }
        } else if (pin.state === "recovering") {
          pin.stateTimer -= dt;
          pin.vx *= Math.pow(0.08, dt);
          pin.vy *= Math.pow(0.08, dt);
        }
      } else if (pin.type === "cluster") {
        if (!pin.scatterTriggered) {
          if (ball.y > 0.14 && dy > 0.2) {
            const awayDir = clCx >= predBallX ? 1 : -1;
            const targetVx = (clCx - pin.x) * 1.6 + awayDir * 0.26 * effSpeed;
            const targetVy = (clCy - pin.y) * 1.4;
            pin.vx += (targetVx - pin.vx) * Math.min(1, dt * 6);
            pin.vy += (targetVy - pin.vy) * Math.min(1, dt * 6);
            pin.hopPhase += dt * 16;
            if (pin.z <= 0.001) pin.z = Math.abs(Math.sin(pin.hopPhase)) * 0.016;
          }
        } else {
          pin.vx *= Math.pow(0.18, dt);
          pin.vy *= Math.pow(0.18, dt);
        }
      } else if (pin.type === "heavy") {
        if (ball.y > 0.14 && dy > -0.05) {
          if (!pin.reacted) {
            pin.reacted = true;
            if (callbacks.onPinPanic) callbacks.onPinPanic("heavy");
            pinSay(pin, pick(getQuotes("heavyReact", PIN_META.heavy.reactQuotes)), 1.0);
          }
          const slightAway = absDx < 0.3 ? (dxPred >= 0 ? 1 : -1) * 0.12 : 0;
          const targetVy = 0.24 * effSpeed;
          pin.vx += (slightAway - pin.vx) * Math.min(1, dt * 4);
          pin.vy += (targetVy - pin.vy) * Math.min(1, dt * 4);
          pin.hopPhase += dt * 8.5;
          pin.tiltX = Math.sin(pin.hopPhase) * 0.14;
        }
      } else {
        const triggerDist = 0.28 + (pin.reactWindowBoost || 0);
        if (!pin.reacted && ball.y > 0.35 && dy > 0.02 && dy < triggerDist && absDx < 0.36) {
          pin.reacted = true;
          pin.state = "reacting";
          const dir = dxPred >= 0 ? 1 : -1;
          pin.vx = dir * 0.44 * effSpeed;
          pin.vy = 0.08;
          pin.vz = 0.24;
          if (callbacks.onPinPanic) callbacks.onPinPanic("normal");
          if (Math.random() < 0.55) pinSay(pin, pick(getQuotes("normalReact", PIN_META.normal.reactQuotes)), 0.9);
        } else if (pin.reacted) {
          pin.vx *= Math.pow(0.35, dt);
          pin.vy *= Math.pow(0.35, dt);
        }
      }

      // Ricochet ball subtle magnetic pull on fleeing pins when nearby!
      const bt = Rules.getBallType(ball.ballType);
      if (!ball.inGutter && bt.magnetPull > 0) {
        const mdx = ball.x - pin.x;
        const mdy = ball.y - pin.y;
        const mdist = Math.hypot(mdx, mdy);
        if (mdist > 0.08 && mdist < 0.46) {
          pin.vx += (mdx / mdist) * bt.magnetPull * dt;
        }
      }

      pin.x += pin.vx * dt;
      pin.y += pin.vy * dt;

      if (pin.z > 0 || pin.vz !== 0) {
        pin.vz -= PHYSICS.PIN_GRAVITY * dt;
        pin.z += pin.vz * dt;
        if (pin.z <= 0) {
          pin.z = 0;
          pin.vz = 0;
        }
      }

      if (pin.type !== "heavy") {
        pin.tiltX += (clamp(pin.vx * 0.32, -0.35, 0.35) - pin.tiltX) * Math.min(1, dt * 10);
      }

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

    // Soft separation between standing pins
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

  return {
    pinSay,
    updatePreRollPins,
    updateRollingPinsAI,
  };
});
