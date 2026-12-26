/* End-to-end tests for tools/build.mjs.
   Each test copies the card into a temporary folder, runs the real build there and then
   decrypts the output the same way tools/lock/lock.js does in the browser.
   Run with: npm test (or node --test) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { webcrypto } from 'node:crypto';
import vm from 'node:vm';

const run = promisify(execFile);
const ROOT = resolve(import.meta.dirname, '..');
const PASSPHRASE = 'Moon  Pie';
// Smallest data that sniffType() in build.mjs accepts as a JPEG
const FAKE_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

async function makeProject() {
  const dir = await mkdtemp(join(tmpdir(), 'birthday-build-'));
  for (const f of ['index.html', 'app.js', 'styles.css', 'tools']) await cp(join(ROOT, f), join(dir, f), { recursive: true });
  await cp(join(ROOT, 'data.example.js'), join(dir, 'data.js'));
  await writeFile(join(dir, 'photo.jpg'), FAKE_JPEG);
  return dir;
}

function build(dir, env = {}) {
  return run(process.execPath, [join(dir, 'tools', 'build.mjs')], {
    cwd: dir,
    env: { ...process.env, CARD_PASSPHRASE: PASSPHRASE, CARD_HINT: '', ...env },
  });
}

async function readLocked(dir) {
  const sandbox = { window: {} };
  vm.runInNewContext(await readFile(join(dir, '.deploy', 'site', 'locked.js'), 'utf8'), sandbox);
  return sandbox.window.BIRTHDAY_LOCKED;
}

// Mirrors deriveKey() and unlock() in tools/lock/lock.js
const normalise = (s) => s.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
async function deriveKey(locked, pass) {
  const base = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(normalise(pass)), 'PBKDF2', false, ['deriveKey']);
  return webcrypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: Buffer.from(locked.salt, 'base64'), iterations: locked.iterations, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['decrypt'],
  );
}
async function decryptData(locked, pass) {
  const key = await deriveKey(locked, pass);
  const plain = await webcrypto.subtle.decrypt(
    { name: 'AES-GCM', iv: Buffer.from(locked.iv, 'base64') }, key, Buffer.from(locked.data, 'base64'),
  );
  return { key, data: JSON.parse(new TextDecoder().decode(plain)) };
}

test('the locked data opens with the passphrase, ignoring capitals and extra spaces', async (t) => {
  const dir = await makeProject();
  t.after(() => rm(dir, { recursive: true, force: true }));
  await build(dir, { CARD_HINT: 'our favourite snack' });

  const locked = await readLocked(dir);
  assert.equal(locked.v, 1);
  assert.equal(locked.hint, 'our favourite snack');

  const { data } = await decryptData(locked, '  moon pie ');
  assert.equal(data.person.firstName, 'Mavis');
  assert.equal(data.person.photo, '', 'the plain photo path is removed');
  assert.ok(data.person.photoEnc, 'the letter photo is encrypted');
});

test('a wrong passphrase cannot decrypt the data', async (t) => {
  const dir = await makeProject();
  t.after(() => rm(dir, { recursive: true, force: true }));
  await build(dir);

  await assert.rejects(decryptData(await readLocked(dir), 'moon cake'));
});

test('photos are stored encrypted under random names and decrypt back to the original', async (t) => {
  const dir = await makeProject();
  t.after(() => rm(dir, { recursive: true, force: true }));
  await build(dir);

  const { key, data } = await decryptData(await readLocked(dir), PASSPHRASE);
  const ref = data.person.photoEnc;
  assert.match(ref.file, /^m\/[0-9a-f]{12}\.bin$/);
  assert.equal(ref.type, 'image/jpeg');
  assert.deepEqual(await readdir(join(dir, '.deploy', 'site', 'm')), [ref.file.slice(2)]);

  const buf = await readFile(join(dir, '.deploy', 'site', ref.file));
  const plain = await webcrypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.subarray(0, 12) }, key, buf.subarray(12));
  assert.deepEqual(Buffer.from(plain), FAKE_JPEG);
});

test('the build refuses a passphrase shorter than 4 characters', async (t) => {
  const dir = await makeProject();
  t.after(() => rm(dir, { recursive: true, force: true }));

  await assert.rejects(build(dir, { CARD_PASSPHRASE: ' ab ' }), /at least 4 characters/);
});

test('the build fails when personal data would be readable in the output', async (t) => {
  const dir = await makeProject();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const html = await readFile(join(dir, 'index.html'), 'utf8');
  await writeFile(join(dir, 'index.html'), html.replace('</body>', '<p>For Mavis</p>\n</body>'));

  await assert.rejects(build(dir), /Readable personal data in index\.html/);
});

test('the build explains how to create data.js when it is missing', async (t) => {
  const dir = await makeProject();
  t.after(() => rm(dir, { recursive: true, force: true }));
  await rm(join(dir, 'data.js'));

  await assert.rejects(build(dir), /Copy data\.example\.js to data\.js/);
});

test('a first name with regex characters does not break the safety scan', async (t) => {
  const dir = await makeProject();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const data = await readFile(join(dir, 'data.js'), 'utf8');
  await writeFile(join(dir, 'data.js'), data.replace('firstName: "Mavis"', 'firstName: "Mavis (Mavy"'));

  await build(dir);
  const { data: opened } = await decryptData(await readLocked(dir), PASSPHRASE);
  assert.equal(opened.person.firstName, 'Mavis (Mavy');
});

test('the safety scan finds a readable first name that ends in an accented letter', async (t) => {
  const dir = await makeProject();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const data = await readFile(join(dir, 'data.js'), 'utf8');
  await writeFile(join(dir, 'data.js'), data.replace('firstName: "Mavis"', 'firstName: "Zoë"'));
  const html = await readFile(join(dir, 'index.html'), 'utf8');
  await writeFile(join(dir, 'index.html'), html.replace('</body>', '<p>For Zoë</p>\n</body>'));

  await assert.rejects(build(dir), /Readable personal data in index\.html: "Zoë"/);
});

test('the safety scan finds the first name in the hint whatever its capitals', async (t) => {
  const dir = await makeProject();
  t.after(() => rm(dir, { recursive: true, force: true }));

  await assert.rejects(build(dir, { CARD_HINT: "mavis's favourite snack" }), /The hint contains the first name/);
});
