// cars.js — mobil pemain + 7 rival: fisika, AI sederhana, dan tabrakan.
// Semua mobil memakai koordinat yang sama: z (jarak sepanjang lap, loop),
// offset (-1..1 = lebar jalan, di luar itu off-road), speed, dan lap.

import { CFG, RIVAL_COLORS } from './config.js';
import { mulberry32 } from './random.js';
import { findSegment } from './track.js';

export function makePlayer() {
  return {
    z: 0, // posisi sepanjang lap (unit dunia)
    offset: 0, // posisi lateral: -1 kiri .. 1 kanan (tepi jalan)
    speed: 0,
    lap: 1,
    lapStartTime: 0, // ms saat lap ini dimulai
    lastLapMs: 0,
    bestLapMs: 0,
    nitro: 60, // meter nitro awal 60%
    nitroOn: false,
    drifting: false, // drift keras (asap ban + skid)
    offRoad: false,
    tilt: 0, // kemiringan visual saat belok (-1..1)
    shake: 0, // getaran kamera saat off-road / tabrakan
    finished: false,
    finishMs: 0,
    startOffset: 0, // posisi grid saat start (dipakai shots)
  };
}

export function makeRivals(trackLength) {
  const rng = mulberry32(777);
  const rivals = [];
  for (let i = 0; i < CFG.rivalCount; i++) {
    rivals.push({
      id: i,
      color: RIVAL_COLORS[i],
      // Grid start: dua kolom, rival di depan pemain (pemain start paling belakang)
      z: (Math.floor(i / 2) + 1) * 260 + (i % 2) * 130,
      offset: i % 2 === 0 ? -0.45 : 0.45,
      speed: 0,
      cruise: CFG.rivalBaseSpeed + (rng() - 0.5) * CFG.rivalSpeedSpread,
      lap: 1,
      finished: false,
      finishMs: 0,
      // AI: target lajur yang dikejar perlahan, berubah di tikungan
      targetOffset: (rng() - 0.5) * 1.1,
      wobble: rng() * Math.PI * 2,
      bumped: 0, // cooldown habis tabrakan
    });
  }
  return rivals;
}

// Kemajuan total sebuah mobil (untuk hitung posisi): lap penuh + z di lap ini.
export function progressOf(car, trackLength) {
  return (car.lap - 1) * trackLength + (car.finished ? trackLength : car.z);
}

// Posisi pemain di antara 8 mobil: 1 + jumlah rival yang lebih maju.
export function playerPosition(player, rivals, trackLength) {
  const mine = progressOf(player, trackLength);
  let pos = 1;
  for (const r of rivals) if (progressOf(r, trackLength) > mine) pos++;
  return pos;
}

// --- Fisika pemain, dipanggil tiap frame ---
export function updatePlayer(player, input, dt, track, nowMs) {
  const seg = findSegment(track, player.z + CFG.playerZ);
  const speedRatio = player.speed / CFG.maxSpeed;

  // Gas / rem / melambat alami
  if (input.up) player.speed += CFG.accel * dt;
  else if (input.down) player.speed -= CFG.brake * dt;
  else player.speed -= CFG.decel * dt;

  // Nitro: Shift/N, hanya kalau meter masih ada dan mobil sedang jalan
  player.nitroOn = input.nitro && player.nitro > 0 && player.speed > 2000;
  const top = player.nitroOn ? CFG.maxSpeed * CFG.nitroBoost : CFG.maxSpeed;
  if (player.nitroOn) player.nitro = Math.max(0, player.nitro - CFG.nitroDrain * dt);

  // Belok: makin cepat makin kuat efek sentrifugal yang melempar keluar
  const steer = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  const dx = dt * CFG.steerRate * speedRatio;
  player.offset += dx * steer;
  player.offset -= dx * speedRatio * seg.curve * CFG.centrifugal;
  // Jangan sampai terbang jauh dari jalan: batas bahu pasir.
  player.offset = Math.max(-2.4, Math.min(2.4, player.offset));
  player.tilt += ((steer * 0.9 + seg.curve * 0.06) - player.tilt) * Math.min(1, dt * 8);

  // Off-road: di luar aspal mobil melambat + bergetar
  player.offRoad = Math.abs(player.offset) > 1;
  if (player.offRoad) {
    if (player.speed > CFG.offRoadLimit) player.speed -= CFG.offRoadDecel * dt;
    player.shake = Math.min(1, player.shake + dt * 6);
  } else {
    player.shake = Math.max(0, player.shake - dt * 4);
  }

  // Drift: belok keras di kecepatan tinggi -> asap ban
  player.drifting = Math.abs(steer) === 1 && speedRatio > 0.62 && Math.abs(seg.curve) > 1.5;

  // Batas kecepatan + maju
  if (player.speed > top) player.speed = Math.max(top, player.speed - CFG.brake * dt * 0.5);
  if (player.speed < 0) player.speed = 0;
  player.z += player.speed * dt;

  // Lewat garis finish: lap bertambah (z di-wrap oleh pemanggil/main.js)
  if (player.z >= track.trackLength) {
    player.z -= track.trackLength;
    const lapMs = nowMs - player.lapStartTime;
    player.lastLapMs = lapMs;
    if (player.bestLapMs === 0 || lapMs < player.bestLapMs) player.bestLapMs = lapMs;
    player.lap++;
    player.lapStartTime = nowMs;
    if (player.lap > CFG.totalLaps) {
      // Sengaja TIDAK mengunci lap ke totalLaps: main.js mendeteksi lap yang
      // melompat melewati total sebagai balapan selesai (finishRace).
      player.finished = true;
      player.finishMs = nowMs;
    }
  }
  return seg;
}

