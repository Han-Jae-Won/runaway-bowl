// Serverless Real-Time 1v1 Online Multiplayer (WebRTC via PeerJS + Local BroadcastChannel fast-path)
// Designed for 100% static itch.io HTML5 hosting with zero backend required.
(function (root, factory) {
  const exported = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  root.RunawayMultiplayer = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  const ROOM_PREFIX = "rb6-room-";
  const QM_PREFIX = "rb6-qm-slot-";
  const QM_SLOTS = 4;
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
      this.peer = null;
      this.conn = null;
      this.bc = null;
      this.transport = null; // "webrtc" | "broadcast"
      this.role = null; // "host" | "guest"
      this.roomCode = "";
      this.myId = "p_" + Math.random().toString(36).slice(2, 9);
      this.localName = "Bowler";
      this.rivalName = "Rival";
      this.connected = false;
      this.matchSeed = 0;
      this.localFinished = false;
      this.rivalFinished = false;
      this.localFinalScore = 0;
      this.rivalFinalScore = 0;
      this.localRematch = false;
      this.rivalRematch = false;
      this.rivalSnapshot = null;
      this._timers = [];
    }

    _emitStatus(key, arg) {
      if (this.cb.onStatus) this.cb.onStatus(key, arg);
    }

    _clearTimers() {
      this._timers.forEach((t) => clearTimeout(t));
      this._timers = [];
    }

    disconnect(silent = false) {
      this._clearTimers();
      const wasConnected = this.connected;
      this.connected = false;
      this.localFinished = false;
      this.rivalFinished = false;
      this.localRematch = false;
      this.rivalRematch = false;
      this.rivalSnapshot = null;

      if (this.conn) {
        try {
          this.conn.close();
        } catch (_) {}
        this.conn = null;
      }
      if (this.peer) {
        try {
          this.peer.destroy();
        } catch (_) {}
        this.peer = null;
      }
      if (this.bc) {
        try {
          if (wasConnected) {
            this.bc.postMessage({ from: this.myId, room: this.roomCode, payload: { t: "bye" } });
          }
          this.bc.close();
        } catch (_) {}
        this.bc = null;
      }
      this.transport = null;
      if (!silent && wasConnected && this.cb.onDisconnected) {
        this.cb.onDisconnected();
      }
    }

    _send(payload) {
      if (!this.connected) return;
      if (this.transport === "webrtc" && this.conn && this.conn.open) {
        try {
          this.conn.send(payload);
        } catch (_) {}
      } else if (this.transport === "broadcast" && this.bc) {
        try {
          this.bc.postMessage({ from: this.myId, room: this.roomCode, payload });
        } catch (_) {}
      }
    }

    _handleMessage(msg) {
      if (!msg || typeof msg !== "object") return;
      switch (msg.t) {
        case "hello":
          this.rivalName = String(msg.name || "Rival").slice(0, 16);
          if (this.role === "host") {
            this.matchSeed = Math.floor(Math.random() * 1000000000) + 1;
            this._send({ t: "start", seed: this.matchSeed, hostName: this.localName });
            this._startMatchNow();
          }
          break;
        case "start":
          this.rivalName = String(msg.hostName || "Rival").slice(0, 16);
          this.matchSeed = Number(msg.seed) || 42;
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
          if (this.localRematch && this.role === "host") {
            this.matchSeed = Math.floor(Math.random() * 1000000000) + 1;
            this._send({ t: "start", seed: this.matchSeed, hostName: this.localName });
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
        });
      }
    }

    _attachBroadcastChannel(roomKey) {
      if (typeof BroadcastChannel === "undefined") return;
      try {
        this.bc = new BroadcastChannel("runaway_bowl_p2p_v1");
        this.bc.onmessage = (ev) => {
          const data = ev.data;
          if (!data || data.from === this.myId || data.room !== roomKey) return;
          if (!this.connected) {
            if (data.payload && data.payload.t === "bc_join" && this.role === "host") {
              this.connected = true;
              this.transport = "broadcast";
              this.rivalName = String(data.payload.name || "Rival").slice(0, 16);
              this.bc.postMessage({ from: this.myId, room: roomKey, payload: { t: "bc_accept", name: this.localName } });
              this.matchSeed = Math.floor(Math.random() * 1000000000) + 1;
              this._send({ t: "start", seed: this.matchSeed, hostName: this.localName });
              this._startMatchNow();
            } else if (data.payload && data.payload.t === "bc_accept" && this.role === "guest") {
              this.connected = true;
              this.transport = "broadcast";
              this.rivalName = String(data.payload.name || "Rival").slice(0, 16);
            }
          } else if (this.transport === "broadcast") {
            this._handleMessage(data.payload);
          }
        };
      } catch (_) {}
    }

    _bindPeerConnection(conn) {
      this.conn = conn;
      conn.on("open", () => {
        if (this.connected) return;
        this.connected = true;
        this.transport = "webrtc";
        if (this.role === "guest") {
          this._send({ t: "hello", name: this.localName });
        }
      });
      conn.on("data", (data) => this._handleMessage(data));
      conn.on("close", () => this.disconnect(false));
      conn.on("error", () => this.disconnect(false));
    }

    createRoom(localName) {
      this.disconnect(true);
      this.localName = String(localName || "Bowler").trim().slice(0, 16) || "Bowler";
      this.role = "host";
      this.roomCode = generateRoomCode();
      this._emitStatus("mpStatusConnecting");
      this._attachBroadcastChannel(this.roomCode);

      const PeerCtor = typeof window !== "undefined" ? window.Peer : null;
      if (!PeerCtor) {
        // Offline / local same-browser fallback still works via BroadcastChannel!
        this._emitStatus("mpStatusHosting", this.roomCode);
        return this.roomCode;
      }

      try {
        const peerId = ROOM_PREFIX + this.roomCode;
        this.peer = new PeerCtor(peerId, { debug: 0 });
        this.peer.on("open", () => {
          this._emitStatus("mpStatusHosting", this.roomCode);
        });
        this.peer.on("connection", (conn) => {
          if (this.connected) {
            try {
              conn.close();
            } catch (_) {}
            return;
          }
          this._bindPeerConnection(conn);
        });
        this.peer.on("error", (err) => {
          if (!this.connected) {
            this._emitStatus("mpStatusHosting", this.roomCode);
          } else if (err && err.type === "network") {
            this._emitStatus("mpStatusError", "Network hiccup");
          }
        });
      } catch (_) {
        this._emitStatus("mpStatusHosting", this.roomCode);
      }

      return this.roomCode;
    }

    joinRoom(rawCode, localName) {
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
      this._attachBroadcastChannel(code);

      // Same-browser tab fast-path
      if (this.bc) {
        try {
          this.bc.postMessage({ from: this.myId, room: code, payload: { t: "bc_join", name: this.localName } });
        } catch (_) {}
      }

      const PeerCtor = typeof window !== "undefined" ? window.Peer : null;
      if (!PeerCtor) {
        return true;
      }

      try {
        this.peer = new PeerCtor(undefined, { debug: 0 });
        this.peer.on("open", () => {
          if (this.connected) return;
          const conn = this.peer.connect(ROOM_PREFIX + code, { reliable: true });
          this._bindPeerConnection(conn);
        });
        this.peer.on("error", (err) => {
          if (!this.connected) {
            const msg = err && err.type === "peer-unavailable" ? `Room ${code} not found` : (err && err.message) || "Connection failed";
            this._emitStatus("mpStatusError", msg);
          }
        });
      } catch (err) {
        this._emitStatus("mpStatusError", String(err && err.message ? err.message : "Peer error"));
      }
      return true;
    }

    quickMatch(localName) {
      this.disconnect(true);
      this.localName = String(localName || "Bowler").trim().slice(0, 16) || "Bowler";
      this.roomCode = "QM01";
      this._emitStatus("mpStatusQuickSearching");

      // Check local tabs first via BroadcastChannel
      this.role = "guest";
      this._attachBroadcastChannel("QM_PUBLIC");
      if (this.bc) {
        try {
          this.bc.postMessage({ from: this.myId, room: "QM_PUBLIC", payload: { t: "bc_join", name: this.localName } });
        } catch (_) {}
      }

      const PeerCtor = typeof window !== "undefined" ? window.Peer : null;
      if (!PeerCtor) {
        const t = setTimeout(() => {
          if (!this.connected) {
            this.role = "host";
            this._emitStatus("mpStatusQuickWaiting", 1);
          }
        }, 350);
        this._timers.push(t);
        return;
      }

      // Try claiming or joining deterministic public lobby slots 1..QM_SLOTS
      const trySlot = (slotIdx) => {
        if (this.connected) return;
        const slotNum = slotIdx + 1;
        const slotPeerId = QM_PREFIX + slotNum;

        // First try to host this slot; if ID is already taken, connect to that host!
        const p = new PeerCtor(slotPeerId, { debug: 0 });
        this.peer = p;
        let settled = false;

        p.on("open", () => {
          if (settled || this.connected) return;
          settled = true;
          this.role = "host";
          this.roomCode = `QM0${slotNum}`;
          this._emitStatus("mpStatusQuickWaiting", slotNum);
        });

        p.on("connection", (conn) => {
          if (this.connected) {
            try {
              conn.close();
            } catch (_) {}
            return;
          }
          this._bindPeerConnection(conn);
        });

        p.on("error", (err) => {
          if (settled || this.connected) return;
          if (err && err.type === "unavailable-id") {
            settled = true;
            try {
              p.destroy();
            } catch (_) {}
            // Someone is already hosting this slot -> join them!
            this.role = "guest";
            this.roomCode = `QM0${slotNum}`;
            const guestPeer = new PeerCtor(undefined, { debug: 0 });
            this.peer = guestPeer;
            guestPeer.on("open", () => {
              if (this.connected) return;
              const conn = guestPeer.connect(slotPeerId, { reliable: true });
              this._bindPeerConnection(conn);
              const fallbackT = setTimeout(() => {
                if (!this.connected && slotIdx + 1 < QM_SLOTS) {
                  try {
                    guestPeer.destroy();
                  } catch (_) {}
                  trySlot(slotIdx + 1);
                }
              }, 2600);
              this._timers.push(fallbackT);
            });
            guestPeer.on("error", () => {
              if (!this.connected && slotIdx + 1 < QM_SLOTS) {
                try {
                  guestPeer.destroy();
                } catch (_) {}
                trySlot(slotIdx + 1);
              }
            });
          } else if (slotIdx + 1 < QM_SLOTS) {
            settled = true;
            try {
              p.destroy();
            } catch (_) {}
            trySlot(slotIdx + 1);
          } else {
            this.role = "host";
            this._emitStatus("mpStatusQuickWaiting", 1);
          }
        });
      };

      const startTimer = setTimeout(() => {
        if (!this.connected) trySlot(0);
      }, 280);
      this._timers.push(startTimer);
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
      this.localRematch = true;
      this._send({ t: "rematch" });
      if (this.rivalRematch && this.role === "host") {
        this.matchSeed = Math.floor(Math.random() * 1000000000) + 1;
        this._send({ t: "start", seed: this.matchSeed, hostName: this.localName });
        this._startMatchNow();
      }
    }
  }

  return {
    generateRoomCode,
    normalizeRoomCode,
    createCompactSnapshot,
    OnlineBattleClient,
  };
});
