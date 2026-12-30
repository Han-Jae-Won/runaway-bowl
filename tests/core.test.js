const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const Config = require("../src/config.js");
const Storage = require("../src/storage.js");
const Rules = require("../src/rules.js");
const PinAI = require("../src/pinAi.js");
const Physics = require("../src/physics.js");
const Voices = require("../src/voices.js");
const SoundEngine = require("../src/audio.js");
const FacePresets = require("../src/facePresets.js");

test("mapClientToCanvas accurately handles object-fit: contain pillarbox and letterbox", () => {
  // Wide container (pillarbox): logical 760x820 rendered inside 1200x820 -> renderW=760, offsetX=220
  const pillarRect = { left: 100, top: 20, width: 1200, height: 820 };
  const center = Rules.mapClientToCanvas(100 + 600, 20 + 410, pillarRect, 760, 820);
  assert.ok(Math.abs(center.x - 380) < 0.001);
  assert.ok(Math.abs(center.y - 410) < 0.001);
  assert.equal(center.inBounds, true);

  // Left edge of rendered canvas inside pillarbox
  const leftEdge = Rules.mapClientToCanvas(100 + 220, 20, pillarRect, 760, 820);
  assert.ok(Math.abs(leftEdge.x - 0) < 0.001);
  assert.ok(Math.abs(leftEdge.y - 0) < 0.001);

  // Tall container (letterbox): logical 760x820 rendered inside 760x1020 -> renderH=820, offsetY=100
  const letterRect = { left: 0, top: 0, width: 760, height: 1020 };
  const topEdge = Rules.mapClientToCanvas(380, 100, letterRect, 760, 820);
  assert.ok(Math.abs(topEdge.x - 380) < 0.001);
  assert.ok(Math.abs(topEdge.y - 0) < 0.001);
});

test("dt-based damping matches identically between 60Hz and 120Hz", () => {
  let v60 = 1.0;
  let v120 = 1.0;
  const totalFrames60 = 30; // 0.5 seconds

  for (let i = 0; i < totalFrames60; i++) {
    v60 *= Rules.damp(0.88, 1 / 60);
  }
  for (let i = 0; i < totalFrames60 * 2; i++) {
    v120 *= Rules.damp(0.88, 1 / 120);
  }
  assert.ok(Math.abs(v60 - v120) < 1e-9, `Expected ${v60} === ${v120}`);
});

test("scoring calculates base, combo, curve, heavy, and sprinter bonuses correctly", () => {
  const normalSingle = Rules.calculatePinKnockPoints("normal", 1, 0);
  assert.equal(normalSingle.total, 100);

  const curveSprinterCombo = Rules.calculatePinKnockPoints("sprinter", 3, 0.3);
  // 100 base + 60 combo (2*30) + 35 curve + 80 sprinter = 275
  assert.equal(curveSprinterCombo.total, 275);

  const heavyPin = Rules.calculatePinKnockPoints("heavy", 1, 0);
  assert.equal(heavyPin.total, 160);
});

test("throw resolution detects strike, all-clear, rack advancement, and 5-throw gameover", () => {
  const state = Rules.createInitialState({ bestScore: 500 });
  state.rackThrows = 1;
  state.throwKnocked = 10;
  state.pins.forEach((p) => {
    p.state = "knocked";
  });

  const strikeRes = Rules.resolveThrowOutcome(state);
  assert.equal(strikeRes.isStrike, true);
  assert.equal(strikeRes.label, "X");
  assert.equal(state.strikes, 1);
  assert.equal(state.score, Config.SCORING.STRIKE_BONUS);
  assert.equal(state.throwIndex, 1);
  assert.equal(strikeRes.isGameOver, false);

  // Advance to 5th throw
  state.throwIndex = 4;
  state.rackThrows = 2;
  state.throwKnocked = 4;
  state.pins = Rules.createRack(2);
  state.pins.forEach((p) => {
    p.state = "knocked";
  });

  const clearRes = Rules.resolveThrowOutcome(state);
  assert.equal(clearRes.isStrike, false);
  assert.equal(clearRes.clearedAll, true);
  assert.equal(clearRes.label, "/");
  assert.equal(clearRes.isGameOver, true);
  assert.equal(state.newBestAchieved, true);
});

