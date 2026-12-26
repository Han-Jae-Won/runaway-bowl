// Shared constants, tuning values, themes, and presets for RUNAWAY BOWL
(function (root, factory) {
  const exported = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  root.RunawayConfig = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  const CANVAS = {
    WIDTH: 760,
    HEIGHT: 820,
    CENTER_X: 380,
    LANE_BOTTOM_Y: 724,
    LANE_TOP_Y: 128,
    HALF_W_BOTTOM: 266,
    HALF_W_TOP: 176,
    GUTTER_OUTER: 1.19,
    MAX_DPR: 2,
  };

  const GAME = {
    MAX_THROWS: 5,
    COUNTDOWN_STEP_SEC: 0.42,
    COUNTDOWN_GO_SEC: 0.45,
    SETTLE_DURATION_SEC: 0.85,
    NEXT_THROW_DELAY_MS: 650,
    CLEAR_DELAY_MS: 1250,
    SLOWMO_DURATION_SEC: 0.85,
    SLOWMO_TIME_SCALE: 0.28,
    DEFAULT_GOAL_SCORE: 2000,
    TOUCH_OFFSET_Y: 82,
  };

  const PHYSICS = {
    BALL_RADIUS: 0.088,
    PIN_RADIUS: 0.056,
    HEAVY_PIN_RADIUS: 0.068,
    SPRINTER_PIN_RADIUS: 0.044,
    AIM_LIMIT_X: 0.84,
    AIM_MOVE_SPEED: 1.45,
    CHARGE_MIN: 0.25,
    CHARGE_MAX: 1.0,
    CHARGE_RATE: 1.18,
    SWEET_MIN: 0.78,
    SWEET_MAX: 0.96,
    BALL_BASE_VY: 0.72,
    BALL_POWER_VY: 0.44,
    BALL_SWEET_VY_BONUS: 0.08,
    BALL_MIN_VY: 0.45,
    BALL_DRAG_VY: 0.08,
    STEER_ACCEL: 3.55,
    BALL_MAX_VX: 1.32,
    SPIN_DRAIN_RATE: 0.56,
    LATERAL_GRIP_PER_SEC: 0.42,
    CURVE_FORCE_DAMP_60: 0.82,
    SPIN_X_DAMP_60: 0.9,
    WOBBLE_DAMP_60: 0.85,
    CELEBRATE_DAMP_60: 0.88,
    FALL_SPIN_GROUND_DAMP_60: 0.85,
    GUTTER_THRESHOLD_X: 1.015,
    GUTTER_LANE_X: 1.11,
    NEAR_MISS_EDGE_X: 0.87,
    NEAR_MISS_PIN_MARGIN: 0.052,
    PIT_BACK_Y: 1.07,
    PIN_GRAVITY: 2.35,
    KNOCKED_GRAVITY: 2.65,
    KNOCKED_DRAG_PER_SEC: 0.28,
    SHIELD_RADIUS: 0.072,
    SHIELD_SPAWN_CHANCE: 0.42,
    SPARK_INTERVAL_SEC: 0.024,
  };

  const SCORING = {
    BASE_PIN: 100,
    COMBO_STEP: 30,
    CURVE_BONUS: 35,
    HEAVY_BONUS: 60,
    SPRINTER_BONUS: 80,
    STRIKE_BONUS: 500,
    CLEAR_BONUS: 250,
    NEAR_MISS_EDGE_BONUS: 45,
    NEAR_MISS_PIN_BONUS: 40,
    SHIELD_SAVE_BONUS: 60,
    CURVE_THRESHOLD: 0.16,
    RANK_S_SCORE: 3000,
    RANK_S_STRIKES: 2,
    RANK_A_SCORE: 2000,
    RANK_B_SCORE: 1150,
  };

  const SPEED_PRESETS = {
    slow: {
      id: "slow",
      label: "느리게",
      desc: "여유로운 템포",
      ballSpeedMult: 0.82,
      chargeSpeedMult: 0.78,
      pinSpeedMult: 0.76,
    },
    normal: {
      id: "normal",
      label: "보통",
      desc: "표준 아케이드",
      ballSpeedMult: 1.0,
      chargeSpeedMult: 1.0,
      pinSpeedMult: 1.0,
    },
    fast: {
      id: "fast",
      label: "빠르게",
      desc: "박진감 넘치는 속도",
      ballSpeedMult: 1.24,
      chargeSpeedMult: 1.22,
      pinSpeedMult: 1.22,
    },
  };

  const BALL_SKINS = {
    neonBlue: {
      id: "neonBlue",
      name: "네온 블루",
      swatch: "#38e8ff",
      grad: ["#4865c4", "#171f42", "#090c1c"],
      sweetGrad: ["#5e72ff", "#1f2a7a", "#0c1033"],
      accent: "#38e8ff",
      trail: [56, 232, 255],
      pattern: "classic",
    },
    fireCoral: {
      id: "fireCoral",
      name: "파이어 코랄",
      swatch: "#ff5678",
      grad: ["#ff7b6b", "#9e1c3f", "#2b0916"],
      sweetGrad: ["#ffb84d", "#d62849", "#3b0a18"],
      accent: "#ff6b8b",
      trail: [255, 86, 120],
      pattern: "stripe",
    },
    goldenStar: {
      id: "goldenStar",
      name: "골든 스타",
      swatch: "#ffd23f",
      grad: ["#ffe680", "#b87414", "#362004"],
      sweetGrad: ["#fff3b0", "#e69500", "#422703"],
      accent: "#ffd23f",
      trail: [255, 210, 63],
      pattern: "star",
    },
    galaxyLime: {
      id: "galaxyLime",
      name: "사이버 민트",
      swatch: "#66f598",
      grad: ["#6cf0b8", "#156e5c", "#082420"],
      sweetGrad: ["#9bffcf", "#1b9e77", "#0a332b"],
      accent: "#66f598",
      trail: [102, 245, 152],
      pattern: "swirl",
    },
  };

  const STAGE_THEMES = [
    {
      name: "클래식 네온 레인",
      woodStops: ["#b97a45", "#d99b5e", "#e6b073", "#cfa067"],
      neonSign: "#38e8ff",
      bumper: "rgba(255, 86, 120, 0.58)",
      deckTint: "rgba(255, 240, 210, 0.12)",
      bgTop: "#12162e",
      bgMid: "#1b2142",
    },
    {
      name: "미드나잇 퍼플 레인",
      woodStops: ["#9f6a52", "#c48466", "#d69c7c", "#b87d63"],
      neonSign: "#c77dff",
      bumper: "rgba(199, 125, 255, 0.65)",
      deckTint: "rgba(199, 125, 255, 0.14)",
      bgTop: "#17112e",
      bgMid: "#291c4d",
    },
    {
      name: "골든 VIP 쇼다운",
      woodStops: ["#a67c37", "#cc9e4b", "#e3ba68", "#bf913f"],
      neonSign: "#ffd23f",
      bumper: "rgba(255, 210, 63, 0.68)",
      deckTint: "rgba(255, 224, 102, 0.15)",
      bgTop: "#1c180f",
      bgMid: "#302614",
    },
    {
      name: "하이퍼 크림슨 피버",
      woodStops: ["#9c594b", "#bd715e", "#d48670", "#b06554"],
      neonSign: "#ff5678",
      bumper: "rgba(56, 232, 255, 0.7)",
      deckTint: "rgba(255, 86, 120, 0.15)",
      bgTop: "#240f1a",
      bgMid: "#3d1629",
    },
  ];

  const PIN_META = {
    coward: {
      name: "겁쟁이 핀",
      bandColor: "#ffd23f",
      accentColor: "#ff9f1c",
      mass: 0.85,
      radius: PHYSICS.PIN_RADIUS,
      widthScale: 1.0,
      heightPx: 58,
      preQuotes: ["으악 무서워!", "나 보지 마!", "온다 온다!", "도망칠 준비..."],
      reactQuotes: ["앗!", "피해!!", "히익!", "옆으로 점프!"],
      recoverQuotes: ["헉헉...", "아휴 살았...", "다리 풀려..."],
    },
    sprinter: {
      name: "잽싼 미니핀",
      bandColor: "#66f598",
      accentColor: "#16a34a",
      mass: 0.68,
      radius: PHYSICS.SPRINTER_PIN_RADIUS,
      widthScale: 0.82,
      heightPx: 49,
      preQuotes: ["못 잡지~", "난 빠르다!", "휙 피해줄게", "준비 완료!"],
      reactQuotes: ["슈웅~!", "잡아봐라!", "너무 느려!", "지그재그!"],
      recoverQuotes: ["후훗!", "여유~", "다음엔 못 잡아!"],
    },
    cluster: {
      name: "뭉치기 핀",
      bandColor: "#38bdff",
      accentColor: "#0077ff",
      mass: 1.0,
      radius: PHYSICS.PIN_RADIUS,
      widthScale: 1.0,
      heightPx: 58,
      preQuotes: ["모여모여!", "붙어 있어!", "작전대로...", "하나 둘..."],
      reactQuotes: ["산개!!", "흩어져!!", "지금이야!", "각자 도생!"],
      recoverQuotes: ["휴...", "다시 뭉쳐!", "성공!"],
    },
    heavy: {
      name: "묵직한 핀",
      bandColor: "#ff4d6d",
      accentColor: "#c9184a",
      mass: 2.15,
      radius: PHYSICS.HEAVY_PIN_RADIUS,
      widthScale: 1.26,
      heightPx: 62,
      preQuotes: ["덤벼봐", "난 안 뛰어", "느긋하게...", "묵직하다"],
      reactQuotes: ["뒷걸음질...", "천천히~", "끙차...", "비켜줄까?"],
      bumpQuotes: ["끄떡없음!", "간지럽네!", "어이쿠!"],
    },
    normal: {
      name: "일반 핀",
      bandColor: "#ff5c5c",
      accentColor: "#d62828",
      mass: 1.0,
      radius: PHYSICS.PIN_RADIUS,
      widthScale: 1.0,
      heightPx: 58,
      preQuotes: ["어디로 오지?", "설마 나야?", "떨린다...", "제발 빗나가라"],
      reactQuotes: ["어어어!", "잠깐만!", "으아악!", "살려줘!"],
      recoverQuotes: ["휴...", "아찔했다", "살았다!"],
    },
  };

  const RACK_SLOTS = [
    { x: 0.0, y: 0.69 },
    { x: -0.17, y: 0.755 },
    { x: 0.17, y: 0.755 },
    { x: -0.34, y: 0.82 },
    { x: 0.0, y: 0.82 },
    { x: 0.34, y: 0.82 },
    { x: -0.51, y: 0.885 },
    { x: -0.17, y: 0.885 },
    { x: 0.17, y: 0.885 },
    { x: 0.51, y: 0.885 },
  ];

  // Mix big/slow heavy pins and small/fast sprinter pins alongside classic types
  const RACK_PATTERNS = [
    ["coward", "normal", "sprinter", "cluster", "heavy", "cluster", "coward", "cluster", "normal", "sprinter"],
    ["heavy", "cluster", "cluster", "sprinter", "cluster", "coward", "heavy", "sprinter", "normal", "coward"],
    ["sprinter", "heavy", "heavy", "cluster", "sprinter", "cluster", "coward", "cluster", "sprinter", "coward"],
  ];

  const STORAGE_KEYS = {
    BEST_SCORE: "runaway_bowl_best_score_v1",
    SOUND_ENABLED: "runaway_bowl_sound_v1",
    SPEED_PRESET: "runaway_bowl_speed_v1",
    BALL_SKIN: "runaway_bowl_skin_v1",
    STRESS_FREE: "runaway_bowl_stress_free_v1",
    PIN_FACE_DATA: "runaway_bowl_pin_face_v1",
    PIN_FACE_TARGET: "runaway_bowl_pin_face_target_v1",
  };

  return {
    CANVAS,
    GAME,
    PHYSICS,
    SCORING,
    SPEED_PRESETS,
    BALL_SKINS,
    STAGE_THEMES,
    PIN_META,
    RACK_SLOTS,
    RACK_PATTERNS,
    STORAGE_KEYS,
  };
});
