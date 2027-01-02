(() => {
  'use strict';

  /* ---------- Personal data ----------
     Lives in data.js (loaded before this file). The fallbacks below only
     keep the card working if data.js is missing or a field is left out. */
  const DATA = window.BIRTHDAY_DATA || {};
  const PERSON = { name: '', firstName: 'you', age: 0, photo: '', photoCaption: '', ...DATA.person };
  const LETTER = (DATA.letter && DATA.letter.paragraphs) || [];
  const SIGN_OFF = (DATA.letter && DATA.letter.signOff) || 'With love,';
  const FROM = (DATA.letter && DATA.letter.from) || '';
  const MOMENTS = DATA.moments || [];
  const CAPTION_FALLBACKS = DATA.captionFallbacks && DATA.captionFallbacks.length ? DATA.captionFallbacks : ['♥'];
  const WISHES = DATA.wishes && DATA.wishes.length ? DATA.wishes : ['Happy birthday!'];
  const DOG_LINES = (DATA.dog && DATA.dog.lines && DATA.dog.lines.length) ? DATA.dog.lines : ['Boop! 🐾'];
  const DOG_DARK_LINE = (DATA.dog && DATA.dog.darkLine) || DOG_LINES[0];
  const DARK_MODE_NAME = DATA.darkModeName || 'Dark mode';
  const SONG = { spotify: '', title: 'Your song', note: '', ...DATA.song };

  /* ---------- Helpers ---------- */
  const $ = (sel) => document.querySelector(sel);
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const el = (tag, cls) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    return node;
  };
  const isDark = () => document.body.classList.contains('dim');
  const cssVar = (name) => getComputedStyle(document.body).getPropertyValue(name).trim();

  const PALETTES = {
    light: ['#f4a7b9', '#e57f98', '#f3dfb4', '#fff4dc', '#a8714d', '#d9a58a'],
    dark: ['#c8102e', '#e63946', '#ff6b7a', '#f4f4f4', '#8e0b20', '#ffffff'],
  };
  const palette = () => PALETTES[isDark() ? 'dark' : 'light'];
  const shapes = () => (isDark()
    ? ['rect', 'ribbon', 'dot', 'petal', 'bat']
    : ['rect', 'ribbon', 'dot', 'petal', 'petal']);

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const store = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* private mode */ } },
  };

  function ordinal(n) {
    const tens = n % 100;
    if (tens >= 11 && tens <= 13) return 'th';
    return { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th';
  }

  /* ---------- Lily drawing, used beside the cake and on the letter ---------- */
  function lilySVG() {
    const petal = 'M0 0C10-12 11-30 0-46C-11-30-10-12 0 0Z';
    // Six petals: three outer ones behind open first, then three freckled inner ones in front.
    // Each petal sits in its own group (.bp) so it can unfurl from its base on its own beat.
    let back = '', front = '', stamens = '';
    [60, 180, 300].forEach((a, i) => {
      back += `<g transform="rotate(${a}) scale(.92)"><g class="bp" style="--bd:${(i * 0.09).toFixed(2)}s">` +
        `<path class="petal" d="${petal}"/><path class="vein" d="M0-4V-38"/></g></g>`;
    });
    [0, 120, 240].forEach((a, i) => {
      front += `<g transform="rotate(${a})"><g class="bp" style="--bd:${(0.28 + i * 0.09).toFixed(2)}s">` +
        `<path class="petal" d="${petal}"/><path class="vein" d="M0-4V-38"/>` +
        '<circle class="lily-dot" cx="-3" cy="-14" r="1.3"/><circle class="lily-dot" cx="3" cy="-19" r="1.2"/><circle class="lily-dot" cx="-2" cy="-23" r="1"/></g></g>';
    });
    for (let i = 0; i < 6; i++) {
      const a = (i * 60 + 30) * Math.PI / 180;
      const x = (Math.sin(a) * 19).toFixed(1), y = (-Math.cos(a) * 19).toFixed(1);
      stamens += `<line class="stamen" x1="0" y1="0" x2="${x}" y2="${y}"/><ellipse class="anther" cx="${x}" cy="${y}" rx="2.6" ry="1.4" transform="rotate(${i * 60 + 30} ${x} ${y})"/>`;
    }
    return '<svg viewBox="-56 -56 112 112" aria-hidden="true">' +
      '<path class="leaf leaf-l" d="M-6 8C-30 18-46 40-50 54C-34 46-14 34-6 8Z"/>' +
      '<path class="leaf leaf-r" d="M6 10C26 24 38 44 40 56C26 46 10 34 6 10Z"/>' +
      back + front + `<g class="bs">${stamens}</g><circle class="lily-heart bh" r="5"/></svg>`;
  }

  // Play (or replay) the bloom on any element holding a lily
  function bloom(host, delay = '0s') {
    host.style.setProperty('--bloom-delay', delay);
    host.classList.remove('bloom');
    void host.offsetWidth; // restart the animations
    host.classList.add('bloom');
  }

  document.querySelectorAll('.lily').forEach((b, i) => {
    b.innerHTML = lilySVG();
    bloom(b, `${1.4 + i * 0.3}s`); // runs once the cake fades in
  });
  $('#letterLily').innerHTML = lilySVG();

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

  function sweep(from, to, at, dur, vol, type = 'sine') {
    const c = sound.ctx;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + dur);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(vol, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain).connect(sound.master);
    osc.start(at);
    osc.stop(at + dur + 0.03);
  }

  const sfx = {
    pop() {
      const c = audio(); if (!c) return;
      const t = c.currentTime;
      const start = rand(520, 700);
      sweep(start, start / 3.5, t, 0.11, 0.22);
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
    crack() { // a crunchy snap, the paper rustling as it unrolls, then a little "ta-da"
      const c = audio(); if (!c) return;
      const t = c.currentTime;
      noiseBurst(t, 0.07, 0.35, 3200, 1400);
      noiseBurst(t + 0.05, 0.09, 0.25, 2200, 900);
      noiseBurst(t + 0.34, 0.16, 0.07, 6500, 4200);
      noiseBurst(t + 0.48, 0.2, 0.05, 5200, 3600);
      note(880, t + 0.14, 0.5, 0.05, 'sine');
      note(1318.51, t + 0.22, 0.6, 0.04, 'sine');
    },
    flip() {
      const c = audio(); if (!c) return;
      note(660, c.currentTime, 0.18, 0.06, 'sine');
      note(990, c.currentTime + 0.08, 0.25, 0.06, 'sine');
    },
    boing() { // springy jelly "boi-oing"
      const c = audio(); if (!c) return;
      const t = c.currentTime;
      sweep(170, 430, t, 0.12, 0.14, 'sine');
      sweep(430, 250, t + 0.1, 0.18, 0.1, 'sine');
      sweep(250, 330, t + 0.26, 0.16, 0.06, 'sine');
    },
    yip() {
      const c = audio(); if (!c) return;
      const t = c.currentTime;
      sweep(700, 1250, t, 0.09, 0.13, 'triangle');
      sweep(820, 1400, t + 0.14, 0.08, 0.1, 'triangle');
    },
    spooky() {
      const c = audio(); if (!c) return;
      const t = c.currentTime;
      [293.66, 349.23, 415.3, 523.25].forEach((f, i) => note(f, t + i * 0.12, 0.9, 0.07, 'sine'));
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

  /* ---------- Confetti, petals, bats, hearts and sparkles on one canvas ---------- */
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
      colors = palette(), shapes: kinds = shapes(),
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
        shape: pick(kinds),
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

  function drawHeart(s) {
    g.beginPath();
    g.moveTo(0, s * 0.35);
    g.bezierCurveTo(-s * 1.1, -s * 0.35, -s * 0.45, -s * 1.05, 0, -s * 0.45);
    g.bezierCurveTo(s * 0.45, -s * 1.05, s * 1.1, -s * 0.35, 0, s * 0.35);
    g.fill();
  }

  // A small bat with flapping wings
  function drawBat(s, flap) {
    const f = 0.55 + Math.sin(flap) * 0.45;
    g.beginPath();
    g.moveTo(0, -s * 0.25);
    g.lineTo(s * 0.18, -s * 0.45);
    g.lineTo(s * 0.26, -s * 0.2);
    g.quadraticCurveTo(s * 0.7, -s * 0.6 * f, s * 1.1, -s * 0.2 * f);
    g.quadraticCurveTo(s * 0.85, 0, s * 0.8, s * 0.25);
    g.quadraticCurveTo(s * 0.55, s * 0.05, s * 0.4, s * 0.3);
    g.quadraticCurveTo(s * 0.2, s * 0.1, 0, s * 0.4);
    g.quadraticCurveTo(-s * 0.2, s * 0.1, -s * 0.4, s * 0.3);
    g.quadraticCurveTo(-s * 0.55, s * 0.05, -s * 0.8, s * 0.25);
    g.quadraticCurveTo(-s * 0.85, 0, -s * 1.1, -s * 0.2 * f);
    g.quadraticCurveTo(-s * 0.7, -s * 0.6 * f, -s * 0.26, -s * 0.2);
    g.lineTo(-s * 0.18, -s * 0.45);
    g.closePath();
    g.fill();
  }

  function tick(now) {
    const k = Math.min((now - last) / 16.667, 3);
    last = now;
    g.clearRect(0, 0, W, H);

    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= k;
      if (p.life <= 0 || p.y > H + 40 || p.y < -200) { parts.splice(i, 1); continue; }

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
      if (p.shape === 'bat') {
        g.rotate(Math.sin(p.wob) * 0.25);
        drawBat(p.size * 1.3, p.tilt * 2.2);
      } else if (p.shape === 'heart') {
        g.rotate(Math.sin(p.wob) * 0.3);
        drawHeart(p.size);
      } else {
        g.rotate(p.rot);
        if (p.shape === 'dot') {
          g.beginPath();
          g.arc(0, 0, p.size * 0.42, 0, 6.283);
          g.fill();
        } else if (p.shape === 'star') {
          drawStar(p.size * (0.4 + alpha * 0.6));
        } else if (p.shape === 'petal') {
          g.scale(1, Math.cos(p.tilt));
          g.beginPath();
          g.ellipse(0, 0, p.size * 0.32, p.size * 0.7, 0, 0, 6.283);
          g.fill();
        } else {
          g.scale(1, Math.cos(p.tilt));
          const w = p.shape === 'ribbon' ? p.size * 0.42 : p.size;
          const h = p.shape === 'ribbon' ? p.size * 1.8 : p.size * 0.62;
          g.fillRect(-w / 2, -h / 2, w, h);
        }
      }
      g.restore();
    }

    g.globalAlpha = 1;
    if (parts.length) requestAnimationFrame(tick);
    else running = false;
  }

  const sparkle = (x, y, count = 8, colors = palette()) => burst(x, y, {
    count, colors, shapes: ['star'], speed: [1, 3.6], gravity: 0.03, drag: 0.95, life: [28, 55], size: [6, 12],
  });

  const hearts = (x, y, count = 7) => burst(x, y, {
    count, colors: isDark() ? ['#e63946', '#ff6b7a', '#ffffff'] : ['#e57f98', '#f4a7b9', '#a8714d'],
    shapes: ['heart'], angle: -Math.PI / 2, spread: 1.6, speed: [1.5, 4], gravity: -0.02, drag: 0.97, life: [50, 80], size: [6, 10],
  });

  const bats = (x, y, count = 12) => burst(x, y, {
    count, colors: ['#1a1a1a', '#c8102e', '#2b0b10', '#e63946'], shapes: ['bat'],
    angle: Math.PI / 2, spread: 2.4, speed: [2, 5], gravity: -0.05, drag: 0.985, life: [120, 180], size: [9, 15], sway: 1.2,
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
    burst(0, H, { count: 60, angle: -Math.PI / 3, spread: 0.7, speed: [9, 19] });
    burst(W, H, { count: 60, angle: -Math.PI * 2 / 3, spread: 0.7, speed: [9, 19] });
  }

  /* ---------- Toast ---------- */
  const toastEl = $('#toast');
  let toastTimer = 0;
  function toast(msg, ms = 2600) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
  }

  /* ---------- Title: every letter is a tiny xylophone key ---------- */
  const title = $('#title');
  const letters = [];
  const age = PERSON.age;
  title.setAttribute('aria-label', age ? `Happy ${age}${ordinal(age)} Birthday` : 'Happy Birthday');

  const words = age
    ? [['Happy'], [String(age), ordinal(age)], ['Birthday']]
    : [['Happy'], ['Birthday']];

  words.forEach((parts) => {
    const word = el('span', 'word');
    word.setAttribute('aria-hidden', 'true');
    parts.forEach((text, partIndex) => {
      for (const char of text) {
        const i = letters.length;
        const ch = el('span', partIndex === 1 ? 'ch sup' : 'ch');
        const inner = el('span', 'ch-in');
        ch.style.setProperty('--i', i);
        ch.style.setProperty('--c', `var(--t${i % 6})`);
        ch.dataset.i = i;
        inner.textContent = char;
        inner.addEventListener('animationend', () => ch.classList.remove('hop'));
        ch.append(inner);
        word.append(ch);
        letters.push(ch);
      }
    });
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
    sparkle(r.left + r.width / 2, r.top + r.height / 3, 6, [getComputedStyle(ch).color, '#fff']);
  });

  function letterWave() {
    letters.forEach((ch, i) => setTimeout(() => hop(ch), i * 70));
  }

  /* ---------- Name ---------- */
  // The card is made for one person: the name comes only from data.js and can't be changed on the page.
  const name = PERSON.name.replace(/\s+/g, ' ').trim();
  try { localStorage.removeItem('bday.name'); } catch { /* private mode */ } // a name typed in by an older version

  function renderName() {
    $('#nameText').textContent = `dear ${name}`;
    $('#nameRow').hidden = !name;
    const head = age ? `Happy ${age}${ordinal(age)} Birthday` : 'Happy Birthday';
    document.title = name ? `${head}, ${name}!` : `${head}!`;
  }

  renderName();

  /* ---------- Cake + number candles ---------- */
  const cake = $('#cake');
  const candlesEl = $('#candles');
  const hint = $('#hint');
  const relightWrap = $('#relightWrap');
  const letterBtn = $('#letterBtn');
  const HINT_LIT = hint.textContent;
  const candles = [];
  let swiping = false;
  let wished = false;
  let letterSeen = false;

  const digits = age ? String(age).split('') : ['♥'];
  digits.forEach((d, i) => {
    const candle = el('button', 'candle');
    candle.type = 'button';
    candle.setAttribute('aria-label', `Blow out the ${d} candle`);
    candle.style.setProperty('--f', `${rand(0.9, 1.4).toFixed(2)}s`);
    candle.style.setProperty('--fd', `${rand(-1.4, 0).toFixed(2)}s`);
    const digit = el('span', 'digit');
    digit.textContent = d;
    candle.append(digit, el('span', 'wick'), el('span', 'flame'), el('span', 'smoke'));
    candlesEl.append(candle);
    candles.push(candle);
  });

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
    lilyGarden();
    document.querySelectorAll('.lily').forEach((l, i) => bloom(l, `${0.2 + i * 0.25}s`));
    sfx.song();
    if (!letterSeen) {
      letterBtn.classList.add('nudge');
      setTimeout(() => { if (!letterSeen) toast(`Psst, ${PERSON.firstName}. There's a letter for you 💌`, 3600); }, 2600);
    }
  }

  function relight() {
    wished = false;
    cake.classList.remove('all-out');
    relightWrap.classList.remove('show');
    relightWrap.inert = true;
    setHint(HINT_LIT);
    candles.forEach((candle, i) => setTimeout(() => {
      candle.classList.remove('out');
      candle.setAttribute('aria-label', `Blow out the ${digits[i]} candle`);
    }, i * 140));
  }

  // Tap a flame, or press and drag across them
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
  candlesEl.addEventListener('click', (e) => blow(e.target.closest('.candle'))); // keyboard

  $('#relightBtn').addEventListener('click', relight);

  // Poke the cake and it jiggles, squeezes its eyes shut and boings
  cake.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.candle')) return;
    cake.classList.remove('wobble');
    void cake.offsetWidth;
    cake.classList.add('wobble');
    sfx.boing();
    hearts(e.clientX, e.clientY - 10, 5);
  });
  cake.addEventListener('animationend', (e) => {
    if (e.animationName === 'jelly') cake.classList.remove('wobble');
  });

  /* ---------- Lilies ---------- */
  let lilyNote = 0;
  document.querySelectorAll('.lily').forEach((lily) => {
    lily.addEventListener('click', () => {
      bloom(lily);
      const r = lily.getBoundingClientRect();
      burst(r.left + r.width / 2, r.top + r.height / 2, {
        count: 16, colors: [cssVar('--lily'), cssVar('--lily-edge'), cssVar('--lily-heart')],
        shapes: ['petal'], speed: [1.5, 5], gravity: 0.05, drag: 0.97, life: [70, 120], size: [8, 13], sway: 0.6,
      });
      sfx.pluck(lilyNote += 2);
    });
  });

  // When the wish is made, a handful of lilies bloom around the edges of the screen, then fade
  const garden = $('#garden');
  function lilyGarden() {
    garden.replaceChildren();
    const narrow = W < 600;
    const count = narrow ? 6 : 9;
    for (let i = 0; i < count; i++) {
      const flower = el('div', 'garden-lily');
      const side = i % 2 === 0;
      // Keep them out of the middle so they frame the cake rather than cover it
      const x = narrow ? rand(-4, 82) : (side ? rand(-2, 20) : rand(72, 92));
      const y = narrow ? rand(70, 90) : rand(18, 86);
      const size = rand(narrow ? 46 : 58, narrow ? 72 : 104);
      flower.style.cssText = `left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;width:${size.toFixed(0)}px;` +
        `rotate:${rand(-30, 30).toFixed(0)}deg;--sw:${rand(4, 7).toFixed(1)}s`;
      flower.innerHTML = lilySVG();
      garden.append(flower);
      bloom(flower, `${(0.3 + i * 0.22).toFixed(2)}s`);
      setTimeout(() => flower.classList.add('fade'), 7000 + i * 200);
      setTimeout(() => flower.remove(), 9000 + i * 200);
    }
  }

  /* ---------- Fortune cookie wishes ---------- */
  // Tap: the cookie wobbles, cracks, the halves fall away and a slip unrolls with a wish.
  // Tap again: the slip crumples, a fresh cookie drops in and cracks for the next one.
  const fortune = $('#fortune');
  const slipText = $('#slipText');
  const slipLucky = $('#slipLucky');
  const fortuneHint = $('#fortuneHint');
  const fortuneLive = $('#fortuneLive');
  const wait = (ms) => new Promise((r) => setTimeout(r, reduceMotion ? 0 : ms));
  let wishDeck = [];
  let cracking = false;

  function nextWish() {
    if (!wishDeck.length) wishDeck = [...WISHES].sort(() => Math.random() - 0.5);
    return wishDeck.pop();
  }

  // Three lucky numbers, and her age is always one of them
  function luckyNumbers() {
    const nums = new Set(age > 0 ? [age] : []);
    while (nums.size < 3) nums.add(Math.floor(rand(1, 100)));
    return [...nums].sort((a, b) => a - b).join(' · ');
  }

  async function crackCookie() {
    if (cracking) return;
    cracking = true;
    if (fortune.classList.contains('open')) {
      fortune.classList.add('away'); // crumple the old slip
      sfx.puff();
      await wait(300);
      fortune.classList.add('reset'); // put the halves back together, unseen
      fortune.classList.remove('open', 'away');
      void fortune.offsetWidth;
      fortune.classList.remove('reset');
      fortune.classList.add('fresh'); // a new cookie drops in
      await wait(560);
      fortune.classList.remove('fresh');
    }
    fortune.classList.add('wobble');
    await wait(450);
    fortune.classList.remove('wobble');

    const wish = nextWish();
    slipText.textContent = wish;
    slipLucky.textContent = `Lucky numbers ${luckyNumbers()}`;
    fortuneLive.textContent = wish;
    fortune.classList.add('open');
    fortuneHint.textContent = 'Tap for another fortune';
    sfx.crack();

    const r = fortune.querySelector('.cookie').getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height * 0.55;
    burst(x, y, {
      count: 26, shapes: ['dot'], size: [3, 6], speed: [2, 6], gravity: 0.25, life: [40, 70],
      angle: -Math.PI / 2, spread: 2.6,
      colors: isDark() ? ['#4e211b', '#7a3b30', '#2d110e'] : ['#e7a04f', '#f7cd7e', '#c97a32'],
    });
    setTimeout(() => sparkle(x, y - 10, 8), 200);
    await wait(350);
    cracking = false;
  }

  fortune.addEventListener('click', crackCookie);

  /* ---------- The hidden letter + photo ---------- */
  const letter = $('#letter');
  const polaroid = $('#polaroid');
  const photo = $('#photo');
  const toolbar = $('#toolbar');
  const party = $('#party');
  const doggo = $('#doggo');
  let lastFocus = null;
  let closeTimer = 0;

  $('#letterHello').textContent = `Dear ${PERSON.firstName},`;
  const body = $('#letterBody');
  LETTER.forEach((text, i) => {
    const p = el('p');
    p.textContent = text;
    p.style.setProperty('--i', i + 1);
    body.append(p);
  });
  const sign = $('#letterSign');
  sign.style.setProperty('--i', LETTER.length + 1);
  sign.textContent = SIGN_OFF;
  const signName = el('span');
  signName.textContent = FROM ? `${FROM} ♥` : '♥';
  sign.append(signName);

  // The photo is optional: if the file isn't there, the polaroid just doesn't show
  polaroid.hidden = true;
  if (PERSON.photo) {
    photo.alt = `Photo of ${PERSON.firstName}`;
    photo.addEventListener('load', () => { polaroid.hidden = false; });
    photo.addEventListener('error', () => { polaroid.hidden = true; });
    photo.src = PERSON.photo;
  }
  $('#photoCaption').textContent = PERSON.photoCaption;

  function setBackgroundInert(on) {
    [party, toolbar, doggo].forEach((n) => { n.inert = on; });
  }

  function openLetter() {
    clearTimeout(closeTimer);
    letterSeen = true;
    letterBtn.classList.remove('nudge');
    toastEl.classList.remove('show');
    lastFocus = document.activeElement;
    letter.hidden = false;
    setBackgroundInert(true);
    requestAnimationFrame(() => requestAnimationFrame(() => letter.classList.add('open')));
    $('#paper').scrollTop = 0;
    bloom($('#letterLily'), `${0.9 + LETTER.length * 0.2}s`); // opens as the signature appears
    letter.querySelector('.letter-close').focus({ preventScroll: true });
    sfx.chime();
    setTimeout(() => {
      const r = $('#paper').getBoundingClientRect();
      burst(r.left + r.width / 2, r.top + 10, {
        count: 40, shapes: ['petal', 'heart'], angle: -Math.PI / 2, spread: 2.2, speed: [3, 8], gravity: 0.08, life: [90, 140],
      });
    }, 450);
  }

  function closeLetter() {
    if (letter.hidden) return;
    letter.classList.remove('open');
    setBackgroundInert(false);
    closeTimer = setTimeout(() => { letter.hidden = true; }, 650);
    if (lastFocus) lastFocus.focus({ preventScroll: true });
  }

  /* ---------- A glimpse of moments ---------- */
  const momentsEl = $('#moments');
  const deck = $('#deck');
  const momentsBtn = $('#momentsBtn');
  const letterMoments = $('#letterMoments');
  const momentsCount = $('#momentsCount');
  const momentsLive = $('#momentsLive');
  const momentLoaded = MOMENTS.map(() => false);
  let cards = [];
  let order = [];
  let builtFor = '';
  let deckBusy = false;
  let drag = null;
  let momentsCloseTimer = 0;
  let momentsReturnFocus = null;

  // Find out which photos really exist; only those become cards.
  // The earliest one that loads also becomes the polaroid on the Moments button.
  const momentsThumb = $('#momentsThumb');
  let thumbIndex = Infinity;
  MOMENTS.forEach((m, i) => {
    const probe = new Image();
    probe.onload = () => {
      momentLoaded[i] = true;
      momentsBtn.hidden = false;
      letterMoments.hidden = false;
      if (i < thumbIndex) { thumbIndex = i; momentsThumb.src = m.src; }
    };
    probe.src = m.src;
  });

  function buildDeck() {
    const list = MOMENTS.filter((_, i) => momentLoaded[i]);
    const key = list.map((m) => m.src).join('|');
    if (key === builtFor) return;
    builtFor = key;
    deck.replaceChildren();
    cards = list.map((m, i) => {
      const card = el('figure', 'mcard');
      const pic = el('div', 'pic');
      const img = el('img');
      img.src = m.src;
      img.alt = `Moment ${i + 1} of ${list.length}`;
      img.draggable = false;
      // Landscape photos get a landscape frame matching their shape, so nothing is cropped off the sides
      const fit = () => {
        const ratio = img.naturalWidth / img.naturalHeight;
        if (ratio > 1.05) {
          card.classList.add('wide');
          img.style.aspectRatio = String(Math.min(ratio, 2));
        }
      };
      if (img.complete && img.naturalWidth) fit(); else img.addEventListener('load', fit, { once: true });
      pic.append(img);
      const cap = el('figcaption');
      cap.textContent = m.caption || CAPTION_FALLBACKS[i % CAPTION_FALLBACKS.length];
      card.append(pic, cap);
      card.dataset.top = rand(-2.5, 2.5).toFixed(1);
      card.dataset.back = ((i % 2 ? 1 : -1) * rand(4, 10)).toFixed(1);
      deck.append(card);
      return card;
    });
    order = cards.map((_, i) => i);
    momentsEl.classList.toggle('single', cards.length === 1);
  }

  function renderDeck() {
    order.forEach((ci, k) => {
      const card = cards[ci];
      card.style.setProperty('--k', Math.min(k, 4));
      card.style.setProperty('--rot', `${k === 0 ? card.dataset.top : card.dataset.back}deg`);
      card.style.zIndex = order.length - k;
      card.classList.toggle('top', k === 0);
      card.classList.toggle('deep', k > 3);
      card.setAttribute('aria-hidden', String(k !== 0));
    });
    if (!cards.length) return;
    momentsCount.textContent = `${order[0] + 1} / ${cards.length}`;
    const caption = cards[order[0]].querySelector('figcaption').textContent;
    momentsLive.textContent = `Photo ${order[0] + 1} of ${cards.length}: ${caption}`;
  }

  // Throw the top card off to one side, then tuck it under the stack
  function nextMoment(dir = -1) {
    if (deckBusy || cards.length < 2) return;
    deckBusy = true;
    const card = cards[order[0]];
    card.classList.remove('dragging');
    card.style.setProperty('--x', `${dir * (W * 0.6 + 220)}px`);
    card.style.setProperty('--r', `${dir * 26}deg`);
    sfx.flip();
    setTimeout(() => {
      order.push(order.shift());
      card.style.setProperty('--x', '0px');
      card.style.setProperty('--r', '0deg');
      renderDeck();
      deckBusy = false;
    }, 300);
  }

  // Bring the last card back in from the side, on top
  function prevMoment() {
    if (deckBusy || cards.length < 2) return;
    deckBusy = true;
    order.unshift(order.pop());
    const card = cards[order[0]];
    card.classList.add('dragging');
    card.style.setProperty('--x', `${-(W * 0.6 + 220)}px`);
    card.style.setProperty('--r', '-26deg');
    renderDeck();
    void card.offsetWidth;
    card.classList.remove('dragging');
    card.style.setProperty('--x', '0px');
    card.style.setProperty('--r', '0deg');
    sfx.flip();
    setTimeout(() => { deckBusy = false; }, 300);
  }

  deck.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('.mcard.top');
    // Only the first finger or the main mouse button may pick up a photo
    if (!card || deckBusy || !e.isPrimary || e.button !== 0) return;
    drag = { card, pointerId: e.pointerId, x0: e.clientX, dx: 0, moved: false };
    card.classList.add('dragging');
    card.setPointerCapture(e.pointerId);
  });

  deck.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    drag.dx = e.clientX - drag.x0;
    if (Math.abs(drag.dx) > 6) drag.moved = true;
    drag.card.style.setProperty('--x', `${drag.dx}px`);
    drag.card.style.setProperty('--r', `${drag.dx / 14}deg`);
  });

  function endDrag(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const { card, dx, moved } = drag;
    const cancelled = e.type === 'pointercancel'; // the browser took the gesture over, e.g. to scroll
    drag = null;
    card.classList.remove('dragging');
    if (!moved && !cancelled) nextMoment(-1);            // a tap flips to the next photo
    else if (!cancelled && Math.abs(dx) > 80 && cards.length > 1) nextMoment(Math.sign(dx)); // a swipe throws it that way
    else {                                                // cancelled, not far enough, or nothing behind it: spring back
      card.style.setProperty('--x', '0px');
      card.style.setProperty('--r', '0deg');
    }
  }
  deck.addEventListener('pointerup', endDrag);
  deck.addEventListener('pointercancel', endDrag);

  $('#momentsNext').addEventListener('click', () => nextMoment(-1));
  $('#momentsPrev').addEventListener('click', prevMoment);

  function openMoments() {
    buildDeck();
    if (!cards.length) return;
    clearTimeout(momentsCloseTimer);
    toastEl.classList.remove('show');
    momentsReturnFocus = document.activeElement;
    order.forEach((ci, k) => cards[ci].style.setProperty('--i', k));
    renderDeck();
    momentsEl.hidden = false;
    setBackgroundInert(true);
    requestAnimationFrame(() => requestAnimationFrame(() => momentsEl.classList.add('open')));
    // With a single photo the arrows are hidden, so start from the close button
    (cards.length > 1 ? $('#momentsNext') : momentsEl.querySelector('.moments-close')).focus({ preventScroll: true });
    sfx.chime();
    setTimeout(() => burst(W / 2, H * 0.12, {
      count: 36, shapes: ['petal', 'heart', 'star'], angle: Math.PI / 2, spread: 2.6, speed: [2, 6], gravity: 0.06, sway: 0.6, life: [100, 150],
    }), 400);
  }

  function closeMoments() {
    if (momentsEl.hidden) return;
    momentsEl.classList.remove('open');
    setBackgroundInert(false);
    momentsCloseTimer = setTimeout(() => { momentsEl.hidden = true; }, 500);
    if (momentsReturnFocus && momentsReturnFocus.isConnected) momentsReturnFocus.focus({ preventScroll: true });
  }

  momentsBtn.addEventListener('click', openMoments);
  letterMoments.addEventListener('click', () => {
    closeLetter();
    setTimeout(openMoments, 380);
  });
  momentsEl.addEventListener('click', (e) => { if (e.target.closest('[data-mclose]')) closeMoments(); });
  document.addEventListener('keydown', (e) => {
    if (momentsEl.hidden) return;
    if (e.key === 'Escape') closeMoments();
    else if (e.key === 'ArrowRight') nextMoment(-1);
    else if (e.key === 'ArrowLeft') prevMoment();
  });

  /* ---------- Her song ---------- */
  // Accepts a Spotify share link (open.spotify.com/track/…, with or without /embed or ?si=…)
  // or a bare 22-character ID. The embed URL is always rebuilt from the parsed type + ID, so
  // nothing else from the data file ever reaches the iframe's src, and tracking params are dropped.
  function spotifyEmbed(value) {
    const v = String(value || '').trim();
    if (!v) return '';
    if (/^[A-Za-z0-9]{22}$/.test(v)) return `https://open.spotify.com/embed/track/${v}?theme=0`;
    let u;
    try { u = new URL(v); } catch (_) { return ''; }
    if (u.protocol !== 'https:' || u.hostname !== 'open.spotify.com') return '';
    const m = u.pathname.match(/^\/(?:intl-[a-z-]+\/)?(?:embed\/)?(track|album|playlist|episode|show)\/([A-Za-z0-9]{22})\/?$/);
    return m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}?theme=0` : '';
  }

  const songEl = $('#song');
  const songBtn = $('#songBtn');
  const songPlayer = $('#songPlayer');
  const songEmbedUrl = spotifyEmbed(SONG.spotify);
  let songCloseTimer = 0;
  let songReturnFocus = null;

  if (songEmbedUrl) {
    songBtn.hidden = false;
    $('#songBtnText').textContent = SONG.title;
    $('#songTitle').textContent = SONG.title;
    $('#songNote').textContent = SONG.note;
    $('#songNote').hidden = !SONG.note;
    songEl.querySelector('.record-label').innerHTML = lilySVG();
  } else if (SONG.spotify) {
    console.warn('song.spotify in data.js is not a Spotify link or ID, so the song section is hidden.');
  }

  function openSong() {
    if (!songEmbedUrl) return;
    clearTimeout(songCloseTimer);
    toastEl.classList.remove('show');
    songReturnFocus = document.activeElement;
    // Build the player only on first open: Spotify is not contacted until she asks for the song.
    // Kept afterwards, so the music keeps playing if she closes this and wanders the card.
    if (!songPlayer.firstChild) {
      const f = document.createElement('iframe');
      f.src = songEmbedUrl;
      f.title = `Spotify player: ${SONG.title}`;
      f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      songPlayer.appendChild(f);
    }
    songEl.hidden = false;
    setBackgroundInert(true);
    requestAnimationFrame(() => requestAnimationFrame(() => songEl.classList.add('open')));
    bloom(songEl.querySelector('.record-label'), '.35s');
    songEl.querySelector('.song-close').focus({ preventScroll: true });
    setTimeout(() => {
      const r = songEl.querySelector('.record').getBoundingClientRect();
      burst(r.left + r.width / 2, r.top + r.height / 2, {
        count: 28, shapes: ['heart', 'star'], spread: Math.PI * 2, speed: [2, 6], gravity: 0.04, life: [80, 130],
      });
    }, 450);
  }

  function closeSong() {
    if (songEl.hidden) return;
    songEl.classList.remove('open');
    setBackgroundInert(false);
    songCloseTimer = setTimeout(() => { songEl.hidden = true; }, 500);
    if (songReturnFocus && songReturnFocus.isConnected) songReturnFocus.focus({ preventScroll: true });
  }

  songBtn.addEventListener('click', openSong);
  songEl.addEventListener('click', (e) => { if (e.target.closest('[data-sclose]')) closeSong(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSong(); });

  letterBtn.addEventListener('click', openLetter);
  letter.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeLetter(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLetter(); });

  /* ---------- The dachshund ---------- */
  const doggoBtn = $('#doggoBtn');
  let dogLine = 0;
  let dogTimer = 0;

  doggoBtn.addEventListener('click', () => {
    doggo.classList.remove('happy');
    void doggo.offsetWidth;
    doggo.classList.add('happy');
    doggo.style.animationPlayState = 'paused';
    clearTimeout(dogTimer);
    dogTimer = setTimeout(() => {
      doggo.classList.remove('happy');
      doggo.style.animationPlayState = '';
    }, 1400);
    sfx.yip();
    const r = doggoBtn.getBoundingClientRect();
    hearts(r.left + r.width * 0.5, r.top + 10);
    toast(isDark() ? DOG_DARK_LINE : DOG_LINES[dogLine++ % DOG_LINES.length]);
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
  if (age > 1) POP_CHEERS[age] = `${age} pops for ${age} years 🎉`;

  function spawnBalloon() {
    if (document.hidden || balloonLayer.childElementCount >= maxBalloons()) return;
    const size = rand(54, 92);
    const b = el('div', 'balloon');
    b.style.cssText = `left:${rand(2, 90).toFixed(1)}%;--size:${size.toFixed(0)}px;--dur:${rand(13, 22).toFixed(1)}s;` +
      `--sway:${rand(12, 30).toFixed(0)}px;--sd:${rand(2.8, 5).toFixed(2)}s;--c:var(--b${Math.floor(rand(0, 5))})`;
    b.innerHTML =
      '<div class="balloon-sway"><svg viewBox="0 0 60 150">' +
      '<path d="M30 76q7 16 0 34t0 36" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="1.2" stroke-linecap="round"/>' +
      '<path class="knot" d="M30 66l-5 9h10z"/>' +
      '<ellipse class="skin" cx="30" cy="36" rx="26" ry="32"/>' +
      '<ellipse cx="20" cy="22" rx="5" ry="9" fill="#fff" opacity=".45" transform="rotate(24 20 22)"/>' +
      '</svg></div>';
    b.addEventListener('animationend', (e) => { if (e.animationName === 'rise') b.remove(); });
    balloonLayer.append(b);
  }

  function popBalloon(b) {
    if (b.classList.contains('popped')) return;
    b.classList.add('popped');
    const skin = b.querySelector('.skin');
    const color = getComputedStyle(skin).fill;
    const r = skin.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, {
      count: 22, colors: [color, color, isDark() ? '#ff4d5e' : '#fff'], speed: [2, 7], life: [45, 80], size: [5, 9],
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
    if (pops % 10 === 0 || pops === age) burst(W / 2, H * 0.4, { count: 70, speed: [4, 12] });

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
  const gift = $('#gift');
  $('#introHint').textContent = `Something for you, ${PERSON.firstName}. Tap to open.`;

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
      setTimeout(() => { doggo.hidden = false; }, 2500);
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

  function applyTheme(dark) {
    document.body.classList.toggle('dim', dark);
    lightsBtn.setAttribute('aria-pressed', String(dark));
    const label = dark ? 'Back to daylight' : DARK_MODE_NAME;
    lightsBtn.setAttribute('aria-label', label);
    lightsBtn.title = label;
    themeMeta.content = dark ? '#0b0507' : '#fdf1e4';
  }
  applyTheme(isDark()); // set the button's label from the data on load

  lightsBtn.addEventListener('click', () => {
    const dark = !isDark();
    if (document.startViewTransition && !reduceMotion) document.startViewTransition(() => applyTheme(dark));
    else applyTheme(dark);
    const r = lightsBtn.getBoundingClientRect();
    if (dark) {
      sfx.spooky();
      setTimeout(() => bats(r.left + r.width / 2, r.bottom, 14), 250);
      toast(`${DARK_MODE_NAME} 🦇`);
    } else {
      sfx.chime();
      setTimeout(() => burst(r.left + r.width / 2, r.bottom, {
        count: 30, shapes: ['petal'], angle: Math.PI / 2, spread: 2, speed: [2, 6], gravity: 0.06, sway: 0.6, life: [100, 150],
      }), 250);
      toast('Back to daylight 🌸');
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
    if (e.target.closest('button, input, .skin, .ch, .cake, .letter, .moments')) return;
    sparkle(e.clientX, e.clientY);
  });

  window.addEventListener('resize', resize);
  resize();
})();
