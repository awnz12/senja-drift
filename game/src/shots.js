// shots.js — 4 staged scene deterministik untuk screenshot (?shot=...).
// Tiap shot menyetel state game ke satu momen beku (seed tetap, tanpa
// Date.now / Math.random tak terseed), lalu main.js merender SATU frame.
// Shot yang sama selalu menghasilkan gambar yang sama.

import { CFG, PLAYER_COLOR } from './config.js';
import { makePlayer, makeRivals } from './cars.js';

// Posisi kamera sepanjang lap untuk tiap shot (unit dunia).
const SHOT_SPOTS = {
  start: { z: 0, lap: 1, countdown: 2, speed: 0 },
  race: { z: 34000, lap: 1, countdown: null, speed: 9800 },
  overtake: { z: 70400, lap: 2, countdown: null, speed: 14200 },
  finish: { z: 98400, lap: 3, countdown: null, speed: 11800 },
};

export const SHOT_LIST = [
  { name: 'start', file: '1-start.jpg', param: '?shot=start' },
  { name: 'race', file: '2-race.jpg', param: '?shot=race' },
  { name: 'overtake', file: '3-overtake.jpg', param: '?shot=overtake' },
  { name: 'finish', file: '4-finish.jpg', param: '?shot=finish' },
];

// Bangun state beku untuk satu shot. Mengembalikan objek state yang sama
// bentuknya dengan state main.js, siap dirender satu frame.
export function buildShotState(name, track) {
  const spot = SHOT_SPOTS[name] || SHOT_SPOTS.race;
  const player = makePlayer();
  const rivals = makeRivals(track.trackLength);
  player.z = spot.z;
  player.lap = spot.lap;
  player.speed = spot.speed;
  player.offset = name === 'overtake' ? 0.15 : 0;
  player.tilt = name === 'race' ? 0.35 : name === 'overtake' ? -0.3 : 0;
  player.nitro = name === 'overtake' ? 62 : 45;
  player.nitroOn = name === 'overtake';
  player.lapStartTime = 0;
  player.bestLapMs = name === 'finish' ? 14820 : 0;
  player.lastLapMs = name === 'finish' ? 15230 : 0;

  // Rival diposisikan deterministik di sekitar kamera shot.
  const place = (r, dz, off, speed) => {
    r.z = (spot.z + dz + track.trackLength) % track.trackLength;
    r.lap = spot.lap;
    r.offset = off;
    r.speed = speed;
    r.targetOffset = off;
  };
  if (name === 'start') {
    // Grid lengkap: pemain paling belakang, 7 rival di depan — cukup jauh
    // (900+) supaya tidak ada yang terpotong tepi layar, lajur ±0.35.
    rivals.forEach((r, i) => {
      r.z = 900 + i * 220;
      r.lap = 1;
      r.offset = i % 2 === 0 ? -0.35 : 0.35;
      r.speed = 0;
    });
    player.z = 0;
    player.offset = 0;
  } else if (name === 'race') {
    // Tikungan: 3 rival di depan dalam jarak pandang, 2 di belakang
    place(rivals[0], 2600, -0.3, 9400);
    place(rivals[1], 3800, 0.35, 9600);
    place(rivals[2], 5100, 0.05, 9200);
    place(rivals[3], -1800, -0.5, 9300);
    place(rivals[4], -3400, 0.4, 9100);
    place(rivals[5], 9000, -0.2, 9800);
    place(rivals[6], 14000, 0.3, 9500);
  } else if (name === 'overtake') {
    // Nitro aktif: dua rival di samping/depan dalam jarak pandang penuh
    // (2800-3400 unit: cukup dekat untuk terasa menyalip, cukup jauh agar
    // utuh di frame), asap ban pemain
    place(rivals[0], 2800, 0.5, 10100);
    place(rivals[1], 3400, -0.5, 9900);
    place(rivals[2], 5200, 0.1, 10300);
    place(rivals[3], -2400, -0.4, 9800);
    place(rivals[4], 6800, -0.3, 10000);
    place(rivals[5], -5200, 0.45, 9600);
    place(rivals[6], 11000, 0.2, 10200);
    player.drifting = true;
  } else if (name === 'finish') {
    // Melewati garis finish di lap 3: 1 rival di depan, 2 di belakang
    place(rivals[0], 2400, 0.3, 10400);
    place(rivals[1], -1500, -0.4, 10100);
    place(rivals[2], -3600, 0.35, 9900);
    place(rivals[3], 7200, -0.2, 10500);
    place(rivals[4], 12500, 0.1, 10000);
    place(rivals[5], -6800, -0.5, 9700);
    place(rivals[6], 17000, 0.45, 10300);
  }

  const state = {
    track,
    player,
    rivals,
    playerColor: PLAYER_COLOR,
    input: { up: false, down: false, left: false, right: false, nitro: false },
    phase: name === 'start' ? 'countdown' : 'racing',
    countdownStep: spot.countdown,
    banner: name === 'finish' ? 'FINISH!' : null,
    bannerSub: name === 'finish' ? 'Lap 3/3 — balapan selesai' : null,
    skyOffset: spot.z * 0.00012,
    sunShift: 0,
    elapsedMs: name === 'race' ? 42150 : name === 'overtake' ? 68400 : name === 'finish' ? 96800 : 0,
    message: null,
    messageUntil: 0,
    shotName: name,
  };
  return state;
}
