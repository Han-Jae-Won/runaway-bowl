// Neon Arcade Result Share Card (PNG) generator with Web Share API & direct download
(function (root, factory) {
  const Config = root.RunawayConfig || (typeof require !== "undefined" ? require("./config.js") : null);
  const Rules = root.RunawayRules || (typeof require !== "undefined" ? require("./rules.js") : null);
  const exported = factory(Config, Rules);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  root.RunawayShareCard = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config, Rules) {
  function renderResultCardCanvas(state) {
    const W = 1080;
    const H = 1350;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const rankInfo = Rules.evaluateRank(state.score, state.strikes);

    // Rich neon bowling alley poster background
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#191c3a");
    bg.addColorStop(0.5, "#11162c");
    bg.addColorStop(1, "#090c18");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle radial spotlight glow
    const glow = ctx.createRadialGradient(W / 2, 340, 40, W / 2, 340, 520);
    glow.addColorStop(0, "rgba(56, 232, 255, 0.22)");
    glow.addColorStop(0.55, "rgba(255, 86, 120, 0.08)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Outer neon border frame
    ctx.strokeStyle = "rgba(56, 232, 255, 0.55)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(42, 42, W - 84, H - 84, 38);
    ctx.stroke();

    // Header badge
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
    ctx.font = "900 54px Pretendard, 'Malgun Gothic', sans-serif";
    ctx.fillText("도망가는 볼링핀 결과표", W / 2, 200);

    // Big glowing Rank Badge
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
      ctx.fillText("🏆 NEW BEST RECORD!", W / 2, 488);
    }

    ctx.fillStyle = "#ffffff";
    ctx.font = "900 42px Pretendard, 'Malgun Gothic', sans-serif";
    ctx.fillText(rankInfo.title, W / 2, state.newBestAchieved ? 544 : 514);

    // Big Score Box
    ctx.fillStyle = "rgba(9, 13, 28, 0.78)";
    ctx.strokeStyle = "rgba(56, 232, 255, 0.45)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(100, 588, W - 200, 152, 28);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#a6b0cf";
    ctx.font = "700 24px Pretendard, 'Malgun Gothic', sans-serif";
    ctx.fillText("FINAL SCORE", W / 2, 628);

    ctx.fillStyle = "#38e8ff";
    ctx.font = "900 80px Pretendard, 'Malgun Gothic', sans-serif";
    ctx.fillText(state.score.toLocaleString(), W / 2, 694);

    // 5-Throw Strip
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
      ctx.fillText(`${i + 1}구`, sx + slotW / 2, 796);
      ctx.fillStyle = res && res.tag === "X" ? "#ffd23f" : "#ffffff";
      ctx.font = "900 34px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.fillText(res ? res.label : "-", sx + slotW / 2, 836);
    });

    // 4 Key Stats Grid
    const stats = [
      { label: "쓰러뜨린 핀", val: `${state.totalPinsKnocked}개` },
      { label: "스트라이크 / 올클리어", val: `${state.strikes} / ${state.clears}` },
      { label: "최고 연쇄 콤보", val: `${state.bestCombo}연쇄` },
      { label: "최고 기록", val: state.bestScore.toLocaleString() },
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

    // Unlocked achievements strip
    const badges = (state.unlockedAchievements || [])
      .map((id) => Config.ACHIEVEMENTS[id])
      .filter(Boolean)
      .slice(0, 4);

    if (badges.length > 0) {
      ctx.fillStyle = "#ffd23f";
      ctx.font = "800 24px Pretendard, 'Malgun Gothic', sans-serif";
      const badgeText = badges.map((b) => `${b.icon} ${b.title}`).join("   ·   ");
      ctx.fillText(badgeText, W / 2, 1185);
    } else {
      ctx.fillStyle = "#a6b0cf";
      ctx.font = "700 24px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.fillText(state.stressFreeMode ? "🧘 스트레스 해소 모드 플레이" : "🌀 도망핀 챌린지 플레이", W / 2, 1185);
    }

    // Play URL footer
    ctx.fillStyle = "#8a96ba";
    ctx.font = "700 24px Pretendard, 'Malgun Gothic', sans-serif";
    ctx.fillText("지금 도전하기 👉 runaway-bowl.vercel.app", W / 2, 1255);

    return canvas;
  }

  async function shareOrDownloadResultCard(state) {
    const canvas = renderResultCardCanvas(state);
    const filename = `runaway-bowl-${state.score}.png`;

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return "error";

    // Prefer native Web Share API with image file on supported mobile browsers
    try {
      if (typeof File !== "undefined" && navigator.share && navigator.canShare) {
        const file = new File([blob], filename, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: "도망가는 볼링핀 | RUNAWAY BOWL",
            text: `🎳 도망가는 볼링핀에서 ${state.score.toLocaleString()}점 달성! 도전해 보세요!`,
            files: [file],
          });
          return "shared";
        }
      }
    } catch (err) {
      if (err && err.name === "AbortError") return "cancelled";
    }

    // Direct PNG download fallback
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
