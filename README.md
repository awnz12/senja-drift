# SENJA DRIFT — Sunset Coast Rally

[![Competition](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?ref=76v11fx5)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/awnz12/senja-drift/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?ref=76v11fx5)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/awnz12/senja-drift/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?ref=76v11fx5)

Balapan 3 lap di sirkuit tepi pantai saat matahari terbenam. Pseudo-3D
outrun-style, digambar penuh dari canvas 2D — tanpa aset eksternal, tanpa
network. Satu loop yang gampang diingat: sweeper kanan di tepi laut,
tikungan-S, tanjakan bukit senja, turunan kiri, hairpin, lurusan pantai,
lalu sweeper kiri kembali ke garis finish.

## Cara main

Buka `game/index.html` di desktop Chrome (atau `node serve.ts` lalu buka
http://localhost:8080).

- **↑ / W** — gas · **↓ / S** — rem
- **← → / A D** — belok (belok keras di kecepatan tinggi = drift + asap ban)
- **Shift / N** — nitro (isi meter dari panel N2O biru di aspal)
- **P** — jeda · **R** — restart · **M** — suara on/off

Salip 7 rival (POS 8/8 di start, kejar sampai POS 1/8). Keluar aspal =
melambat + bergetar; menabrak rival = kecepatan terpangkas. Rubber-band
ringan menjaga rombongan tetap rapat sampai lap terakhir.

## Yang ada di game

- Sirkuit loop 500 segmen: kurva, bukit, rumble strip merah-putih, garis
  lajur, palem, karang, rambu tikungan, gantry start/finish kotak-kotak
- Langit senja bergradasi + matahari + awan + pegunungan parallax, laut
  berkilau di kiri, tebing di kanan
- HUD lengkap: lap, posisi live, speedometer km/h, waktu + best lap,
  meter nitro, minimap bentuk track
- Hitung mundur lampu 3-2-1-GO, banner FINAL LAP / FINISH, layar hasil
  (posisi akhir, total waktu, best lap) + restart
- Suara mesin WebAudio (sintesis, tanpa file audio), auto-pause saat tab
  disembunyikan, tombol sentuh untuk layar ponsel

## Struktur

```
main.ts            program hand-in (Node 22 stdlib only, menulis dossier.json)
serve.ts           server statis kecil untuk playtest localhost
game/
  index.html       canvas + HUD
  src/config.js    konstanta track / mobil / fisika
  src/random.js    RNG seeded deterministik
  src/track.js     definisi sirkuit + objek pinggir jalan + pickup nitro
  src/cars.js      mobil pemain + rival + AI + tabrakan
  src/render.js    langit / jalan / mobil / sprite / minimap
  src/input.js     keyboard + sentuhan
  src/shots.js     4 staged scene deterministik (?shot=start|race|overtake|finish)
  src/main.js      game loop, lap, hasil, suara
screenshots/      4 render game sendiri (1280x480)
```

Entry untuk bounty [Best Racing Game](https://make.fun/bounty/best-racing-game-20261202-2000?ref=76v11fx5)
di make.fun — game orisinal, ditulis dari nol di sesi ini.
