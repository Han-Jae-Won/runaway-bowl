// Real-Time Online 1v1 Multiplayer Client
// Primary: Built-in HTTPS/SSE Relay (/api/mp/* same-origin or Cloud Run CORS relay for itch.io)
// Fallback: Fixed BroadcastChannel for offline local 2-tab testing + optional Live Bot sparring
(function (root, factory) {
  const exported = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  root.RunawayMultiplayer = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  const DEFAULT_CLOUD_RELAY = "https://runaway-bowl-587248050511.asia-east1.run.app";
  const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  function generateRoomCode(rng = Math.random) {
    let code = "";
    for (let i = 0; i < 4; i++) {
      code += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)];
    }
    return code;
  }

  function normalizeRoomCode(raw) {
    return String(raw || "")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 4);
  }

  function resolveRelayBase() {
    if (typeof window === "undefined" || !window.location) return "";
    const host = window.location.hostname || "";
    const proto = window.location.protocol || "";
    // If hosted on Cloud Run or local Node server (http/https), prefer same-origin first
    if (proto === "http:" || proto === "https:") {
      if (host.endsWith(".run.app") || host.endsWith(".cloud.run") || host === "localhost" || host === "127.0.0.1") {
        return "";
      }
      // Static hosts (itch.io, vercel, github pages) use the live Cloud Run CORS relay!
      return DEFAULT_CLOUD_RELAY;
    }
    return DEFAULT_CLOUD_RELAY;
  }

  function createCompactSnapshot(state) {
    return {
      t: "state",
      phase: state.phase,
      score: state.score,
      rack: state.rack,
      throwIndex: state.throwIndex,
      feverActive: Boolean(state.feverActive),
      ballType: state.ball ? state.ball.ballType : "curve",
      ball: state.ball
        ? {
            x: Math.round(state.ball.x * 1000) / 1000,
            y: Math.round(state.ball.y * 1000) / 1000,
            active: Boolean(state.ball.active),
            inGutter: Boolean(state.ball.inGutter),
          }
        : null,
      pins: (state.pins || []).slice(0, 14).map((p) => ({
        x: Math.round(p.x * 100) / 100,
        y: Math.round(p.y * 100) / 100,
        k: p.state === "knocked" ? 1 : 0,
        g: p.isGoldenKing ? 1 : 0,
      })),
    };
  }

  class OnlineBattleClient {
    constructor(callbacks = {}) {
      this.cb = callbacks;
      this.relayBase = resolveRelayBase();
      this.es = null; // EventSource (SSE)
      this.bc = null; // BroadcastChannel fallback
      this.bcRoomKey = "";
      this.transport = null; // "sse" | "broadcast" | "bot"
      this.role = null; // "host" | "guest"
      this.roomCode = "";
      this.myId = "p_" + Math.random().toString(36).slice(2, 10);
      this.localName = "Bowler";
      this.rivalName = "Rival";
      this.connected = false;
      this.matchStarted = false;
      this.matchSeed = 0;
      this.localFinished = false;
      this.rivalFinished = false;
      this.localFinalScore = 0;
      this.rivalFinalScore = 0;
      this.localRematch = false;
      this.rivalRematch = false;
      this.rivalSnapshot = null;
      this._timers = [];
      this._botInterval = null;
    }

    _emitStatus(key, arg) {
      if (this.cb.onStatus) this.cb.onStatus(key, arg);
    }

    _clearTimers() {
      this._timers.forEach((t) => clearTimeout(t));
      this._timers = [];
      if (this._botInterval) {
        clearInterval(this._botInterval);
        this._botInterval = null;
      }
    }

    disconnect(silent = false) {
      this._clearTimers();
      const wasConnected = this.connected;
      const prevTransport = this.transport;
      const prevRoom = this.roomCode;

      this.connected = false;
      this.matchStarted = false;
      this.localFinished = false;
      this.rivalFinished = false;
      this.localRematch = false;
      this.rivalRematch = false;
      this.rivalSnapshot = null;
      this.transport = null;

      if (prevTransport === "sse" && prevRoom) {
        this._postRelay("/api/mp/event", {
          roomCode: prevRoom,
          playerId: this.myId,
          payload: { t: "bye" },
        }).catch(() => {});
      }

      if (this.es) {
        try {
          this.es.close();
        } catch (_) {}
        this.es = null;
      }

      if (this.bc) {
        try {
          if (wasConnected && this.bcRoomKey) {
            this.bc.postMessage({ from: this.myId, room: this.bcRoomKey, payload: { t: "bye" } });
          }
          this.bc.close();
        } catch (_) {}
        this.bc = null;
        this.bcRoomKey = "";
      }

      if (!silent && wasConnected && this.cb.onDisconnected) {
        this.cb.onDisconnected();
      }
    }

    async _postRelay(endpoint, bodyObj) {
      if (typeof fetch === "undefined") {
        throw new Error("no_fetch");
      }
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timeout = ctrl ? setTimeout(() => ctrl.abort(), 5500) : null;
      try {
        const res = await fetch(`${this.relayBase}${endpoint}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(bodyObj),
          signal: ctrl ? ctrl.signal : undefined,
        });
        const data = await res.json().catch(() => ({ ok: false, error: `http_${res.status}` }));
        if (!res.ok && data.ok !== false) {
          return { ok: false, status: res.status, error: data.error || `http_${res.status}` };
        }
        return { ...data, status: res.status };
      } finally {
        if (timeout) clearTimeout(timeout);
      }
    }

    _openSseStream(roomCode) {
      if (typeof EventSource === "undefined") return;
      if (this.es) {
        try {
          this.es.close();
        } catch (_) {}
      }
      const url = `${this.relayBase}/api/mp/stream?room=${encodeURIComponent(roomCode)}&playerId=${encodeURIComponent(this.myId)}`;
      const es = new EventSource(url);
      this.es = es;
      this.transport = "sse";

      es.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          this._handleMessage(msg);
        } catch (_) {}
      };
      es.onerror = () => {
        // Browser EventSource automatically retries on transient mobile blips!
      };
    }

    _send(payload) {
      if (!this.connected) return;
      if (this.transport === "sse" && this.roomCode) {
        this._postRelay("/api/mp/event", {
          roomCode: this.roomCode,
          playerId: this.myId,
          payload,
        }).catch(() => {});
      } else if (this.transport === "broadcast" && this.bc && this.bcRoomKey) {
        try {
          this.bc.postMessage({ from: this.myId, room: this.bcRoomKey, payload });
        } catch (_) {}
      }
    }

    _handleMessage(msg) {
      if (!msg || typeof msg !== "object") return;
      switch (msg.t) {
        case "ready":
          break;
        case "start":
          this.connected = true;
          this.rivalName = String(msg.rivalName || msg.hostName || "Rival").slice(0, 16);
          this.matchSeed = Number(msg.seed) || 42;
          if (msg.roomCode) this.roomCode = msg.roomCode;
          this._startMatchNow();
          break;
        case "state":
          this.rivalSnapshot = msg;
          if (this.cb.onRivalState) this.cb.onRivalState(msg);
          break;
        case "attack":
          if (this.cb.onAttackReceived) this.cb.onAttackReceived(Number(msg.count) || 2, msg.reason || "strike");
          break;
        case "emote":
          if (this.cb.onEmoteReceived) this.cb.onEmoteReceived(String(msg.emoji || "🔥"));
          break;
        case "finish":
          this.rivalFinished = true;
          this.rivalFinalScore = Number(msg.score) || 0;
          if (this.cb.onRivalFinished) this.cb.onRivalFinished(this.rivalFinalScore);
          break;
        case "rematch":
          this.rivalRematch = true;
          if (this.transport === "broadcast" && this.localRematch && this.role === "host") {
            this.matchSeed = Math.floor(Math.random() * 1000000000) + 1;
            this._send({ t: "start", seed: this.matchSeed, rivalName: this.localName, roomCode: this.roomCode });
            this._startMatchNow();
          } else if (this.cb.onRivalRematch) {
            this.cb.onRivalRematch();
          }
          break;
        case "bye":
          this.disconnect(false);
          break;
      }
    }

    _startMatchNow() {
      this.matchStarted = true;
      this.localFinished = false;
      this.rivalFinished = false;
      this.localFinalScore = 0;
      this.rivalFinalScore = 0;
      this.localRematch = false;
      this.rivalRematch = false;
      this.rivalSnapshot = null;
      this._emitStatus("mpStatusConnected", this.rivalName);
      if (this.cb.onMatchStart) {
        this.cb.onMatchStart({
          seed: this.matchSeed,
          rivalName: this.rivalName,
          role: this.role,
          roomCode: this.roomCode,
          isBot: this.transport === "bot",
        });
      }
    }

    // Local same-browser fallback (works offline or when server relay is absent)
    _attachBroadcastFallback(roomKey, isHost) {
      if (typeof BroadcastChannel === "undefined") return;
      try {
        this.bcRoomKey = roomKey;
        this.bc = new BroadcastChannel("runaway_bowl_p2p_v2");
        this.bc.onmessage = (ev) => {
          const data = ev.data;
          if (!data || data.from === this.myId || data.room !== this.bcRoomKey) return;
          if (!this.connected) {
            if (data.payload && data.payload.t === "bc_join" && this.role === "host") {
              this.connected = true;
              this.transport = "broadcast";
              this.rivalName = String(data.payload.name || "Rival").slice(0, 16);
              this.matchSeed = Math.floor(Math.random() * 1000000000) + 1;
              this.bc.postMessage({
                from: this.myId,
                room: this.bcRoomKey,
                payload: { t: "start", seed: this.matchSeed, rivalName: this.localName, roomCode: this.roomCode },
              });
              this._startMatchNow();
            } else if (data.payload && data.payload.t === "start" && this.role === "guest") {
              this.connected = true;
              this.transport = "broadcast";
              this._handleMessage(data.payload);
            }
          } else if (this.transport === "broadcast") {
            this._handleMessage(data.payload);
          }
        };
        if (!isHost) {
          this.bc.postMessage({ from: this.myId, room: this.bcRoomKey, payload: { t: "bc_join", name: this.localName } });
        }
      } catch (_) {}
    }

    async createRoom(localName) {
      this.disconnect(true);
      this.localName = String(localName || "Bowler").trim().slice(0, 16) || "Bowler";
      this.role = "host";
      this._emitStatus("mpStatusConnecting");

      try {
        const res = await this._postRelay("/api/mp/create", { playerId: this.myId, name: this.localName });
        if (res && res.ok && res.roomCode) {
          this.roomCode = res.roomCode;
          if (this.cb.onRoomCode) this.cb.onRoomCode(this.roomCode);
          this._openSseStream(this.roomCode);
          this._emitStatus("mpStatusHosting", this.roomCode);
          return this.roomCode;
        }
      } catch (_) {}

      // Offline fallback via BroadcastChannel
      this.roomCode = generateRoomCode();
      if (this.cb.onRoomCode) this.cb.onRoomCode(this.roomCode);
      this._attachBroadcastFallback(this.roomCode, true);
      this._emitStatus("mpStatusHosting", this.roomCode);
      return this.roomCode;
    }

    async joinRoom(rawCode, localName) {
      const code = normalizeRoomCode(rawCode);
      if (code.length !== 4) {
        this._emitStatus("mpStatusError", "Enter a 4-character code");
        return false;
      }

      this.disconnect(true);
      this.localName = String(localName || "Bowler").trim().slice(0, 16) || "Bowler";
      this.role = "guest";
      this.roomCode = code;
      this._emitStatus("mpStatusJoining", code);

      try {
        const res = await this._postRelay("/api/mp/join", {
          roomCode: code,
          playerId: this.myId,
          name: this.localName,
        });
        if (res && res.ok) {
          this._openSseStream(code);
          if (res.matched && !this.matchStarted) {
            this.connected = true;
            this.rivalName = res.rivalName || "Rival";
            this.matchSeed = Number(res.seed) || 42;
            this._startMatchNow();
          }
          return true;
        }
        if (res && res.status === 404) {
          this._emitStatus("mpStatusError", `Room ${code} not found`);
          return false;
        }
        if (res && res.status === 409) {
          this._emitStatus("mpStatusError", `Room ${code} is already full`);
          return false;
        }
      } catch (_) {}

      // Offline fallback via BroadcastChannel
      this._attachBroadcastFallback(code, false);
      return true;
    }

    async quickMatch(localName) {
      this.disconnect(true);
      this.localName = String(localName || "Bowler").trim().slice(0, 16) || "Bowler";
      this._emitStatus("mpStatusQuickSearching");

      try {
        const res = await this._postRelay("/api/mp/quick", {
          playerId: this.myId,
          name: this.localName,
        });
        if (res && res.ok && res.roomCode) {
          this.roomCode = res.roomCode;
          this.role = res.role || "host";
          if (this.cb.onRoomCode) this.cb.onRoomCode(this.roomCode);
          this._openSseStream(this.roomCode);
          if (res.matched && !this.matchStarted) {
            this.connected = true;
            this.rivalName = res.rivalName || "Rival";
            this.matchSeed = Number(res.seed) || 42;
            this._startMatchNow();
          } else {
            this._emitStatus("mpStatusQuickWaiting", this.roomCode);
          }
          return true;
        }
      } catch (_) {}

      // Offline fallback via BroadcastChannel (consistent room key!)
      this.role = "guest";
      this.roomCode = "QM01";
      this._attachBroadcastFallback("QM_PUBLIC", false);
      const t = setTimeout(() => {
        if (!this.connected) {
          this.role = "host";
          this._emitStatus("mpStatusQuickWaiting", "LOCAL");
        }
      }, 300);
      this._timers.push(t);
      return true;
    }

    // Live AI Sparring Bot so solo players/judges can also try the full 1v1 Battle Arena anytime!
    startBotMatch(localName) {
      this.disconnect(true);
      this.localName = String(localName || "Bowler").trim().slice(0, 16) || "Bowler";
      this.rivalName = "🤖 NeonBot";
      this.role = "host";
      this.roomCode = "BOT1";
      this.transport = "bot";
      this.connected = true;
      this.matchSeed = Math.floor(Math.random() * 1000000000) + 1;
      this._startMatchNow();

      let botThrow = 0;
      let botScore = 0;
      let ballY = 0.03;
      let ballX = 0;
      let botPins = Array.from({ length: 10 }, (_, idx) => ({
        x: ((idx % 4) - 1.5) * 0.32,
        y: 0.64 + Math.floor(idx / 4) * 0.09,
        k: 0,
        g: idx === 4 ? 1 : 0,
      }));
      let tickCount = 0;

      this._botInterval = setInterval(() => {
        if (!this.connected || this.transport !== "bot") {
          clearInterval(this._botInterval);
          this._botInterval = null;
          return;
        }
        tickCount++;
        if (botThrow >= 5) return;

        ballY += 0.055;
        ballX = Math.sin(tickCount * 0.25) * 0.42;

        if (ballY >= 0.65 && ballY <= 0.92) {
          botPins.forEach((p) => {
            if (!p.k && Math.abs(p.x - ballX) < 0.28 && Math.random() < 0.38) {
              p.k = 1;
              botScore += p.g ? 350 : 120;
            }
          });
        }

        if (ballY > 1.05) {
          botThrow++;
          ballY = 0.03;
          const knockedNow = botPins.filter((p) => p.k).length;
          if (knockedNow >= 8 && Math.random() < 0.45) {
            if (this.cb.onAttackReceived) this.cb.onAttackReceived(2, "bot_strike");
          }
          if (Math.random() < 0.35 && this.cb.onEmoteReceived) {
            const ems = ["🔥", "😂", "👏", "😱"];
            this.cb.onEmoteReceived(ems[Math.floor(Math.random() * ems.length)]);
          }
          if (botThrow >= 5) {
            this.rivalFinished = true;
            this.rivalFinalScore = botScore;
            if (this.cb.onRivalFinished) this.cb.onRivalFinished(botScore);
          } else if (knockedNow >= 9) {
            botPins.forEach((p) => (p.k = 0));
          }
        }

        const snap = {
          t: "state",
          phase: "ROLLING",
          score: botScore,
          rack: 1,
          throwIndex: botThrow,
          feverActive: botScore >= 1200,
          ballType: botThrow % 3 === 1 ? "titan" : botThrow % 3 === 2 ? "ricochet" : "curve",
          ball: { x: ballX, y: ballY, active: true, inGutter: false },
          pins: botPins.map((p) => ({ ...p })),
        };
        this.rivalSnapshot = snap;
        if (this.cb.onRivalState) this.cb.onRivalState(snap);
      }, 160);
    }

    sendState(state) {
      this._send(createCompactSnapshot(state));
    }

    sendAttack(count = 2, reason = "strike") {
      this._send({ t: "attack", count, reason });
    }

    sendEmote(emoji) {
      this._send({ t: "emote", emoji });
    }

    sendFinished(finalScore) {
      this.localFinished = true;
      this.localFinalScore = Number(finalScore) || 0;
      this._send({ t: "finish", score: this.localFinalScore });
    }

    requestRematch() {
      if (this.transport === "bot") {
        this.startBotMatch(this.localName);
        return;
      }
      this.localRematch = true;
      this._send({ t: "rematch" });
      if (this.transport === "broadcast" && this.rivalRematch && this.role === "host") {
        this.matchSeed = Math.floor(Math.random() * 1000000000) + 1;
        this._send({ t: "start", seed: this.matchSeed, rivalName: this.localName, roomCode: this.roomCode });
        this._startMatchNow();
      }
    }
  }

  return {
    DEFAULT_CLOUD_RELAY,
    generateRoomCode,
    normalizeRoomCode,
    resolveRelayBase,
    createCompactSnapshot,
    OnlineBattleClient,
  };
});
