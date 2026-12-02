// input.js — keyboard driving and mouse buttons. The game listens for the
// arrow keys and WASD for driving, P to pause and R to restart, and every
// menu button is a rectangle on the canvas that a click can hit.

export function createInput(canvas) {
  const keys = new Set();
  const buttons = [];
  let mouseX = -1;
  let mouseY = -1;

  const KEY_ALIASES = {
    ArrowUp: 'up',
    KeyW: 'up',
    ArrowDown: 'down',
    KeyS: 'down',
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
  };

  function onKeyDown(event) {
    if (event.code === 'ArrowUp' || event.code === 'ArrowDown' || event.code === 'Space') {
      event.preventDefault();
    }
    keys.add(event.code);
    if (event.code === 'KeyP' || event.code === 'Escape') input.pausePressed = true;
    if (event.code === 'KeyR') input.restartPressed = true;
    if (event.code === 'Enter') input.confirmPressed = true;
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function canvasPosition(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function onMouseMove(event) {
    const position = canvasPosition(event);
    mouseX = position.x;
    mouseY = position.y;
  }

  function onClick(event) {
    const position = canvasPosition(event);
    for (const button of buttons) {
      if (
        position.x >= button.x &&
        position.x <= button.x + button.width &&
        position.y >= button.y &&
        position.y <= button.y + button.height
      ) {
        button.onClick();
        return;
      }
    }
  }

  const input = {
    pausePressed: false,
    restartPressed: false,
    confirmPressed: false,
    // The driving state right now: throttle, brake and steering -1..1.
    driveState() {
      const up = keys.has('ArrowUp') || keys.has('KeyW');
      const down = keys.has('ArrowDown') || keys.has('KeyS');
      const left = keys.has('ArrowLeft') || keys.has('KeyA');
      const right = keys.has('ArrowRight') || keys.has('KeyD');
      return {
        throttle: up,
        brake: down,
        steer: (left ? -1 : 0) + (right ? 1 : 0),
      };
    },
    // Register a clickable rectangle for this frame's menu or overlay.
    addButton(x, y, width, height, onClick) {
      buttons.push({ x, y, width, height, onClick });
    },
    clearButtons() {
      buttons.length = 0;
    },
    isHovering(x, y, width, height) {
      return mouseX >= x && mouseX <= x + width && mouseY >= y && mouseY <= y + height;
    },
    consumePause() {
      const pressed = input.pausePressed;
      input.pausePressed = false;
      return pressed;
    },
    consumeRestart() {
      const pressed = input.restartPressed;
      input.restartPressed = false;
      return pressed;
    },
    consumeConfirm() {
      const pressed = input.confirmPressed;
      input.confirmPressed = false;
      return pressed;
    },
    attach() {
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      canvas.addEventListener('mousemove', onMouseMove);
      canvas.addEventListener('click', onClick);
    },
  };

  // Keep the alias table with the code that reads the keys, so a future
  // control scheme can remap without touching the game loop.
  input.keyAliases = KEY_ALIASES;
  return input;
}