test("rank evaluation returns S, A, B, C according to thresholds", () => {
  assert.equal(Rules.evaluateRank(3100, 0).rank, "S");
  assert.equal(Rules.evaluateRank(1200, 2).rank, "S");
  assert.equal(Rules.evaluateRank(2200, 1).rank, "A");
  assert.equal(Rules.evaluateRank(1300, 0).rank, "B");
  assert.equal(Rules.evaluateRank(600, 0).rank, "C");
});

test("rack mixes big/slow heavy pins and small/fast sprinter pins", () => {
  const rack1 = Rules.createRack(1);
  const heavyPins = rack1.filter((p) => p.type === "heavy");
  const sprinterPins = rack1.filter((p) => p.type === "sprinter");
  assert.ok(heavyPins.length >= 1, "Expected at least 1 heavy pin");
  assert.ok(sprinterPins.length >= 1, "Expected at least 1 sprinter pin");
  assert.ok(heavyPins[0].radius > sprinterPins[0].radius, "Heavy pin must be larger than sprinter pin");
});

test("stress-free stationary mode keeps pins from dodging while normal mode evades", () => {
  // Stationary mode
  const calmState = Rules.createInitialState({ stressFreeMode: true });
  calmState.phase = "ROLLING";
  calmState.ball.active = true;
  calmState.ball.x = 0;
  calmState.ball.y = 0.45;
  calmState.ball.vy = 1.0;

  const frontPin = calmState.pins[0];
  const origX = frontPin.x;
  for (let i = 0; i < 30; i++) {
    PinAI.updateRollingPinsAI(calmState, 1 / 60);
  }
  assert.ok(Math.abs(frontPin.x - origX) < 0.001, "Pins must stay stationary in stress-free mode");

  // Normal runaway mode
  const runawayState = Rules.createInitialState({ stressFreeMode: false });
  runawayState.phase = "ROLLING";
  runawayState.ball.active = true;
  runawayState.ball.x = 0;
  runawayState.ball.y = 0.45;
  runawayState.ball.vy = 1.0;

  const cowardPin = runawayState.pins[0]; // slot 0 is coward in rack 1
  const startX = cowardPin.x;
  for (let i = 0; i < 30; i++) {
    PinAI.updateRollingPinsAI(runawayState, 1 / 60);
  }
  assert.ok(Math.abs(cowardPin.x - startX) > 0.1, "Coward pin should dodge sideways in normal mode");
});

test("gutter shield blocks gutter drop once and bounces ball back onto lane", () => {
  const state = Rules.createInitialState();
  state.phase = "ROLLING";
  state.gutterShield = true;
  state.ball.active = true;
  state.ball.x = 1.03;
  state.ball.y = 0.4;
  state.ball.vx = 0.5;
  state.ball.vy = 0.9;

  let bounced = false;
  Physics.updatePhysics(state, 1 / 60, {
    onShieldBounce: () => {
      bounced = true;
    },
  });

  assert.equal(bounced, true);
  assert.equal(state.gutterShield, false);
  assert.equal(state.ball.inGutter, false);
  assert.ok(state.ball.x < 1.0, "Ball should be bounced inside lane");
  assert.ok(state.ball.vx < 0, "Ball velocity should reverse inward");
  assert.equal(state.shieldSaves, 1);
});

test("knocked pin initializes realistic 3D toppling pitch/yaw/roll and triggers deck bounce", () => {
  const state = Rules.createInitialState();
  const pin = state.pins[0];
  Physics.knockPin(state, pin, 0.9, 1.2);

  assert.equal(pin.state, "knocked");
  assert.ok(pin.fallPitchVel > 5);
  assert.ok(Math.abs(pin.fallRollVel) > 2);

  let bounceCalls = 0;
  for (let i = 0; i < 90; i++) {
    Physics.updatePhysics(state, 1 / 60, {
      onPinBounce: () => {
        bounceCalls += 1;
      },
    });
  }
  assert.ok(bounceCalls >= 1, "Falling pin should bounce on the maple wood deck");
});

