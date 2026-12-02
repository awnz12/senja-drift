// SENJA DRIFT — Sunset Coast Rally
// config.js — semua konstanta track, mobil dan fisika dalam satu tempat.
// Angka-angka di sini dipilih supaya satu lap terasa ~15 detik dan balapan
// 3 lap selesai di bawah satu menit dengan kecepatan penuh.

export const CFG = {
  // kanvas (sama dengan ukuran screenshot: 1280x480)
  width: 1280,
  height: 480,

  // dunia pseudo-3D
  segmentLength: 200, // panjang satu segmen jalan, dalam unit dunia
  rumbleLength: 3, // segmen per pergantian warna rumble
  roadWidth: 2200, // setengah lebar jalan, dalam unit dunia
  lanes: 3, // garis lajur
  cameraHeight: 1050, // tinggi kamera di atas jalan
  cameraDepth: 0.84, // 1 / tan(fov/2) — makin kecil makin lebar pandangan
  drawDistance: 220, // berapa segmen ke depan yang digambar
  fogDensity: 5, // kabut senja mulai terasa setelah N segmen * density
  playerZ: 1050, // jarak kamera ke mobil pemain (dalam unit dunia)

  // balapan
  totalLaps: 3,
  rivalCount: 7, // total mobil di grid = 8 (pemain + 7 rival)
  countdownMs: 3200, // 3-2-1-GO

  // fisika pemain (unit dunia per detik)
  maxSpeed: 12000, // kecepatan penuh di aspal
  accel: 5200, // akselerasi gas
  brake: 9000, // deselerasi rem
  decel: 3200, // melambat alami saat gas dilepas
  offRoadDecel: 9000, // melambat saat keluar aspal
  offRoadLimit: 4200, // kecepatan maksimum di luar aspal
  centrifugal: 0.25, // gaya lempar keluar tikungan
  steerRate: 1.9, // seberapa cepat mobil geser lateral
  nitroBoost: 1.45, // pengali kecepatan saat nitro aktif
  nitroDrain: 34, // meter nitro habis per detik saat aktif
  nitroPickup: 45, // meter nitro dari satu pickup
  collisionSlow: 0.55, // pengali kecepatan saat menabrak rival

  // rival
  rivalBaseSpeed: 9850, // kecepatan dasar rival (sedikit di bawah pemain)
  rivalSpeedSpread: 1500, // variasi kecepatan antar rival
  rubberBand: 0.9, // koreksi kecepatan per 1000 unit jarak dari pemain

  // warna senja (dipakai render.js)
  sky: {
    top: '#2b1a4e',
    mid: '#a03a6e',
    low: '#ff7e3d',
    horizon: '#ffc46b',
    sun: '#fff3b0',
    sunGlow: 'rgba(255, 190, 90, 0.55)',
  },
  sea: '#1d4e6b',
  seaGlint: 'rgba(255, 196, 107, 0.35)',
  cliff: '#5a3a52',
  sand: '#d9a066',
};

// Warna mobil: pemain oranye senja, rival tujuh warna berbeda.
export const PLAYER_COLOR = {
  body: '#ff5a1f',
  dark: '#c73a08',
  glass: '#1c2733',
  light: '#ffd23e',
};

export const RIVAL_COLORS = [
  { body: '#2ec4ff', dark: '#0d7fb8', glass: '#10202e', light: '#bfefff' },
  { body: '#ff2e63', dark: '#b30f3c', glass: '#2e1018', light: '#ffc2d1' },
  { body: '#ffe600', dark: '#b8a400', glass: '#2e2a10', light: '#fff9b0' },
  { body: '#7CFC66', dark: '#3da32c', glass: '#122a10', light: '#d6ffd0' },
  { body: '#c77dff', dark: '#7b2fbe', glass: '#22102e', light: '#e9d5ff' },
  { body: '#f8f9fa', dark: '#9aa0a6', glass: '#1c2733', light: '#ffffff' },
  { body: '#ff9f1c', dark: '#b96e00', glass: '#2e1c10', light: '#ffe1a8' },
];
