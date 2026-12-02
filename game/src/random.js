// random.js — RNG seeded deterministik (mulberry32).
// Semua keacakan visual dan AI memakai RNG ini, bukan Math.random, supaya
// staged screenshot (?shot=...) selalu menghasilkan frame yang sama.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Angka acak utuh dalam [min, max] dari sebuah fungsi next().
export function randInt(next, min, max) {
  return min + Math.floor(next() * (max - min + 1));
}

// Pilih satu elemen array secara deterministik.
export function pick(next, arr) {
  return arr[Math.floor(next() * arr.length)];
}

// Easing halus untuk bukit: 0 -> 1 tanpa lompatan.
export function easeInOut(a, b, t) {
  const k = t * t * (3 - 2 * t);
  return a + (b - a) * k;
}

// Easing masuk (lambat lalu cepat) untuk tanjakan pendek.
export function easeIn(a, b, t) {
  return a + (b - a) * t * t;
}
