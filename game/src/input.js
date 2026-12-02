// input.js — keyboard + sentuhan dasar. Satu objek state yang dibaca main.js
// tiap frame; tombol yang sama juga dipakai tombol sentuh di layar.

export function makeInput() {
  return {
    up: false, // gas: ArrowUp / W
    down: false, // rem: ArrowDown / S
    left: false, // ArrowLeft / A
    right: false, // ArrowRight / D
    nitro: false, // Shift / N
    pause: false, // P (edge: dibaca lalu direset main.js)
    restart: false, // R (edge)
    mute: false, // M (edge)
    anyKey: false, // tombol apa pun (untuk mulai audio + lewati title)
  };
}

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ShiftLeft: 'nitro',
  ShiftRight: 'nitro',
  KeyN: 'nitro',
};

export function bindKeyboard(input, onFirstKey) {
  let started = false;
  const down = (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault(); // jangan scroll halaman
    }
    const field = KEYMAP[e.code];
    if (field) input[field] = true;
    if (e.code === 'KeyP' && !e.repeat) input.pause = true;
    if (e.code === 'KeyR' && !e.repeat) input.restart = true;
    if (e.code === 'KeyM' && !e.repeat) input.mute = true;
    input.anyKey = true;
    if (!started && onFirstKey) {
      started = true;
      onFirstKey();
    }
  };
  const up = (e) => {
    const field = KEYMAP[e.code];
    if (field) input[field] = false;
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
  };
}

// Tombol sentuh (ponsel): tekan-tahan. Dipanggil main.js dengan id tombol.
export function bindTouch(input, root) {
  const hold = (id, field) => {
    const el = root.querySelector(`[data-touch="${id}"]`);
    if (!el) return;
    const on = (e) => {
      e.preventDefault();
      input[field] = true;
      input.anyKey = true;
    };
    const off = (e) => {
      e.preventDefault();
      input[field] = false;
    };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointerleave', off);
    el.addEventListener('pointercancel', off);
  };
  hold('left', 'left');
  hold('right', 'right');
  hold('gas', 'up');
  hold('brake', 'down');
  hold('nitro', 'nitro');
}