test("storage persists and restores best score, sound, speed, skin, and stress-free settings", () => {
  const map = new Map();
  const mockStore = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };

  Storage.saveBestScore(2450, mockStore);
  Storage.saveSoundEnabled(false, mockStore);
  Storage.saveSpeedPreset("fast", mockStore);
  Storage.saveBallSkin("goldenStar", mockStore);
  Storage.saveStressFreeMode(true, mockStore);

  const loaded = Storage.loadSettings(mockStore);
  assert.equal(loaded.bestScore, 2450);
  assert.equal(loaded.soundEnabled, false);
  assert.equal(loaded.speedPreset, "fast");
  assert.equal(loaded.ballSkin, "goldenStar");
  assert.equal(loaded.stressFreeMode, true);
});

test("touch steering stops cleanly when finger is lifted during roll", () => {
  const state = Rules.createInitialState();
  state.phase = "ROLLING";
  state.ball.active = true;
  state.ball.x = 0;
  state.ball.y = 0.2;
  state.ball.vy = 0.9;
  state.pointer.active = true;
  state.pointer.pointerType = "touch";
  state.pointer.steeredThisRoll = true;
  state.pointer.canvasX = 620; // far right

  // Finger lifted: should NOT apply active curve steering
  state.pointer.down = false;
  Physics.updatePhysics(state, 1 / 60);
  assert.equal(state.ball.vx, 0);

  // Finger pressed down: should steer right
  state.pointer.down = true;
  Physics.updatePhysics(state, 1 / 60);
  assert.ok(state.ball.vx > 0, "Touch drag while finger is down should curve the ball");
});

test("computeBestProgress tracks progress toward and past previous best record", () => {
  const mid = Rules.computeBestProgress(1200, 2400);
  assert.equal(mid.target, 2400);
  assert.equal(mid.ratio, 0.5);
  assert.equal(mid.passedBest, false);
  assert.equal(mid.remaining, 1200);

  const beat = Rules.computeBestProgress(2600, 2400);
  assert.equal(beat.passedBest, true);
  assert.equal(beat.ratio, 1);
  assert.equal(beat.remaining, 0);
});

