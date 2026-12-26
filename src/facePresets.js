// 1-Click Cartoon Face Presets for instant testing & stress-relief fun (zero external assets needed)
(function (root, factory) {
  const exported = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  root.RunawayFacePresets = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  const PRESET_LIST = [
    { id: "default", label: "기본", emoji: "🎳" },
    { id: "boss", label: "잔소리 부장", emoji: "💼" },
    { id: "imp", label: "얄미운 악동", emoji: "😈" },
    { id: "alien", label: "깐족 외계인", emoji: "👽" },
    { id: "robot", label: "깡통 로봇", emoji: "🤖" },
  ];

  function createPresetFaceDataUrl(presetId) {
    if (typeof document === "undefined" || !presetId || presetId === "default") return "";
    const size = 160;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    const cx = size / 2;
    const cy = size / 2;

    if (presetId === "boss") {
      // Grumpy office boss with glasses, stern eyebrows, hair swoop & moustache!
      const bg = ctx.createRadialGradient(cx - 20, cy - 20, 12, cx, cy, 90);
      bg.addColorStop(0, "#ffe4c4");
      bg.addColorStop(1, "#f2b88b");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, size, size);

      // Combed side-part hair
      ctx.fillStyle = "#2b2d42";
      ctx.beginPath();
      ctx.arc(cx, cy - 18, 74, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffe4c4";
      ctx.beginPath();
      ctx.arc(cx + 12, cy + 4, 62, Math.PI * 1.05, Math.PI * 1.95);
      ctx.fill();

      // Angry V eyebrows
      ctx.strokeStyle = "#1b1f33";
      ctx.lineWidth = 8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(34, 52);
      ctx.lineTo(68, 64);
      ctx.moveTo(126, 52);
      ctx.lineTo(92, 64);
      ctx.stroke();

      // Thick black glasses
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#11162a";
      ctx.lineWidth = 6;
      ctx.fillRect(30, 62, 42, 28);
      ctx.strokeRect(30, 62, 42, 28);
      ctx.fillRect(88, 62, 42, 28);
      ctx.strokeRect(88, 62, 42, 28);
      ctx.beginPath();
      ctx.moveTo(72, 74);
      ctx.lineTo(88, 74);
      ctx.stroke();

      // Pupils
      ctx.fillStyle = "#11162a";
      ctx.beginPath();
      ctx.arc(54, 76, 7, 0, Math.PI * 2);
      ctx.arc(106, 76, 7, 0, Math.PI * 2);
      ctx.fill();

      // Grumpy moustache & frown
      ctx.fillStyle = "#2b2d42";
      ctx.beginPath();
      ctx.ellipse(cx, 110, 32, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#7a1c2e";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, 134, 18, Math.PI * 1.2, Math.PI * 1.8);
      ctx.stroke();
    } else if (presetId === "imp") {
      // Cheeky purple imp grinning mischievously!
      const bg = ctx.createRadialGradient(cx - 18, cy - 18, 10, cx, cy, 90);
      bg.addColorStop(0, "#b983ff");
      bg.addColorStop(1, "#6a28d9");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, size, size);

      // Cute horns
      ctx.fillStyle = "#ff5678";
      ctx.beginPath();
      ctx.moveTo(26, 42);
      ctx.lineTo(44, 6);
      ctx.lineTo(62, 34);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(134, 42);
      ctx.lineTo(116, 6);
      ctx.lineTo(98, 34);
      ctx.closePath();
      ctx.fill();

      // Glowing mischievous eyes
      ctx.fillStyle = "#ffe066";
      ctx.beginPath();
      ctx.ellipse(54, 76, 17, 13, 0.25, 0, Math.PI * 2);
      ctx.ellipse(106, 76, 17, 13, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#14192e";
      ctx.beginPath();
      ctx.arc(56, 76, 6, 0, Math.PI * 2);
      ctx.arc(104, 76, 6, 0, Math.PI * 2);
      ctx.fill();

      // Big cheeky smirk with fang
      ctx.fillStyle = "#1a0933";
      ctx.beginPath();
      ctx.arc(cx, 102, 34, 0.1, Math.PI - 0.1);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(58, 105);
      ctx.lineTo(68, 122);
      ctx.lineTo(76, 105);
      ctx.closePath();
      ctx.fill();
    } else if (presetId === "alien") {
      // Smug neon green alien
      const bg = ctx.createRadialGradient(cx - 18, cy - 18, 10, cx, cy, 90);
      bg.addColorStop(0, "#9bffb0");
      bg.addColorStop(1, "#22b573");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, size, size);

      // Huge glossy black almond alien eyes
      ctx.fillStyle = "#0b132b";
      ctx.beginPath();
      ctx.ellipse(52, 74, 24, 17, 0.38, 0, Math.PI * 2);
      ctx.ellipse(108, 74, 24, 17, -0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(44, 68, 6, 0, Math.PI * 2);
      ctx.arc(100, 68, 6, 0, Math.PI * 2);
      ctx.fill();

      // Smug crooked grin
      ctx.strokeStyle = "#0b132b";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(54, 114);
      ctx.quadraticCurveTo(84, 128, 112, 104);
      ctx.stroke();
    } else if (presetId === "robot") {
      // Retro arcade metallic robot
      const bg = ctx.createLinearGradient(0, 0, size, size);
      bg.addColorStop(0, "#d0d9f0");
      bg.addColorStop(1, "#7988ad");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, size, size);

      // Dark visor screen
      ctx.fillStyle = "#10162c";
      ctx.beginPath();
      ctx.roundRect(22, 48, 116, 46, 14);
      ctx.fill();

      // Glowing cyan LED eyes
      ctx.fillStyle = "#38e8ff";
      ctx.beginPath();
      ctx.arc(54, 71, 12, 0, Math.PI * 2);
      ctx.arc(106, 71, 12, 0, Math.PI * 2);
      ctx.fill();

      // Grille mouth
      ctx.fillStyle = "#1e2747";
      ctx.beginPath();
      ctx.roundRect(42, 108, 76, 24, 8);
      ctx.fill();
      ctx.strokeStyle = "#ffd23f";
      ctx.lineWidth = 3;
      for (let x = 56; x <= 104; x += 16) {
        ctx.beginPath();
        ctx.moveTo(x, 110);
        ctx.lineTo(x, 130);
        ctx.stroke();
      }
    }

    return c.toDataURL("image/png");
  }

  return {
    PRESET_LIST,
    createPresetFaceDataUrl,
  };
});
