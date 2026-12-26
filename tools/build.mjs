/* Builds the deployable, passphrase-locked card into .deploy/site/ (git-ignored).

   - Everything personal (data.js and the photos) is encrypted with AES-256-GCM. The key comes from
     the passphrase via PBKDF2-SHA256, and lock.js decrypts it in the browser once she types it.
   - Uses the web-sized copies from .deploy/web-photos/ when present (run tools/web-photos.ps1 first).
   - data.js, data.example.js and the original photos are never copied into the site.
   - Before finishing, scans every output file for her name, the letter, captions and the song,
     and fails if any of it is readable.

   Usage (PowerShell, from the project folder):
     $env:CARD_PASSPHRASE = 'the word'; $env:CARD_HINT = 'optional hint'
     node tools/build.mjs
     Remove-Item Env:CARD_PASSPHRASE, Env:CARD_HINT
   The passphrase is never written to disk. */
import { readFile, writeFile, mkdir, rm, readdir, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, basename, dirname, resolve } from 'node:path';
import { randomBytes, pbkdf2Sync, createCipheriv } from 'node:crypto';
import vm from 'node:vm';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(ROOT, '.deploy', 'site');
const WEB = join(ROOT, '.deploy', 'web-photos');
const ITERATIONS = 600_000;

// Must match normalise() in tools/lock/lock.js
const normalise = (s) => s.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
const fail = (msg) => { console.error(`\n✗ ${msg}\n`); process.exit(1); };
const warn = (msg) => console.warn(`! ${msg}`);

const passphrase = process.env.CARD_PASSPHRASE || '';
const hint = (process.env.CARD_HINT || '').trim();
if (normalise(passphrase).length < 4) fail('Set CARD_PASSPHRASE to the secret word (at least 4 characters).');

// ---- Read data.js (the user's own file) in an isolated context ----
if (!existsSync(join(ROOT, 'data.js'))) fail('No data.js found. Copy data.example.js to data.js and fill in your own content.');
const sandbox = { window: {} };
vm.runInNewContext(await readFile(join(ROOT, 'data.js'), 'utf8'), sandbox, { filename: 'data.js', timeout: 1000 });
if (!sandbox.window.BIRTHDAY_DATA) fail('data.js did not set window.BIRTHDAY_DATA.');
const data = JSON.parse(JSON.stringify(sandbox.window.BIRTHDAY_DATA));

// ---- Key + encryption ----
const salt = randomBytes(16);
const key = pbkdf2Sync(normalise(passphrase), salt, ITERATIONS, 32, 'sha256');
function seal(buf) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  return { iv, ct: Buffer.concat([c.update(buf), c.final(), c.getAuthTag()]) };
}

// ---- Fresh output folder (keeps Vercel's .vercel link if present) ----
if (existsSync(OUT)) {
  for (const name of await readdir(OUT)) if (name !== '.vercel') await rm(join(OUT, name), { recursive: true, force: true });
}
await mkdir(join(OUT, 'm'), { recursive: true });

// ---- Photos ----
async function findFile(dir, name) { // case-insensitive, so photo2.JPG finds photo2.jpg
  if (!existsSync(dir)) return null;
  const hit = (await readdir(dir)).find((f) => f.toLowerCase() === name.toLowerCase());
  return hit ? join(dir, hit) : null;
}
function sniffType(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf.subarray(0, 4).toString('hex') === '89504e47') return 'image/png';
  if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  if (buf.subarray(0, 3).toString() === 'GIF') return 'image/gif';
  return null;
}
let photoCount = 0;
let photoBytes = 0;
async function encryptPhoto(src) {
  if (!src || /^[a-z]+:/i.test(src)) return null;
  const path = (await findFile(WEB, basename(src))) || (await findFile(join(ROOT, dirname(src)), basename(src)));
  if (!path) { warn(`photo not found, skipped: ${src}`); return null; }
  const buf = await readFile(path);
  const type = sniffType(buf);
  if (!type) { warn(`not an image, skipped: ${src}`); return null; }
  const { iv, ct } = seal(buf);
  const file = `m/${randomBytes(6).toString('hex')}.bin`; // random name: no original file names online
  await writeFile(join(OUT, file), Buffer.concat([iv, ct]));
  photoCount += 1;
  photoBytes += iv.length + ct.length;
  return { file, type };
}

