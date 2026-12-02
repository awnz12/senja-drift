// render.js — semua gambar: langit senja, laut, jalan pseudo-3D, sprite
// pinggir jalan, mobil (digambar dari path canvas, tanpa aset luar), asap
// ban, lampu hitung mundur, dan minimap. Dipakai browser dan staged shots.

import { CFG } from './config.js';
import { mulberry32 } from './random.js';
import { findSegment } from './track.js';

// ---- proyeksi pseudo-3D: titik dunia -> layar ----
export function project(p, cameraX, cameraY, cameraZ, width, height) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  p.screen.scale = CFG.cameraDepth / Math.max(1, p.camera.z);
  p.screen.x = Math.round(width / 2 + p.screen.scale * p.camera.x * (width / 2));
  p.screen.y = Math.round(height / 2 - p.screen.scale * p.camera.y * (height / 2));
  p.screen.w = Math.round(p.screen.scale * CFG.roadWidth * (width / 2));
}

// ---- langit senja: gradasi + matahari + awan + pegunungan parallax ----
const skyRng = mulberry32(4242);
const CLOUDS = Array.from({ length: 7 }, (_, i) => ({
  x: skyRng(),
  y: 0.06 + skyRng() * 0.22,
  w: 90 + skyRng() * 170,
  s: 0.4 + skyRng() * 0.8,
}));
const RIDGE = Array.from({ length: 60 }, (_, i) => 0.5 + 0.5 * Math.sin(i * 0.55) * Math.sin(i * 0.13 + 2));

export function drawSky(ctx, width, height, skyOffset, sunX) {
  const g = ctx.createLinearGradient(0, 0, 0, height * 0.62);
  g.addColorStop(0, CFG.sky.top);
  g.addColorStop(0.45, CFG.sky.mid);
  g.addColorStop(0.8, CFG.sky.low);
  g.addColorStop(1, CFG.sky.horizon);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height * 0.62);

  const horizon = height * 0.52;
  // Matahari senja + glow
  const sx = width / 2 + sunX * width * 0.22;
  const sy = horizon - 26;
  const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 120);
  glow.addColorStop(0, CFG.sky.sunGlow);
  glow.addColorStop(1, 'rgba(255, 190, 90, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sx - 130, sy - 130, 260, 260);
  ctx.fillStyle = CFG.sky.sun;
  ctx.beginPath();
  ctx.arc(sx, sy, 30, 0, Math.PI * 2);
  ctx.fill();
  // garis matahari terpotong horizon
  ctx.fillStyle = CFG.sky.horizon;
  ctx.fillRect(sx - 30, sy + 2, 60, 30);

  // Awan tipis warna persik
  ctx.fillStyle = 'rgba(255, 205, 170, 0.5)';
  for (const c of CLOUDS) {
    const cx = ((c.x + skyOffset * 0.02 * c.s) % 1.2) * width - width * 0.1;
    const cy = c.y * height;
    ctx.beginPath();
    ctx.ellipse(cx, cy, c.w, 9 + c.s * 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pegunungan dua lapis (parallax dari skyOffset)
  drawRidge(ctx, width, horizon, skyOffset * 0.35, '#6b3a63', 34, 0.6);
  drawRidge(ctx, width, horizon, skyOffset * 0.7, '#4a2a4e', 22, 1);

  // Laut di sisi kiri horizon: pita biru + kilau matahari
  const sea = ctx.createLinearGradient(0, horizon, 0, horizon + 46);
  sea.addColorStop(0, '#2a6a8a');
  sea.addColorStop(1, CFG.sea);
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizon, width * 0.62, 46);
  ctx.fillStyle = CFG.seaGlint;
  for (let i = 0; i < 5; i++) {
    const gy = horizon + 8 + i * 7;
    const gw = 60 - i * 8;
    ctx.fillRect(sx - gw / 2 + Math.sin(i * 3) * 8, gy, gw, 2);
  }
}

function drawRidge(ctx, width, horizon, off, color, amp, scale) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  for (let x = 0; x <= width; x += 16) {
    const t = ((x / width + off) % 1 + 1) % 1;
    const idx = Math.floor(t * (RIDGE.length - 1));
    ctx.lineTo(x, horizon - RIDGE[idx] * amp * scale - 2);
  }
  ctx.lineTo(width, horizon);
  ctx.closePath();
  ctx.fill();
}

