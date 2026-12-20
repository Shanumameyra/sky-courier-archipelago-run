// Keyboard + mouse + touch input. The flight model reads a plain
// intent object each frame: pitch/roll in -1..1, throttle nudges,
// and one-shot flags the main loop consumes.

export const input = {
  pitch: 0, roll: 0,
  throttleUp: false, throttleDown: false,
  brake: false, boost: false,
  mouseSteer: false, mouseX: 0, mouseY: 0,
  pressed: new Set(),
};

const down = new Set();

export function attachInput(canvas, onFirstGesture) {
  let gestured = false;
  const gesture = () => { if (!gestured) { gestured = true; onFirstGesture(); } };

  addEventListener('keydown', (e) => {
    gesture();
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!e.repeat) input.pressed.add(k);
    down.add(k);
  });
  addEventListener('keyup', (e) => down.delete(e.key.toLowerCase()));
  addEventListener('blur', () => down.clear());

  canvas.addEventListener('pointermove', (e) => {
    input.mouseX = (e.clientX / innerWidth) * 2 - 1;
    input.mouseY = (e.clientY / innerHeight) * 2 - 1;
  });
  canvas.addEventListener('pointerdown', (e) => {
    gesture();
    input.mouseSteer = true;
    input.pressed.add('pointer');
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointerup', () => { input.mouseSteer = false; });
  canvas.addEventListener('pointercancel', () => { input.mouseSteer = false; });
  canvas.addEventListener('wheel', (e) => {
    input.pressed.add(e.deltaY < 0 ? 'wheelup' : 'wheeldown');
  }, { passive: true });
}

// Called once per frame before the flight model steps.
export function pollInput() {
  const left = down.has('a') || down.has('arrowleft');
  const right = down.has('d') || down.has('arrowright');
  const up = down.has('arrowup');
  const downKey = down.has('arrowdown');
  input.roll = (right ? 1 : 0) - (left ? 1 : 0);
  // ArrowUp pushes the nose down, like a real stick; W/S is throttle.
  input.pitch = (downKey ? 1 : 0) - (up ? 1 : 0);
  if (input.mouseSteer) {
    input.roll = clampAxis(input.mouseX * 1.6);
    input.pitch = clampAxis(-input.mouseY * 1.6);
  }
  input.throttleUp = down.has('w') || down.has('shift');
  input.throttleDown = down.has('s');
  input.brake = down.has(' ');
  input.boost = down.has('shift');
}

function clampAxis(v) { return v < -1 ? -1 : v > 1 ? 1 : v; }

export function consumePress(key) {
  if (!input.pressed.has(key)) return false;
  input.pressed.delete(key);
  return true;
}

export function clearPresses() { input.pressed.clear(); }