if (data.person) {
  const enc = await encryptPhoto(data.person.photo);
  data.person.photo = '';
  if (enc) data.person.photoEnc = enc;
}
data.moments = (await Promise.all((data.moments || []).map(async (m) => {
  const enc = await encryptPhoto(m.src);
  return enc ? { src: '', caption: m.caption || '', enc } : null;
}))).filter(Boolean);

// ---- The encrypted data ----
const sealed = seal(Buffer.from(JSON.stringify(data), 'utf8'));
const locked = {
  v: 1,
  iterations: ITERATIONS,
  salt: salt.toString('base64'),
  iv: sealed.iv.toString('base64'),
  data: sealed.ct.toString('base64'),
  ...(hint ? { hint } : {}),
};
await writeFile(join(OUT, 'locked.js'), `window.BIRTHDAY_LOCKED = ${JSON.stringify(locked)};\n`);

// ---- index.html: load the lock instead of data.js ----
let html = await readFile(join(ROOT, 'index.html'), 'utf8');
const scripts = /<!-- data\.example\.js[\s\S]*?<script src="app\.js"><\/script>/;
if (!scripts.test(html)) fail('Could not find the data/app script tags in index.html.');
html = html
  .replace(scripts, '<!-- Locked build: lock.js decrypts locked.js with the passphrase, then starts app.js -->\n  <script src="locked.js"></script>\n  <script src="lock.js"></script>')
  .replace('<link rel="stylesheet" href="styles.css">', '<link rel="stylesheet" href="styles.css">\n  <link rel="stylesheet" href="lock.css">')
  .replace('<meta name="viewport"', '<meta name="robots" content="noindex, nofollow">\n  <meta name="viewport"');
await writeFile(join(OUT, 'index.html'), html);

for (const f of ['app.js', 'styles.css']) await copyFile(join(ROOT, f), join(OUT, f));
for (const f of ['lock.js', 'lock.css']) await copyFile(join(ROOT, 'tools', 'lock', f), join(OUT, f));

// ---- Hosting headers: no indexing, strict content policy ----
const csp = [
  "default-src 'self'", "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src https://fonts.gstatic.com",
  "img-src 'self' data: blob:", "frame-src https://open.spotify.com", "connect-src 'self'",
  "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'", "object-src 'none'",
].join('; ');
await writeFile(join(OUT, 'vercel.json'), `${JSON.stringify({
  headers: [
    { source: '/(.*)', headers: [
      { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      { key: 'Content-Security-Policy', value: csp },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
    ] },
    { source: '/m/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
  ],
}, null, 2)}\n`);

// Never upload local files Vercel may drop here (e.g. `vercel link` writes a token to .env.local)
await writeFile(join(OUT, '.vercelignore'), '.env*\n.gitignore\n.vercel\n');

// ---- Safety check: nothing personal may be readable in the output ----
const secrets = [
  data.person?.name, data.person?.photoCaption, data.letter?.from, data.darkModeName,
  ...(data.letter?.paragraphs || []), ...data.moments.map((m) => m.caption),
].filter((s) => typeof s === 'string' && s.trim().length >= 4).map((s) => s.trim());
const songId = String(data.song?.spotify || '').match(/[A-Za-z0-9]{22}/)?.[0];
if (songId) secrets.push(songId);
// The first name as a whole word: escaped, and Unicode-aware so names like "Zoë" match too
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const first = data.person?.firstName && data.person.firstName.length >= 3
  ? new RegExp(`(?<![\\p{L}\\p{N}_])${escapeRegExp(data.person.firstName)}(?![\\p{L}\\p{N}_])`, 'u')
  : null;
// The hint is shown to everyone, so look for the name there in any capitalisation. The other files
// are matched exactly, because a name like "Will" or "Mark" is also an ordinary word in the code.
if (first && new RegExp(first.source, 'iu').test(hint)) fail('The hint contains the first name, and anyone can read the hint. Choose another CARD_HINT.');
for (const f of ['index.html', 'app.js', 'styles.css', 'lock.js', 'lock.css', 'locked.js', 'vercel.json']) {
  const text = await readFile(join(OUT, f), 'utf8');
  const leak = secrets.find((s) => text.includes(s)) || (first && first.test(text) ? data.person.firstName : null);
  if (leak) fail(`Readable personal data in ${f}: "${leak.slice(0, 40)}". Not deploying this build.`);
}

console.log(`✓ Built ${OUT}`);
console.log(`  ${photoCount} photos encrypted (${Math.round(photoBytes / 1024)} KB), data encrypted, ${ITERATIONS.toLocaleString()} PBKDF2 rounds`);
console.log('  Safety scan passed: no name, letter, captions or song readable in the output.');
