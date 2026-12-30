const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = parseInt(process.env.PORT || "8080", 10);
const HOST = process.env.K_SERVICE ? "0.0.0.0" : "127.0.0.1";
const ROOT_DIR = __dirname;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".mp3": "audio/mpeg",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon",
};

// ==================== BUILT-IN REAL-TIME 1v1 MULTIPLAYER RELAY ====================
// Works over standard HTTPS/SSE across all mobile networks, NATs, firewalls, and itch.io CORS!
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const rooms = new Map(); // roomCode -> { code, isPublic, createdAt, updatedAt, seed, players: Map<playerId, playerObj>, rematchSet: Set }

function generateUniqueCode() {
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = "";
    for (let i = 0; i < 4; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return "R" + String(Date.now()).slice(-3);
}

function normalizeCode(raw) {
  return String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 4);
}

function sanitizeName(raw) {
  const s = String(raw || "Bowler").trim().slice(0, 16);
  return s || "Bowler";
}

function sendSse(res, payload) {
  if (!res || res.writableEnded) return false;
  try {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
    return true;
  } catch (_) {
    return false;
  }
}

function deliverToPlayer(player, payload) {
  if (!player) return;
  if (player.res && !player.res.writableEnded) {
    sendSse(player.res, payload);
  } else {
    player.queue.push(payload);
    if (player.queue.length > 40) player.queue.shift();
  }
}

function getOpponent(room, playerId) {
  for (const [id, p] of room.players.entries()) {
    if (id !== playerId) return p;
  }
  return null;
}

function removePlayerFromRoom(room, playerId, notifyRival = true) {
  if (!room || !room.players.has(playerId)) return;
  const leaving = room.players.get(playerId);
  if (leaving.disconnectTimer) {
    clearTimeout(leaving.disconnectTimer);
    leaving.disconnectTimer = null;
  }
  if (leaving.res && !leaving.res.writableEnded) {
    try {
      leaving.res.end();
    } catch (_) {}
  }
  room.players.delete(playerId);
  room.rematchSet.delete(playerId);

  if (notifyRival) {
    const rival = getOpponent(room, playerId);
    if (rival) {
      deliverToPlayer(rival, { t: "bye" });
    }
  }
  if (room.players.size === 0) {
    rooms.delete(room.code);
  }
}

// Sweep stale rooms every 60s
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    const age = now - room.updatedAt;
    if (age > 10 * 60 * 1000 || (room.players.size < 2 && age > 3 * 60 * 1000)) {
      for (const p of room.players.values()) {
        if (p.res && !p.res.writableEnded) {
          try {
            p.res.end();
          } catch (_) {}
        }
      }
      rooms.delete(code);
    }
  }
}, 60 * 1000).unref();

function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function sendJson(res, status, obj) {
  setCorsHeaders(res);
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 65536) req.destroy();
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (_) {
        resolve({});
      }
    });
    req.on("error", () => resolve({}));
  });
}

function createPlayerEntry(playerId, name, role) {
  return {
    id: playerId,
    name: sanitizeName(name),
    role,
    res: null,
    queue: [],
    disconnectTimer: null,
  };
}

function startMatchInRoom(room) {
  room.seed = Math.floor(Math.random() * 1000000000) + 1;
  room.rematchSet.clear();
  room.updatedAt = Date.now();

  const list = Array.from(room.players.values());
  if (list.length < 2) return;
  const [p1, p2] = list;
  deliverToPlayer(p1, { t: "start", seed: room.seed, rivalName: p2.name, role: p1.role, roomCode: room.code });
  deliverToPlayer(p2, { t: "start", seed: room.seed, rivalName: p1.name, role: p2.role, roomCode: room.code });
}

