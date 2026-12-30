// Unified Mouse, Touch, Keyboard (including 1/2/3 live Ball Swap), and Interrupt/Blur Input Handler
(function (root, factory) {
  const Config = root.RunawayConfig || (typeof require !== "undefined" ? require("./config.js") : null);
  const Rules = root.RunawayRules || (typeof require !== "undefined" ? require("./rules.js") : null);
  const exported = factory(Config, Rules);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  root.RunawayInput = exported;
})(typeof globalThis !== "undefined" ? globalThis : window, function (Config, Rules) {
  const { CANVAS } = Config;

  function attachInput(canvas, state, callbacks) {
    function getCanvasCoords(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      return Rules.mapClientToCanvas(clientX, clientY, rect, CANVAS.WIDTH, CANVAS.HEIGHT);
    }

    function releaseAllInputs(reason) {
      state.keys.left = false;
      state.keys.right = false;
      state.keys.space = false;
      state.pointer.down = false;

      if (state.phase === "CHARGING") {
        state.phase = "AIMING";
        if (callbacks.onCancelCharge) callbacks.onCancelCharge();
      }
      if (callbacks.onInterrupt) {
        callbacks.onInterrupt(reason);
      }
    }

    function onPointerMove(e) {
      if (state.paused) return;
      const pt = getCanvasCoords(e.clientX, e.clientY);
      state.pointer.active = true;
      state.pointer.pointerType = e.pointerType || "mouse";
      state.pointer.canvasX = pt.x;
      state.pointer.canvasY = pt.y;
      state.pointer.movedRecently = 0.3;

      if (state.phase === "ROLLING") {
        const threshold = e.pointerType === "touch" ? 4 : 14;
        if (Math.abs(pt.x - state.pointer.releaseX) > threshold || e.pointerType === "touch") {
          state.pointer.steeredThisRoll = true;
        }
      }
    }

    function onPointerDown(e) {
      if (state.paused) return;
      if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
      const pt = getCanvasCoords(e.clientX, e.clientY);
      state.pointer.active = true;
      state.pointer.down = true;
      state.pointer.pointerType = e.pointerType || "mouse";
      state.pointer.canvasX = pt.x;
      state.pointer.canvasY = pt.y;
      state.pointer.movedRecently = 0.35;

      try {
        if (canvas.setPointerCapture && e.pointerId !== undefined) {
          canvas.setPointerCapture(e.pointerId);
        }
      } catch (_) {}

      if (state.phase === "AIMING") {
        if (callbacks.onBeginCharge) callbacks.onBeginCharge();
      } else if (state.phase === "ROLLING" && e.pointerType === "touch") {
        state.pointer.steeredThisRoll = true;
      }
    }

    function onPointerUp(e) {
      const wasDown = state.pointer.down;
      state.pointer.down = false;
      try {
        if (canvas.releasePointerCapture && e.pointerId !== undefined) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch (_) {}

      if (wasDown && !state.paused && state.phase === "CHARGING") {
        if (callbacks.onReleaseBall) callbacks.onReleaseBall();
      }
    }

    function onPointerCancel() {
      releaseAllInputs("pointercancel");
    }

    function onBlur() {
      releaseAllInputs("blur");
    }

    function onVisibilityChange() {
      if (document.hidden) {
        releaseAllInputs("hidden");
      }
    }

    function onKeyDown(e) {
      const tag = e.target && e.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (["ArrowLeft", "ArrowRight", "Space", " "].includes(e.key) || e.code === "Space") {
        e.preventDefault();
      }

      if (e.code === "KeyP" || e.code === "Escape") {
        if (state.phase !== "TITLE" && state.phase !== "GAMEOVER") {
          if (callbacks.onTogglePause) callbacks.onTogglePause();
        }
        return;
      }

      if (state.paused) return;

      // Hot-swap bowling balls anytime during Aiming, Charging, or Rolling!
      if (callbacks.onSelectBallType) {
        if (e.code === "Digit1" || e.code === "Numpad1") {
          callbacks.onSelectBallType("curve");
          return;
        }
        if (e.code === "Digit2" || e.code === "Numpad2") {
          callbacks.onSelectBallType("titan");
          return;
        }
        if (e.code === "Digit3" || e.code === "Numpad3") {
          callbacks.onSelectBallType("ricochet");
          return;
        }
      }

      if (e.code === "ArrowLeft" || e.code === "KeyA") state.keys.left = true;
      if (e.code === "ArrowRight" || e.code === "KeyD") state.keys.right = true;

      if (e.code === "KeyR" && state.phase !== "TITLE" && !state.onlineMode) {
        if (callbacks.onRestart) callbacks.onRestart();
        return;
      }

      if ((e.code === "Space" || e.code === "Enter") && (state.phase === "TITLE" || state.phase === "GAMEOVER")) {
        if (!state.onlineMode && callbacks.onStart) callbacks.onStart();
        return;
      }

      if (e.code === "Space" && !state.keys.space) {
        state.keys.space = true;
        if (state.phase === "AIMING" && callbacks.onBeginCharge) {
          callbacks.onBeginCharge();
        }
      }
    }

    function onKeyUp(e) {
      if (e.code === "ArrowLeft" || e.code === "KeyA") state.keys.left = false;
      if (e.code === "ArrowRight" || e.code === "KeyD") state.keys.right = false;

      if (e.code === "Space") {
        state.keys.space = false;
        if (!state.paused && state.phase === "CHARGING" && callbacks.onReleaseBall) {
          callbacks.onReleaseBall();
        }
      }
    }

    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointercancel", onPointerCancel);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    return {
      releaseAllInputs,
      destroy() {
        canvas.removeEventListener("pointermove", onPointerMove);
        canvas.removeEventListener("pointerdown", onPointerDown);
        canvas.removeEventListener("pointercancel", onPointerCancel);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerCancel);
        window.removeEventListener("blur", onBlur);
        document.removeEventListener("visibilitychange", onVisibilityChange);
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("keyup", onKeyUp);
      },
    };
  }

  return {
    attachInput,
  };
});
