// track.js — definisi sirkuit Sunset Coast: satu loop tepi pantai saat senja.
// Jalan dibangun dari segmen-segmen (panjang CFG.segmentLength). Tiap segmen
// menyimpan kurva, ketinggian, dan objek pinggir jalan. Bentuk loop:
// start lurus -> sweeper kanan -> tikungan-S -> tanjakan -> turunan kiri ->
// hairpin kanan -> lurusan pantai -> sweeper kiri -> lurus finish.

import { CFG } from './config.js';
import { mulberry32, randInt, easeInOut, easeIn } from './random.js';

// Satu bagian jalan: berapa segmen, seberapa tajam belok, dan bukitnya.
const SECTIONS = [
  { len: 50, curve: 0, hill: 0 }, // 0  garis start, lurusan pantai
  { len: 60, curve: 2, hill: 0 }, // 1  sweeper kanan, laut di kiri
  { len: 40, curve: -4, hill: 0 }, // 2  S: kiri dulu
  { len: 40, curve: 4, hill: 0 }, // 3  S: balas kanan
  { len: 45, curve: 0, hill: 55 }, // 4  tanjakan bukit senja
  { len: 55, curve: -3, hill: -55 }, // 5  turunan kiri
  { len: 35, curve: 6, hill: 0 }, // 6  hairpin kanan (paling tajam)
  { len: 70, curve: 0, hill: 0 }, // 7  lurusan pantai terpanjang
  { len: 55, curve: -5, hill: 20 }, // 8  sweeper kiri menanjak ringan
  { len: 50, curve: 0, hill: -20 }, // 9  lurus finish, kembali ke garis
];

const SEG = CFG.segmentLength;

// Jenis objek pinggir jalan (digambar render.js dari path canvas).
export const SPRITE = { PALM: 'palm', ROCK: 'rock', BUSH: 'bush', SIGN: 'sign' };

export function buildTrack() {
  const rng = mulberry32(20261203);
  const segments = [];
  let y = 0; // ketinggian akhir segmen sebelumnya
  let dy = 0;

  const addSegment = (curve, targetY) => {
    const n = segments.length;
    const seg = {
      index: n,
      curve,
      // titik dunia p1 (awal) dan p2 (akhir) segmen
      p1: { world: { x: 0, y, z: n * SEG }, camera: {}, screen: {} },
      p2: { world: { x: 0, y: targetY, z: (n + 1) * SEG }, camera: {}, screen: {} },
      // objek pinggir: { type, offset } offset -1..1 relatif setengah lebar jalan,
      // di luar itu (>1) berarti di bahu/pasir, (<-1) di sisi laut.
      sprites: [],
      pickup: false, // panel nitro di aspal
      fog: 0,
      clip: 0,
    };
    segments.push(seg);
    y = targetY;
    return seg;
  };

  const addSection = (len, curve, hill) => {
    const startY = y;
    const endY = y + hill * SEG * 0.12;
    for (let i = 0; i < len; i++) {
      // kurva masuk/keluar halus: 1/4 awal dan akhir di-ease
      const t = i / len;
      const c =
        curve *
        (t < 0.25 ? easeIn(0, 1, t / 0.25) : t > 0.75 ? easeIn(1, 0, (t - 0.75) / 0.25) : 1);
      const targetY = easeInOut(startY, endY, t);
      addSegment(c, targetY);
    }
    dy = endY - startY;
  };

  for (const s of SECTIONS) addSection(s.len, s.curve, s.hill);

  // Tutup loop: segmen terakhir kembali ke ketinggian 0 supaya sambungan
  // finish -> start tidak melompat.
  const last = segments[segments.length - 1];
  last.p2.world.y = 0;

  // --- Objek pinggir jalan (seeded, jadi selalu sama) ---
  for (const seg of segments) {
    const i = seg.index;
    // Pohon palem di sisi kanan (tebing) tiap ~7 segmen, acak jaraknya.
    if (i % 7 === 2 && rng() < 0.8) {
      seg.sprites.push({ type: SPRITE.PALM, offset: 1.6 + rng() * 1.6 });
    }
    // Karang di sisi kiri (laut) tiap ~11 segmen.
    if (i % 11 === 5 && rng() < 0.7) {
      seg.sprites.push({ type: SPRITE.ROCK, offset: -1.7 - rng() * 1.2 });
    }
    // Semak di kedua sisi, jarang.
    if (i % 5 === 0 && rng() < 0.35) {
      seg.sprites.push({ type: SPRITE.BUSH, offset: (rng() < 0.5 ? -1 : 1) * (1.4 + rng()) });
    }
    // Rambu tikungan sebelum hairpin dan S.
    if (i === 235 || i === 105) {
      seg.sprites.push({ type: SPRITE.SIGN, offset: 1.5 });
    }
  }

  // --- Panel pickup nitro di aspal (tiga lajur bergantian) ---
  const pickupSpots = [90, 190, 310, 430, 520];
  for (const at of pickupSpots) {
    const seg = segments[at % segments.length];
    seg.pickup = true;
    seg.pickupLane = (at / 90) % 3 | 0; // 0 kiri, 1 tengah, 2 kanan
  }

  const trackLength = segments.length * SEG;
  return { segments, trackLength, segmentCount: segments.length };
}

// Garis tengah lintasan untuk minimap: jalan kaki segmen demi segmen,
// arah belok menumpuk dari kurva tiap segmen.
export function trackOutline(track, points = 160) {
  const { segments } = track;
  const pts = [];
  let x = 0;
  let z = 0;
  let heading = 0;
  const step = segments.length / points;
  for (let i = 0; i < points; i++) {
    const seg = segments[Math.floor(i * step) % segments.length];
    // Faktor 0.012 (bukan 0.0022): akumulasi belokan harus cukup besar supaya
    // bentuk loop sirkuit terbaca di minimap, bukan garis lurus.
    heading += seg.curve * 0.012;
    x += Math.sin(heading) * 10;
    z += Math.cos(heading) * 10;
    pts.push({ x, y: z });
  }
  return pts;
}

// Segmen tempat sebuah posisi z berada (loop tertutup: modulo panjang lap).
export function findSegment(track, z) {
  const n = track.segments.length;
  const idx = Math.floor(z / SEG) % n;
  return track.segments[(idx + n) % n];
}

// Posisi relatif pemain di dalam segmen (0..1) — dipakai untuk interpolasi.
export function segmentPercent(z) {
  return ((z % SEG) + SEG) % SEG / SEG;
}