// ---- jalan: gambar segmen dari jauh ke dekat, dengan clip bukit ----
function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

const ROAD_LIGHT = '#5a4a63';
const ROAD_DARK = '#524558';
const RUMBLE_RED = '#e63946';
const RUMBLE_WHITE = '#f1faee';
const SAND_LIGHT = '#b08256';
const SAND_DARK = '#a87a52';
const CLIFF_LIGHT = '#4b3345';
const CLIFF_DARK = '#452f40';

export function renderRoad(ctx, state, width, height) {
  const { track, player } = state;
  const baseSegment = findSegment(track, player.z);
  const basePercent = ((player.z % CFG.segmentLength) + CFG.segmentLength) % CFG.segmentLength / CFG.segmentLength;
  const playerSegment = findSegment(track, player.z + CFG.playerZ);
  const playerPercent = ((player.z + CFG.playerZ) % CFG.segmentLength + CFG.segmentLength) % CFG.segmentLength / CFG.segmentLength;
  const playerY = playerSegment.p1.world.y + (playerSegment.p2.world.y - playerSegment.p1.world.y) * playerPercent;

  let maxy = height;
  let x = 0;
  let dx = -(baseSegment.curve * basePercent);

  for (let n = 0; n < CFG.drawDistance; n++) {
    const seg = track.segments[(baseSegment.index + n) % track.segments.length];
    const looped = seg.index < baseSegment.index;
    const cameraZ = player.z - (looped ? track.trackLength : 0);
    project(seg.p1, player.offset * CFG.roadWidth - x, playerY + CFG.cameraHeight, cameraZ, width, height);
    project(seg.p2, player.offset * CFG.roadWidth - x - dx, playerY + CFG.cameraHeight, cameraZ, width, height);
    x += dx;
    dx += seg.curve;

    seg.clip = maxy;
    seg.fog = n / CFG.drawDistance;

    if (seg.p1.camera.z <= CFG.cameraDepth || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxy) continue;

    drawSegment(ctx, width, seg, n);
    maxy = seg.p1.screen.y;
  }
  return { baseSegment, playerY };
}

