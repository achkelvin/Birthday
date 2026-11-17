(() => {
  'use strict';

  /* ---------- Things you might want to change ---------- */
  const CANDLE_COUNT = 5;
  const WISHES = [
    'May your cake be tall and your to-do list short.',
    'Another lap around the sun. Nicely done.',
    "Calories don't count today. That's the rule.",
    "You're not older, you're a limited edition.",
    'Wishing you a year of small joys and big laughs.',
    'May every traffic light turn green for you today.',
    "Here's to naps, snacks and good company.",
    'May your wifi be fast and your worries slow.',
    'Today the universe owes you one. Wish wisely.',
    'More cake, more confetti, more you.',
    'May this year surprise you, only in the good ways.',
    'May your coffee be strong and your Monday far away.',
  ];

  /* ---------- Helpers ---------- */
  const $ = (sel) => document.querySelector(sel);
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const el = (tag, cls) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    return node;
  };

  const CONFETTI = ['#ff8fa3', '#ffb26b', '#ffd76a', '#7fd8be', '#7cc6fe', '#b79ced'];
  const LETTERS = ['#ff6f91', '#ff9a3c', '#f2b705', '#2fbf9b', '#3aa0f0', '#9a7be0'];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const store = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* private mode */ } },
  };

  /* ---------- Sound (all synthesised, no audio files) ---------- */
  const sound = { on: store.get('bday.sound') !== 'off', ctx: null, master: null, noise: null, songUntil: 0 };

  function audio() {
    if (!sound.on) return null;
    if (!sound.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      sound.ctx = new Ctx();
      sound.master = sound.ctx.createGain();
      sound.master.gain.value = 0.55;
      sound.master.connect(sound.ctx.destination);
    }
    if (sound.ctx.state === 'suspended') sound.ctx.resume();
    return sound.ctx;
  }

  function note(freq, at, dur, vol = 0.12, type = 'triangle') {
    const c = sound.ctx;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(vol, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain).connect(sound.master);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  function noiseBurst(at, dur, vol, from, to) {
    const c = sound.ctx;
    if (!sound.noise) {
      sound.noise = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate);
      const data = sound.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource();
    const filter = c.createBiquadFilter();
    const gain = c.createGain();
    src.buffer = sound.noise;
    filter.type = 'bandpass';
    filter.Q.value = 0.7;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + dur);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(vol, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(filter).connect(gain).connect(sound.master);
    src.start(at);
    src.stop(at + dur + 0.02);
  }

  const sfx = {
    pop() {
      const c = audio(); if (!c) return;
      const t = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      const start = rand(520, 700);
      osc.frequency.setValueAtTime(start, t);
      osc.frequency.exponentialRampToValueAtTime(start / 3.5, t + 0.1);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      osc.connect(gain).connect(sound.master);
      osc.start(t);
      osc.stop(t + 0.14);
      noiseBurst(t, 0.05, 0.12, 3000, 1200);
    },
    puff() {
      const c = audio(); if (!c) return;
      noiseBurst(c.currentTime, 0.28, 0.2, 950, 280);
    },
    chime() {
      const c = audio(); if (!c) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(f, c.currentTime + i * 0.09, 0.7, 0.1, 'sine'));
    },
    pluck(step) {
      const c = audio(); if (!c) return;
      const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
      note(scale[step % scale.length], c.currentTime, 0.5, 0.1, 'sine');
    },
    flip() {
      const c = audio(); if (!c) return;
      note(660, c.currentTime, 0.18, 0.06, 'sine');
      note(990, c.currentTime + 0.08, 0.25, 0.06, 'sine');
    },
    song() {
      const c = audio(); if (!c) return;
      if (c.currentTime < sound.songUntil) return;
      const G4 = 392, A4 = 440, B4 = 493.88, C5 = 523.25, D5 = 587.33, E5 = 659.25, F5 = 698.46, G5 = 783.99;
      const tune = [
        [G4, .75], [G4, .25], [A4, 1], [G4, 1], [C5, 1], [B4, 2],
        [G4, .75], [G4, .25], [A4, 1], [G4, 1], [D5, 1], [C5, 2],
        [G4, .75], [G4, .25], [G5, 1], [E5, 1], [C5, 1], [B4, 1], [A4, 2],
        [F5, .75], [F5, .25], [E5, 1], [C5, 1], [D5, 1], [C5, 2.6],
      ];
      const beat = 0.44;
      let t = c.currentTime + 0.5;
      for (const [freq, beats] of tune) {
        const dur = beats * beat;
        note(freq, t, dur * 1.15, 0.13, 'triangle');
        note(freq * 2, t, dur * 0.8, 0.025, 'sine');
        t += dur;
      }
      sound.songUntil = t;
    },
  };

  /* ---------- Confetti + sparkles on one canvas ---------- */
  const fx = $('#fx');
  const g = fx.getContext('2d');
  const parts = [];
  const MAX_PARTS = 700;
  let W = 0, H = 0, running = false, last = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    fx.width = Math.round(W * dpr);
    fx.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function burst(x, y, o = {}) {
    const {
      count = 40, angle = -Math.PI / 2, spread = Math.PI * 2, speed = [3, 9],
      colors = CONFETTI, shapes = ['rect', 'rect', 'ribbon', 'dot'],
      gravity = 0.16, drag = 0.985, life = [80, 140], size = [6, 11], sway = 0,
    } = o;
    const n = reduceMotion ? Math.ceil(count / 4) : count;
    for (let i = 0; i < n && parts.length < MAX_PARTS; i++) {
      const a = angle + rand(-spread / 2, spread / 2);
      const v = rand(speed[0], speed[1]);
      parts.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        g: gravity, drag, sway,
        rot: rand(0, 6.28), vr: rand(-0.2, 0.2),
        tilt: rand(0, 6.28), vt: rand(0.08, 0.22),
        wob: rand(0, 6.28),
        size: rand(size[0], size[1]),
        life: rand(life[0], life[1]),
        fade: 24,
        color: pick(colors),
        shape: pick(shapes),
      });
    }
    if (!running && parts.length) {
      running = true;
      last = performance.now();
      requestAnimationFrame(tick);
    }
  }

  function drawStar(s) {
    g.beginPath();
    g.moveTo(0, -s);
    g.quadraticCurveTo(0, 0, s, 0);
    g.quadraticCurveTo(0, 0, 0, s);
    g.quadraticCurveTo(0, 0, -s, 0);
    g.quadraticCurveTo(0, 0, 0, -s);
    g.fill();
  }

  function tick(now) {
    const k = Math.min((now - last) / 16.667, 3);
    last = now;
    g.clearRect(0, 0, W, H);

    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= k;
      if (p.life <= 0 || p.y > H + 40) { parts.splice(i, 1); continue; }

      const d = Math.pow(p.drag, k);
      p.vx *= d;
      p.vy = p.vy * d + p.g * k;
      p.x += (p.vx + Math.sin(p.wob) * p.sway) * k;
      p.y += p.vy * k;
      p.rot += p.vr * k;
      p.tilt += p.vt * k;
      p.wob += 0.08 * k;

      const alpha = Math.min(1, p.life / p.fade);
      g.globalAlpha = alpha;
      g.fillStyle = p.color;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      if (p.shape === 'dot') {
        g.beginPath();
        g.arc(0, 0, p.size * 0.42, 0, 6.283);
        g.fill();
      } else if (p.shape === 'star') {
        drawStar(p.size * (0.4 + alpha * 0.6));
      } else {
        g.scale(1, Math.cos(p.tilt));
        const w = p.shape === 'ribbon' ? p.size * 0.42 : p.size;
        const h = p.shape === 'ribbon' ? p.size * 1.8 : p.size * 0.62;
        g.fillRect(-w / 2, -h / 2, w, h);
      }
      g.restore();
    }

    g.globalAlpha = 1;
    if (parts.length) requestAnimationFrame(tick);
    else running = false;
  }

  const sparkle = (x, y, count = 8, colors = CONFETTI) => burst(x, y, {
    count, colors, shapes: ['star'], speed: [1, 3.6], gravity: 0.03, drag: 0.95, life: [28, 55], size: [6, 12],
  });

  function confettiRain() {
    const waves = reduceMotion ? 3 : 14;
    for (let i = 0; i < waves; i++) {
      setTimeout(() => {
        for (let j = 0; j < 5; j++) {
          burst(rand(0, W), -12, {
            count: 4, angle: Math.PI / 2, spread: 0.9, speed: [1, 3.5],
            gravity: 0.035, drag: 0.99, life: [230, 330], sway: 0.9,
          });
        }
      }, i * 190);
    }
    // Two soft cannons from the bottom corners
    burst(0, H, { count: 60, angle: -Math.PI / 3, spread: 0.7, speed: [9, 19] });
    burst(W, H, { count: 60, angle: -Math.PI * 2 / 3, spread: 0.7, speed: [9, 19] });
  }

  /* ---------- Toast ---------- */
  const toastEl = $('#toast');
  let toastTimer = 0;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  /* ---------- Title: every letter is a tiny xylophone key ---------- */
  const title = $('#title');
  const letters = [];

  ['Happy', 'Birthday'].forEach((text) => {
    const word = el('span', 'word');
    word.setAttribute('aria-hidden', 'true');
    for (const char of text) {
      const i = letters.length;
      const ch = el('span', 'ch');
      const inner = el('span', 'ch-in');
      ch.style.setProperty('--i', i);
      ch.style.setProperty('--c', LETTERS[i % LETTERS.length]);
      ch.dataset.i = i;
      inner.textContent = char;
      inner.addEventListener('animationend', () => ch.classList.remove('hop'));
      ch.append(inner);
      word.append(ch);
      letters.push(ch);
    }
    title.append(word);
  });

  function hop(ch) {
    ch.classList.remove('hop');
    void ch.offsetWidth; // restart the animation
    ch.classList.add('hop');
  }

  title.addEventListener('pointerover', (e) => {
    const ch = e.target.closest('.ch');
    if (ch && e.pointerType === 'mouse' && !ch.classList.contains('hop')) hop(ch);
  });

  title.addEventListener('pointerdown', (e) => {
    const ch = e.target.closest('.ch');
    if (!ch) return;
    hop(ch);
    sfx.pluck(Number(ch.dataset.i));
    const r = ch.getBoundingClientRect();
    sparkle(r.left + r.width / 2, r.top + r.height / 3, 6, [LETTERS[ch.dataset.i % LETTERS.length], '#fff']);
  });

  function letterWave() {
    letters.forEach((ch, i) => setTimeout(() => hop(ch), i * 70));
  }

  /* ---------- Name ---------- */
  const nameBtn = $('#nameBtn');
  const nameText = $('#nameText');
  const nameInput = $('#nameInput');
  const clean = (v) => (v || '').replace(/\s+/g, ' ').trim().slice(0, 24);
  let name = clean(new URLSearchParams(location.search).get('name') ?? store.get('bday.name'));
  let editing = false;

  function renderName() {
    nameText.textContent = name ? `dear ${name}` : 'add a name';
    nameBtn.classList.toggle('empty', !name);
    document.title = name ? `Happy Birthday, ${name}!` : 'Happy Birthday!';
  }

  function cardUrl() {
    const url = new URL(location.href);
    url.search = name ? `?name=${encodeURIComponent(name)}` : '';
    url.hash = '';
    return url.toString();
  }

  nameBtn.addEventListener('click', () => {
    editing = true;
    nameBtn.hidden = true;
    nameInput.hidden = false;
    nameInput.value = name;
    nameInput.focus();
    nameInput.select();
  });

  function finishEdit(save) {
    if (!editing) return;
    editing = false;
    const before = name;
    if (save) name = clean(nameInput.value);
    nameInput.hidden = true;
    nameBtn.hidden = false;
    renderName();
    if (name === before) return;
    store.set('bday.name', name);
    try { history.replaceState(null, '', cardUrl()); } catch { /* file:// pages can refuse this */ }
    if (name) {
      const r = nameBtn.getBoundingClientRect();
      burst(r.left + r.width / 2, r.top + r.height / 2, { count: 36, speed: [3, 8] });
      sfx.chime();
      letterWave();
    }
  }

  nameInput.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== 'Escape') return;
    e.preventDefault(); // otherwise the same Enter press "clicks" the button we refocus
    finishEdit(e.key === 'Enter');
    nameBtn.focus();
  });
  nameInput.addEventListener('blur', () => finishEdit(true));

  renderName();

  /* ---------- Cake + candles ---------- */
  const cake = $('#cake');
  const candlesEl = $('#candles');
  const hint = $('#hint');
  const relightWrap = $('#relightWrap');
  const HINT_LIT = hint.textContent;
  const candles = [];
  let swiping = false;
  let wished = false;

  for (let i = 0; i < CANDLE_COUNT; i++) {
    const candle = el('button', 'candle');
    candle.type = 'button';
    candle.setAttribute('aria-label', `Blow out candle ${i + 1}`);
    candle.style.setProperty('--cc', CONFETTI[(i * 2) % CONFETTI.length]);
    candle.style.setProperty('--f', `${rand(0.9, 1.4).toFixed(2)}s`);
    candle.style.setProperty('--fd', `${rand(-1.4, 0).toFixed(2)}s`);
    candle.append(el('span', 'flame'), el('span', 'smoke'), el('span', 'stick'));
    candlesEl.append(candle);
    candles.push(candle);
  }

  function setHint(text) {
    hint.style.opacity = 0;
    setTimeout(() => { hint.textContent = text; hint.style.opacity = 1; }, 260);
  }

  function blow(candle) {
    if (!candle || candle.classList.contains('out')) return;
    candle.classList.add('out');
    candle.setAttribute('aria-label', 'Candle is out');
    sfx.puff();
    if (!wished && candles.every((c) => c.classList.contains('out'))) {
      wished = true;
      setTimeout(celebrate, 380);
    }
  }

  function celebrate() {
    cake.classList.add('all-out');
    setHint('Wish made. May it come true ✨');
    relightWrap.classList.add('show');
    relightWrap.inert = false;
    confettiRain();
    letterWave();
    sfx.song();
  }

  function relight() {
    wished = false;
    cake.classList.remove('all-out');
    relightWrap.classList.remove('show');
    relightWrap.inert = true;
    setHint(HINT_LIT);
    candles.forEach((candle, i) => setTimeout(() => {
      candle.classList.remove('out');
      candle.setAttribute('aria-label', `Blow out candle ${i + 1}`);
    }, i * 110));
  }

  // Tap a flame, or press and drag across several
  let swipeX = 0, swipeY = 0;
  candlesEl.addEventListener('pointerdown', (e) => {
    swiping = true;
    swipeX = e.clientX;
    swipeY = e.clientY;
    blow(e.target.closest('.candle'));
  });
  window.addEventListener('pointermove', (e) => {
    if (!swiping) return;
    // A quick flick can jump past a candle between two events, so walk the path in small steps
    const dx = e.clientX - swipeX, dy = e.clientY - swipeY;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 8));
    for (let i = 1; i <= steps; i++) {
      const under = document.elementFromPoint(swipeX + (dx * i) / steps, swipeY + (dy * i) / steps);
      blow(under && under.closest('.candle'));
    }
    swipeX = e.clientX;
    swipeY = e.clientY;
  });
  window.addEventListener('pointerup', () => { swiping = false; });
  window.addEventListener('pointercancel', () => { swiping = false; });
  // Keyboard: Enter / Space on a focused candle
  candlesEl.addEventListener('click', (e) => blow(e.target.closest('.candle')));

  $('#relightBtn').addEventListener('click', relight);

  // Poke the cake and it wobbles
  cake.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.candle')) return;
    cake.classList.remove('wobble');
    void cake.offsetWidth;
    cake.classList.add('wobble');
  });
  cake.addEventListener('animationend', (e) => {
    if (e.animationName === 'jelly') cake.classList.remove('wobble');
  });

  /* ---------- Wish card ---------- */
  const wishBtn = $('#wish');
  const wishInner = $('#wishInner');
  const wishFaces = [$('#wishFront'), $('#wishBack')];
  let wishDeck = [];
  let wishTurns = 0;

  wishBtn.addEventListener('click', () => {
    if (!wishDeck.length) wishDeck = [...WISHES].sort(() => Math.random() - 0.5);
    wishTurns += 1;
    wishFaces[wishTurns % 2].textContent = wishDeck.pop(); // write on the hidden side, then flip
    wishInner.style.setProperty('--r', `${wishTurns * 180}deg`);
    sfx.flip();
    const r = wishBtn.getBoundingClientRect();
    sparkle(r.left + rand(20, r.width - 20), r.top + 6, 5);
  });

  /* ---------- Balloons ---------- */
  const balloonLayer = $('#balloons');
  const popsEl = $('#pops');
  const popCount = $('#popCount');
  const maxBalloons = () => (window.innerWidth < 600 ? 6 : 10);
  let pops = 0;

  const POP_CHEERS = {
    1: 'Pop! There are plenty more',
    5: 'Five down. Balloon buster!',
    10: 'Ten! Certified party animal',
    25: 'Twenty-five. Absolute legend',
    50: 'Fifty?! Go eat some cake',
  };

  function spawnBalloon() {
    if (document.hidden || balloonLayer.childElementCount >= maxBalloons()) return;
    const color = pick(CONFETTI);
    const size = rand(54, 92);
    const b = el('div', 'balloon');
    b.dataset.color = color;
    b.style.cssText = `left:${rand(2, 90).toFixed(1)}%;--size:${size.toFixed(0)}px;--dur:${rand(13, 22).toFixed(1)}s;` +
      `--sway:${rand(12, 30).toFixed(0)}px;--sd:${rand(2.8, 5).toFixed(2)}s;--c:${color}`;
    b.innerHTML =
      '<div class="balloon-sway"><svg viewBox="0 0 60 150">' +
      '<path d="M30 76q7 16 0 34t0 36" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="1.2" stroke-linecap="round"/>' +
      '<path d="M30 66l-5 9h10z" fill="var(--c)"/>' +
      '<ellipse class="skin" cx="30" cy="36" rx="26" ry="32" fill="var(--c)"/>' +
      '<ellipse cx="20" cy="22" rx="5" ry="9" fill="#fff" opacity=".45" transform="rotate(24 20 22)"/>' +
      '</svg></div>';
    b.addEventListener('animationend', (e) => { if (e.animationName === 'rise') b.remove(); });
    balloonLayer.append(b);
  }

  function popBalloon(b) {
    if (b.classList.contains('popped')) return;
    b.classList.add('popped');
    const r = b.querySelector('.skin').getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, {
      count: 22, colors: [b.dataset.color, b.dataset.color, '#fff'], speed: [2, 7], life: [45, 80], size: [5, 9],
    });
    sfx.pop();
    setTimeout(() => b.remove(), 220);

    pops += 1;
    popCount.textContent = pops;
    popsEl.classList.add('show');
    popsEl.classList.remove('bump');
    void popsEl.offsetWidth;
    popsEl.classList.add('bump');
    if (POP_CHEERS[pops]) toast(POP_CHEERS[pops]);
    if (pops % 10 === 0) burst(W / 2, H * 0.4, { count: 70, speed: [4, 12] });

    setTimeout(spawnBalloon, 500); // keep the sky stocked
  }

  balloonLayer.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.balloon');
    if (b) popBalloon(b);
  });

  function startBalloons() {
    for (let i = 0; i < 5; i++) setTimeout(spawnBalloon, i * 420);
    setInterval(spawnBalloon, 1700);
  }

  /* ---------- Opening the present ---------- */
  const intro = $('#intro');
  const party = $('#party');
  const gift = $('#gift');

  gift.addEventListener('click', () => {
    gift.classList.add('open');
    sfx.chime();
    const r = gift.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height * 0.45, {
      count: 110, angle: -Math.PI / 2, spread: Math.PI * 0.9, speed: [6, 16],
    });
    setTimeout(() => {
      intro.classList.add('gone');
      party.hidden = false;
      startBalloons();
    }, 520);
    setTimeout(() => intro.remove(), 1400);
  }, { once: true });

  /* ---------- Toolbar ---------- */
  const soundBtn = $('#soundBtn');
  const lightsBtn = $('#lightsBtn');
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  soundBtn.setAttribute('aria-pressed', String(sound.on));
  soundBtn.addEventListener('click', () => {
    sound.on = !sound.on;
    soundBtn.setAttribute('aria-pressed', String(sound.on));
    store.set('bday.sound', sound.on ? 'on' : 'off');
    if (sound.ctx) sound.master.gain.setTargetAtTime(sound.on ? 0.55 : 0, sound.ctx.currentTime, 0.04);
    if (sound.on) sfx.pluck(4);
    toast(sound.on ? 'Sound on' : 'Sound off');
  });

  lightsBtn.addEventListener('click', () => {
    const dim = document.body.classList.toggle('dim');
    lightsBtn.setAttribute('aria-pressed', String(dim));
    lightsBtn.setAttribute('aria-label', dim ? 'Turn the lights up' : 'Dim the lights');
    lightsBtn.title = dim ? 'Turn the lights up' : 'Dim the lights';
    themeMeta.content = dim ? '#1b1430' : '#fff3e6';
  });

  $('#shareBtn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(cardUrl());
      toast(name ? `Link copied. Send it to ${name}!` : 'Link copied');
    } catch {
      toast('Copy the link from the address bar to share');
    }
  });

  /* ---------- Pointer: parallax, sparkle trail, tap sparkles ---------- */
  const sky = $('#sky');
  let px = 0, py = 0, tx = 0, ty = 0, parallaxOn = false, lastTrail = 0;

  function parallax() {
    px += (tx - px) * 0.06;
    py += (ty - py) * 0.06;
    sky.style.setProperty('--mx', px.toFixed(3));
    sky.style.setProperty('--my', py.toFixed(3));
    if (Math.abs(tx - px) + Math.abs(ty - py) > 0.002) requestAnimationFrame(parallax);
    else parallaxOn = false;
  }

  window.addEventListener('pointermove', (e) => {
    if (reduceMotion) return;
    tx = (e.clientX / W) * 2 - 1;
    ty = (e.clientY / H) * 2 - 1;
    if (!parallaxOn) { parallaxOn = true; requestAnimationFrame(parallax); }

    if (e.pointerType === 'mouse' && e.timeStamp - lastTrail > 55) {
      lastTrail = e.timeStamp;
      burst(e.clientX, e.clientY, {
        count: 1, shapes: ['star'], speed: [0.2, 1], gravity: 0.02, drag: 0.94, life: [22, 38], size: [4, 8],
      });
    }
  }, { passive: true });

  document.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, input, .skin, .ch, .cake')) return;
    sparkle(e.clientX, e.clientY);
  });

  window.addEventListener('resize', resize);
  resize();
})();
