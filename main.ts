// main.ts — program hand-in SENJA DRIFT (ditulis sendiri, Node 22 stdlib only).
//
// Cara grader menjalankannya:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//   1. menyalin game/ dan screenshots/ dari repo ini ke MAKEFUN_OUTPUT_DIR
//      (default /output),
//   2. menulis build-manifest.json — daftar file + sha256 tiap file, jumlah
//      file, total byte, dan buildId deterministik (hash dari daftar itu),
//   3. menulis dossier.json lewat buildDossier dari ./vendor/makefun-game.ts.
//
// Determinisme: output dua run harus byte-identik (grader menjalankannya
// dua kali), jadi manifest TIDAK berisi jam dinding — buildId dihitung dari
// isi file saja, sehingga run kapan pun menghasilkan byte yang sama selama
// file sumbernya sama.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, sep } from 'node:path';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const HERE = new URL('.', import.meta.url).pathname;

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

// Kumpulkan semua file di bawah sebuah direktori, urut abjad, dengan hash-nya.
function collectFiles(dir, base) {
  const out = [];
  const walk = (d) => {
    for (const name of readdirSync(d).sort()) {
      const full = join(d, name);
      const st = statSync(full);
      if (st.isDirectory()) walk(full);
      else if (st.isFile()) {
        const bytes = readFileSync(full);
        out.push({ path: relative(base, full).split(sep).join('/'), bytes: st.size, sha256: sha256(bytes) });
      }
    }
  };
  walk(dir);
  return out;
}

function main() {
  mkdirSync(OUT, { recursive: true });

  // Bersihkan output lama dulu: run ulang tidak boleh meninggalkan file basi
  // dari build sebelumnya (mis. screenshot yang sudah dihapus dari repo).
  for (const dir of ['game', 'screenshots']) {
    rmSync(join(OUT, dir), { recursive: true, force: true });
  }
  for (const f of ['dossier.json', 'build-manifest.json']) {
    rmSync(join(OUT, f), { force: true });
  }

  // 1. salin game/ dan screenshots/ ke output
  for (const dir of ['game', 'screenshots']) {
    const src = join(HERE, dir);
    if (!existsSync(src)) throw new Error(`missing ${dir}/ in repository`);
    cpSync(src, join(OUT, dir), { recursive: true, force: true });
  }

  // 2. manifest: daftar file output + hash + total, dengan buildId dari isinya
  const files = [
    ...collectFiles(join(OUT, 'game'), OUT),
    ...collectFiles(join(OUT, 'screenshots'), OUT),
  ].sort((a, b) => (a.path < b.path ? -1 : 1));
  const totalBytes = files.reduce((n, f) => n + f.bytes, 0);
  const buildId = sha256(Buffer.from(files.map((f) => `${f.path}:${f.sha256}\n`).join(''), 'utf8'));
  const manifest = {
    game: 'SENJA DRIFT — Sunset Coast Rally',
    buildId,
    files: files.length,
    totalBytes,
    entries: files,
  };
  writeFileSync(join(OUT, 'build-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  // 3. dossier.json lewat library kit
  let dossier;
  try {
    dossier = buildDossier(OUT, CAPS);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`dossier error [${err.limit ?? 'input'}]: ${err.message}`);
      process.exit(1);
    }
    throw err;
  }
  writeFileSync(join(OUT, 'dossier.json'), dossier);
  // Self-check: dossier yang tertulis harus sama persis dengan yang
  // buildDossier hasilkan dari output ini (tangkap bila ada yang merusak
  // file di antara tulis dan baca).
  const recheck = buildDossier(OUT, CAPS);
  if (!Buffer.from(dossier).equals(Buffer.from(recheck))) {
    console.error('dossier mismatch: written dossier.json differs from a fresh buildDossier');
    process.exit(1);
  }
  console.log(`wrote ${OUT}/dossier.json (${dossier.length} bytes), ${files.length} files, build ${buildId.slice(0, 12)}`);
}

main();