test("index.html contains all script files and DOM element IDs referenced by src/main.js", () => {
  const rootDir = path.resolve(__dirname, "..");
  const html = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
  const mainSrc = fs.readFileSync(path.join(rootDir, "src", "main.js"), "utf8");

  const ids = Array.from(mainSrc.matchAll(/getElementById\("([^"]+)"\)/g), (m) => m[1]);
  assert.ok(ids.length > 20, "Expected main.js to bind UI elements");
  const missingIds = ids.filter((id) => !html.includes(`id="${id}"`));
  assert.deepEqual(missingIds, [], `Missing DOM IDs in index.html: ${missingIds.join(", ")}`);

  const scripts = Array.from(html.matchAll(/<script src="([^"]+)"/g), (m) => m[1]);
  assert.ok(scripts.length >= 8, "Expected modular scripts in index.html");
  const missingScripts = scripts.filter((src) => !fs.existsSync(path.join(rootDir, src)));
  assert.deepEqual(missingScripts, [], `Missing script files: ${missingScripts.join(", ")}`);
});

test("cute pin hit voices contain exactly 100 unique Korean lines and shuffle without immediate repeats", () => {
  assert.equal(Voices.PIN_VOICE_LINES.length, 100);
  const unique = new Set(Voices.PIN_VOICE_LINES.map((s) => s.trim()).filter(Boolean));
  assert.equal(unique.size, 100, "All 100 voice lines must be unique and non-empty");
  assert.ok(Voices.PIN_VOICE_LINES.includes("아파!"));

  const engine = new Voices.CuteVoiceEngine(null);
  const seen = new Set();
  let prev = -1;
  const rootDir = path.resolve(__dirname, "..");
  for (let i = 0; i < 100; i++) {
    const entry = engine.pickRandomEntry();
    assert.notEqual(entry.index, prev);
    seen.add(entry.index);
    prev = entry.index;
    const mp3Path = path.join(rootDir, Voices.getVoiceClipUrl(entry.index));
    assert.ok(fs.existsSync(mp3Path), `Missing voice file: ${mp3Path}`);
    assert.ok(fs.statSync(mp3Path).size > 1000, `Voice file too small: ${mp3Path}`);
  }
  assert.equal(seen.size, 100, "Shuffle bag should cover all 100 lines in one cycle");
});

test("all real bowling alley MP3 samples exist under assets/sounds", () => {
  const rootDir = path.resolve(__dirname, "..");
  Object.values(SoundEngine.SAMPLE_URLS).forEach((relPath) => {
    const full = path.join(rootDir, relPath);
    assert.ok(fs.existsSync(full), `Missing bowling sample: ${relPath}`);
    assert.ok(fs.statSync(full).size > 4000, `Bowling sample too small: ${relPath}`);
  });
});

test("golden king pin bonus and fever 2x multiplier apply accurately", () => {
  const rack = Rules.createRack(1);
  const kings = rack.filter((p) => p.isGoldenKing);
  assert.equal(kings.length, 1, "Every rack must have exactly 1 Golden King Pin");

  const kingNormal = Rules.calculatePinKnockPoints("normal", 1, 0, { isGoldenKing: true, feverActive: false });
  assert.equal(kingNormal.total, 400); // 100 base + 300 king

  const kingFever = Rules.calculatePinKnockPoints("normal", 1, 0, { isGoldenKing: true, feverActive: true });
  assert.equal(kingFever.total, 800); // 400 * 2x fever
});

test("fever meter activates at 100 and achievements unlock only once", () => {
  const state = Rules.createInitialState();
  assert.equal(Rules.addFeverProgress(state, 60), false);
  assert.equal(state.feverActive, false);
  assert.equal(Rules.addFeverProgress(state, 45), true);
  assert.equal(state.feverActive, true);

  const first = Rules.unlockAchievement(state, "king_hunter");
  assert.ok(first && first.title);
  const duplicate = Rules.unlockAchievement(state, "king_hunter");
  assert.equal(duplicate, null);
});

test("TOP 5 Hall of Fame sorts descending, caps at 5, and face presets include 1-click options", () => {
  const map = new Map();
  const mockStore = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };

  [900, 3200, 1500, 2400, 1800, 4100].forEach((sc) => {
    Storage.recordTopScore({ score: sc, rank: "A", pins: 20, strikes: 1 }, mockStore);
  });
  const top = Storage.loadTopScores(mockStore);
  assert.equal(top.length, 5);
  assert.deepEqual(top.map((t) => t.score), [4100, 3200, 2400, 1800, 1500]);

  assert.ok(FacePresets.PRESET_LIST.length >= 5);
});

test("i18n defaults to English for global jam and toggles cleanly to Korean", () => {
  const I18n = require("../src/i18n.js");
  I18n.setLang("en");
  assert.equal(I18n.getLang(), "en");
  assert.ok(I18n.t("playSolo").includes("PLAY SOLO"));

  I18n.setLang("ko");
  assert.equal(I18n.getLang(), "ko");
  assert.ok(I18n.t("playSolo").includes("솔로"));
  I18n.setLang("en");
});

test("Ricochet ball automatically bounces off gutter wall and awards bank shot bonus", () => {
  const state = Rules.createInitialState({ ballType: "ricochet" });
  state.phase = "ROLLING";
  state.ball.active = true;
  state.ball.x = 1.03;
  state.ball.y = 0.4;
  state.ball.vx = 0.6;
  state.ball.vy = 0.9;

  Physics.updatePhysics(state, 1 / 60);
  assert.equal(state.ball.inGutter, false, "Ricochet ball should bounce off gutter instead of dropping in");
  assert.ok(state.ball.vx < 0, "Ricochet bounce should reverse lateral velocity inward");
  assert.equal(state.ball.bouncedThisThrow, true);
  assert.equal(state.ball.ricochetLeft, 2);
  assert.ok(state.score >= Config.SCORING.BANK_SHOT_BONUS);
});