async function handleMultiplayerApi(req, res, parsedUrl) {
  setCorsHeaders(res);
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return true;
  }

  const pathname = parsedUrl.pathname;

  if (pathname === "/api/mp/health" && req.method === "GET") {
    let waiting = 0;
    for (const r of rooms.values()) {
      if (r.isPublic && r.players.size === 1) waiting++;
    }
    sendJson(res, 200, { ok: true, rooms: rooms.size, waiting });
    return true;
  }

  if (pathname === "/api/mp/create" && req.method === "POST") {
    const body = await readJsonBody(req);
    const playerId = String(body.playerId || "").slice(0, 32);
    if (!playerId) {
      sendJson(res, 400, { ok: false, error: "missing_player_id" });
      return true;
    }
    const code = generateUniqueCode();
    const room = {
      code,
      isPublic: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      seed: 0,
      players: new Map(),
      rematchSet: new Set(),
    };
    room.players.set(playerId, createPlayerEntry(playerId, body.name, "host"));
    rooms.set(code, room);
    sendJson(res, 200, { ok: true, roomCode: code, role: "host" });
    return true;
  }

  if (pathname === "/api/mp/join" && req.method === "POST") {
    const body = await readJsonBody(req);
    const code = normalizeCode(body.roomCode);
    const playerId = String(body.playerId || "").slice(0, 32);
    if (!playerId || code.length !== 4) {
      sendJson(res, 400, { ok: false, error: "invalid_code" });
      return true;
    }
    const room = rooms.get(code);
    if (!room) {
      sendJson(res, 404, { ok: false, error: "room_not_found" });
      return true;
    }
    if (room.players.has(playerId)) {
      const existing = room.players.get(playerId);
      sendJson(res, 200, { ok: true, roomCode: code, role: existing.role, matched: room.players.size >= 2 });
      return true;
    }
    if (room.players.size >= 2) {
      sendJson(res, 409, { ok: false, error: "room_full" });
      return true;
    }

    const host = Array.from(room.players.values())[0];
    room.players.set(playerId, createPlayerEntry(playerId, body.name, "guest"));
    room.isPublic = false;
    startMatchInRoom(room);
    sendJson(res, 200, {
      ok: true,
      roomCode: code,
      role: "guest",
      matched: true,
      seed: room.seed,
      rivalName: host ? host.name : "Rival",
    });
    return true;
  }

  if (pathname === "/api/mp/quick" && req.method === "POST") {
    const body = await readJsonBody(req);
    const playerId = String(body.playerId || "").slice(0, 32);
    if (!playerId) {
      sendJson(res, 400, { ok: false, error: "missing_player_id" });
      return true;
    }

    // Look for an open public waiting room (prefer rooms with an active SSE host!)
    const now = Date.now();
    let candidate = null;
    for (const r of rooms.values()) {
      if (!r.isPublic || r.players.size !== 1 || r.players.has(playerId)) continue;
      if (now - r.updatedAt > 2 * 60 * 1000) continue;
      candidate = r;
      const host = Array.from(r.players.values())[0];
      if (host && host.res && !host.res.writableEnded) break;
    }

    if (candidate) {
      const host = Array.from(candidate.players.values())[0];
      candidate.players.set(playerId, createPlayerEntry(playerId, body.name, "guest"));
      candidate.isPublic = false;
      startMatchInRoom(candidate);
      sendJson(res, 200, {
        ok: true,
        matched: true,
        roomCode: candidate.code,
        role: "guest",
        seed: candidate.seed,
        rivalName: host ? host.name : "Rival",
      });
      return true;
    }

    // Otherwise create a new public Quick Match room
    const code = generateUniqueCode();
    const room = {
      code,
      isPublic: true,
      createdAt: now,
      updatedAt: now,
      seed: 0,
      players: new Map(),
      rematchSet: new Set(),
    };
    room.players.set(playerId, createPlayerEntry(playerId, body.name, "host"));
    rooms.set(code, room);
    sendJson(res, 200, { ok: true, matched: false, roomCode: code, role: "host" });
    return true;
  }

  if (pathname === "/api/mp/stream" && req.method === "GET") {
    const code = normalizeCode(parsedUrl.searchParams.get("room"));
    const playerId = String(parsedUrl.searchParams.get("playerId") || "").slice(0, 32);
    const room = rooms.get(code);
    const player = room && room.players.get(playerId);
    if (!room || !player) {
      sendJson(res, 404, { ok: false, error: "room_not_found" });
      return true;
    }

    if (player.disconnectTimer) {
      clearTimeout(player.disconnectTimer);
      player.disconnectTimer = null;
    }

    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    if (res.flushHeaders) res.flushHeaders();

    player.res = res;
    room.updatedAt = Date.now();
    sendSse(res, { t: "ready", roomCode: code });

    // Flush any queued messages (such as an immediate `start` event!)
    while (player.queue.length > 0) {
      const msg = player.queue.shift();
      sendSse(res, msg);
    }

    const heartbeat = setInterval(() => {
      if (res.writableEnded) {
        clearInterval(heartbeat);
        return;
      }
      try {
        res.write(": ping\n\n");
      } catch (_) {
        clearInterval(heartbeat);
      }
    }, 15000);

    req.on("close", () => {
      clearInterval(heartbeat);
      if (player.res === res) {
        player.res = null;
        // Brief 4-second grace window for mobile network blip/reconnect
        player.disconnectTimer = setTimeout(() => {
          if (!player.res) {
            removePlayerFromRoom(room, playerId, true);
          }
        }, 4000);
      }
    });
    return true;
  }

  if (pathname === "/api/mp/event" && req.method === "POST") {
    const body = await readJsonBody(req);
    const code = normalizeCode(body.roomCode);
    const playerId = String(body.playerId || "").slice(0, 32);
    const payload = body.payload;
    const room = rooms.get(code);
    if (!room || !room.players.has(playerId) || !payload || typeof payload !== "object") {
      sendJson(res, 404, { ok: false, error: "not_in_room" });
      return true;
    }

    room.updatedAt = Date.now();
    if (payload.t === "bye") {
      removePlayerFromRoom(room, playerId, true);
      sendJson(res, 200, { ok: true });
      return true;
    }

    if (payload.t === "rematch") {
      room.rematchSet.add(playerId);
      const rival = getOpponent(room, playerId);
      if (room.players.size >= 2 && room.rematchSet.size >= 2) {
        startMatchInRoom(room);
      } else if (rival) {
        deliverToPlayer(rival, { t: "rematch" });
      }
      sendJson(res, 200, { ok: true });
      return true;
    }

    const rival = getOpponent(room, playerId);
    if (rival) {
      deliverToPlayer(rival, payload);
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  return false;
}

// ==================== HTTP SERVER ====================
const server = http.createServer(async (req, res) => {
  let parsedUrl;
  try {
    parsedUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  } catch (_) {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bad Request");
    return;
  }

  if (parsedUrl.pathname.startsWith("/api/mp/")) {
    const handled = await handleMultiplayerApi(req, res, parsedUrl);
    if (handled) return;
  }

  const rawUrl = parsedUrl.pathname;
  if (rawUrl === "/healthz") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ status: "ok", rooms: rooms.size }));
    return;
  }

  let relPath = rawUrl === "/" ? "/index.html" : rawUrl;
  try {
    relPath = decodeURIComponent(relPath);
  } catch (_) {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bad Request");
    return;
  }

  const safePath = path.normalize(path.join(ROOT_DIR, relPath));
  if (!safePath.startsWith(ROOT_DIR)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  fs.stat(safePath, (statErr, stats) => {
    if (statErr || !stats.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }

    const ext = path.extname(safePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";
    const cacheControl = ext === ".mp3" || ext === ".svg" ? "public, max-age=86400" : "no-cache";

    res.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": stats.size,
      "Cache-Control": cacheControl,
      "Accept-Ranges": "bytes",
    });
    fs.createReadStream(safePath).pipe(res);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`RUNAWAY BOWL server + 1v1 Relay listening at http://localhost:${PORT}`);
});
