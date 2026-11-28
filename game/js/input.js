// Keyboard, mouse look and pointer lock. Movement state is read by the
// player each frame; clicks and hotbar picks are delivered as callbacks.
export class Input {
  constructor(canvas, handlers = {}) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.forward = false;
    this.back = false;
    this.left = false;
    this.right = false;
    this.sensitivity = 0.0022;
    this.dx = 0;
    this.dy = 0;
    this.jumpQueued = false;
    this.locked = false;
    this.enabled = false;

    const setKey = (code, down) => {
      switch (code) {
        case "KeyW": case "ArrowUp": this.forward = down; break;
        case "KeyS": case "ArrowDown": this.back = down; break;
        case "KeyA": case "ArrowLeft": this.left = down; break;
        case "KeyD": case "ArrowRight": this.right = down; break;
        case "Space":
          if (down && !this.jumpHeld) this.jumpQueued = true;
          this.jumpHeld = down;
          break;
        case "Digit1": case "Digit2": case "Digit3": case "Digit4": case "Digit5": case "Digit6":
          if (down) handlers.onSelect?.(Number(code.slice(5)) - 1);
          break;
        default: break;
      }
    };

    window.addEventListener("keydown", (e) => {
      if (!this.enabled) return;
      if (e.code === "Space") e.preventDefault();
      setKey(e.code, true);
    });
    window.addEventListener("keyup", (e) => setKey(e.code, false));
    window.addEventListener("blur", () => {
      this.forward = this.back = this.left = this.right = false;
    });

    document.addEventListener("mousemove", (e) => {
      if (!this.locked) return;
      this.dx += e.movementX;
      this.dy += e.movementY;
    });

    canvas.addEventListener("mousedown", (e) => {
      if (!this.enabled) return;
      // Clicking the world while unlocked re-captures the mouse without
      // accidentally swinging the pickaxe.
      if (!this.locked) {
        this.canvas.requestPointerLock?.();
        return;
      }
      if (e.button === 0) handlers.onMine?.();
      if (e.button === 2) handlers.onPlace?.();
    });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    canvas.addEventListener("wheel", (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      handlers.onCycle?.(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });

    document.addEventListener("pointerlockchange", () => {
      this.locked = document.pointerLockElement === canvas;
      handlers.onLockChange?.(this.locked);
    });
  }

  enable() {
    this.enabled = true;
    this.canvas.requestPointerLock?.();
  }

  disable() {
    this.enabled = false;
    this.forward = this.back = this.left = this.right = false;
    if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();
  }

  takeLook() {
    const out = { dx: this.dx, dy: this.dy };
    this.dx = 0;
    this.dy = 0;
    return out;
  }

  takeJump() {
    const j = this.jumpQueued;
    this.jumpQueued = false;
    return j;
  }
}
