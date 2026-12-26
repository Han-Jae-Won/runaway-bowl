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

    return {
      bestScore,
      soundEnabled,
      speedPreset,
      ballSkin,
      stressFreeMode,
      pinFaceData,
      pinFaceTarget,
    };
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
    saveBestScore,
    saveSoundEnabled,
    saveSpeedPreset,
    saveBallSkin,
    saveStressFreeMode,
    savePinFace,
  };
});