function drawSegment(ctx, width, seg, n) {
  const p1 = seg.p1.screen;
  const p2 = seg.p2.screen;
  const light = Math.floor(seg.index / CFG.rumbleLength) % 2 === 0;
  const y1 = p1.y;
  const y2 = p2.y;

  // Tanah: kiri pasir pantai, kanan tebing gelap
  const cx1 = p1.x;
  const cx2 = p2.x;
  poly(ctx, 0, y2, width, y2, width, y1, 0, y1, light ? CLIFF_LIGHT : CLIFF_DARK);
  poly(ctx, 0, y2, cx2 - p2.w * 1.9, y2, cx1 - p1.w * 1.9, y1, 0, y1, light ? SAND_LIGHT : SAND_DARK);

  // Aspal + rumble strip merah-putih + garis lajur
  const r1 = p1.w / 5;
  const r2 = p2.w / 5;
  const l1 = p1.w / 32;
  const l2 = p2.w / 32;
  poly(ctx, cx1 - p1.w - r1, y1, cx1 - p1.w, y1, cx2 - p2.w, y2, cx2 - p2.w - r2, y2, light ? RUMBLE_RED : RUMBLE_WHITE);
  poly(ctx, cx1 + p1.w + r1, y1, cx1 + p1.w, y1, cx2 + p2.w, y2, cx2 + p2.w + r2, y2, light ? RUMBLE_RED : RUMBLE_WHITE);
  poly(ctx, cx1 - p1.w, y1, cx1 + p1.w, y1, cx2 + p2.w, y2, cx2 - p2.w, y2, light ? ROAD_LIGHT : ROAD_DARK);
  if (light) {
    for (let lane = 1; lane < CFG.lanes; lane++) {
      const lx1 = cx1 - p1.w + (2 * p1.w * lane) / CFG.lanes;
      const lx2 = cx2 - p2.w + (2 * p2.w * lane) / CFG.lanes;
      poly(ctx, lx1 - l1, y1, lx1 + l1, y1, lx2 + l2, y2, lx2 - l2, y2, '#e8dcc8');
    }
  }

  // Panel pickup nitro: kotak menyala di aspal
  if (seg.pickup && !seg.pickedUp) {
    const laneX = [-0.6, 0, 0.6][seg.pickupLane ?? 1];
    const px = cx1 + laneX * p1.w;
    const pw = Math.max(4, p1.w * 0.34);
    const ph = Math.max(3, (y1 - y2) * 0.8);
    ctx.fillStyle = '#37e6ff';
    ctx.fillRect(px - pw / 2, y1 - ph, pw, ph);
    ctx.fillStyle = '#0b2b33';
    ctx.font = `bold ${Math.max(7, pw * 0.28)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('N2O', px, y1 - ph * 0.28);
  }
}

// ---- sprite pinggir jalan (digambar dari path, tanpa gambar luar) ----
export function drawSprite(ctx, seg, sprite, width, height) {
  const p = seg.p1.screen;
  if (p.y >= seg.clip || p.y <= 0) return;
  const scale = p.scale;
  const x = p.x + scale * (sprite.offset * CFG.roadWidth) * (width / 2);
  const s = Math.max(2, scale * 1600);
  if (sprite.type === 'palm') drawPalm(ctx, x, p.y, s);
  else if (sprite.type === 'rock') drawRock(ctx, x, p.y, s);
  else if (sprite.type === 'bush') drawBush(ctx, x, p.y, s);
  else if (sprite.type === 'sign') drawSign(ctx, x, p.y, s);
}

function drawPalm(ctx, x, y, s) {
  ctx.strokeStyle = '#7a4a21';
  ctx.lineWidth = Math.max(1, s * 0.09);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + s * 0.08, y - s * 0.55, x + s * 0.22, y - s * 0.95);
  ctx.stroke();
  ctx.fillStyle = '#2f9e44';
  const tx = x + s * 0.22;
  const ty = y - s * 0.95;
  for (let i = 0; i < 5; i++) {
    const ang = -Math.PI / 2 + (i - 2) * 0.55;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(tx + Math.cos(ang) * s * 0.35, ty + Math.sin(ang) * s * 0.3 - s * 0.08, tx + Math.cos(ang) * s * 0.62, ty + Math.sin(ang) * s * 0.42 + s * 0.12);
    ctx.quadraticCurveTo(tx + Math.cos(ang) * s * 0.3, ty + Math.sin(ang) * s * 0.18, tx, ty);
    ctx.fill();
  }
  ctx.fillStyle = '#8d5a2b';
  ctx.beginPath();
  ctx.arc(tx - s * 0.06, ty + s * 0.05, s * 0.09, 0, Math.PI * 2);
  ctx.arc(tx + s * 0.07, ty + s * 0.08, s * 0.08, 0, Math.PI * 2);
  ctx.fill();
}

function drawRock(ctx, x, y, s) {
  ctx.fillStyle = '#8d7d8a';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.5, y);
  ctx.lineTo(x - s * 0.34, y - s * 0.42);
  ctx.lineTo(x + s * 0.08, y - s * 0.55);
  ctx.lineTo(x + s * 0.48, y - s * 0.28);
  ctx.lineTo(x + s * 0.52, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.34, y - s * 0.42);
  ctx.lineTo(x + s * 0.08, y - s * 0.55);
  ctx.lineTo(x + s * 0.2, y - s * 0.2);
  ctx.lineTo(x - s * 0.1, y - s * 0.18);
  ctx.closePath();
  ctx.fill();
}

function drawBush(ctx, x, y, s) {
  ctx.fillStyle = '#2b7a3d';
  ctx.beginPath();
  ctx.arc(x, y - s * 0.16, s * 0.3, 0, Math.PI * 2);
  ctx.arc(x + s * 0.28, y - s * 0.1, s * 0.22, 0, Math.PI * 2);
  ctx.arc(x - s * 0.26, y - s * 0.08, s * 0.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawSign(ctx, x, y, s) {
  ctx.fillStyle = '#5b4a35';
  ctx.fillRect(x - s * 0.04, y - s * 0.8, s * 0.08, s * 0.8);
  ctx.fillStyle = '#ffc300';
  ctx.beginPath();
  ctx.moveTo(x, y - s * 1.5);
  ctx.lineTo(x + s * 0.42, y - s * 0.8);
  ctx.lineTo(x - s * 0.42, y - s * 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#111';
  ctx.lineWidth = Math.max(1, s * 0.06);
  ctx.beginPath();
  ctx.moveTo(x - s * 0.18, y - s * 1.05);
  ctx.lineTo(x + s * 0.18, y - s * 1.05);
  ctx.stroke();
}

// ---- mobil: tampak belakang, digambar dari path canvas ----
// x,y = posisi tengah bawah mobil; w = lebar mobil di layar.
export function drawCar(ctx, x, y, w, color, opts = {}) {
  const h = w * 0.52;
  const tilt = opts.tilt || 0;
  const braking = !!opts.braking;
  const nitro = !!opts.nitro;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt * 0.06);
  ctx.scale(1, 1);

  // bayangan
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 2, w * 0.52, h * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();

  // api nitro (di bawah bumper)
  if (nitro) {
    ctx.fillStyle = '#37e6ff';
    ctx.beginPath();
    ctx.moveTo(-w * 0.28, 0);
    ctx.lineTo(-w * 0.16, h * 0.42);
    ctx.lineTo(-w * 0.06, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff9f1c';
    ctx.beginPath();
    ctx.moveTo(w * 0.28, 0);
    ctx.lineTo(w * 0.16, h * 0.42);
    ctx.lineTo(w * 0.06, 0);
    ctx.closePath();
    ctx.fill();
  }

  // ban belakang
  ctx.fillStyle = '#0d0d0f';
  ctx.fillRect(-w * 0.5, -h * 0.34, w * 0.1, h * 0.34);
  ctx.fillRect(w * 0.4, -h * 0.34, w * 0.1, h * 0.34);

  // bodi utama: kap + kabin menyempit ke atas
  ctx.fillStyle = color.body;
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, 0);
  ctx.lineTo(-w * 0.46, -h * 0.62);
  ctx.lineTo(-w * 0.34, -h * 0.78);
  ctx.lineTo(w * 0.34, -h * 0.78);
  ctx.lineTo(w * 0.46, -h * 0.62);
  ctx.lineTo(w * 0.5, 0);
  ctx.closePath();
  ctx.fill();

  // kaca belakang
  ctx.fillStyle = color.glass;
  ctx.beginPath();
  ctx.moveTo(-w * 0.3, -h * 0.74);
  ctx.lineTo(-w * 0.26, -h * 0.5);
  ctx.lineTo(w * 0.26, -h * 0.5);
  ctx.lineTo(w * 0.3, -h * 0.74);
  ctx.closePath();
  ctx.fill();

  // spoiler
  ctx.fillStyle = color.dark;
  ctx.fillRect(-w * 0.44, -h * 0.86, w * 0.88, h * 0.09);
  ctx.fillRect(-w * 0.4, -h * 0.78, w * 0.05, h * 0.1);
  ctx.fillRect(w * 0.35, -h * 0.78, w * 0.05, h * 0.1);

  // garis tengah bodi + plat nomor
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(-w * 0.02, -h * 0.5, w * 0.04, h * 0.5);
  ctx.fillStyle = '#f8f9fa';
  ctx.fillRect(-w * 0.13, -h * 0.2, w * 0.26, h * 0.16);
  ctx.fillStyle = '#222';
  ctx.font = `bold ${Math.max(6, h * 0.11)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('SENJA', 0, -h * 0.08);

  // lampu belakang: menyala terang saat rem
  ctx.fillStyle = braking ? '#ff2e2e' : '#a31621';
  if (braking) {
    ctx.shadowColor = '#ff2e2e';
    ctx.shadowBlur = 14;
  }
  ctx.fillRect(-w * 0.44, -h * 0.42, w * 0.2, h * 0.09);
  ctx.fillRect(w * 0.24, -h * 0.42, w * 0.2, h * 0.09);
  ctx.shadowBlur = 0;

  // knalpot
  ctx.fillStyle = '#333';
  ctx.beginPath();
  ctx.arc(-w * 0.3, -h * 0.04, w * 0.035, 0, Math.PI * 2);
  ctx.arc(w * 0.3, -h * 0.04, w * 0.035, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// ---- gantry start/finish: tiang + papan kotak-kotak ----
export function drawGantry(ctx, seg, label) {
  const p = seg.p1.screen;
  if (p.y >= seg.clip || seg.p1.camera.z <= CFG.cameraDepth) return;
  const w = p.w;
  const top = p.y - w * 0.3;
  ctx.fillStyle = '#22242a';
  ctx.fillRect(p.x - w - 8, top, 10, p.y - top);
  ctx.fillRect(p.x + w - 2, top, 10, p.y - top);
  // papan kotak-kotak (tinggi dibatasi supaya tidak menelan langit)
  const cells = 12;
  const cw = (2 * w) / cells;
  const ch = Math.max(5, Math.min(26, w * 0.045));
  for (let i = 0; i < cells; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#111' : '#f8f9fa';
    ctx.fillRect(p.x - w + i * cw, top, cw, ch);
    ctx.fillStyle = i % 2 === 0 ? '#f8f9fa' : '#111';
    ctx.fillRect(p.x - w + i * cw, top + ch, cw, ch);
  }
  if (label) {
    ctx.fillStyle = '#111';
    ctx.font = `bold ${Math.max(10, Math.min(26, w * 0.05))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(label, p.x, top - 6);
  }
}

// ---- partikel asap ban (drift) ----
export const particles = [];
export function spawnSmoke(x, y, big) {
  if (particles.length > 90) return;
  particles.push({ x: x + (Math.random() - 0.5) * 14, y, r: big ? 9 : 5, life: 1, vx: (Math.random() - 0.5) * 22, vy: -18 - Math.random() * 14 });
}
export function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt * 1.6;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.r += dt * 16;
    if (p.life <= 0) particles.splice(i, 1);
  }
}
export function drawParticles(ctx) {
  for (const p of particles) {
    ctx.fillStyle = `rgba(230, 230, 235, ${Math.max(0, p.life * 0.5)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---- lampu hitung mundur 3-2-1-GO (di kanvas, supaya masuk screenshot) ----
export function drawCountdown(ctx, width, height, step) {
  // step: 3,2,1,0(GO)
  const cy = height * 0.3;
  const cx = width / 2;
  ctx.fillStyle = 'rgba(10, 8, 24, 0.55)';
  ctx.beginPath();
  ctx.roundRect(cx - 150, cy - 44, 300, 88, 16);
  ctx.fill();
  const colors = ['#ff2e2e', '#ffb703', '#2ec44b'];
  for (let i = 0; i < 3; i++) {
    const lit = step === 3 - i;
    ctx.fillStyle = lit ? colors[i] : '#3a3a44';
    if (lit) {
      ctx.shadowColor = colors[i];
      ctx.shadowBlur = 22;
    }
    ctx.beginPath();
    ctx.arc(cx - 90 + i * 90, cy, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  if (step === 0) {
    ctx.fillStyle = '#2ec44b';
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GO!', cx, cy + 90);
  } else {
    // Angka dengan outline gelap supaya tetap terbaca di atas matahari.
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(10, 8, 24, 0.85)';
    ctx.strokeText(String(step), cx, cy + 78);
    ctx.fillStyle = '#fff';
    ctx.fillText(String(step), cx, cy + 78);
  }
}

// ---- banner tengah (FINAL LAP / FINISH / posisi akhir) ----
export function drawBanner(ctx, width, height, text, sub) {
  ctx.fillStyle = 'rgba(10, 8, 24, 0.6)';
  ctx.beginPath();
  ctx.roundRect(width / 2 - 260, height * 0.32, 520, 92, 14);
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, width / 2, height * 0.32 + 52);
  if (sub) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(sub, width / 2, height * 0.32 + 80);
  }
}

// ---- minimap: bentuk track + titik mobil ----
export function drawMinimap(canvas, outline, cars) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of outline) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const sx = (w - 16) / Math.max(1, maxX - minX);
  const sy = (h - 16) / Math.max(1, maxY - minY);
  const s = Math.min(sx, sy);
  const ox = (w - (maxX - minX) * s) / 2 - minX * s;
  const oy = (h - (maxY - minY) * s) / 2 - minY * s;
  const px = (p) => p.x * s + ox;
  const py = (p) => p.y * s + oy;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  outline.forEach((p, i) => (i === 0 ? ctx.moveTo(px(p), py(p)) : ctx.lineTo(px(p), py(p))));
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (const c of cars) {
    const p = outline[c.idx % outline.length];
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.arc(px(p), py(p), c.player ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (c.player) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

// ---- satu frame penuh: langit + jalan + sprite + mobil + gantry ----
export function renderFrame(ctx, state, width, height) {
  const { track, player, rivals } = state;
  ctx.clearRect(0, 0, width, height);
  const skyOffset = state.skyOffset || 0;
  drawSky(ctx, width, height, skyOffset, state.sunShift || 0);

  // jalan (juga menghitung clip tiap segmen)
  const { baseSegment } = renderRoad(ctx, state, width, height);

  // sprite pinggir jalan: dari jauh ke dekat (n besar dulu)
  for (let n = CFG.drawDistance - 1; n >= 0; n--) {
    const idx = (baseSegment.index + n) % track.segments.length;
    const seg = track.segments[idx];
    // gantry di garis start/finish (segmen 0)
    if (seg.index === 0) drawGantry(ctx, seg, 'SENJA DRIFT');
    for (const sp of seg.sprites) drawSprite(ctx, seg, sp, width, height);
  }

  // rival: gambar dari yang terjauh ke terdekat, posisi relatif ke pemain
  // (di-wrap supaya mobil yang baru lewati garis tetap kegambar di depan)
  const relZ = (r) => {
    let d = r.z - player.z;
    if (d < -track.trackLength / 2) d += track.trackLength;
    if (d > track.trackLength / 2) d -= track.trackLength;
    return d;
  };
  const farFirst = [...rivals].sort((a, b) => relZ(b) - relZ(a));
  for (const r of farFirst) {
    const d = relZ(r);
    if (d < -CFG.segmentLength || d > CFG.drawDistance * CFG.segmentLength) continue;
    const rIdx = Math.floor(r.z / CFG.segmentLength) % track.segments.length;
    const seg = track.segments[(rIdx + track.segments.length) % track.segments.length];
    if (seg.p1.camera.z <= CFG.cameraDepth || seg.p1.screen.y >= seg.clip) continue;
    const scale = seg.p1.screen.scale;
    const carW = Math.max(6, seg.p1.screen.w * 0.36);
    const carX = seg.p1.screen.x + scale * r.offset * CFG.roadWidth * (width / 2);
    drawCar(ctx, carX, seg.p1.screen.y, carW, r.color, { tilt: 0 });
  }

  // mobil pemain (selalu di depan, bawah tengah)
  const shakeX = player.shake > 0 ? (Math.random() - 0.5) * player.shake * 7 : 0;
  const px = width / 2 + shakeX;
  const py = height - 30;
  const pw = 186;
  drawCar(ctx, px, py, pw, state.playerColor, {
    tilt: player.tilt,
    braking: state.input && state.input.down,
    nitro: player.nitroOn,
  });
  drawParticles(ctx);

  // lampu hitung mundur / banner
  if (state.countdownStep !== undefined && state.countdownStep !== null) {
    drawCountdown(ctx, width, height, state.countdownStep);
  }
  if (state.banner) drawBanner(ctx, width, height, state.banner, state.bannerSub);
}
