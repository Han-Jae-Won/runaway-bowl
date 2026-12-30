// 2.5D Canvas Renderer with DPR support, realistic pin toppling, custom pin head photo,
// LoL trajectory ribbon, Geometry Dash progress bar, Mario Kart countdown, and Slow-Mo badge.
(function (root, factory) {
  const Config = root.RunawayConfig || (typeof require !== "undefined" ? require("./config.js") : null);
  const Rules = root.RunawayRules || (typeof require !== "undefined" ? require("./rules.js") : null);
  const I18n = root.RunawayI18n || (typeof require !== "undefined" ? require("./i18n.js") : null);
  const exported = factory(Config, Rules, I18n);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  root.RunawayRenderer = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config, Rules, I18n) {
  const { CANVAS, GAME, PHYSICS, BALL_SKINS, PIN_META } = Config;
  const { clamp, randRange, project, getStageTheme, computeBestProgress, getBallType } = Rules;
  const W = CANVAS.WIDTH;
  const H = CANVAS.HEIGHT;
  const CENTER_X = CANVAS.CENTER_X;
  const LANE_BOTTOM_Y = CANVAS.LANE_BOTTOM_Y;
  const LANE_TOP_Y = CANVAS.LANE_TOP_Y;
  const HALF_W_TOP = CANVAS.HALF_W_TOP;

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.dpr = 1;
      this.customFaceImage = null;
      this.syncResolution();
    }

    syncResolution() {
      const rawDpr = (typeof window !== "undefined" && window.devicePixelRatio) || 1;
      this.dpr = Math.min(CANVAS.MAX_DPR, Math.max(1, rawDpr));
      const targetW = Math.round(W * this.dpr);
      const targetH = Math.round(H * this.dpr);
      if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    setCustomFaceImage(img) {
      this.customFaceImage = img || null;
    }

    _shouldUseFacePhoto(state, pin) {
      if (!this.customFaceImage) return false;
      if (state.pinFaceTarget === "heavy") {
        return pin.type === "heavy";
      }
      return true;
    }

    drawBackgroundAndLane(state) {
      const ctx = this.ctx;
      const theme = getStageTheme(state.rack);

      // Deep bowling alley backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, theme.bgTop);
      bgGrad.addColorStop(0.28, theme.bgMid);
      bgGrad.addColorStop(1, "#0d1020");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Neon Header Backdrop behind pin deck
      const wallTop = 34;
      const wallBottom = LANE_TOP_Y + 6;
      const wallGrad = ctx.createLinearGradient(0, wallTop, 0, wallBottom);
      wallGrad.addColorStop(0, "#0d1024");
      wallGrad.addColorStop(1, theme.bgMid);
      ctx.fillStyle = wallGrad;
      ctx.fillRect(CENTER_X - HALF_W_TOP - 46, wallTop, (HALF_W_TOP + 46) * 2, wallBottom - wallTop);

      // Neon sign frame
      ctx.save();
      ctx.strokeStyle = theme.neonSign;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = theme.neonSign;
      ctx.shadowBlur = state.reducedMotion ? 4 : 14;
      ctx.strokeRect(CENTER_X - 154, 44, 308, 52);
      ctx.globalAlpha = 1;

      ctx.fillStyle = "#eafcff";
      ctx.font = "900 20px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const headerLabel = state.stressFreeMode ? "STRESS-FREE BOWL" : "RUNAWAY BOWL";
      ctx.fillText(headerLabel, CENTER_X, 64);

      ctx.fillStyle = theme.neonSign;
      ctx.font = "700 10.5px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.fillText(`RACK ${state.rack} · ${theme.name}`, CENTER_X, 84);

      // Accent neon lamps
      const pulse = state.reducedMotion ? 0.85 : 0.6 + 0.4 * Math.sin(state.time * 3.5);
      ctx.shadowColor = theme.neonSign;
      ctx.shadowBlur = state.reducedMotion ? 3 : 12 * pulse;
      ctx.fillStyle = theme.neonSign;
      ctx.beginPath();
      ctx.arc(CENTER_X - 174, 70, 5.5, 0, Math.PI * 2);
      ctx.arc(CENTER_X + 174, 70, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Gutters (outer trapezoid)
      const pBL = project(-CANVAS.GUTTER_OUTER, -0.05);
      const pBR = project(CANVAS.GUTTER_OUTER, -0.05);
      const pTR = project(CANVAS.GUTTER_OUTER, 1.03);
      const pTL = project(-CANVAS.GUTTER_OUTER, 1.03);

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

      // Neon side bumper trim (glows fiery gold in Fever, bright cyan when Gutter Shield is active!)
      ctx.save();
      const bumperColor = state.feverActive ? "#ffd23f" : state.gutterShield ? "#38e8ff" : theme.bumper;
      ctx.strokeStyle = bumperColor;
      ctx.lineWidth = state.feverActive || state.gutterShield ? 5.5 : 3;
      if (state.feverActive || state.gutterShield) {
        ctx.shadowColor = bumperColor;
        ctx.shadowBlur = state.reducedMotion ? 4 : 15;
      }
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
      woodGrad.addColorStop(0, theme.woodStops[0]);
      woodGrad.addColorStop(0.28, theme.woodStops[1]);
      woodGrad.addColorStop(0.75, theme.woodStops[2]);
      woodGrad.addColorStop(1, theme.woodStops[3]);
      ctx.fillStyle = woodGrad;
      ctx.fill();
      ctx.clip();

      // Perspective wood planks
      const plankCount = 16;
      for (let i = 0; i <= plankCount; i++) {
        const lx = -1 + (i / plankCount) * 2;
        const bPt = project(lx, -0.05);
        const tPt = project(lx, 1.03);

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

      // Gloss reflection
      const glossGrad = ctx.createLinearGradient(CENTER_X - 180, 0, CENTER_X + 180, 0);
      glossGrad.addColorStop(0, "rgba(255,255,255,0)");
      glossGrad.addColorStop(0.5, "rgba(255,248,225,0.16)");
      glossGrad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = glossGrad;
      ctx.fillRect(0, LANE_TOP_Y, W, LANE_BOTTOM_Y - LANE_TOP_Y + 60);

      // Pin deck highlight zone
      const deckB1 = project(-1, 0.55);
      const deckB2 = project(1, 0.55);
      const deckT2 = project(1, 1.03);
      const deckT1 = project(-1, 1.03);
      ctx.fillStyle = theme.deckTint;
      ctx.beginPath();
      ctx.moveTo(deckB1.x, deckB1.y);
      ctx.lineTo(deckB2.x, deckB2.y);
      ctx.lineTo(deckT2.x, deckT2.y);
      ctx.lineTo(deckT1.x, deckT1.y);
      ctx.closePath();
      ctx.fill();

      // Guide arrows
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

      // Back pit shadow
      const pitL = project(-1.02, 1.01);
      const pitR = project(1.02, 1.01);
      const pitGrad = ctx.createLinearGradient(0, pitL.y - 16, 0, pitL.y + 12);
      pitGrad.addColorStop(0, "rgba(6, 9, 20, 0.95)");
      pitGrad.addColorStop(1, "rgba(6, 9, 20, 0)");
      ctx.fillStyle = pitGrad;
      ctx.fillRect(pitL.x, pitL.y - 16, pitR.x - pitL.x, 28);
    }

    // LoL-style translucent corridor/skillshot path indicator + target rings on pins in path
    drawAimGuide(state) {
      if (state.phase !== "AIMING" && state.phase !== "CHARGING") return;
      const ctx = this.ctx;
      const bx = state.ball.x;
      const bt = getBallType(state.ball.ballType);
      const effBallRadius = PHYSICS.BALL_RADIUS * bt.radiusMult;
      const corridorHalf = effBallRadius * 1.15;
      const isCharging = state.phase === "CHARGING";

      ctx.save();

      // 1. Translucent lane danger/trajectory ribbon (LoL skillshot style)
      const cBL = project(clamp(bx - corridorHalf, -1, 1), 0.06);
      const cBR = project(clamp(bx + corridorHalf, -1, 1), 0.06);
      const cTR = project(clamp(bx + corridorHalf, -1, 1), 0.92);
      const cTL = project(clamp(bx - corridorHalf, -1, 1), 0.92);

      const ribbonGrad = ctx.createLinearGradient(0, cBL.y, 0, cTL.y);
      if (isCharging) {
        ribbonGrad.addColorStop(0, "rgba(255, 210, 63, 0.22)");
        ribbonGrad.addColorStop(0.7, "rgba(255, 190, 59, 0.14)");
        ribbonGrad.addColorStop(1, "rgba(255, 86, 120, 0.04)");
      } else if (bt.id === "titan") {
        ribbonGrad.addColorStop(0, "rgba(255, 107, 53, 0.24)");
        ribbonGrad.addColorStop(0.7, "rgba(255, 107, 53, 0.11)");
        ribbonGrad.addColorStop(1, "rgba(255, 107, 53, 0.02)");
      } else if (bt.id === "ricochet") {
        ribbonGrad.addColorStop(0, "rgba(199, 125, 255, 0.24)");
        ribbonGrad.addColorStop(0.7, "rgba(199, 125, 255, 0.11)");
        ribbonGrad.addColorStop(1, "rgba(199, 125, 255, 0.02)");
      } else {
        ribbonGrad.addColorStop(0, "rgba(56, 232, 255, 0.2)");
        ribbonGrad.addColorStop(0.7, "rgba(56, 232, 255, 0.1)");
        ribbonGrad.addColorStop(1, "rgba(56, 232, 255, 0.02)");
      }
      ctx.fillStyle = ribbonGrad;
      ctx.beginPath();
      ctx.moveTo(cBL.x, cBL.y);
      ctx.lineTo(cBR.x, cBR.y);
      ctx.lineTo(cTR.x, cTR.y);
      ctx.lineTo(cTL.x, cTL.y);
      ctx.closePath();
      ctx.fill();

      // Ribbon borders
      ctx.strokeStyle = isCharging ? "rgba(255, 210, 63, 0.45)" : bt.accent;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cBL.x, cBL.y);
      ctx.lineTo(cTL.x, cTL.y);
      ctx.moveTo(cBR.x, cBR.y);
      ctx.lineTo(cTR.x, cTR.y);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Highlight pins currently inside the predicted corridor
      for (const pin of state.pins) {
        if (pin.state === "knocked") continue;
        if (Math.abs(pin.x - bx) <= effBallRadius + pin.radius) {
          const gp = project(pin.x, pin.y, 0);
          const ringR = pin.radius * gp.hw * 1.45;
          ctx.strokeStyle = isCharging ? "rgba(255, 210, 63, 0.85)" : bt.accent;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(gp.x, gp.y + 2, ringR, ringR * 0.48, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // 2. Center dotted aim sight line
      const startP = project(bx, 0.07);
      const endP = project(bx, 0.66);
      ctx.strokeStyle = isCharging ? "rgba(255, 210, 63, 0.72)" : bt.accent;
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 9]);
      ctx.lineDashOffset = state.reducedMotion ? 0 : -state.time * 42;
      ctx.beginPath();
      ctx.moveTo(startP.x, startP.y);
      ctx.lineTo(endP.x, endP.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Arrowhead
      ctx.fillStyle = isCharging ? "#ffd23f" : bt.accent;
      ctx.beginPath();
      ctx.moveTo(endP.x, endP.y - 10);
      ctx.lineTo(endP.x - 7, endP.y + 4);
      ctx.lineTo(endP.x + 7, endP.y + 4);
      ctx.closePath();
      ctx.fill();

      // 3. Power Gauge when charging
      if (isCharging) {
        const bp = project(bx, 0.03);
        const gx = clamp(bp.x + 48, 86, W - 44);
        const gy = bp.y - 44;
        const gh = 92;
        const gw = 16;

        ctx.fillStyle = "rgba(10, 14, 28, 0.88)";
        ctx.strokeStyle = "rgba(255,255,255,0.28)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(gx, gy, gw, gh, 8);
        ctx.fill();
        ctx.stroke();

        const sweetTop = gy + gh * (1 - PHYSICS.SWEET_MAX);
        const sweetH = gh * (PHYSICS.SWEET_MAX - PHYSICS.SWEET_MIN);
        ctx.fillStyle = "rgba(255, 210, 63, 0.38)";
        ctx.fillRect(gx + 2, sweetTop, gw - 4, sweetH);

        const fillH = gh * state.chargeVal;
        const isSweet = Rules.isSweetSpot(state.chargeVal);
        const barGrad = ctx.createLinearGradient(0, gy + gh, 0, gy);
        barGrad.addColorStop(0, "#38e8ff");
        barGrad.addColorStop(0.7, "#66f598");
        barGrad.addColorStop(1, "#ffbe3b");
        ctx.fillStyle = isSweet ? "#ffd23f" : barGrad;
        ctx.beginPath();
        ctx.roundRect(gx + 2, gy + gh - fillH + 2, gw - 4, Math.max(4, fillH - 4), 5);
        ctx.fill();

        ctx.fillStyle = isSweet ? "#ffd23f" : "#ffffff";
        ctx.font = "800 11px Pretendard, 'Malgun Gothic', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(isSweet ? "MAX!" : `${Math.round(state.chargeVal * 100)}%`, gx + gw / 2, gy - 8);
      }

      ctx.restore();
    }

    drawLaneGadgets(state) {
      const ctx = this.ctx;

      // 1. Turbo Oil Boost Pads
      if (state.boostPads) {
        for (const pad of state.boostPads) {
          if (pad.used) continue;
          const bl = project(pad.x - pad.w * 0.5, pad.y - pad.h * 0.5, 0);
          const br = project(pad.x + pad.w * 0.5, pad.y - pad.h * 0.5, 0);
          const tr = project(pad.x + pad.w * 0.5, pad.y + pad.h * 0.5, 0);
          const tl = project(pad.x - pad.w * 0.5, pad.y + pad.h * 0.5, 0);
          const pulse = state.reducedMotion ? 0.75 : 0.55 + 0.35 * Math.sin(state.time * 7 + pad.pulse);

          ctx.save();
          ctx.fillStyle = `rgba(56, 232, 255, ${0.22 * pulse + 0.1})`;
          ctx.strokeStyle = `rgba(56, 232, 255, ${0.75 * pulse + 0.2})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(bl.x, bl.y);
          ctx.lineTo(br.x, br.y);
          ctx.lineTo(tr.x, tr.y);
          ctx.lineTo(tl.x, tl.y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Animated forward chevrons
          const midX = (bl.x + br.x + tl.x + tr.x) * 0.25;
          const midY = (bl.y + tr.y) * 0.5;
          const cw = (br.x - bl.x) * 0.32;
          ctx.strokeStyle = "#eafcff";
          ctx.lineWidth = 2.4;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          for (let k = -1; k <= 1; k++) {
            const oy = k * 8 - ((state.time * 22) % 8);
            ctx.beginPath();
            ctx.moveTo(midX - cw, midY + oy + 4);
            ctx.lineTo(midX, midY + oy - 3);
            ctx.lineTo(midX + cw, midY + oy + 4);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // 2. Floating Bonus Gold Rings
      if (state.bonusRings) {
        for (const ring of state.bonusRings) {
          if (ring.collected) continue;
          const bob = 0.045 + Math.sin(state.time * 4.8 + ring.pulse) * 0.015;
          const gPos = project(ring.x, ring.y, 0);
          const pos = project(ring.x, ring.y, bob);
          const r = 20 * pos.scale;

          ctx.save();
          ctx.strokeStyle = "rgba(255, 210, 63, 0.45)";
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.ellipse(gPos.x, gPos.y + 2, r * 1.05, r * 0.42, 0, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = "#ffd23f";
          ctx.lineWidth = 4.2 * pos.scale;
          ctx.shadowColor = "#ffd23f";
          ctx.shadowBlur = state.reducedMotion ? 3 : 14;
          ctx.beginPath();
          ctx.ellipse(pos.x, pos.y, r, r * 0.72, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.shadowBlur = 0;

          ctx.fillStyle = "#fff4b8";
          ctx.font = `900 ${Math.round(11 * pos.scale)}px Pretendard, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("+120", pos.x, pos.y);
          ctx.restore();
        }
      }
    }

    drawShieldPickup(state) {
      const pickup = state.shieldPickup;
      if (!pickup || pickup.collected) return;
      const ctx = this.ctx;
      const floatZ = 0.03 + Math.sin(state.time * 4.2 + pickup.pulsePhase) * 0.012;
      const gPos = project(pickup.x, pickup.y, 0);
      const pos = project(pickup.x, pickup.y, floatZ);
      const r = 18 * pos.scale;

      ctx.save();
      ctx.strokeStyle = "rgba(56, 232, 255, 0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(gPos.x, gPos.y + 2, r * 1.15, r * 0.52, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "rgba(12, 22, 46, 0.88)";
      ctx.strokeStyle = "#38e8ff";
      ctx.lineWidth = 2.5;
      ctx.shadowColor = "#38e8ff";
      ctx.shadowBlur = state.reducedMotion ? 3 : 12;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.font = `${Math.round(16 * pos.scale)}px Pretendard, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("🛡️", pos.x, pos.y + 1);
      ctx.restore();
    }

    drawBallTrail(state) {
      if (state.trail.length < 2) return;
      const ctx = this.ctx;
      const skin = BALL_SKINS[state.ballSkin] || BALL_SKINS.neonBlue;
      const [tr, tg, tb] = skin.trail;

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
          ? `rgba(${tr}, ${tg}, ${tb}, ${alpha})`
          : `rgba(255, 255, 255, ${alpha * 0.5})`;
        ctx.lineWidth = Math.max(2, 22 * p2.scale * (curr.life / 0.38));
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Draw custom uploaded person photo cleanly clipped inside the bowling pin's head
    _drawPinFacePhoto(ctx, w, h, s, isKnocked) {
      const headCenterY = -h * 0.855;
      const headRadius = Math.max(w * 0.48, h * 0.18);

      ctx.save();
      ctx.beginPath();
      ctx.arc(0, headCenterY, headRadius, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();

      // Draw photo centered inside circular head area
      const img = this.customFaceImage;
      const size = headRadius * 2.12;
      ctx.drawImage(img, -size * 0.5, headCenterY - size * 0.5, size, size);

      // Subtle glossy spherical highlight so photo feels attached to 3D pin head
      const gloss = ctx.createRadialGradient(
        -headRadius * 0.35,
        headCenterY - headRadius * 0.35,
        headRadius * 0.1,
        0,
        headCenterY,
        headRadius
      );
      gloss.addColorStop(0, "rgba(255,255,255,0.22)");
      gloss.addColorStop(0.75, "rgba(0,0,0,0)");
      gloss.addColorStop(1, "rgba(0,0,0,0.26)");
      ctx.fillStyle = gloss;
      ctx.fillRect(-headRadius, headCenterY - headRadius, headRadius * 2, headRadius * 2);
      ctx.restore();

      // Crisp collar/frame border around photo head
      ctx.strokeStyle = isKnocked ? "#ff5678" : "rgba(25, 32, 58, 0.72)";
      ctx.lineWidth = Math.max(1.4, 2 * s);
      ctx.beginPath();
      ctx.arc(0, headCenterY, headRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Playful dizzy impact stars above head when knocked down!
      if (isKnocked) {
        ctx.fillStyle = "#ffd23f";
        ctx.font = `900 ${Math.max(9, Math.round(11 * s))}px sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText("★", -headRadius * 0.8, headCenterY - headRadius * 0.65);
        ctx.fillText("✦", headRadius * 0.85, headCenterY - headRadius * 0.5);
      }
    }

    _drawPinBodyAndDetails(state, pin, w, h, s, rollShading = 0) {
      const ctx = this.ctx;
      const meta = PIN_META[pin.type];

      // Classic curvy maple bowling pin silhouette
      ctx.beginPath();
      ctx.moveTo(-w * 0.42, 0);
      ctx.bezierCurveTo(-w * 0.78, -h * 0.22, -w * 0.76, -h * 0.5, -w * 0.36, -h * 0.66);
      ctx.bezierCurveTo(-w * 0.26, -h * 0.74, -w * 0.46, -h * 0.84, -w * 0.42, -h * 0.94);
      ctx.bezierCurveTo(-w * 0.34, -h * 1.06, w * 0.34, -h * 1.06, w * 0.42, -h * 0.94);
      ctx.bezierCurveTo(w * 0.46, -h * 0.84, w * 0.26, -h * 0.74, w * 0.36, -h * 0.66);
      ctx.bezierCurveTo(w * 0.76, -h * 0.5, w * 0.78, -h * 0.22, w * 0.42, 0);
      ctx.closePath();

      // Dynamic cylindrical highlight shifts as pin rolls on its side!
      const shadeShift = rollShading * w * 0.35;
      const bodyGrad = ctx.createLinearGradient(-w * 0.65 + shadeShift, -h, w * 0.65 + shadeShift, 0);
      if (pin.isGoldenKing) {
        bodyGrad.addColorStop(0, "#fff6b3");
        bodyGrad.addColorStop(0.5, "#ffd23f");
        bodyGrad.addColorStop(1, "#cc7a00");
      } else {
        bodyGrad.addColorStop(0, "#ffffff");
        bodyGrad.addColorStop(0.58, "#f2f4fb");
        bodyGrad.addColorStop(1, "#c2cce3");
      }
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      ctx.strokeStyle = pin.isGoldenKing ? "#fff3a0" : "rgba(25, 32, 58, 0.52)";
      ctx.lineWidth = Math.max(1.2, (pin.isGoldenKing ? 2.4 : 1.8) * s);
      ctx.stroke();

      // Golden King Pin royal crown on top!
      if (pin.isGoldenKing) {
        ctx.save();
        ctx.translate(0, -h * 1.03);
        ctx.fillStyle = "#ffd23f";
        ctx.strokeStyle = "#8a4b00";
        ctx.lineWidth = Math.max(1.2, 1.8 * s);
        ctx.beginPath();
        ctx.moveTo(-w * 0.36, 0);
        ctx.lineTo(-w * 0.42, -h * 0.16);
        ctx.lineTo(-w * 0.14, -h * 0.08);
        ctx.lineTo(0, -h * 0.22);
        ctx.lineTo(w * 0.14, -h * 0.08);
        ctx.lineTo(w * 0.42, -h * 0.16);
        ctx.lineTo(w * 0.36, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Personality accessories (clipped softly by proportions)
      if (pin.type === "coward") {
        ctx.fillStyle = meta.bandColor;
        ctx.fillRect(-w * 0.41, -h * 0.94, w * 0.82, h * 0.085);
        ctx.fillStyle = meta.accentColor;
        ctx.fillRect(-w * 0.33, -h * 0.67, w * 0.66, h * 0.06);
      } else if (pin.type === "sprinter") {
        // Neon lime speed stripe & lightning scarf
        ctx.fillStyle = meta.bandColor;
        ctx.fillRect(-w * 0.36, -h * 0.69, w * 0.72, h * 0.085);
        ctx.fillStyle = meta.accentColor;
        ctx.fillRect(-w * 0.54, -h * 0.36, w * 1.08, h * 0.075);
      } else if (pin.type === "cluster") {
        ctx.fillStyle = meta.bandColor;
        ctx.fillRect(-w * 0.34, -h * 0.69, w * 0.68, h * 0.08);
        ctx.fillStyle = meta.accentColor;
        ctx.fillRect(-w * 0.58, -h * 0.34, w * 1.16, h * 0.08);
      } else if (pin.type === "heavy") {
        ctx.fillStyle = meta.bandColor;
        ctx.fillRect(-w * 0.68, -h * 0.42, w * 1.36, h * 0.16);
        ctx.fillStyle = "#ffd23f";
        ctx.fillRect(-w * 0.22, -h * 0.4, w * 0.44, h * 0.12);
      } else {
        ctx.fillStyle = meta.bandColor;
        ctx.fillRect(-w * 0.33, -h * 0.69, w * 0.66, h * 0.055);
        ctx.fillRect(-w * 0.37, -h * 0.6, w * 0.74, h * 0.055);
      }

      // Custom person photo OR expressive cartoon face on pin head
      if (this._shouldUseFacePhoto(state, pin)) {
        this._drawPinFacePhoto(ctx, w, h, s, pin.state === "knocked");
        return;
      }

      const faceY = -h * 0.82;
      const eyeSpan = w * 0.19;
      const eyeR = (pin.type === "coward" || pin.type === "sprinter" ? 4.2 : 3.6) * s;

      const lookDx = state.ball ? clamp((state.ball.x - pin.x) * 2.2, -1, 1) * 1.3 * s : 0;
      const lookDy = state.ball ? clamp((pin.y - state.ball.y) * 1.5, -1, 1) * 1.0 * s : 0;

      if (pin.state === "knocked") {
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
        ctx.beginPath();
        ctx.arc(0, faceY + 5.5 * s, 2.6 * s, 0, Math.PI * 2);
        ctx.stroke();
      } else {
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

        if (pin.type === "heavy") {
          ctx.strokeStyle = "#181d33";
          ctx.lineWidth = Math.max(2, 2.8 * s);
          ctx.beginPath();
          ctx.moveTo(-eyeSpan - 3 * s, faceY - 4.5 * s);
          ctx.lineTo(-eyeSpan + 3 * s, faceY - 2.5 * s);
          ctx.moveTo(eyeSpan + 3 * s, faceY - 4.5 * s);
          ctx.lineTo(eyeSpan - 3 * s, faceY - 2.5 * s);
          ctx.stroke();
        } else if (pin.type === "sprinter") {
          // Smug sporty grin
          ctx.strokeStyle = "#181d33";
          ctx.lineWidth = 1.6 * s;
          ctx.beginPath();
          ctx.arc(0, faceY + 3.4 * s, 3.0 * s, 0.15, Math.PI - 0.15);
          ctx.stroke();
        } else if (pin.state === "celebrating") {
          ctx.strokeStyle = "#181d33";
          ctx.lineWidth = 1.6 * s;
          ctx.beginPath();
          ctx.arc(0, faceY + 3.5 * s, 3.2 * s, 0.1, Math.PI - 0.1);
          ctx.stroke();
        } else if (pin.tremble > 0.55 || pin.state === "reacting") {
          ctx.fillStyle = "#181d33";
          ctx.beginPath();
          ctx.ellipse(0, faceY + 5.5 * s, 2.6 * s, 3.5 * s, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = "#181d33";
          ctx.lineWidth = 1.4 * s;
          ctx.beginPath();
          ctx.moveTo(-2.5 * s, faceY + 5.2 * s);
          ctx.quadraticCurveTo(0, faceY + 3.8 * s, 2.5 * s, faceY + 5.2 * s);
          ctx.stroke();
        }

        if (pin.tremble > 0.45 && pin.type !== "heavy") {
          const dropY = faceY - 6 * s + (pin.sweatPhase % 1) * 8 * s;
          ctx.fillStyle = "#38e8ff";
          ctx.beginPath();
          ctx.arc(w * 0.46, dropY, 2.4 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    drawPin(state, pin) {
      const ctx = this.ctx;
      const meta = PIN_META[pin.type];
      const ground = project(pin.x, pin.y, 0);
      const pos = project(pin.x, pin.y, pin.z);
      const s = pos.scale;

      const bossScale = pin.isBossKing ? 1.32 : 1.0;
      const h = meta.heightPx * s * bossScale;
      const w = 34 * s * meta.widthScale * bossScale;

      // Dodge direction telegraph indicator (LoL warning arrow right before coward/sprinter jumps!)
      if (pin.state !== "knocked" && pin.telegraphTimer > 0 && pin.telegraphDir !== 0) {
        ctx.save();
        const dir = pin.telegraphDir;
        const startX = ground.x + dir * (w * 0.7);
        const endX = ground.x + dir * (w * 2.5);
        ctx.strokeStyle = pin.type === "sprinter" ? "rgba(102, 245, 152, 0.85)" : "rgba(255, 210, 63, 0.85)";
        ctx.fillStyle = ctx.strokeStyle;
        ctx.lineWidth = 3 * s;
        ctx.beginPath();
        ctx.moveTo(startX, ground.y);
        ctx.lineTo(endX, ground.y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(endX + dir * 7 * s, ground.y);
        ctx.lineTo(endX - dir * 2 * s, ground.y - 5 * s);
        ctx.lineTo(endX - dir * 2 * s, ground.y + 5 * s);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      if (pin.state === "knocked") {
        // === REALISTIC 3D-LIKE TOPPLING, FORESHORTENING & FLOOR SHADOW ===
        const sinP = Math.sin(pin.fallPitch);
        const cosP = Math.cos(pin.fallPitch);
        const cosY = Math.cos(pin.fallYaw);
        const sinY = Math.sin(pin.fallYaw);

        // Projected 2.5D pin axis vector from base toward head
        // (sinY tilts depth away/toward camera so length foreshortens naturally!)
        const axisScreenX = sinP * cosY;
        const axisScreenY = -cosP - sinP * sinY * 0.44;
        const screenLenFactor = clamp(Math.hypot(axisScreenX, axisScreenY), 0.42, 1.05);
        const screenAngle = Math.atan2(axisScreenX, -axisScreenY);

        // Dynamic elongated ground shadow matching fallen pin orientation & bounce height
        ctx.save();
        const shadowHeightFade = clamp(1 - pin.z * 1.2, 0.38, 1);
        const shadowLen = w * 0.72 + Math.abs(sinP) * h * 0.48;
        const shadowRot = Math.atan2(-sinY * 0.45, cosY);
        ctx.translate(ground.x + axisScreenX * h * 0.26, ground.y + 3 * s);
        ctx.rotate(shadowRot);
        ctx.fillStyle = `rgba(15, 10, 5, ${0.34 * shadowHeightFade})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, shadowLen * shadowHeightFade, w * 0.34 * shadowHeightFade, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Draw foreshortened tumbling pin body pivoting near center of mass (38% up from base)
        ctx.save();
        ctx.translate(pos.x, pos.y - h * 0.28 * Math.abs(cosP));
        ctx.rotate(screenAngle);
        ctx.scale(1, screenLenFactor);
        ctx.translate(0, h * 0.36);

        // Slight motion streaks while flying fast
        const pinSpd = Math.hypot(pin.vx, pin.vy);
        if (pinSpd > 0.75 && !state.reducedMotion) {
          ctx.save();
          ctx.globalAlpha = clamp((pinSpd - 0.75) * 0.32, 0, 0.3);
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-w * 0.3, -h * 0.2);
          ctx.lineTo(-w * 0.3, -h * 0.85);
          ctx.moveTo(w * 0.3, -h * 0.2);
          ctx.lineTo(w * 0.3, -h * 0.85);
          ctx.stroke();
          ctx.restore();
        }

        // Base rim visible when bottom faces camera during flip
        if (sinP * sinY < -0.35) {
          ctx.fillStyle = "#b8c2db";
          ctx.beginPath();
          ctx.ellipse(0, 0, w * 0.42, w * 0.16, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        this._drawPinBodyAndDetails(state, pin, w, h, s, Math.sin(pin.fallRoll));
        ctx.restore();
      } else {
        // === STANDING PIN ===
        ctx.save();
        if (pin.isGoldenKing) {
          const glowPulse = state.reducedMotion ? 1 : 0.9 + 0.12 * Math.sin(state.time * 7);
          ctx.strokeStyle = "rgba(255, 210, 63, 0.85)";
          ctx.lineWidth = 2.5 * s;
          ctx.beginPath();
          ctx.ellipse(ground.x, ground.y + 3 * s, w * 0.95 * glowPulse, w * 0.44 * glowPulse, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        const shadowScale = clamp(1 - pin.z * 1.4, 0.45, 1);
        ctx.fillStyle = "rgba(15, 10, 5, 0.32)";
        ctx.beginPath();
        ctx.ellipse(ground.x, ground.y + 3 * s, w * 0.72 * shadowScale, w * 0.32 * shadowScale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.save();
        const jitterX = state.reducedMotion ? 0 : Math.sin(state.time * 48 + pin.id * 3) * pin.tremble * 2.2 * s;
        ctx.translate(pos.x + jitterX, pos.y);
        ctx.rotate(pin.tiltX + pin.wobbleAngle);

        // Little running feet when dodging
        const isMoving = Math.hypot(pin.vx, pin.vy) > 0.08 || pin.z > 0.01;
        if (isMoving) {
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

        this._drawPinBodyAndDetails(state, pin, w, h, s, 0);

        // Armored Boss King Pin HP badge
        if (pin.isBossKing && pin.hp > 1) {
          ctx.fillStyle = "rgba(20, 12, 34, 0.9)";
          ctx.strokeStyle = "#ff5678";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(-24 * s, -h * 1.38, 48 * s, 18 * s, 8 * s);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#ffd23f";
          ctx.font = `900 ${Math.round(10.5 * s)}px Pretendard, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(`BOSS ♥${pin.hp}`, 0, -h * 1.29);
        }
        ctx.restore();
      }

      // Comic speech bubble above pin
      if (pin.speechTimer > 0 && pin.speech) {
        ctx.save();
        const bx = pos.x;
        const by = pos.y - h - 14 * s;
        ctx.font = `800 ${Math.round(12 * clamp(s + 0.15, 0.85, 1.05))}px Pretendard, 'Malgun Gothic', sans-serif`;
        const tw = ctx.measureText(pin.speech).width;
        const bw = tw + 16;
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

    drawBall(state) {
      const ball = state.ball;
      if (!ball) return;
      if (state.phase === "SETTLING" && !ball.active) return;

      const ctx = this.ctx;
      const skin = BALL_SKINS[state.ballSkin] || BALL_SKINS.neonBlue;
      const bt = getBallType(ball.ballType);
      const pos = project(ball.x, ball.y, ball.z);
      const r = PHYSICS.BALL_RADIUS * bt.radiusMult * pos.hw;

      // Ground shadow
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y + r * 0.72, r * 0.92, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Ball-type signature aura (Titan fiery plasma / Ricochet electric neon)
      if (bt.id === "titan") {
        ctx.save();
        ctx.strokeStyle = "rgba(255, 107, 53, 0.85)";
        ctx.lineWidth = 3.5;
        ctx.shadowColor = "#ff6b35";
        ctx.shadowBlur = state.reducedMotion ? 3 : 14;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y - r * 0.15, r + 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (bt.id === "ricochet") {
        ctx.save();
        const rp = state.reducedMotion ? 1 : 0.94 + 0.08 * Math.sin(state.time * 12);
        ctx.strokeStyle = "rgba(199, 125, 255, 0.9)";
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 5]);
        ctx.lineDashOffset = -state.time * 36;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y - r * 0.15, (r + 7) * rp, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        // Ricochet bounce charges pips
        for (let k = 0; k < (ball.ricochetLeft || 0); k++) {
          const ang = -Math.PI * 0.72 + k * 0.32;
          ctx.fillStyle = "#e0aaff";
          ctx.beginPath();
          ctx.arc(pos.x + Math.cos(ang) * (r + 12), pos.y - r * 0.15 + Math.sin(ang) * (r + 12), 3.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Ball hot-swap flash ring
      if (ball.swapFlashTimer > 0) {
        ctx.save();
        const frac = ball.swapFlashTimer / 0.28;
        ctx.strokeStyle = bt.accent;
        ctx.globalAlpha = frac;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y - r * 0.15, r + (1 - frac) * 28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Active Gutter Shield or FEVER blazing aura around the ball
      if (state.feverActive) {
        ctx.save();
        const fp = state.reducedMotion ? 1 : 0.92 + 0.12 * Math.sin(state.time * 14);
        const fireGrad = ctx.createRadialGradient(pos.x, pos.y - r * 0.15, r * 0.8, pos.x, pos.y - r * 0.15, r * 1.75 * fp);
        fireGrad.addColorStop(0, "rgba(255, 210, 63, 0.65)");
        fireGrad.addColorStop(0.55, "rgba(255, 86, 120, 0.35)");
        fireGrad.addColorStop(1, "rgba(255, 86, 120, 0)");
        ctx.fillStyle = fireGrad;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y - r * 0.15, r * 1.75 * fp, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (state.gutterShield) {
        ctx.save();
        const pulse = state.reducedMotion ? 1 : 0.92 + 0.08 * Math.sin(state.time * 7);
        ctx.strokeStyle = "rgba(56, 232, 255, 0.8)";
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(pos.x, pos.y - r * 0.15, (r + 12) * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Curve energy arc & steering chevrons
      if (state.phase === "ROLLING" && !ball.inGutter) {
        ctx.save();
        const energyRatio = clamp(ball.spinEnergy / ball.maxSpinEnergy, 0, 1);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r + 9, Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();

        ctx.strokeStyle = energyRatio > 0.25 ? (ball.sweetSpot ? "#ffd23f" : skin.accent) : "#ff5678";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r + 9, Math.PI * 0.15, Math.PI * (0.15 + 0.7 * energyRatio));
        ctx.stroke();

        if (Math.abs(ball.curveForce) > 0.12) {
          const dir = Math.sign(ball.curveForce);
          const mag = Math.min(1, Math.abs(ball.curveForce));
          ctx.strokeStyle = ball.sweetSpot ? "#ffd23f" : skin.accent;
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

      // Bowling ball sphere with chosen skin
      ctx.save();
      ctx.translate(pos.x, pos.y - r * 0.15);

      const palette = ball.sweetSpot && state.phase === "ROLLING" ? skin.sweetGrad : skin.grad;
      const ballGrad = ctx.createRadialGradient(-r * 0.35, -r * 0.38, r * 0.1, 0, 0, r);
      ballGrad.addColorStop(0, palette[0]);
      ballGrad.addColorStop(0.55, palette[1]);
      ballGrad.addColorStop(1, palette[2]);

      ctx.fillStyle = ballGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Skin decorative pattern clipped inside sphere
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.clip();
      if (skin.pattern === "stripe") {
        ctx.strokeStyle = "rgba(255, 224, 102, 0.55)";
        ctx.lineWidth = r * 0.22;
        ctx.beginPath();
        ctx.arc(ball.spinX * r * 0.4, 0, r * 0.85, -0.8, 0.8);
        ctx.stroke();
      } else if (skin.pattern === "star") {
        const starY = -Math.cos(ball.rollAngle + 1.5) * r * 0.42;
        ctx.fillStyle = "rgba(255, 245, 190, 0.65)";
        ctx.font = `900 ${Math.round(r * 0.72)}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("★", ball.spinX * r * 0.25, starY);
      } else if (skin.pattern === "swirl") {
        ctx.strokeStyle = "rgba(155, 255, 207, 0.42)";
        ctx.lineWidth = r * 0.14;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.56, ball.rollAngle, ball.rollAngle + Math.PI * 1.1);
        ctx.stroke();
      }
      ctx.restore();

      // Rim highlight
      ctx.strokeStyle = Math.abs(ball.curveForce) > 0.15 ? skin.accent : "rgba(255, 255, 255, 0.25)";
      ctx.lineWidth = Math.abs(ball.curveForce) > 0.15 ? 2.5 : 1.5;
      ctx.stroke();

      // Rolling 3 finger holes
      const holePhase = ((ball.rollAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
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

    // Brawl Stars-style offset touch cursor so the player's finger never covers the ball
    drawTouchOffsetGuide(state) {
      if (state.pointer.pointerType !== "touch" || !state.pointer.down) return;
      if (state.phase !== "AIMING" && state.phase !== "CHARGING" && state.phase !== "ROLLING") return;

      const ctx = this.ctx;
      const bp = project(state.ball.x, state.ball.y, 0);
      const tx = clamp(state.pointer.canvasX, 34, W - 34);
      const ty = clamp(state.pointer.canvasY, bp.y + 34, H - 44);

      ctx.save();
      ctx.strokeStyle = "rgba(56, 232, 255, 0.5)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(tx, ty - 18);
      ctx.lineTo(bp.x, bp.y + 22);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "rgba(56, 232, 255, 0.16)";
      ctx.strokeStyle = "rgba(56, 232, 255, 0.72)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(tx, ty, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Geometry Dash-style thin top progress & best-score marker bar
    drawTopProgressBar(state) {
      if (state.phase === "TITLE") return;
      const ctx = this.ctx;
      const padX = 22;
      const barY = 12;
      const barW = W - padX * 2;
      const barH = 10;

      const prog = computeBestProgress(state.score, state.sessionStartBest);

      ctx.save();
      // Bar track
      ctx.fillStyle = "rgba(9, 13, 28, 0.84)";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(padX, barY, barW, barH, 6);
      ctx.fill();
      ctx.stroke();

      // Score progress fill
      const fillW = Math.max(barH, barW * prog.ratio);
      const fillGrad = ctx.createLinearGradient(padX, 0, padX + barW, 0);
      if (state.newBestAchieved) {
        fillGrad.addColorStop(0, "#ffd23f");
        fillGrad.addColorStop(1, "#ff7b54");
      } else {
        fillGrad.addColorStop(0, "#38e8ff");
        fillGrad.addColorStop(1, "#66f598");
      }
      ctx.fillStyle = fillGrad;
      if (state.score > 0) {
        ctx.beginPath();
        ctx.roundRect(padX + 1, barY + 1, Math.min(barW - 2, fillW), barH - 2, 5);
        ctx.fill();
      }

      // 5-throw tick dividers
      ctx.strokeStyle = "rgba(15, 20, 38, 0.55)";
      ctx.lineWidth = 1.5;
      for (let t = 1; t < GAME.MAX_THROWS; t++) {
        const tx = padX + (barW * t) / GAME.MAX_THROWS;
        ctx.beginPath();
        ctx.moveTo(tx, barY + 1);
        ctx.lineTo(tx, barY + barH - 1);
        ctx.stroke();
      }

      // Best score flag marker
      const bestX = padX + barW * prog.bestRatio;
      ctx.fillStyle = state.newBestAchieved ? "#ffd23f" : "#ffffff";
      ctx.fillRect(bestX - 1, barY - 3, 2, barH + 6);

      ctx.font = "800 12px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.fillStyle = "#dbe4ff";
      const isKo = I18n && I18n.getLang() === "ko";
      ctx.fillText(
        state.newBestAchieved
          ? `🏆 NEW BEST! ${state.score.toLocaleString()}`
          : isKo
          ? `목표 ${prog.target.toLocaleString()}점까지 -${prog.remaining.toLocaleString()}`
          : `GOAL ${prog.target.toLocaleString()} (-${prog.remaining.toLocaleString()})`,
        padX,
        barY + 13
      );

      ctx.textAlign = "right";
      ctx.fillStyle = "#ffd23f";
      ctx.fillText(`BEST ${state.bestScore.toLocaleString()}`, W - padX, barY + 13);

      // Sleek FEVER gauge pill centered under top progress bar
      const feverW = 148;
      const feverH = 16;
      const fx = CENTER_X - feverW / 2;
      const fy = barY + 13;
      ctx.fillStyle = state.feverActive ? "rgba(255, 86, 120, 0.92)" : "rgba(12, 16, 34, 0.86)";
      ctx.strokeStyle = state.feverActive ? "#ffd23f" : "rgba(255, 255, 255, 0.2)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(fx, fy, feverW, feverH, 999);
      ctx.fill();
      ctx.stroke();

      if (!state.feverActive && state.feverMeter > 0) {
        const fw = Math.max(8, ((feverW - 4) * state.feverMeter) / 100);
        const fg = ctx.createLinearGradient(fx, 0, fx + feverW, 0);
        fg.addColorStop(0, "#ff9f1c");
        fg.addColorStop(1, "#ff5678");
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.roundRect(fx + 2, fy + 2, fw, feverH - 4, 999);
        ctx.fill();
      }
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 10px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.fillText(state.feverActive ? "🔥 FEVER x2 ACTIVE!" : `🔥 FEVER ${Math.round(state.feverMeter)}%`, CENTER_X, fy + feverH / 2 + 0.5);
      ctx.restore();
    }

    // Mechanical bowling alley pinsetter sweep bar descending & lifting on fresh rack!
    drawPinsetterGate(state) {
      if (!state.pinsetterTimer || state.pinsetterTimer <= 0 || state.reducedMotion) return;
      const ctx = this.ctx;
      const total = GAME.PINSETTER_DURATION_SEC;
      const p = 1 - state.pinsetterTimer / total; // 0 -> 1
      // Smooth drop (0..0.42), brief hold (0.42..0.58), smooth retract (0.58..1.0)
      let depth = 0;
      if (p < 0.42) depth = Math.sin((p / 0.42) * Math.PI * 0.5);
      else if (p < 0.58) depth = 1;
      else depth = Math.cos(((p - 0.58) / 0.42) * Math.PI * 0.5);

      const deckTop = project(0, 0.96).y;
      const deckFront = project(0, 0.58).y;
      const barY = deckTop - 72 + depth * (deckFront - deckTop + 32);
      const barHalfW = project(1.06, 0.68).x - CENTER_X;

      ctx.save();
      // Vertical pneumatic pistons
      ctx.fillStyle = "#3a4569";
      ctx.fillRect(CENTER_X - barHalfW * 0.72, 92, 10, Math.max(0, barY - 92));
      ctx.fillRect(CENTER_X + barHalfW * 0.72 - 10, 92, 10, Math.max(0, barY - 92));

      // Main neon-trimmed mechanical pinsetter sweep gate
      const gateGrad = ctx.createLinearGradient(0, barY - 24, 0, barY + 14);
      gateGrad.addColorStop(0, "#2f395e");
      gateGrad.addColorStop(1, "#161c33");
      ctx.fillStyle = gateGrad;
      ctx.strokeStyle = "#38e8ff";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(CENTER_X - barHalfW, barY - 22, barHalfW * 2, 34, 8);
      ctx.fill();
      ctx.stroke();

      // Caution/arcade stripes on sweep bar
      ctx.fillStyle = "#ffd23f";
      ctx.font = "900 13px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`🎳 RACK ${state.rack} PINSETTER`, CENTER_X, barY - 5);
      ctx.restore();
    }

    // Expanding impact shockwaves & fluttering 3D celebration confetti
    drawShockwavesAndConfetti(state) {
      const ctx = this.ctx;
      if (state.shockwaves) {
        for (const sw of state.shockwaves) {
          const p = project(sw.x, sw.y, 0.02);
          const progress = 1 - sw.life / sw.maxLife;
          const rad = (14 + progress * 72 * sw.scale) * p.scale;
          const alpha = clamp(sw.life / sw.maxLife, 0, 1) * 0.8;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = sw.color;
          ctx.lineWidth = Math.max(1.5, (1 - progress) * 5);
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, rad, rad * 0.48, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      if (state.confetti) {
        for (const cf of state.confetti) {
          const alpha = clamp(cf.life / cf.maxLife, 0, 1);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(cf.x, cf.y);
          ctx.rotate(cf.rot);
          ctx.scale(1, Math.cos(cf.flip));
          ctx.fillStyle = cf.color;
          ctx.fillRect(-cf.w / 2, -cf.h / 2, cf.w, cf.h);
          ctx.restore();
        }
      }
    }

    // Mario Kart-style 3-2-1-BOWL countdown overlay
    drawCountdown(state) {
      if (state.phase !== "COUNTDOWN") return;
      const ctx = this.ctx;
      const isGo = state.countdownStage <= 0;
      const label = isGo ? "BOWL!" : String(state.countdownStage);
      const color = isGo ? "#66f598" : state.countdownStage === 1 ? "#ffd23f" : "#38e8ff";

      ctx.save();
      ctx.fillStyle = "rgba(8, 12, 26, 0.42)";
      ctx.fillRect(0, 0, W, H);

      const pulse = 1 + Math.sin((1 - state.countdownTimer / GAME.COUNTDOWN_STEP_SEC) * Math.PI) * 0.16;
      ctx.translate(CENTER_X, H * 0.44);
      ctx.scale(state.reducedMotion ? 1 : pulse, state.reducedMotion ? 1 : pulse);

      ctx.font = `900 ${isGo ? 64 : 88}px Pretendard, 'Malgun Gothic', sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 8;
      ctx.strokeStyle = "rgba(10, 14, 28, 0.9)";
      ctx.strokeText(label, 0, 0);
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = state.reducedMotion ? 4 : 24;
      ctx.fillText(label, 0, 0);

      ctx.shadowBlur = 0;
      ctx.font = "700 15px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.fillStyle = "#eef4ff";
      const isKo = I18n && I18n.getLang() === "ko";
      ctx.fillText(
        isGo
          ? (isKo ? "지금 조준해서 투구하세요!" : "AIM & THROW NOW!")
          : (isKo ? "곧 투구가 시작됩니다..." : "GET READY TO ROLL..."),
        0,
        56
      );
      ctx.restore();
    }

    // Rocket League-style dramatic slow-mo instant replay letterbox & badge
    drawSlowMoOverlay(state) {
      if (state.slowMoTimer <= 0 || state.reducedMotion) return;
      const ctx = this.ctx;
      ctx.save();
      ctx.fillStyle = "rgba(6, 10, 22, 0.62)";
      ctx.fillRect(0, 0, W, 34);
      ctx.fillRect(0, H - 34, W, 34);

      ctx.fillStyle = "#ff5678";
      ctx.beginPath();
      ctx.roundRect(W - 148, 44, 130, 28, 999);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.font = "900 12px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("🎬 SLOW-MO", W - 83, 58);
      ctx.restore();
    }

    drawParticlesAndPopups(state) {
      const ctx = this.ctx;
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

    drawBanner(state) {
      if (!state.banner) return;
      const ctx = this.ctx;
      const b = state.banner;
      const t = 1 - b.timer / b.duration;
      const alpha = t < 0.12 ? t / 0.12 : t > 0.8 ? (1 - t) / 0.2 : 1;
      const popScale = state.reducedMotion ? 1 : t < 0.14 ? 0.78 + (t / 0.14) * 0.26 : 1.0;

      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.translate(CENTER_X, H * 0.42);
      ctx.scale(popScale, popScale);

      ctx.fillStyle = "rgba(12, 16, 34, 0.88)";
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 3;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = state.reducedMotion ? 4 : 22;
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

    // Adorable sideline mascot characters cheering beside both sides of the bowling lane!
    drawCheeringMascots(state) {
      const ctx = this.ctx;
      const mascots = [
        { side: -1, y: 0.82, kind: "chick", body: "#ffe066", ear: "#ffbe3b", pom: "#ff5678", phase: 0.0, cheer: "화이팅!" },
        { side: -1, y: 0.56, kind: "bunny", body: "#ffffff", ear: "#ffb3c6", pom: "#38e8ff", phase: 1.4, cheer: "가자!!" },
        { side: -1, y: 0.3, kind: "cat", body: "#ffd6a5", ear: "#ff9f68", pom: "#ffd23f", phase: 2.8, cheer: "멋져!" },
        { side: 1, y: 0.82, kind: "panda", body: "#ffffff", ear: "#25293e", pom: "#66f598", phase: 0.7, cheer: "최고야!" },
        { side: 1, y: 0.56, kind: "puppy", body: "#f7e1c3", ear: "#a97142", pom: "#ff6b8b", phase: 2.1, cheer: "스트라이크!" },
        { side: 1, y: 0.3, kind: "bear", body: "#e0a96d", ear: "#b57c43", pom: "#38e8ff", phase: 3.5, cheer: "응원해!" },
      ];

      const isCelebrating =
        state.throwKnocked >= 3 ||
        (state.banner && (state.banner.text.includes("STRIKE") || state.banner.text.includes("CLEAR")));
      const isSympathetic = state.hadGutter || (state.banner && state.banner.text.includes("MISS"));
      const isCharging = state.phase === "CHARGING";
      const isRolling = state.phase === "ROLLING";

      mascots.forEach((m, idx) => {
        const edgePt = project(m.side * CANVAS.GUTTER_OUTER, m.y, 0);
        const cx = clamp(edgePt.x + m.side * (36 * edgePt.scale + 16), 28, W - 28);
        const cy = edgePt.y;
        const s = clamp(edgePt.scale * 1.05, 0.78, 1.05);

        const tempo = isCelebrating ? 13 : isCharging ? 10 : isRolling ? 8.5 : 4.2;
        const rawHop = state.reducedMotion ? 0 : Math.abs(Math.sin(state.time * tempo + m.phase));
        const jumpPx = rawHop * (isCelebrating ? 18 : isCharging ? 10 : isSympathetic ? 2 : 5) * s;
        const sway = state.reducedMotion ? 0 : Math.sin(state.time * tempo * 0.7 + m.phase) * (isCelebrating ? 0.16 : 0.08);
        const pomWave = state.reducedMotion ? 0 : Math.sin(state.time * (tempo * 1.4) + m.phase);

        ctx.save();

        // Cozy sideline floor cushion shadow
        ctx.fillStyle = "rgba(7, 10, 22, 0.45)";
        ctx.beginPath();
        ctx.ellipse(cx, cy + 5 * s, 21 * s, 8 * s, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.translate(cx, cy - jumpPx);
        ctx.rotate(sway);

        const r = 17 * s;

        // Cute round chibi torso
        ctx.fillStyle = m.body;
        ctx.strokeStyle = "#1a2038";
        ctx.lineWidth = Math.max(1.5, 2 * s);
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.35, r * 0.85, r * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Cheerleader outfit scarf/stripe
        ctx.fillStyle = m.pom;
        ctx.beginPath();
        ctx.roundRect(-r * 0.65, -r * 0.58, r * 1.3, r * 0.34, 4 * s);
        ctx.fill();

        // Cute ears behind head
        const headY = -r * 1.38;
        if (m.kind === "bunny") {
          [-0.45, 0.45].forEach((dir) => {
            ctx.fillStyle = m.body;
            ctx.beginPath();
            ctx.ellipse(dir * r, headY - r * 0.95, r * 0.28, r * 0.68, dir * 0.18, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = m.ear;
            ctx.beginPath();
            ctx.ellipse(dir * r, headY - r * 0.92, r * 0.14, r * 0.42, dir * 0.18, 0, Math.PI * 2);
            ctx.fill();
          });
        } else if (m.kind === "cat") {
          [-1, 1].forEach((dir) => {
            ctx.fillStyle = m.body;
            ctx.beginPath();
            ctx.moveTo(dir * r * 0.25, headY - r * 0.75);
            ctx.lineTo(dir * r * 0.88, headY - r * 1.25);
            ctx.lineTo(dir * r * 0.85, headY - r * 0.35);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          });
        } else if (m.kind === "puppy") {
          [-1, 1].forEach((dir) => {
            ctx.fillStyle = m.ear;
            ctx.beginPath();
            ctx.ellipse(dir * r * 0.92, headY + r * 0.05, r * 0.32, r * 0.56, dir * 0.25, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          });
        } else if (m.kind === "panda" || m.kind === "bear") {
          [-1, 1].forEach((dir) => {
            ctx.fillStyle = m.ear;
            ctx.beginPath();
            ctx.arc(dir * r * 0.72, headY - r * 0.72, r * 0.36, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          });
        } else if (m.kind === "chick") {
          // Cute little head tuft feather
          ctx.fillStyle = m.ear;
          ctx.beginPath();
          ctx.ellipse(0, headY - r * 1.05, r * 0.18, r * 0.32, 0.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Chibi head
        ctx.fillStyle = m.body;
        ctx.beginPath();
        ctx.arc(0, headY, r * 0.96, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Panda eye patches
        if (m.kind === "panda") {
          ctx.fillStyle = "#25293e";
          ctx.beginPath();
          ctx.ellipse(-r * 0.34, headY - r * 0.04, r * 0.26, r * 0.2, -0.25, 0, Math.PI * 2);
          ctx.ellipse(r * 0.34, headY - r * 0.04, r * 0.26, r * 0.2, 0.25, 0, Math.PI * 2);
          ctx.fill();
        }

        // Eyes (happy ^ ^ when celebrating, sparkling dots normally, worried when gutter)
        if (isCelebrating) {
          ctx.strokeStyle = m.kind === "panda" ? "#ffffff" : "#181d33";
          ctx.lineWidth = Math.max(1.6, 2.2 * s);
          [-r * 0.34, r * 0.34].forEach((ex) => {
            ctx.beginPath();
            ctx.arc(ex, headY + r * 0.04, r * 0.18, Math.PI * 1.15, Math.PI * 1.85);
            ctx.stroke();
          });
        } else {
          const lookX = -m.side * 1.5 * s;
          [-r * 0.34, r * 0.34].forEach((ex) => {
            ctx.fillStyle = m.kind === "panda" ? "#ffffff" : "#181d33";
            ctx.beginPath();
            ctx.arc(ex + lookX, headY - r * 0.04, r * 0.13, 0, Math.PI * 2);
            ctx.fill();
            // Cute eye sparkle
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.arc(ex + lookX - r * 0.04, headY - r * 0.09, r * 0.05, 0, Math.PI * 2);
            ctx.fill();
          });
        }

        // Rosy blush cheeks
        ctx.fillStyle = "rgba(255, 118, 150, 0.45)";
        ctx.beginPath();
        ctx.ellipse(-r * 0.56, headY + r * 0.22, r * 0.2, r * 0.12, 0, 0, Math.PI * 2);
        ctx.ellipse(r * 0.56, headY + r * 0.22, r * 0.2, r * 0.12, 0, 0, Math.PI * 2);
        ctx.fill();

        // Beak or cute smile
        if (m.kind === "chick") {
          ctx.fillStyle = "#ff922b";
          ctx.beginPath();
          ctx.moveTo(-r * 0.18, headY + r * 0.12);
          ctx.lineTo(r * 0.18, headY + r * 0.12);
          ctx.lineTo(0, headY + r * 0.36);
          ctx.closePath();
          ctx.fill();
        } else if (isCelebrating) {
          ctx.fillStyle = "#ff5678";
          ctx.beginPath();
          ctx.arc(0, headY + r * 0.22, r * 0.22, 0, Math.PI);
          ctx.fill();
        } else if (isSympathetic) {
          ctx.strokeStyle = "#181d33";
          ctx.lineWidth = 1.5 * s;
          ctx.beginPath();
          ctx.arc(0, headY + r * 0.36, r * 0.16, Math.PI * 1.15, Math.PI * 1.85);
          ctx.stroke();
        } else {
          ctx.strokeStyle = "#181d33";
          ctx.lineWidth = 1.6 * s;
          ctx.beginPath();
          ctx.arc(0, headY + r * 0.2, r * 0.18, 0.15, Math.PI - 0.15);
          ctx.stroke();
        }

        // Waving fluffy cheerleader pom-poms!
        const armLift = isCelebrating ? -r * 1.55 : isCharging ? -r * 1.25 : -r * 0.72;
        [-1, 1].forEach((dir) => {
          const px = dir * r * 1.08;
          const py = armLift + dir * pomWave * (isCelebrating ? 7 : 4.5) * s;

          // Little arm
          ctx.strokeStyle = "#1a2038";
          ctx.lineWidth = Math.max(2, 2.6 * s);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(dir * r * 0.62, -r * 0.45);
          ctx.lineTo(px, py);
          ctx.stroke();

          // Fluffy pom-pom cluster
          ctx.fillStyle = m.pom;
          const pr = r * (isCelebrating ? 0.52 : 0.42);
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
          ctx.beginPath();
          ctx.arc(px - pr * 0.28, py - pr * 0.28, pr * 0.32, 0, Math.PI * 2);
          ctx.fill();
        });

        // Celebration floating heart/star + cheer bubble on front/active mascots!
        const showCheerBubble =
          (isCelebrating && (idx === 0 || idx === 3)) ||
          (isSympathetic && idx === 1) ||
          (isCharging && idx === 4) ||
          (!isCelebrating && !isSympathetic && state.phase === "AIMING" && Math.floor(state.time * 0.6) % 6 === idx);

        if (showCheerBubble) {
          const mLoc = I18n && I18n.getBundle().mascots;
          const label = isCelebrating
            ? (mLoc ? (idx === 0 ? mLoc.celebrate[0] : mLoc.celebrate[1]) : (idx === 0 ? "AWESOME!!" : "INSANE!!"))
            : isSympathetic
            ? (mLoc ? mLoc.sympathy[0] : "NEXT ONE!")
            : isCharging
            ? (mLoc ? mLoc.charge[0] : "SEND IT!!")
            : (mLoc && mLoc.cheers[idx] ? mLoc.cheers[idx] : m.cheer);
          const bx = -m.side * 6 * s;
          const by = headY - r * 1.65;
          ctx.font = `800 ${Math.round(11 * s)}px Pretendard, 'Malgun Gothic', sans-serif`;
          const tw = ctx.measureText(label).width;
          const bw = tw + 12;
          const bh = 20;

          ctx.fillStyle = isCelebrating ? "#ffd23f" : "rgba(255, 255, 255, 0.94)";
          ctx.strokeStyle = m.pom;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.roundRect(bx - bw / 2, by - bh / 2, bw, bh, 8);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = "#14192e";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(label, bx, by + 0.5);
        }

        ctx.restore();
      });
    }

    drawIntroCinematicOverlay(state) {
      if (state.phase !== "TITLE" || !state.introMeta || !state.introMeta.active) return;
      const ctx = this.ctx;
      const m = state.introMeta;

      ctx.save();

      // Subtle cinema vignette & top letterbox bar
      ctx.fillStyle = "rgba(6, 9, 20, 0.88)";
      ctx.fillRect(0, 0, W, 44);

      // 4-segment trailer timeline bar at very top
      const segGap = 6;
      const padX = 16;
      const segW = (W - padX * 2 - segGap * (m.sceneCount - 1)) / m.sceneCount;
      for (let i = 0; i < m.sceneCount; i++) {
        const sx = padX + i * (segW + segGap);
        ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
        ctx.beginPath();
        ctx.roundRect(sx, 8, segW, 4, 2);
        ctx.fill();

        const fillRatio = i < m.sceneIndex ? 1 : i === m.sceneIndex ? m.sceneProgress : 0;
        if (fillRatio > 0) {
          ctx.fillStyle = i === m.sceneIndex ? m.accent : "rgba(255, 255, 255, 0.72)";
          ctx.beginPath();
          ctx.roundRect(sx, 8, segW * fillRatio, 4, 2);
          ctx.fill();
        }
      }

      // LIVE TRAILER pulsing indicator (left) & Chapter Badge (right)
      const dotPulse = state.reducedMotion ? 1 : 0.45 + 0.55 * Math.sin(state.time * 7);
      ctx.fillStyle = `rgba(255, 86, 120, ${dotPulse})`;
      ctx.beginPath();
      ctx.arc(24, 28, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#eaf4ff";
      ctx.font = "900 11px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("LIVE IN-GAME TRAILER", 34, 28.5);

      ctx.fillStyle = m.accent;
      ctx.textAlign = "right";
      ctx.fillText(m.badge, W - 16, 28.5);

      // Kinetic Trailer Feature Caption Card positioned cleanly above pin deck
      const capY = 92;
      const capAlpha = clamp(m.fadeAlpha, 0, 1);
      ctx.globalAlpha = capAlpha;

      ctx.fillStyle = "rgba(9, 13, 28, 0.82)";
      ctx.strokeStyle = m.accent;
      ctx.lineWidth = 2;
      ctx.shadowColor = m.accent;
      ctx.shadowBlur = state.reducedMotion ? 3 : 16;
      ctx.beginPath();
      ctx.roundRect(CENTER_X - 275, capY - 34, 550, 68, 16);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle = "#ffffff";
      ctx.font = "900 22px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(m.title, CENTER_X, capY - 9);

      ctx.fillStyle = "#cfe2ff";
      ctx.font = "700 13px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.fillText(m.sub, CENTER_X, capY + 16);

      // Smooth dark scene crossfade curtain
      ctx.globalAlpha = 1;
      if (m.fadeAlpha < 0.99 && !state.reducedMotion) {
        ctx.fillStyle = `rgba(6, 9, 20, ${(1 - m.fadeAlpha) * 0.65})`;
        ctx.fillRect(0, 44, W, H - 44);
      }

      ctx.restore();
    }

    render(state) {
      this.syncResolution();
      const ctx = this.ctx;
      ctx.save();

      // Dynamic camera zoom & pan during Live Intro Cinematic OR Boss KO / Strike zoom punch
      const introCam = state.phase === "TITLE" && state.introMeta && !state.reducedMotion ? state.introMeta : null;
      if (introCam) {
        const z = introCam.zoom || 1;
        ctx.translate(CENTER_X, H * 0.42 + (introCam.panY || 0));
        ctx.scale(z, z);
        ctx.translate(-CENTER_X, -H * 0.42);
      } else if (state.zoomPunch > 0.001 && !state.reducedMotion) {
        const zp = 1 + state.zoomPunch;
        ctx.translate(CENTER_X, H * 0.45);
        ctx.scale(zp, zp);
        ctx.translate(-CENTER_X, -H * 0.45);
      }

      // Screen shake (greatly reduced / suppressed when prefers-reduced-motion is active)
      if (state.shakeTime > 0 && !state.reducedMotion) {
        const mag = state.shakeMag * (state.shakeTime / 0.24);
        ctx.translate(randRange(-mag, mag), randRange(-mag, mag));
      }

      this.drawBackgroundAndLane(state);
      this.drawCheeringMascots(state);
      this.drawLaneGadgets(state);
      this.drawAimGuide(state);
      this.drawShieldPickup(state);
      this.drawBallTrail(state);

      // Depth-sort pins and ball (farther y drawn first)
      const drawList = [];
      for (const pin of state.pins) {
        drawList.push({ y: pin.y, kind: "pin", obj: pin });
      }
      if (state.ball) {
        drawList.push({ y: state.ball.y, kind: "ball", obj: state.ball });
      }
      drawList.sort((a, b) => b.y - a.y);

      for (const item of drawList) {
        if (item.kind === "pin") this.drawPin(state, item.obj);
        else this.drawBall(state);
      }

      this.drawTouchOffsetGuide(state);
      this.drawShockwavesAndConfetti(state);
      this.drawParticlesAndPopups(state);
      this.drawPinsetterGate(state);
      this.drawBanner(state);
      this.drawTopProgressBar(state);
      this.drawCountdown(state);
      this.drawSlowMoOverlay(state);

      ctx.restore();

      // Render crisp non-zoomed widescreen cinema HUD & caption overlay on top of camera
      this.drawIntroCinematicOverlay(state);
    }
  }

  return Renderer;
});
