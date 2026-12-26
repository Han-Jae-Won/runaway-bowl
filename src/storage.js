// Safe localStorage persistence helper for RUNAWAY BOWL
(function (root, factory) {
  const exported = factory(root.RunawayConfig || (typeof require !== "undefined" ? require("./config.js") : null));
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  root.RunawayStorage = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config) {
  const KEYS = Config.STORAGE_KEYS;

  function getStore(customStore) {
    if (customStore) return customStore;
    try {
      return typeof localStorage !== "undefined" ? localStorage : null;
    } catch (_) {
      return null;
    }
  }

  function safeGet(key, fallback, customStore) {
    const store = getStore(customStore);
    if (!store) return fallback;
    try {
      const val = store.getItem(key);
      return val === null || val === undefined ? fallback : val;
    } catch (_) {
      return fallback;
    }
  }

  function safeSet(key, value, customStore) {
    const store = getStore(customStore);
    if (!store) return false;
    try {
      if (value === null || value === undefined) {
        store.removeItem(key);
      } else {
        store.setItem(key, String(value));
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function loadSettings(customStore) {
    const rawBest = parseInt(safeGet(KEYS.BEST_SCORE, "0", customStore), 10);
    const bestScore = Number.isFinite(rawBest) && rawBest > 0 ? rawBest : 0;

    const rawSound = safeGet(KEYS.SOUND_ENABLED, "true", customStore);
    const soundEnabled = rawSound !== "false";

    const rawSpeed = safeGet(KEYS.SPEED_PRESET, "normal", customStore);
    const speedPreset = Config.SPEED_PRESETS[rawSpeed] ? rawSpeed : "normal";

    const rawSkin = safeGet(KEYS.BALL_SKIN, "neonBlue", customStore);
    const ballSkin = Config.BALL_SKINS[rawSkin] ? rawSkin : "neonBlue";

    const rawStress = safeGet(KEYS.STRESS_FREE, "false", customStore);
    const stressFreeMode = rawStress === "true";

    const pinFaceData = safeGet(KEYS.PIN_FACE_DATA, "", customStore) || "";
    const rawFaceTarget = safeGet(KEYS.PIN_FACE_TARGET, "all", customStore);
    const pinFaceTarget = rawFaceTarget === "heavy" ? "heavy" : "all";
    const pinFacePreset = safeGet(KEYS.PIN_FACE_PRESET, "default", customStore) || "default";
    const topScores = loadTopScores(customStore);

    return {
      bestScore,
      soundEnabled,
      speedPreset,
      ballSkin,
      stressFreeMode,
      pinFaceData,
      pinFaceTarget,
      pinFacePreset,
      topScores,
    };
  }

  function loadTopScores(customStore) {
    const raw = safeGet(KEYS.TOP_SCORES, "[]", customStore);
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((item) => item && Number.isFinite(Number(item.score)))
        .slice(0, Config.GAME.TOP_SCORES_LIMIT);
    } catch (_) {
      return [];
    }
  }

  function recordTopScore(entry, customStore) {
    const existing = loadTopScores(customStore);
    const cleanEntry = {
      score: Math.max(0, Math.floor(Number(entry.score) || 0)),
      rank: String(entry.rank || "C"),
      pins: Math.max(0, Math.floor(Number(entry.pins) || 0)),
      strikes: Math.max(0, Math.floor(Number(entry.strikes) || 0)),
      mode: entry.stressFreeMode ? "고정" : "도망",
      date: entry.date || new Date().toLocaleDateString("ko-KR", { month: "numeric", day: "numeric" }),
    };
    const next = existing
      .concat([cleanEntry])
      .sort((a, b) => b.score - a.score)
      .slice(0, Config.GAME.TOP_SCORES_LIMIT);
    safeSet(KEYS.TOP_SCORES, JSON.stringify(next), customStore);
    return next;
  }

  function savePinFacePreset(presetId, customStore) {
    return safeSet(KEYS.PIN_FACE_PRESET, presetId || "default", customStore);
  }

  function saveBestScore(score, customStore) {
    const clean = Math.max(0, Math.floor(Number(score) || 0));
    return safeSet(KEYS.BEST_SCORE, clean, customStore);
  }

  function saveSoundEnabled(enabled, customStore) {
    return safeSet(KEYS.SOUND_ENABLED, enabled ? "true" : "false", customStore);
  }

  function saveSpeedPreset(speedId, customStore) {
    if (!Config.SPEED_PRESETS[speedId]) return false;
    return safeSet(KEYS.SPEED_PRESET, speedId, customStore);
  }

  function saveBallSkin(skinId, customStore) {
    if (!Config.BALL_SKINS[skinId]) return false;
    return safeSet(KEYS.BALL_SKIN, skinId, customStore);
  }

  function saveStressFreeMode(enabled, customStore) {
    return safeSet(KEYS.STRESS_FREE, enabled ? "true" : "false", customStore);
  }

  function savePinFace(dataUrl, target, customStore) {
    const okTarget = safeSet(KEYS.PIN_FACE_TARGET, target === "heavy" ? "heavy" : "all", customStore);
    if (!dataUrl) {
      safeSet(KEYS.PIN_FACE_DATA, null, customStore);
      return okTarget;
    }
    return safeSet(KEYS.PIN_FACE_DATA, dataUrl, customStore);
  }

  return {
    loadSettings,
    loadTopScores,
    recordTopScore,
    saveBestScore,
    saveSoundEnabled,
    saveSpeedPreset,
    saveBallSkin,
    saveStressFreeMode,
    savePinFace,
    savePinFacePreset,
  };
});