test("Titan ball smashes Armored Boss King Pin in one hit while Curve ball cracks armor first", () => {
  const rack5 = Rules.createRack(5);
  const boss = rack5.find((p) => p.isBossKing);
  assert.ok(boss, "Rack 5 must feature an Armored Giant Boss King Pin");
  assert.equal(boss.hp, 2);

  // Curve ball cracks armor first
  const stCurve = Rules.createInitialState({ ballType: "curve" });
  stCurve.phase = "ROLLING";
  stCurve.pins = Rules.createRack(5);
  const bossCurve = stCurve.pins.find((p) => p.isBossKing);
  stCurve.ball.active = true;
  stCurve.ball.x = bossCurve.x;
  stCurve.ball.y = bossCurve.y - 0.05;
  stCurve.ball.vy = 1.0;
  Physics.updatePhysics(stCurve, 1 / 60);
  assert.equal(bossCurve.state, "idle", "Normal ball should crack Boss armor without instant KO");
  assert.equal(bossCurve.hp, 1);

  // Titan ball pierces & demolishes Boss King Pin in 1 hit!
  const stTitan = Rules.createInitialState({ ballType: "titan" });
  stTitan.phase = "ROLLING";
  stTitan.pins = Rules.createRack(5);
  const bossTitan = stTitan.pins.find((p) => p.isBossKing);
  stTitan.ball.active = true;
  stTitan.ball.x = bossTitan.x;
  stTitan.ball.y = bossTitan.y - 0.05;
  stTitan.ball.vy = 1.0;
  Physics.updatePhysics(stTitan, 1 / 60);
  assert.equal(bossTitan.state, "knocked", "Titan ball should smash Armored Boss King Pin in 1 hit");
  assert.ok(stTitan.bossKills >= 1);
});

test("Boost Pads and Bonus Rings trigger speed, spin, score, and fever bonuses", () => {
  const state = Rules.createInitialState({ ballType: "curve" });
  state.phase = "ROLLING";
  state.ball.active = true;
  state.ball.x = 0;
  state.ball.y = 0.35;
  state.ball.vy = 0.8;
  state.ball.spinEnergy = 0.3;
  state.boostPads = [{ x: 0, y: 0.36, w: 0.24, h: 0.09, used: false, pulse: 0 }];
  state.bonusRings = [{ x: 0, y: 0.36, radius: 0.12, collected: false, pulse: 0 }];

  Physics.updatePhysics(state, 1 / 60);
  assert.equal(state.boostPads[0].used, true);
  assert.equal(state.bonusRings[0].collected, true);
  assert.ok(state.ball.vy > 0.95, "Boost pad should accelerate ball");
  assert.ok(state.ball.spinEnergy > 0.65, "Boost pad should recharge spin energy");
  assert.equal(state.score, Config.SCORING.BOOST_PAD_BONUS + Config.SCORING.BONUS_RING_BONUS);
  assert.ok(state.feverMeter >= 25);
});

test("Live In-Game Intro Director runs 4 realistic feature scenes without mutating player score or best record", () => {
  const Intro = require("../src/intro.js");
  assert.equal(Intro.SCENES.length, 4);

  const state = Rules.createInitialState({ bestScore: 1500, stressFreeMode: true });
  state.phase = "TITLE";
  const director = Intro.createIntroDirector();
  director.start(state);

  // Scene 0: Runaway Pins — run 2.2s and confirm live ball + fleeing pins + introMeta active
  for (let i = 0; i < 132; i++) {
    director.update(state, 1 / 60);
  }
  assert.equal(state.phase, "TITLE");
  assert.equal(state.score, 0, "Intro simulation must never pollute player score");
  assert.equal(state.bestScore, 1500, "Intro simulation must never pollute best score");
  assert.equal(state.stressFreeMode, true, "Intro simulation must restore user's stress-free setting");
  assert.ok(state.introMeta && state.introMeta.active && state.introMeta.sceneId === "runaway");

  // Scene 2: 3-Ball Arsenal — verify live wall ricochet + mid-roll morph into Titan ball!
  director.jumpToScene(state, 2);
  let sawTitanMorph = false;
  for (let i = 0; i < 160; i++) {
    director.update(state, 1 / 60);
    if (state.ball && state.ball.ballType === "titan") sawTitanMorph = true;
  }
  assert.equal(sawTitanMorph, true, "Scene 2 must demonstrate live mid-roll Ricochet -> Titan morph");

  // Clean stop restores state cleanly
  director.stop(state);
  assert.equal(state.introMeta, null);
});
