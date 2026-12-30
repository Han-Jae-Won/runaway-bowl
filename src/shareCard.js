// Neon Arcade Result Share Card (PNG) generator with Web Share API & direct download (EN/KO bilingual)
(function (root, factory) {
  const Config = root.RunawayConfig || (typeof require !== "undefined" ? require("./config.js") : null);
  const Rules = root.RunawayRules || (typeof require !== "undefined" ? require("./rules.js") : null);
  const I18n = root.RunawayI18n || (typeof require !== "undefined" ? require("./i18n.js") : null);
  const exported = factory(Config, Rules, I18n);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  root.RunawayShareCard = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config, Rules, I18n) {
  function tr(key, ...args) {
    return I18n ? I18n.t(key, ...args) : key;
  }

  function renderResultCardCanvas(state) {
    const W = 1080;
    const H = 1350;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const rankInfo = Rules.evaluateRank(state.score, state.strikes);

    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#191c3a");
    bg.addColorStop(0.5, "#11162c");
    bg.addColorStop(1, "#090c18");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W / 2, 340, 40, W / 2, 340, 520);
    glow.addColorStop(0, "rgba(56, 232, 255, 0.22)");
    glow.addColorStop(0.55, "rgba(255, 86, 120, 0.08)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(56, 232, 255, 0.55)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(42, 42, W - 84, H - 84, 38);
    ctx.stroke();

    ctx.fillStyle = "#ff5678";
    ctx.beginPath();
    ctx.roundRect(W / 2 - 200, 92, 400, 54, 999);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 28px Pretendard, 'Malgun Gothic', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("🎳 RUNAWAY BOWL", W / 2, 119);

    ctx.fillStyle = "#eaf4ff";
    ctx.font = "900 46px Pretendard, 'Malgun Gothic', sans-serif";
    ctx.fillText(tr("shareTitle"), W / 2, 200);

    const rankColors = {
      S: ["#ffe066", "#ff8a00"],
      A: ["#38e8ff", "#0077ff"],
      B: ["#66f598", "#16a34a"],
      C: ["#a6b0cf", "#64748b"],
    };
    const [rc1, rc2] = rankColors[rankInfo.rank] || rankColors.C;
    const rg = ctx.createLinearGradient(W / 2 - 90, 265, W / 2 + 90, 445);
    rg.addColorStop(0, rc1);
    rg.addColorStop(1, rc2);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.roundRect(W / 2 - 92, 265, 184, 184, 42);
    ctx.fill();

    ctx.fillStyle = "#0d1224";
    ctx.font = "900 118px Pretendard, 'Malgun Gothic', sans-serif";
    ctx.fillText(rankInfo.rank, W / 2, 362);

    if (state.newBestAchieved) {
      ctx.fillStyle = "#ffd23f";
      ctx.font = "900 30px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.fillText(tr("newBestPill"), W / 2, 488);
    }

    ctx.fillStyle = "#ffffff";
    ctx.font = "900 38px Pretendard, 'Malgun Gothic', sans-serif";
    ctx.fillText(rankInfo.title, W / 2, state.newBestAchieved ? 544 : 514);

    ctx.fillStyle = "rgba(9, 13, 28, 0.78)";
    ctx.strokeStyle = "rgba(56, 232, 255, 0.45)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(100, 588, W - 200, 152, 28);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#a6b0cf";
    ctx.font = "700 24px Pretendard, 'Malgun Gothic', sans-serif";
    ctx.fillText(tr("finalScore").toUpperCase(), W / 2, 628);

    ctx.fillStyle = "#38e8ff";
    ctx.font = "900 80px Pretendard, 'Malgun Gothic', sans-serif";
    ctx.fillText(state.score.toLocaleString(), W / 2, 694);

    const slotW = 160;
    const gap = 16;
    const totalTrackW = slotW * 5 + gap * 4;
    const startX = (W - totalTrackW) / 2;
    state.throwResults.forEach((res, i) => {
      const sx = startX + i * (slotW + gap);
      ctx.fillStyle = res && res.tag === "X" ? "rgba(255, 190, 59, 0.2)" : "rgba(18, 24, 46, 0.9)";
      ctx.strokeStyle = res && res.tag === "X" ? "#ffd23f" : "rgba(255, 255, 255, 0.18)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(sx, 768, slotW, 96, 18);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#a6b0cf";
      ctx.font = "700 20px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.fillText(tr("throwSlot", i + 1), sx + slotW / 2, 796);
      ctx.fillStyle = res && res.tag === "X" ? "#ffd23f" : "#ffffff";
      ctx.font = "900 34px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.fillText(res ? res.label : "-", sx + slotW / 2, 836);
    });

    const stats = [
      { label: tr("finalPins"), val: tr("pinsUnit", state.totalPinsKnocked) },
      { label: tr("finalClears"), val: `${state.strikes} / ${state.clears}` },
      { label: tr("finalCombo"), val: tr("comboUnit", state.bestCombo) },
      { label: tr("finalBest"), val: state.bestScore.toLocaleString() },
    ];
    const boxW = 424;
    const boxH = 110;
    stats.forEach((st, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = 100 + col * (boxW + 32);
      const by = 892 + row * (boxH + 20);
      ctx.fillStyle = "rgba(14, 20, 40, 0.85)";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 20);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#a6b0cf";
      ctx.font = "700 22px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.fillText(st.label, bx + boxW / 2, by + 36);
      ctx.fillStyle = "#66f598";
      ctx.font = "900 36px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.fillText(st.val, bx + boxW / 2, by + 78);
    });

    const badges = (state.unlockedAchievements || [])
      .map((id) => {
        const base = Config.ACHIEVEMENTS[id];
        if (!base) return null;
        const loc = I18n && I18n.getBundle().achievements && I18n.getBundle().achievements[id];
        return loc ? { ...base, title: loc.title } : base;
      })
      .filter(Boolean)
      .slice(0, 4);

    if (badges.length > 0) {
      ctx.fillStyle = "#ffd23f";
      ctx.font = "800 24px Pretendard, 'Malgun Gothic', sans-serif";
      const badgeText = badges.map((b) => `${b.icon} ${b.title}`).join("   ·   ");
      ctx.fillText(badgeText, W / 2, 1185);
    }

    ctx.fillStyle = "#8a96ba";
    ctx.font = "700 24px Pretendard, 'Malgun Gothic', sans-serif";
    ctx.fillText(tr("shareFooter"), W / 2, 1255);

    return canvas;
  }

  async function shareOrDownloadResultCard(state) {
    const canvas = renderResultCardCanvas(state);
    const filename = `runaway-bowl-${state.score}.png`;

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return "error";

    try {
      if (typeof File !== "undefined" && navigator.share && navigator.canShare) {
        const file = new File([blob], filename, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: "RUNAWAY BOWL",
            text: `🎳 I scored ${state.score.toLocaleString()} pts in RUNAWAY BOWL! Can you catch the fleeing pins?`,
            files: [file],
          });
          return "shared";
        }
      }
    } catch (err) {
      if (err && err.name === "AbortError") return "cancelled";
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return "downloaded";
  }

  return {
    renderResultCardCanvas,
    shareOrDownloadResultCard,
  };
});
