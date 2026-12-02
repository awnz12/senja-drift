// main.js — game loop SENJA DRIFT: state (title/countdown/racing/finish),
// waktu lap, posisi live, HUD, minimap, suara WebAudio, pause & restart.
// Mode shot (?shot=start|race|overtake|finish) merender satu frame beku
// untuk screenshot, tanpa loop.

import { CFG, PLAYER_COLOR } from './config.js';
import { buildTrack, trackOutline, findSegment } from './track.js';
import {
  makePlayer,
  makeRivals,
  updatePlayer,
  updateRival,
  checkCollisions,
  checkPickup,
  resetPickups,
  playerPosition,
} from './cars.js';
import { renderFrame, drawMinimap, spawnSmoke, updateParticles } from './render.js';
import { makeInput, bindKeyboard, bindTouch } from './input.js';
import { buildShotState } from './shots.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
canvas.width = CFG.width;
canvas.height = CFG.height;

const track = buildTrack();
const outline = trackOutline(track);

// ---------- state ----------
function freshState() {
  return {
    track,
    player: makePlayer(),
    rivals: makeRivals(track.trackLength),
    playerColor: PLAYER_COLOR,
    input: makeInput(),
    phase: 'title', // title | countdown | racing | finished
    paused: false,
    countdownStep: null,
    countdownUntil: 0,
    banner: null,
    bannerSub: null,
    bannerUntil: 0,
    skyOffset: 0,
    sunShift: 0,
    raceStartMs: 0,
    elapsedMs: 0,
    message: null,
    messageUntil: 0,
    muted: false,
    shotName: null,
  };
}

let state = freshState();
let lastTs = 0;
let minimapAt = 0;

// ---------- audio: dengung mesin + blip (WebAudio, tanpa file) ----------
let audio = null;
function ensureAudio() {
  if (audio || state.muted) return;
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ac.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 55;
    const osc2 = ac.createOscillator();
    osc2.type = 'square';
    osc2.frequency.value = 110;
    const gain = ac.createGain();
    gain.gain.value = 0;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    osc.start();
    osc2.start();
    audio = { ac, osc, osc2, gain };
  } catch (e) {
    audio = null; // tanpa audio pun game tetap jalan
  }
}
function beep(freq, durMs, vol = 0.15) {
  if (!audio || state.muted) return;
  try {
    const o = audio.ac.createOscillator();
    const g = audio.ac.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, audio.ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.ac.currentTime + durMs / 1000);
    o.connect(g);
    g.connect(audio.ac.destination);
    o.start();
    o.stop(audio.ac.currentTime + durMs / 1000);
  } catch (e) { /* abaikan */ }
}
function updateEngineSound() {
  if (!audio) return;
  const ratio = state.player.speed / (CFG.maxSpeed * CFG.nitroBoost);
  const target = state.phase === 'racing' && !state.paused ? 0.045 + ratio * 0.05 : 0;
  audio.gain.gain.value += (target - audio.gain.gain.value) * 0.1;
  audio.osc.frequency.value = 55 + ratio * 165;
  audio.osc2.frequency.value = 110 + ratio * 330;
}