// --- AI rival: kejar cruise speed, ikut lajur, rubber-band ringan ---
export function updateRival(r, player, dt, track, nowMs) {
  const seg = findSegment(track, r.z);
  const gap = progressOf(player, track.trackLength) - progressOf(r, track.trackLength);
  // Rubber-band: rival yang tertinggal jauh sedikit lebih cepat, yang jauh
  // di depan sedikit lebih lambat — rombongan tetap rapat sepanjang balapan.
  const band = Math.max(-1, Math.min(1, gap / 9000)) * CFG.rubberBand * 900;
  const target = r.cruise + band;

  if (r.speed < target) r.speed += CFG.accel * 0.55 * dt;
  else if (r.speed > target) r.speed -= CFG.decel * 0.8 * dt;
  if (r.speed < 0) r.speed = 0;
  r.z += r.speed * dt;

  // Lajur: kejar targetOffset, tapi menghindar dari tikungan tajam
  const want = seg.curve > 2 ? -0.4 : seg.curve < -2 ? 0.4 : r.targetOffset;
  r.offset += (want - r.offset) * Math.min(1, dt * 0.9);
  // Goyangan kecil supaya rombongan terasa hidup
  r.wobble += dt * 1.3;
  r.offset += Math.sin(r.wobble) * 0.0012;
  if (r.bumped > 0) r.bumped -= dt;

  if (r.z >= track.trackLength) {
    r.z -= track.trackLength;
    r.lap++;
    if (r.lap > CFG.totalLaps) {
      r.finished = true;
      r.finishMs = nowMs;
      r.lap = CFG.totalLaps;
    }
  }
}

// --- Tabrakan pemain vs rival: pelan + dorong rival sedikit ke samping ---
export function checkCollisions(player, rivals) {
  for (const r of rivals) {
    if (r.bumped > 0 || r.finished) continue;
    const dz = Math.abs(r.z - player.z);
    const sameLap = r.lap === player.lap;
    if (sameLap && dz < 320 && Math.abs(r.offset - player.offset) < 0.32) {
      player.speed *= CFG.collisionSlow;
      player.shake = 1;
      r.bumped = 1.2;
      r.offset += (r.offset >= player.offset ? 1 : -1) * 0.25;
      r.offset = Math.max(-1.2, Math.min(1.2, r.offset));
      return r; // yang ditabrak (untuk bunyi + efek)
    }
  }
  return null;
}

// --- Pickup nitro: panel menyala di aspal, sekali per lap ---
export function checkPickup(player, track) {
  const seg = findSegment(track, player.z + CFG.playerZ);
  if (!seg.pickup || seg.pickedUp) return false;
  const laneX = [-0.6, 0, 0.6][seg.pickupLane ?? 1];
  if (Math.abs(player.offset - laneX) < 0.4) {
    seg.pickedUp = true;
    player.nitro = Math.min(100, player.nitro + CFG.nitroPickup);
    return true;
  }
  return false;
}

// Panel pickup aktif lagi tiap lap baru (reset saat pemain lewati finish).
export function resetPickups(track) {
  for (const seg of track.segments) seg.pickedUp = false;
}
