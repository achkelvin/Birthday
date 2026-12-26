/* Passphrase lock for the deployed card.
   locked.js holds the card's data encrypted (AES-GCM, key from the passphrase via PBKDF2-SHA256).
   Each photo is its own encrypted file. Nothing personal is readable until the right word is typed;
   then the data and photos are decrypted here in the browser and app.js is started.
   Built by tools/build.mjs; only used in the deployed site, never in the local working copy. */
(() => {
  'use strict';
  const L = window.BIRTHDAY_LOCKED;
  const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  // Forgiving about capitals, spaces and accents (must match normalise() in build.mjs)
  const normalise = (s) => s.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();

  const lock = document.createElement('div');
  lock.className = 'lock';
  lock.innerHTML = `
    <form class="lock-card" autocomplete="off">
      <div class="lock-icon" aria-hidden="true">♥</div>
      <h1 class="lock-title">A little card is waiting</h1>
      <p class="lock-text">Type the secret word to open it</p>
      <input class="lock-input" type="password" aria-label="Secret word" autocapitalize="none" spellcheck="false" required>
      <p class="lock-hint" hidden></p>
      <button class="lock-btn" type="submit">Open ♥</button>
      <p class="lock-msg" role="status" aria-live="polite"></p>
    </form>`;
  document.body.prepend(lock);
  document.body.classList.add('locked');

  const form = lock.querySelector('form');
  const input = lock.querySelector('.lock-input');
  const btn = lock.querySelector('.lock-btn');
  const msg = lock.querySelector('.lock-msg');
  const hint = lock.querySelector('.lock-hint');
  if (L && L.hint) { hint.textContent = `Hint: ${L.hint}`; hint.hidden = false; }
  if (!window.isSecureContext || !crypto.subtle) {
    msg.textContent = 'This card needs a secure (https) link to open.';
    btn.disabled = true;
  }
  input.focus();

  async function deriveKey(pass) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(normalise(pass)), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: fromB64(L.salt), iterations: L.iterations, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['decrypt'],
    );
  }

  // Each photo file is: 12-byte IV, then the AES-GCM ciphertext (with its tag)
  async function decryptPhoto(key, ref) {
    const res = await fetch(ref.file, { cache: 'force-cache' });
    if (!res.ok) throw new Error(`photo ${res.status}`);
    const buf = new Uint8Array(await res.arrayBuffer());
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12));
    return URL.createObjectURL(new Blob([plain], { type: ref.type }));
  }

  async function unlock(pass) {
    const key = await deriveKey(pass);
    let data;
    try {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(L.iv) }, key, fromB64(L.data));
      data = JSON.parse(new TextDecoder().decode(plain));
    } catch {
      return null; // wrong word: AES-GCM refuses to decrypt
    }
    msg.textContent = 'Opening…';
    const jobs = [];
    if (data.person && data.person.photoEnc) {
      jobs.push(decryptPhoto(key, data.person.photoEnc).then((url) => { data.person.photo = url; }).catch(() => { data.person.photo = ''; }));
      delete data.person.photoEnc;
    }
    (data.moments || []).forEach((m) => {
      if (!m.enc) return;
      jobs.push(decryptPhoto(key, m.enc).then((url) => { m.src = url; }).catch(() => { m.src = ''; }));
      delete m.enc;
    });
    await Promise.all(jobs);
    return data;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (btn.disabled || !input.value.trim()) return;
    btn.disabled = true;
    msg.textContent = 'Checking…';
    let data = null;
    try { data = await unlock(input.value); } catch { data = null; }
    if (!data) {
      btn.disabled = false;
      msg.textContent = 'Hmm, not quite. Try again ♥';
      form.classList.remove('shake');
      void form.offsetWidth;
      form.classList.add('shake');
      input.select();
      return;
    }
    window.BIRTHDAY_DATA = data;
    lock.classList.add('open');
    document.body.classList.remove('locked');
    document.querySelector('#gift').focus({ preventScroll: true }); // the form is about to go; keep keyboard users on the card
    const app = document.createElement('script');
    app.src = 'app.js';
    document.body.append(app);
    setTimeout(() => lock.remove(), 900);
  });
})();