// ---------- format waktu ----------
export function fmtTime(ms) {
  if (!ms || ms <= 0) return '--:--.---';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = Math.floor(ms % 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(r).padStart(3, '0')}`;
}

// ---------- HUD ----------
function updateHUD(nowMs) {
  const p = state.player;
  $('lap').textContent = `LAP ${Math.min(p.lap, CFG.totalLaps)}/${CFG.totalLaps}`;
  const pos = playerPosition(p, state.rivals, track.trackLength);
  $('pos').textContent = `POS ${pos}/8`;
  $('speed').textContent = `${Math.round(p.speed * 0.02)}`;
  $('time').textContent = fmtTime(state.elapsedMs);
  $('best').textContent = `BEST ${fmtTime(p.bestLapMs)}`;
  $('nitro-fill').style.width = `${Math.round(p.nitro)}%`;
  $('nitro-fill').classList.toggle('active', p.nitroOn);
  const msg = state.message && nowMs < state.messageUntil ? state.message : '';
  if ($('msg').textContent !== msg) $('msg').textContent = msg;
  if (nowMs - minimapAt > 200) {
    minimapAt = nowMs;
    const cars = state.rivals.map((r) => ({
      idx: Math.floor((r.z / track.trackLength) * outline.length),
      color: r.color.body,
    }));
    cars.push({
      idx: Math.floor((p.z / track.trackLength) * outline.length),
      color: '#ff5a1f',
      player: true,
    });
    drawMinimap($('minimap'), outline, cars);
  }
}

function showMessage(text, ms, nowMs) {
  state.message = text;
  state.messageUntil = nowMs + ms;
}

function showBanner(text, sub, ms, nowMs) {
  state.banner = text;
  state.bannerSub = sub;
  state.bannerUntil = nowMs + ms;
}

// ---------- alur balapan ----------
function startCountdown(nowMs) {
  state.phase = 'countdown';
  state.countdownStep = 3;
  state.countdownUntil = nowMs + 800;
  $('title').classList.add('hidden');
  $('results').classList.add('hidden');
  beep(440, 120);
}

function startRace(nowMs) {
  state.phase = 'racing';
  state.countdownStep = null;
  state.raceStartMs = nowMs;
  state.player.lapStartTime = nowMs;
  showMessage('GO! — Gas pol, kakang!', 1500, nowMs);
  beep(880, 300);
}

function resetRace() {
  const input = state.input;
  const muted = state.muted;
  state = freshState();
  state.input = input;
  state.muted = muted;
  state.player.lapStartTime = 0;
  // anyKey basi dari sebelum restart harus dibersihkan, kalau tidak title
  // langsung loncat ke countdown tanpa tombol ditekan.
  input.anyKey = false;
  input.up = input.down = input.left = input.right = input.nitro = false;
  $('results').classList.add('hidden');
  $('title').classList.remove('hidden');
  updateHUD(0);
}

function finishRace(nowMs) {
  state.phase = 'finished';
  state.countdownStep = null;
  const pos = playerPosition(state.player, state.rivals, track.trackLength);
  showBanner('FINISH!', `Posisi akhir: ${pos}/8`, 0, nowMs);
  $('res-pos').textContent = `${pos}/8`;
  $('res-time').textContent = fmtTime(state.elapsedMs);
  $('res-best').textContent = fmtTime(state.player.bestLapMs);
  $('res-title').textContent = pos === 1 ? 'JUARA! Sunset Coast milikmu!' : pos <= 3 ? 'Podium! Hampir juara!' : 'Balapan selesai!';
  $('results').classList.remove('hidden');
  beep(660, 200);
  setTimeout(() => beep(880, 300), 220);
}

// ---------- loop utama ----------
function frame(ts) {
  requestAnimationFrame(frame);
  if (state.paused) return;
  const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
  lastTs = ts;
  const nowMs = ts;
  const p = state.player;
  const input = state.input;

  // tombol edge (sekali tekan)
  if (input.restart) {
    input.restart = false;
    resetRace();
    return;
  }
  if (input.mute) {
    input.mute = false;
    state.muted = !state.muted;
    if (audio) audio.gain.gain.value = 0;
    $('mute-btn').textContent = state.muted ? 'SUARA: OFF (M)' : 'SUARA: ON (M)';
  }
  if (input.pause) {
    input.pause = false;
    if (state.phase === 'racing' || state.phase === 'countdown') {
      state.paused = true;
      $('pause').classList.remove('hidden');
      return;
    }
  }

  if (state.phase === 'title') {
    if (input.anyKey) {
      input.anyKey = false;
      ensureAudio();
      startCountdown(nowMs);
    }
    // title: kamera pelan menyusuri garis start
    state.skyOffset += dt * 0.05;
    renderFrame(ctx, state, CFG.width, CFG.height);
    updateHUD(nowMs);
    return;
  }

  if (state.phase === 'countdown') {
    if (nowMs >= state.countdownUntil) {
      if (state.countdownStep > 1) {
        state.countdownStep--;
        state.countdownUntil = nowMs + 800;
        beep(440, 120);
      } else if (state.countdownStep === 1) {
        state.countdownStep = 0;
        state.countdownUntil = nowMs + 500;
        beep(880, 200);
        startRace(nowMs);
      }
    }
    renderFrame(ctx, state, CFG.width, CFG.height);
    updateHUD(nowMs);
    return;
  }

  if (state.phase === 'racing' || state.phase === 'finished') {
    state.elapsedMs = nowMs - state.raceStartMs;
    const lapBefore = p.lap;

    if (state.phase === 'racing') {
      updatePlayer(p, input, dt, track, nowMs);
      if (p.lap > lapBefore) {
        resetPickups(track);
        if (p.finished) {
          finishRace(nowMs);
        } else if (p.lap === CFG.totalLaps) {
          showBanner('FINAL LAP', 'Satu lap lagi — habiskan nitro!', 2500, nowMs);
          showMessage('FINAL LAP!', 2500, nowMs);
          beep(660, 150);
        } else {
          showMessage(`LAP ${p.lap}/${CFG.totalLaps} — ${fmtTime(p.lastLapMs)}`, 2200, nowMs);
          beep(520, 120);
        }
      }
      // rival jalan terus walau pemain sudah finish (untuk hasil akhir)
      for (const r of state.rivals) updateRival(r, p, dt, track, nowMs);
      const hit = checkCollisions(p, state.rivals);
      if (hit) beep(140, 120, 0.25);
      if (checkPickup(p, track)) {
        showMessage('NITRO +45! (Shift untuk boost)', 1600, nowMs);
        beep(990, 90);
      }
      if (p.drifting) {
        spawnSmoke(CFG.width / 2 - 90 + p.tilt * 30, CFG.height - 14, false);
        spawnSmoke(CFG.width / 2 + 90 + p.tilt * 30, CFG.height - 14, false);
      }
    } else {
      // finished: mobil melambat sendiri sampai berhenti
      p.speed = Math.max(0, p.speed - CFG.decel * dt);
      p.z += p.speed * dt;
      for (const r of state.rivals) if (!r.finished) updateRival(r, p, dt, track, nowMs);
    }

    // langit bergerak mengikuti jalan
    const seg = findSegment(track, p.z);
    state.skyOffset += dt * (p.speed / CFG.maxSpeed) * (0.4 + seg.curve * 0.08);
    state.sunShift += (seg.curve * 0.02 - state.sunShift) * Math.min(1, dt * 2);
    if (state.banner && nowMs > state.bannerUntil && state.bannerUntil > 0) {
      state.banner = null;
      state.bannerSub = null;
    }
    updateParticles(dt);
    renderFrame(ctx, state, CFG.width, CFG.height);
    updateEngineSound();
    updateHUD(nowMs);
  }
}

// ---------- pause saat tab disembunyikan ----------
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (state.phase === 'racing' || state.phase === 'countdown')) {
    state.paused = true;
    $('pause').classList.remove('hidden');
  }
});
$('pause').addEventListener('click', () => {
  state.paused = false;
  $('pause').classList.add('hidden');
  lastTs = 0;
});
$('mute-btn').addEventListener('click', () => {
  state.muted = !state.muted;
  if (audio) audio.gain.gain.value = 0;
  $('mute-btn').textContent = state.muted ? 'SUARA: OFF (M)' : 'SUARA: ON (M)';
});
$('restart-btn').addEventListener('click', () => resetRace());

// ---------- boot ----------
bindKeyboard(state.input, ensureAudio);
bindTouch(state.input, document);

// Hook debug untuk playtest otomatis (baca state live dari console Playwright).
Object.defineProperty(window, '__senja', { get: () => state });

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  // Mode screenshot: satu frame beku, tanpa loop — dan tanpa overlay title/
  // hasil/jeda yang akan menutupi game di screenshot.
  for (const id of ['title', 'results', 'pause']) $(id).classList.add('hidden');
  state = buildShotState(shot, track);
  state.skyOffset = state.skyOffset || 0;
  renderFrame(ctx, state, CFG.width, CFG.height);
  updateHUD(state.elapsedMs || 0);
  document.title = `SENJA DRIFT — shot ${shot}`;
  window.__shotReady = true;
} else {
  $('title').classList.remove('hidden');
  updateHUD(0);
  requestAnimationFrame(frame);
}
