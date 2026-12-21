'use strict';
/* Kal Pakka. Gameplay numbers follow files/SPEC.md. */

// Firebase Realtime Database URL (no trailing slash) for the global leaderboard.
// This URL is not a secret; access is enforced by database.rules.json (create-only, validated, read-only for everyone else).
const LEADERBOARD_URL = 'https://ge-claude-a1312-default-rtdb.asia-southeast1.firebasedatabase.app';

// Hotspots in % of the room art (all three room paintings share this layout).
const HOTSPOTS = {
  laptop:  { x: 8,    y: 45,   w: 37, h: 18 },
  lamp:    { x: 11,   y: 32.5, w: 24, h: 12.5 },
  door:    { x: 38.5, y: 1,    w: 34, h: 34.5 },
  phone:   { x: 1,    y: 69.5, w: 26, h: 8 },
  router:  { x: 79,   y: 26.5, w: 20, h: 10, tag: 'TAP ×5' },
  charger: { x: 83,   y: 43,   w: 17, h: 16, tag: 'CHARGER!' },
  chai:    { x: 0,    y: 61.5, w: 17, h: 9 },
  bed:     { x: 84,   y: 60,   w: 16, h: 32 }
};

const T = {
  night: 90, quiet: 5, gapStart: 6, gapEnd: 3, bossAt: 75,
  gain: 12, drain: 6.5, start: 60, fedGrace: 40,
  momPeak: 1.5, momLate: 0.5, momStay: 1.0, throwTime: 1.15,
  reelsGrace: 6, reelsDrain: 5, callDrain: 3, callTimeout: 8,
  wifiStall: 5, wifiTaps: 5, battWindow: 4.5, blackout: 3,
  bossHits: 10, bossTime: 13, hungerLow: 30, hungerDrain: 2, delivery: 15,
  bossEvery: 60 // endless mode: the usage-limit boss comes back this many seconds after each fight
};
// Difficulty presets (Medium is the original tuning). mult scales the final score so harder runs rank higher.
const DIFFS = {
  easy:   { name: 'Easy',   mult: 0.7, drain: 0.75, gain: 1.15, gap: 1.4,  cap: -1, throw: 0.3,   boss: -2, hunger: 0.7 },
  medium: { name: 'Medium', mult: 1,   drain: 1,    gain: 1,    gap: 1,    cap: 0,  throw: 0,     boss: 0,  hunger: 1 },
  hard:   { name: 'Hard',   mult: 1.3, drain: 1.25, gain: 0.9,  gap: 0.75, cap: 1,  throw: -0.15, boss: 2,  hunger: 1.3 }
};
let DIFF = 'medium', ENDLESS = false; // chosen on the title screen; copied into G at the start of every run
try { const d = localStorage.getItem('kp_diff'); if (DIFFS[d]) DIFF = d; ENDLESS = localStorage.getItem('kp_endless') === '1'; } catch (e) {}

const $ = s => document.querySelector(s);
const stage = $('#stage'), scene = $('#scene');
const Q = new URLSearchParams(location.search);
const DEBUG = Q.has('debug'), SHEET = Q.has('sheet');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const D = () => DIFFS[G.diff] || DIFFS.medium;
const rnd = (a, b) => a + Math.random() * (b - a);
const vib = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

/* ---------------- audio (Web Audio synth only) ---------------- */
const A = {
  ctx: null, master: null,
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext;
      this.ctx = new C(); this.master = this.ctx.createGain(); this.master.gain.value = 0.8;
      this.master.connect(this.ctx.destination); this.rain();
    } catch (e) { this.ctx = null; }
  },
  tone(f, d, type, vol, to, delay) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + (delay || 0), o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(vol || 0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + d + 0.02);
  },
  noise(d, vol, freq, delay) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + (delay || 0), n = Math.floor(this.ctx.sampleRate * d);
    const b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), ch = b.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = b; f.type = 'lowpass'; f.frequency.value = freq || 1200; g.gain.value = vol || 0.2;
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t);
  },
  rain() {
    const n = this.ctx.sampleRate * 2, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), ch = b.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1;
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = b; s.loop = true; f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.4; g.gain.value = 0.035;
    s.connect(f); f.connect(g); g.connect(this.master); s.start();
  },
  duck(sec) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = this.master.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(0.0001, t); g.setValueAtTime(0.8, t + sec);
  },
  tap() { this.tone(900, 0.05, 'square', 0.07, 500); },
  key() { this.noise(0.025, 0.05, 3500); },
  step() { this.tone(85, 0.14, 'sine', 0.5, 50); this.noise(0.08, 0.12, 400); },
  knock() { this.tone(190, 0.09, 'square', 0.3, 120); this.tone(190, 0.09, 'square', 0.3, 120, 0.13); },
  ring() { for (let i = 0; i < 4; i++) this.tone(i % 2 ? 1480 : 1180, 0.09, 'square', 0.08, 0, i * 0.1); },
  good() { this.tone(660, 0.1, 'triangle', 0.2); this.tone(990, 0.16, 'triangle', 0.2, 0, 0.09); },
  bad() { this.tone(220, 0.3, 'sawtooth', 0.18, 70); },
  beep() { this.tone(1700, 0.08, 'square', 0.08); },
  boom() { this.tone(130, 0.6, 'sine', 0.95, 32); this.noise(0.35, 0.4, 500); },
  bell() { this.tone(1320, 1.3, 'sine', 0.3, 0, 0.05); this.tone(1980, 0.9, 'sine', 0.14, 0, 0.05); this.tone(2640, 0.6, 'sine', 0.07, 0, 0.05); },
  brainrot() { for (let i = 0; i < 4; i++) { this.noise(0.07, 0.22, 2600, i * 0.11); this.tone(rnd(220, 760), 0.08, 'square', 0.06, 0, i * 0.11); } },
  win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.22, 0, i * 0.12)); }
};

/* ---------------- FX: three tiers ---------------- */
const fxEl = $('#fx'), flashEl = $('#flash'), calloutEl = $('#callout'), cutinEl = $('#cutin'), speedEl = $('#speed'), mudraEl = $('#mudra'), toastEl = $('#toast');
toastEl.style.zIndex = 9;
function cls(el, c, ms) { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); if (ms) setTimeout(() => el.classList.remove(c), ms); }
function punch() { cls(stage, 'punch', 440); }
function shake() { cls(stage, 'shake', 370); }
function flash(kind) { flashEl.className = kind || ''; cls(flashEl, 'on', 320); }
function speed(ms) { speedEl.classList.add('on'); setTimeout(() => speedEl.classList.remove('on'), ms); }
function callout(txt) { calloutEl.textContent = txt; calloutEl.className = ''; cls(calloutEl, 'on', 780); }
let cineT = 0;
function cine(ms) { stage.classList.add('cine'); clearTimeout(cineT); cineT = setTimeout(() => stage.classList.remove('cine'), ms); }
function cutin(html, kind) { cutinEl.className = kind || ''; cutinEl.innerHTML = html; cls(cutinEl, 'on', 980); cine(950); }
function toast(msg) { toastEl.innerHTML = ''; const s = document.createElement('span'); s.textContent = msg; toastEl.append(s); }
function emote(ch) { const e = $('#emote'); e.textContent = ch; cls(e, 'on', 900); }
function spark(ev) {
  const r = stage.getBoundingClientRect(), s = document.createElement('div');
  s.className = 'spark'; s.style.left = (ev.clientX - r.left) + 'px'; s.style.top = (ev.clientY - r.top) + 'px';
  fxEl.append(s); setTimeout(() => s.remove(), 320);
}
// Tier 3. Freeze on an ink frame with a zoom, flip to the inverted vermilion frame, then release:
// slash, punch with chroma split, short slow-motion, boom and bell.
function impact(txt, clip, after, kind) {
  G.ts = 0; A.tone(2400, 0.12, 'square', 0.06, 300); vib([0, 40, 40, 120]);
  stage.classList.add('ink', 'zoom', 'cine'); clearTimeout(cineT); speedEl.classList.add('on');
  calloutEl.textContent = txt; calloutEl.className = 'hold';
  setTimeout(() => { A.duck(0.1); stage.classList.remove('ink'); stage.classList.add('ink2'); calloutEl.className = 'hold alt'; }, 120);
  setTimeout(() => {
    stage.classList.remove('ink2', 'zoom'); calloutEl.className = '';
    G.ts = 0.3; setTimeout(() => { G.ts = 1; }, 380);            // slow-motion tail
    cls($('#slash'), 'on', 400); punch(); flash(kind || 'gold'); A.boom(); A.bell();
    setTimeout(() => speedEl.classList.remove('on'), 420); cine(700);
    if (!playClip(clip, { after })) { cls(calloutEl, 'on', 780); cls(mudraEl, 'on', 820); if (after) setTimeout(after, 800); }
  }, 220);
}

/* ---------------- clips: fully preloaded, never block ---------------- */
const clips = { burst: { src: 'assets/clip_mom_burst.mp4' }, parry: { src: 'assets/clip_parry_impact.mp4' } };
function loadClips() {
  for (const k in clips) {
    const c = clips[k], v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.preload = 'auto';
    v.addEventListener('canplaythrough', () => { c.ok = true; }, { once: true });
    v.addEventListener('error', () => { c.ok = false; });
    c.el = v; $('#vid').append(v);
    fetch(c.src).then(r => r.ok ? r.blob() : Promise.reject()).then(b => { v.src = URL.createObjectURL(b); }).catch(() => { v.src = c.src; });
  }
}
function primeClips() { // called inside the first tap so mobile browsers allow instant playback later
  for (const k in clips) {
    const c = clips[k], v = c.el; if (!v || !v.src) continue;
    const p = v.play();
    if (p) p.then(() => { v.pause(); v.currentTime = 0; c.ok = true; }).catch(() => {});
  }
}
function playClip(name, o) {
  o = o || {}; const c = clips[name];
  if (!c || !c.ok) return false;
  const v = c.el; let fin = false;
  const done = () => {
    if (fin) return; fin = true;
    v.classList.remove('on'); stage.classList.remove('clip'); G.frozen = false;
    setTimeout(() => { v.pause(); }, 160); if (o.after) o.after();
  };
  G.frozen = true; setCoding(false); stage.classList.add('clip');
  try { v.currentTime = 0; } catch (e) {}
  v.playbackRate = o.rate || 1; v.classList.add('on'); v.onended = done;
  const p = v.play(); if (p) p.catch(done);
  setTimeout(done, Math.min(4000, ((v.duration || 2) / (o.rate || 1)) * 1000 + 250));
  return true;
}

/* ---------------- state ---------------- */
function newG() {
  return {
    mode: 'title', t: 0, ts: 1, p: T.start, hunger: 100, hungerRate: 0.5, bond: 60, cur: null, sips: 0, foodSkipped: false,
    quiet: T.quiet, chappal: 0, parries: 0, dop: 0, kal: 0, bossDead: false, bossDone: false, bossKills: 0, bossAt: T.bossAt, endless: ENDLESS, diff: DIFF,
    coding: false, hidden: false, frozen: false, busy: 0, blackout: 0, boost: 0, crashed: false,
    mom: null, reels: null, call: null, wifi: null, batt: null, boss: null, food: null, delivery: 0, eatAt: 0,
    throw: null, tut: 0, next: 0, seq: 0, last: '', ended: false, held: false, keyT: 0, submitted: false, score: 0
  };
}
let G = newG();

/* ---------------- screens ---------------- */
const screens = ['title', 'intro', 'result', 'board', 'splash'];
function show(name) {
  screens.forEach(s => $('#' + s).classList.toggle('hide', s !== name));
  $('#hud').classList.toggle('hide', name !== 'night');
  $('#dlg').classList.toggle('hide', name !== 'intro');
}
function clearNight() {
  ['momtell', 'mompeak', 'wifi', 'ringing', 'fooddue', 'blackout', 'danger', 'neon', 'clip', 'cine', 'ink', 'ink2', 'over', 'lose', 'win', 'zoom'].forEach(c => stage.classList.remove(c));
  scene.classList.remove('sleep', 'bed');
  ['reels', 'call', 'food', 'tut', 'bedOv', 'kal'].forEach(i => $('#' + i).classList.add('hide')); stage.classList.remove('gaming');
  document.querySelectorAll('.flyer').forEach(e => e.remove()); document.querySelectorAll('.tutHi').forEach(e => e.classList.remove('tutHi'));
  $('#bugs').innerHTML = ''; $('#bits').innerHTML = ''; toastEl.innerHTML = '';
  document.querySelectorAll('.spot').forEach(e => e.remove());
  document.querySelectorAll('.hs').forEach(e => e.classList.remove('pulse', 'red', 'hold'));
  $('#hint').classList.add('hide'); calloutEl.className = ''; $('#overSub').classList.remove('on');
}

/* ---------------- Mom intro (SPEC 4) ---------------- */
const bubble = $('#bubble'), chips = $('#chips');
function say(who, text) { bubble.innerHTML = ''; const b = document.createElement('b'); b.textContent = who; bubble.append(b, document.createTextNode(text)); cls(bubble, 'bubble'); }
function setChips(list) {
  chips.innerHTML = '';
  list.forEach(([label, sub, fn]) => {
    const b = document.createElement('button'); b.className = 'chip'; b.textContent = label;
    if (sub) { const s = document.createElement('small'); s.textContent = sub; b.append(s); }
    b.onclick = () => { A.tap(); fn(); }; chips.append(b);
  });
}
function bondAdd(n) { G.bond = clamp(G.bond + n, 0, 100); if (n < 0) cls($('#bond'), 'hit', 320); }
function momMood(ch, sad) { const m = $('#momMood'); m.textContent = ch; cls(m, 'on', 1100); $('#momPanel').classList.toggle('sad', !!sad); if (sad) A.bad(); else A.good(); }
function startIntro() {
  clearNight(); G = newG(); G.mode = 'intro'; show('intro'); $('#skip').classList.remove('hide'); $('#momPanel').classList.remove('sad'); 
  say('MUMMY', 'Beta, aaj late ho gaye! Chai peoge ya coffee?');
  setChips([
    ['☕ Chai', 'Chai Points · steady focus', () => { G.cur = 'chai'; G.sips = 3; momMood('☕'); beat2(); }],
    ['⚡ Coffee', 'Coffee Points · abhi spike, baad mein crash', () => { G.cur = 'coffee'; G.sips = 3; G.p += 25; momMood('⚡'); beat2(); }],
    ['Kuch nahi, mummy', 'Bond -5', () => { bondAdd(-5); momMood('😔', true); beat2(); }]
  ]);
}
function beat2() {
  say('MUMMY', 'Khaana lagaun?');
  setChips([
    ['Haan mummy', 'Bond +10 · pet full', () => { bondAdd(10); G.hunger = 100; G.hungerRate = 1.8; G.fed = true; momMood('❤️'); leave('Mummy: "Shabaash. Ab kaam kar, par jaldi sona."'); }],
    ['Nahi khana kuch, pareshan mat karo', '+10 sec zyada coding time!', () => { bondAdd(-15); G.foodSkipped = true; G.hunger = 70; G.hungerRate = 2; G.p += 10; momMood('😤', true); leave('Mummy: "Theek hai. Bhookh lage to mat bolna."'); }],
    ['Mummy baad mein', 'Bond -5 · aadha pet', () => { bondAdd(-5); G.hunger = 50; G.hungerRate = 0.8; momMood('🙄', true); leave('Mummy: "Baad mein, baad mein... thanda ho jayega."'); }]
  ]);
}
// Mom's parting line, then the night starts. Short so replay stays instant.
function leave(line) { chips.innerHTML = ''; $('#skip').classList.add('hide'); say('MUMMY', line.replace(/^Mummy: /, '').replace(/"/g, '')); setTimeout(() => { if (G.mode === 'intro') afterIntro(); }, 1100); }
$('#skip').onclick = () => { A.tap(); G.cur = null; G.sips = 0; G.bond = 50; G.hunger = 50; G.hungerRate = 0.8; afterIntro(); };

/* ---------------- night ---------------- */
function startNight() {
  G.mode = 'night'; G.t = 0; G.next = G.quiet; G.p = clamp(G.p, 0, 100);
  show('night'); $('#hint').classList.remove('hide'); iconKey = '';
  cutin(G.endless ? 'ENDLESS RAAT ♾' : '11:30 PM', 'gold'); A.good();
}
function fmtClock(t) {
  if (G.endless) { const s = Math.floor(Math.max(0, t)); return { hm: Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'), ap: '∞' }; } // endless: the clock counts survival time, 8 AM never comes
  const mins = 23 * 60 + 30 + (clamp(t, 0, T.night) / T.night) * 510;
  const h24 = Math.floor(mins / 60) % 24, m = Math.floor(mins % 60);
  return { hm: (h24 % 12 || 12) + ':' + String(m).padStart(2, '0'), ap: h24 >= 12 ? 'PM' : 'AM' };
}
function blocked() {
  return G.hidden || G.blackout > 0 || G.busy > 0 || G.frozen || !!G.reels || !!G.game || (G.food && ['apps', 'cash', 'paid'].includes(G.food.stage));
}
function setCoding(on) {
  G.coding = on; $('#hsLaptop') && $('#hsLaptop').classList.toggle('hold', on);
  if (on && !G.held) { G.held = true; $('#hint').classList.add('hide'); }
}

function tick(dt) {
  G.t += dt;
  const can = G.coding && !blocked();
  if (can) {
    if (!G.wifi) G.p += T.gain * D().gain * (G.boost > 0 ? 1.8 : 1) * dt;
    G.keyT -= dt; if (G.keyT <= 0) { G.keyT = 0.11; A.key(); bit(); }
  } else if (!G.frozen) G.p -= T.drain * D().drain * (1 + Math.min(G.t, 240) / T.night * 0.6) * dt; // drain keeps climbing in endless, capped at 4 min
  if (G.cur === 'chai') G.p += 1.2 * dt;
  if (G.boost > 0) G.boost -= dt;
  if (G.busy > 0) G.busy -= dt;
  if (G.blackout > 0) { G.blackout -= dt; if (G.blackout <= 0) toast('Laptop wapas on. Phew.'); }

  if (!(G.fed && G.t < T.fedGrace)) G.hunger = Math.max(0, G.hunger - G.hungerRate * D().hunger * dt); // Mummy's food holds for the first 40 sec
  if (G.hunger < T.hungerLow) G.p -= T.hungerDrain * dt;

  if (G.cur === 'coffee' && !G.crashed && G.t >= 40) { // coffee crash: extra interruption
    G.crashed = true; G.p -= 10; flash('red'); shake(); toast('Caffeine crash! Aankhein band ho rahi hain...'); spawn();
  }
  if (G.mom) momTick(dt);
  if (G.throw) throwTick(dt);
  if (G.mode !== 'night') return; // the chappal landed this frame: nothing else may end the night differently
  const live = !G.frozen;
  if (G.reels && live) { G.reels.t += dt; if (G.reels.t > T.reelsGrace) { G.p -= T.reelsDrain * dt; $('#reelTop').classList.add('late'); } }
  if (G.call && live) {
    G.call.t += dt; G.p -= T.callDrain * dt; G.call.ringT -= dt;
    if (G.call.ringT <= 0) { G.call.ringT = 1.1; A.ring(); vib(120); }
    if (G.call.t >= T.callTimeout) { const c = G.call; endCall(); if (c.kind === 'rider') { toast('Rider ne parcel guard ko de diya.'); eat(4); } else toast('Missed call: Bunty (3)'); }
  }
  if (G.wifi && live) { G.wifi.t += dt; if (G.wifi.t >= T.wifiStall) { endWifi(); toast('Wi-Fi apne aap aa gaya. 5 sec barbaad.'); } }
  if (G.batt && live) {
    G.batt.t += dt; G.batt.beepT -= dt; if (G.batt.beepT <= 0) { G.batt.beepT = 0.7; A.beep(); }
    if (G.batt.t >= T.battWindow && !G.mom && !G.throw) { /* never black out mid Mom sequence */ endBatt(); G.p -= 20; G.blackout = T.blackout; A.bad(); shake(); setCoding(false); }
  }
  if (G.delivery > 0 && live) { G.delivery -= dt; if (G.delivery <= 0) { if (G.game || G.mom || G.throw) G.delivery = 0.5; else riderCall(); } }
  if (G.eatAt && G.t >= G.eatAt) { G.eatAt = 0; G.hunger = 100; bondAdd(-5); A.good(); toast('Bahar ka khaana. Mummy ne dekh liya. Bond -5'); G.food = null; }
  if (G.boss && live) bossTick(dt);
  if (G.game && live) gameTick(dt);

  if (!G.bossDone && !G.boss && G.t >= G.bossAt) bossStart();
  if (G.t >= G.next && G.t < G.bossAt - 2) G.next = G.t + (spawn() ? gap() : 0.8); // blocked by an overlap: retry shortly

  G.p = Math.min(100, G.p); if (DEBUG && Q.has('god')) G.p = Math.max(G.p, 30); // debug only: ?god=1
  if (G.p <= 0) { G.p = 0; return end('kal'); }
  if (!G.endless && G.t >= T.night && !G.frozen && !G.mom && !G.throw) end(G.bond >= 60 ? 'home' : 'silent'); // the clock cannot rescue you mid Mom sequence
}

/* Scheduler. Difficulty ramps two ways: the gap between problems shrinks, and more may run at once.
   Overlap rules keep every problem answerable: nothing spawns under something that covers its control. */
const ORDER = ['wifi', 'mom', 'reels', 'battery', 'call'];
const ramp = () => clamp(G.t / T.bossAt, 0, 1);
// Endless only: after the classic ramp tops out (75s) it keeps tightening for another 2 minutes, then holds.
const late = () => (G.endless ? clamp((G.t - T.bossAt) / 120, 0, 1) : 0);
const gap = () => (T.gapStart + (T.gapEnd - T.gapStart) * ramp() - 1.2 * late() + rnd(-0.4, 0.4)) * D().gap;
const cap = () => Math.max(1, (G.t < 25 ? 1 : G.t < 55 ? 2 : G.endless && G.t >= 150 ? 4 : 3) + D().cap);
const foodModal = () => !!(G.food && ['apps', 'cash', 'paid'].includes(G.food.stage));
function active() { return (G.mom || G.throw ? 1 : 0) + (G.reels ? 1 : 0) + (G.call ? 1 : 0) + (G.wifi ? 1 : 0) + (G.batt ? 1 : 0) + (G.boss ? 1 : 0) + (foodModal() ? 1 : 0) + (G.game ? 1 : 0); }
function canSpawn(k) {
  if (G.frozen || G.game) return false; // nothing new while the Kalorant screen covers the room
  const momBusy = !!(G.mom || G.throw);
  if (k === 'mom') return !momBusy && !G.hidden && !foodModal() && !G.reels && G.blackout <= 0; // lamp must be visible and tappable
  if (k === 'reels') return !G.reels && !foodModal() && !G.call && !momBusy;                    // reels cover the room
  if (k === 'call') return !G.call && !G.reels && !foodModal();                                 // one card at a time
  if (k === 'wifi') return !G.wifi;
  return !G.batt && G.blackout <= 0;
}
function spawn(force) {
  let k = force;
  if (!k) {
    if (active() >= cap()) return false;
    if (G.seq < ORDER.length) k = ORDER[G.seq];
    else { const pool = ['mom', 'mom', 'mom', 'reels', 'reels', 'call', 'call', 'wifi', 'wifi', 'battery', 'battery'].filter(x => x !== G.last); k = pool[Math.floor(Math.random() * pool.length)]; }
    if (!canSpawn(k)) k = ['wifi', 'battery', 'call', 'mom', 'reels'].find(x => x !== G.last && canSpawn(x));
    if (!k) return false;
    G.seq++;
  }
  G.last = k; if (DEBUG || SHEET) console.warn('spawn ' + k + ' t=' + G.t.toFixed(1) + ' active=' + active() + ' cap=' + cap());
  ({ mom: momStart, reels: reelsStart, call: kalCall, wifi: wifiStart, battery: battStart })[k]();
  return true;
}

/* ---- Mom: footsteps -> switch the lamp off and fake sleep. Too late -> she throws, and you parry the chappal mid-air ---- */
function momStart() {
  if (G.mom || G.throw) return;
  G.mom = { t: 0, steps: 0, peaked: false };
  stage.classList.add('momtell'); $('#hsLamp').classList.add('pulse');
}
function momTick(dt) {
  const m = G.mom; m.t += dt;
  if (m.steps < 3 && m.t >= m.steps * 0.5) { m.steps++; A.step(); vib(25); }
  if (!m.peaked && m.t >= T.momPeak) { m.peaked = true; stage.classList.add('mompeak'); A.knock(); vib(60); }
  if (G.hidden) { if (m.t >= T.momPeak + T.momStay) { momEnd(); bondAdd(2); toast('Mummy: "So gaya... accha baccha." Bond +2'); A.good(); } }
  else if (m.t >= T.momPeak + T.momLate) momBurst();
}
function momEnd() { G.mom = null; G.hidden = false; stage.classList.remove('momtell', 'mompeak'); scene.classList.remove('sleep'); $('#emote').textContent = ''; $('#hsLamp').classList.remove('pulse'); }
function lampTap() {
  if (!G.mom) return toast('Light chahiye. Andhere mein code nahi hota.');
  if (G.hidden) return;
  G.hidden = true; setCoding(false); scene.classList.add('sleep'); $('#emote').textContent = 'Zzz'; A.tap(); toast('Light off! Sone ka natak...');
}
function doorTap() { toast(G.mom ? 'Darwaza lock nahi hota! LAMP band karo!' : 'Darwaza band hai. Abhi ke liye.'); }
function momBurst() {
  if (G.game) gameEnd(); if (G.reels) { G.reels = null; $('#reels').classList.add('hide'); }
  momEnd(); A.bad(); vib(120); cutin('<span>LAPTOP?! IS WAQT?!</span>', 'mom');
  if (!playClip('burst', { rate: 1.4, after: throwChappal })) throwChappal();
}
// The thrown chappal flies into the room. Tap it before it lands = parry.
function throwChappal() {
  if (G.mode !== 'night') return;
  const f = document.createElement('button'); f.className = 'flyer'; f.textContent = '🩴';
  f.addEventListener('pointerdown', e => {
    e.stopPropagation(); if (!G.throw) return;
    f.remove(); G.throw = null; G.parries++; G.p += 10;
    impact('प्रहार!', 'parry', () => toast('PARRY! Mummy: "...reflexes to acche hain."'));
  });
  scene.append(f); G.throw = { t: 0, el: f }; speed(300); A.tone(300, 0.6, 'sawtooth', 0.12, 900);
  toast('CHAPPAL AA RAHI HAI! TAP = PARRY!');
}
function throwTick(dt) {
  const th = G.throw; th.t += dt; const k = Math.min(1, th.t / Math.max(0.55, T.throwTime + 0.2 - 0.5 * ramp() - 0.15 * late() + D().throw)); // faster throws late in the night
  th.el.style.left = (55 - 9 * k) + '%'; th.el.style.top = (17 + 27 * k) + '%';
  th.el.style.transform = 'translate(-50%,-50%) scale(' + (0.6 + 0.7 * k) + ') rotate(' + (k * 400) + 'deg)';
  if (k >= 1) { th.el.remove(); G.throw = null; chappalHit(); }
}
function chappalHit() {
  if (G.mode !== 'night') return;
  G.chappal++; G.p -= 25; bondAdd(-10); G.mode = 'dying'; setCoding(false);
  emote('💫'); impact('चप्पल!', null, () => end('chappal'), 'red'); // one missed parry ends the night
}

/* ---- Doomscrolling ---- */
const REELS = [ // [emoji, chant, caption, gradient]
  ['🏘️🤫', 'HUS HUS HUS HUS', 'Is mohalle mein sab... hus hus hus hus hus', '#7f00ff,#e100ff'],
  ['🤖😱', 'AIYO! OH SH—', 'AI: "Maine poora database saaf kar diya. Clean code!"', '#ff5f6d,#ffc371'],
  ['🤖🙏', 'BILKUL SAHI!', 'AI ne 14vi baar wahi bug wapas daal diya', '#11998e,#38ef7d'],
  ['⏳🪙', 'TOKEN KHATAM', '"5 ghante baad aana." Tumhara AI, deadline se 10 min pehle', '#ee0979,#ff6a00'],
  ['🐊☕', 'CHAI-CODILE', 'Chai-codile chai-codile dip dip dip dip', '#f7971e,#ffd200'],
  ['🩴🚀', 'UDTI CHAPPAL', 'Mummy ki chappal: heat-seeking, 100% accuracy', '#4568dc,#b06ab3'],
  ['🍜⏱️', 'DO MINUTE!', '2 minute Maggi, 20 minute reel', '#2193b0,#6dd5ed'],
  ['👨‍💻💤', 'KAL PAKKA', '"Main kal se pakka serious." Roz. Har roz.', '#c31432,#240b36']
];
function reelsStart() {
  if (G.reels) return;
  G.reels = { t: 0, i: Math.floor(Math.random() * REELS.length) };
  $('#reelTop').classList.remove('late'); $('#reels').classList.remove('hide'); setCoding(false);
  drawReel(); cutin('बस एक रील...', 'red');
}
function drawReel() {
  const r = REELS[G.reels.i % REELS.length], el = $('#reel');
  el.style.background = 'linear-gradient(160deg,' + r[3] + ')'; el.innerHTML = '';
  const e = document.createElement('div'); e.className = 'emo'; e.textContent = r[0];
  const ch = document.createElement('div'); ch.className = 'chant'; ch.textContent = r[1];
  const c = document.createElement('div'); c.style.position = 'relative'; c.textContent = r[2];
  el.append(e, ch, c); cls(el, 'swipe', 240); A.brainrot();
  $('#reelDop').textContent = '🧠 DOPAMINE +' + G.dop;
}
function reelNext() { if (!G.reels) return; G.reels.i++; G.dop++; cls($('#dopa'), 'bump', 260); drawReel(); }
function reelsEnd() { if (!G.reels) return; const late = G.reels.t > T.reelsGrace; G.reels = null; $('#reels').classList.add('hide'); A.good(); toast(late ? 'Aakhirkar band kiya.' : 'Reels band. Willpower +1'); }
(function () {
  const el = $('#reel'); let y0 = null;
  el.addEventListener('pointerdown', e => { y0 = e.clientY; });
  el.addEventListener('pointerup', e => { if (y0 !== null && y0 - e.clientY > -12) reelNext(); y0 = null; });
  $('#reelX').addEventListener('pointerdown', e => { e.stopPropagation(); reelsEnd(); });
})();

/* ---- Calls: Kalorant friend, and the delivery rider ---- */
function showCall(who, line, btns) {
  $('#callWho').textContent = who; $('#callLine').textContent = line;
  const row = $('#callBtns'); row.innerHTML = '';
  btns.forEach(([label, fn, c]) => { const b = document.createElement('button'); b.className = 'chip ' + (c || ''); b.textContent = label; b.onclick = () => { A.tap(); fn(); }; row.append(b); });
  $('#call').classList.remove('hide'); stage.classList.add('ringing');
}
function endCall() { G.call = null; $('#call').classList.add('hide'); stage.classList.remove('ringing'); }
function kalCall() {
  if (G.call) return;
  G.call = { kind: 'kal', t: 0, ringT: 0 }; $('#phoneScr').textContent = 'BUNTY';
  showCall('📞 Bunty · Kalorant squad', '"Bhai bas ek game!"', [
    ['Accept', () => { if (G.mom || G.throw) return toast('Abhi nahi! Mummy aa rahi hai!'); endCall(); G.kal++; bondAdd(-8); gameStart(); }, 'ok'],
    ['Decline', () => { endCall(); bondAdd(-3); toast('Bunty: "Noob." Bond -3'); }, 'go']
  ]);
}
/* ---- Kalorant: accepting the call swaps the room for the gaming screen (HUD stays on top).
   Time flies while you play. After 3 sec the door light sparkles on the right: CLICK (ALT+TAB) in time
   and you are back at the desk; miss it and the chappal sequence plays. ---- */
const KAL = { altAt: 3, altWindow: 1.4, skip: 4 };
function gameStart() {
  G.game = { t: 0, alt: false, altT: 0, steps: 0, dopT: 0 }; setCoding(false);
  $('#kalAlt').classList.add('hide'); $('#kalWarn').classList.add('hide'); $('#kalSpark').classList.remove('on');
  $('#kal').classList.remove('hide'); stage.classList.add('gaming'); A.good(); cutin('EK GAME BAS!', 'red');
}
function gameTick(dt) {
  const g = G.game; g.t += dt; g.dopT += dt;
  if (g.dopT >= 0.25) { g.dopT = 0; G.dop += 2; cls($('#dopa'), 'bump', 200); } // dopamine climbs while you play
  if (!g.alt && g.t >= KAL.altAt - 0.8) $('#kalSpark').classList.add('on');   // door light sparkles first
  if (!g.alt && g.t >= KAL.altAt) { g.alt = true; $('#kalAlt').classList.remove('hide'); $('#kalWarn').classList.remove('hide'); A.knock(); vib(60); }
  if (g.alt) {
    g.altT += dt; if (g.steps < 3 && g.altT >= g.steps * 0.4) { g.steps++; A.step(); vib(25); }
    $('#kalBar').style.setProperty('--k', Math.max(0, 1 - g.altT / KAL.altWindow).toFixed(3));
    if (g.altT >= KAL.altWindow) { gameEnd(); momBurst(); } // too slow: Mummy saw the game
  }
}
function gameEnd() { G.game = null; $('#kal').classList.add('hide'); stage.classList.remove('gaming'); }
$('#kalAlt').addEventListener('pointerdown', e => {
  e.stopPropagation(); if (!G.game || !G.game.alt || G.mode !== 'night') return;
  gameEnd(); G.parries++; bondAdd(2); A.good(); flash('gold'); punch(); cutin('ALT+TAB!', 'gold');
  G.t = G.endless ? G.t + KAL.skip : Math.min(G.t + KAL.skip, T.night - 2); // "ek game" ate the clock: you are closer to 8 AM
  toast('Game mein 40 minute ud gaye! Mummy: "Padh raha hai mera beta."');
});
function riderCall() {
  if (G.reels) reelsEnd();
  G.delivery = 0; if (G.call) endCall();
  G.call = { kind: 'rider', t: 0, ringT: 0 }; $('#phoneScr').textContent = 'RIDER';
  showCall('🛵 ' + (G.food ? G.food.app : 'Bomato') + ' rider', '"Kaha ho aap?"', [
    ['2nd floor, bhaiya', () => { endCall(); toast('Rider: "Lift band hai..." 2 sec'); eat(2); }, 'ok'],
    ['Neeche aata hoon', () => { endCall(); toast('Neeche bhaage. 4 sec barbaad.'); eat(4); }, 'go']
  ]);
}
function eat(wait) { G.busy = wait; G.eatAt = G.t + wait; setCoding(false); if (G.food) G.food.stage = 'eat'; }

/* ---- Wi-Fi, battery ---- */
function wifiStart() { if (G.wifi) return; G.wifi = { t: 0, taps: 0 }; stage.classList.add('wifi'); $('#hsRouter').classList.add('pulse', 'red'); A.bad(); cutin('Wi-Fi गया!', 'red'); }
function endWifi() { G.wifi = null; stage.classList.remove('wifi'); $('#hsRouter').classList.remove('pulse', 'red'); }
function routerTap() {
  if (!G.wifi) return toast('Router theek hai. Abhi.');
  G.wifi.taps++; A.tap(); vib(15);
  if (G.wifi.taps >= T.wifiTaps) { endWifi(); A.good(); toast('Wi-Fi wapas! Upload chalu.'); }
}
function battStart() { if (G.batt) return; G.batt = { t: 0, beepT: 0 }; $('#hsCharger').classList.add('pulse', 'red'); cutin('🔋 7%', 'red'); }
function endBatt() { G.batt = null; $('#hsCharger').classList.remove('pulse', 'red'); }
function chargerTap() { if (!G.batt) return toast('Charger laga hua hai.'); endBatt(); A.good(); toast('Charging... bach gaye.'); }

/* ---- Hunger, Bomato / Chiwgy (SPEC 7) ---- */
function hungerTap() {
  if (G.mom || G.throw || G.game) return toast(G.game ? 'Game ke beech mein?!' : 'Pehle Mummy se bacho!');
  if (G.reels) return toast('Pehle reels band karo.');
  if (G.food) return toast(G.food.stage === 'wait' ? 'Order aa raha hai: ' + Math.ceil(G.delivery) + ' sec' : 'Ruko...');
  if (!G.foodSkipped) { G.busy = 2.5; setCoding(false); G.hunger = 100; bondAdd(5); A.good(); return toast('Mummy: "Ab yaad aayi? Lo, garam hai." Bond +5'); }
  G.food = { stage: 'apps', cash: 0 }; setCoding(false); $('#food').classList.remove('hide');
}
function pickApp(name) {
  G.food.app = name; G.food.stage = 'cash'; $('#food').classList.add('hide'); A.tap();
  const ov = $('#bedOv'); ov.style.setProperty('--mx', '28%'); ov.style.setProperty('--my', '84%'); ov.classList.remove('hide');
  toast(name + ': Wallet khaali! Bed ke neeche batua dhoondo.');
}
function bedTap(what) {
  if (!G.food || G.food.stage !== 'cash') return;
  if (what === 'wallet') { A.good(); flash('gold'); toast('BATUA MILA! ₹200'); G.food.stage = 'paid'; setTimeout(placeOrder, 650); }
  else if (what === 'socks') { A.tap(); toast('Purana moza. 2019 ka. Yuck.'); }
  else if (what === 'rat') { A.bad(); shake(); vib(120); G.p -= 3; toast('CHUHA! AAAH!'); }
  else { A.tap(); toast('Drawer mein sirf purane charger.'); }
}
function placeOrder() {
  if (!G.food || G.mode !== 'night') return;
  $('#bedOv').classList.add('hide'); G.food.stage = 'wait'; G.delivery = T.delivery;
  cutin('ORDER PLACED', 'gold'); toast(G.food.app + ': 15 sec mein delivery');
}
(function () {
  const ov = $('#bedOv');
  const move = e => { const r = ov.getBoundingClientRect(); ov.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%'); ov.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%'); };
  ov.addEventListener('pointermove', move); ov.addEventListener('pointerdown', move);
  ov.querySelectorAll('.bz').forEach(b => b.addEventListener('pointerdown', () => bedTap(b.dataset.b)));
})();

/* ---- Tutorial: a guided tour of the room, shown before the first night ---- */
const TUT = [
  { hs: ['laptop'], hi: ['#prod'], h: '💻 LAPTOP = KAAM', p: 'Laptop ko dabake rakho, code hota hai. Upar ka PRODUCTIVITY bar bharta hai. Bar 0 hua to game over.' },
  { hi: ['#clock'], h: '⏰ 90 SECOND KI RAAT', p: 'Ghadi 11:30 PM se 8:00 AM tak chalegi. Subah tak tike rahe to jeet.' },
  { hs: ['lamp', 'door'], h: '👣 MUMMY AAYEGI', p: 'Kadam sunai dein aur darwaza chamke: LAMP tap karo, so jao. Late hue? Chappal udti aayegi. Use TAP karke PARRY karo. Miss hui to GAME OVER!' },
  { hi: ['#bond'], h: '❤️ BOND', p: 'Ghar aur doston se rishta. Chappal khayi, Bunty ka call kaata ya bahar ka khaana mangaya to girta hai. Subah 60+ raha to Home Cooked ending.' },
  { hs: ['phone'], hi: ['#dopa'], h: '📱 REELS AUR CALLS', p: 'Reels swipe karo to DOPAMINE (score) badhta hai, par 6 sec baad productivity girti hai. ✕ se band karo. Bunty ka call Accept kiya to KALORANT khulega: dopamine milta hai aur time udta hai, par Mummy aaye to CLICK dabao!' },
  { hs: ['router', 'charger', 'chai'], hi: ['#foodM'], h: '✨ JO CHAMKE, TAP KARO', p: 'Router ×5 tap, charger tap. FOOD meter khaali hone lage to 🍽 button dabao. Chai cup tumhara power-up hai.' }
];
const hsEl = id => $('#hs' + id[0].toUpperCase() + id.slice(1));
function afterIntro() { let seen = false; try { seen = !!localStorage.getItem('kp_tut'); } catch (e) {} if (seen) startNight(); else tutorial(); }
function tutorial() { G.mode = 'tut'; G.tut = 0; show('night'); $('#tut').classList.remove('hide'); tutDraw(); }
function tutClear() { document.querySelectorAll('.tutHi').forEach(e => e.classList.remove('tutHi')); document.querySelectorAll('.hs.pulse').forEach(e => e.classList.remove('pulse')); }
function tutDraw() {
  tutClear(); const s = TUT[G.tut];
  (s.hs || []).forEach(id => hsEl(id).classList.add('pulse')); (s.hi || []).forEach(q => $(q).classList.add('tutHi'));
  $('#tutH').textContent = s.h; $('#tutP').textContent = s.p; $('#tutN').textContent = 'KAISE KHELEIN · ' + (G.tut + 1) + '/' + TUT.length;
  $('#tutNext').textContent = G.tut === TUT.length - 1 ? 'CHALO SHURU ▸' : 'Samajh gaya ▸';
}
function tutDone() { tutClear(); $('#tut').classList.add('hide'); try { localStorage.setItem('kp_tut', '1'); } catch (e) {} startNight(); }
$('#tutNext').onclick = () => { A.tap(); G.tut++; if (G.tut >= TUT.length) tutDone(); else tutDraw(); };
$('#tutSkip').onclick = () => { A.tap(); tutDone(); };

/* ---- Chai / coffee cup ---- */
function chaiTap() {
  if (G.sips <= 0) return toast(G.cur ? 'Cup khaali.' : 'Khaali cup. Mummy ko mana kiya tha.');
  G.sips--; A.good(); emote('☕');
  if (G.cur === 'chai') { G.boost = 6; toast('Chai Point! 6 sec tez coding'); }
  else { G.p += 15; toast('Coffee Point! Productivity +15'); }
}

/* ---- Usage-limit boss (final 15 sec) ---- */
function bossStart() {
  G.boss = { t: 0, hits: 0, sp: 0, need: Math.min(16, T.bossHits + D().boss + 2 * G.bossKills) }; // endless: each rematch needs 2 more bugs
  const bar = document.createElement('div'); bar.id = 'bossBar';
  bar.innerHTML = '<b>TOKEN-KSHAYA</b>5 hour cooldown · bugs maaro!<div id="bossHp">' + '<i></i>'.repeat(G.boss.need) + '</div>';
  $('#bugs').append(bar); cutin('टोकन-क्षय!', 'red'); A.bad(); shake();
}
function bossTick(dt) {
  const b = G.boss; b.t += dt; b.sp -= dt;
  if (b.sp <= 0) { b.sp = 0.42; bug(); }
  if (b.t >= T.bossTime) { bossEnd(); G.p -= 30; flash('red'); shake(); A.bad(); toast('Usage limit lag gaya. Productivity -30'); }
}
function bug() {
  const e = document.createElement('button'); e.className = 'bug'; e.textContent = '🐛';
  e.style.left = rnd(3, 82) + '%'; e.style.setProperty('--d', rnd(1.9, 2.7) + 's'); e.style.setProperty('--r', rnd(-200, 200) + 'deg');
  e.addEventListener('pointerdown', ev => {
    ev.stopPropagation(); if (!G.boss || e.classList.contains('dead')) return;
    e.style.top = e.getBoundingClientRect().top - stage.getBoundingClientRect().top + 'px'; e.classList.add('dead');
    spark(ev); A.tap(); vib(15); G.boss.hits++;
    const pips = document.querySelectorAll('#bossHp i'); if (pips[G.boss.hits - 1]) pips[G.boss.hits - 1].className = 'x';
    if (G.boss.hits >= G.boss.need) { G.bossDead = true; G.bossKills++; if (G.endless && G.cur) G.sips = 3; bossEnd(); impact('धड़ाम!'); } // endless: a win refills the cup
  });
  e.addEventListener('animationend', () => e.remove());
  $('#bugs').append(e);
}
function bossEnd() {
  G.boss = null; G.bossDone = true; $('#bugs').innerHTML = '';
  if (G.endless) { G.bossDone = false; G.bossAt = G.t + T.bossEvery; } // win or lose the fight, the usage limit returns
}

/* ---------------- hotspots + input ---------------- */
function bit() {
  const s = document.createElement('span'); s.className = 'bit';
  s.textContent = ['{ }', ';', '=>', 'git push', 'fix', '</>', 'npm i', '0x', 'TODO'][Math.floor(Math.random() * 9)];
  s.style.setProperty('--dx', rnd(-8, 14) + 'cqw'); s.style.setProperty('--r', rnd(-25, 25) + 'deg');
  $('#bits').append(s); setTimeout(() => s.remove(), 900);
}
const ACTIONS = {
  door: doorTap, lamp: lampTap, router: routerTap, charger: chargerTap, chai: chaiTap,
  phone: () => { if (G.foodSkipped && !G.food && G.hunger < 60) hungerTap(); else toast(G.call ? 'Neeche dekho: call aa raha hai!' : 'Focus! Phone mat uthao.'); },
  bed: () => toast(G.food && G.food.stage === 'cash' ? 'Chamakti jagah tap karo!' : 'Bed bula raha hai... nahi. Kal pakka.')
};
function buildHotspots() {
  const box = $('#hotspots');
  for (const id in HOTSPOTS) {
    const h = HOTSPOTS[id], el = document.createElement('div');
    el.className = 'hs'; el.id = 'hs' + id[0].toUpperCase() + id.slice(1); el.dataset.id = id;
    el.style.cssText = `left:${h.x}%;top:${h.y}%;width:${h.w}%;height:${h.h}%`;
    if (h.tag) { const t = document.createElement('span'); t.className = 'tag'; t.textContent = h.tag; el.append(t); }
    if (id === 'laptop') {
      el.addEventListener('pointerdown', e => { if (G.mode !== 'night' || G.frozen) return; try { el.setPointerCapture(e.pointerId); } catch (x) {} setCoding(true); if (blocked()) toast(G.hidden ? 'Shh! Sone ka natak chal raha hai.' : 'Abhi nahi ho sakta!'); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => el.addEventListener(n, () => setCoding(false)));
    } else el.addEventListener('pointerdown', () => { if (G.mode !== 'night' || G.frozen) return; ACTIONS[id](); });
    box.append(el);
  }
}
stage.addEventListener('pointerdown', spark);
document.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('blur', () => setCoding(false));
$('#icons').addEventListener('pointerdown', e => { const b = e.target.closest('[data-act]'); if (b && G.mode === 'night' && !G.frozen) { A.tap(); hungerTap(); } });
$('#appB').onclick = () => pickApp('Bomato');
$('#appC').onclick = () => pickApp('Chiwgy');

/* ---------------- render ---------------- */
let iconKey = '';
function liveScore() { return Math.max(0, Math.round((Math.floor(G.t) * 10 + G.dop + G.parries * 150 + G.bossKills * 300 + G.kal * 50 - G.chappal * 100) * D().mult)); }
function render() {
  if (G.mode !== 'night' && G.mode !== 'tut') return;
  const c = fmtClock(G.t); $('#clock').innerHTML = c.hm + '<small>' + c.ap + '</small>';
  const p = clamp(G.p, 0, 100), low = p < 25;
  $('#prodFill').style.width = p + '%';
  const pr = $('#prod'); pr.classList.toggle('low', low); pr.classList.toggle('stall', !!G.wifi); pr.classList.toggle('boost', G.boost > 0 && !G.wifi);
  $('#prodL').textContent = G.wifi ? 'UPLOAD FROZEN · ROUTER TAP KARO' : 'ILLUSION OF PRODUCTIVITY';
  const lg = $('#lapGlow'); lg.style.setProperty('--p', (0.15 + p / 100 * 0.85).toFixed(2)); lg.style.setProperty('--glow', low ? 'rgba(255,70,50,.7)' : 'rgba(120,200,255,.6)'); lg.classList.toggle('low', low);
  $('#bondV').textContent = Math.round(G.bond); $('#scoreV').textContent = liveScore(); $('#dopV').textContent = G.dop + G.kal * 50;
  $('#foodFill').style.width = clamp(G.hunger, 0, 100) + '%'; $('#foodM').classList.toggle('low', G.hunger < T.hungerLow);
  const bf = $('#bondFill'); bf.style.width = clamp(G.bond, 0, 100) + '%'; bf.classList.toggle('good', G.bond >= 60);
  if (G.reels) $('#reelT').textContent = G.reels.t < T.reelsGrace ? 'FREE ' + Math.ceil(T.reelsGrace - G.reels.t) + 's' : 'PRODUCTIVITY GIR RAHI HAI!';
  stage.classList.toggle('danger', low); stage.classList.toggle('blackout', G.blackout > 0);
  stage.classList.toggle('neon', !!G.reels || !!G.game || !!(G.call && G.call.kind === 'kal'));
  stage.classList.toggle('fooddue', !G.call && G.foodSkipped && !G.food && G.hunger < T.hungerLow + 10);
  const parts = [];
  if (G.cur) parts.push('<div class="pill">' + (G.cur === 'chai' ? '☕' : '⚡') + ' ×' + G.sips + '</div>');
  if (G.delivery > 0) parts.push('<div class="pill">🛵 ' + Math.ceil(G.delivery) + 's</div>');
  else if (G.hunger < T.hungerLow + 10 && !(G.food && G.food.stage !== 'wait')) parts.push('<button class="pill warn" data-act="eat">🍽 Bhookh! TAP</button>');
  if (G.batt) parts.push('<div class="pill warn">🔋 7%</div>');
  const key = parts.join(''); if (key !== iconKey) { iconKey = key; $('#icons').innerHTML = key; }
}
let last = performance.now();
function frame(now) {
  const raw = Math.min(0.05, (now - last) / 1000); last = now;
  if (G.mode === 'night') { const dt = raw * G.ts; if (dt > 0) tick(dt); }
  render(); requestAnimationFrame(frame);
}

/* ---------------- endings, score, leaderboard ---------------- */
const ENDINGS = {
  home:    { name: 'Home Cooked',    kick: 'ENDING 1 · घर का खाना', img: 'assets/room_calm.jpg',  line: '8:00 AM. Ship ho gaya. Mummy chai leke aayi: "Raat bhar jaaga? Pagal."', bonus: 500 },
  silent:  { name: 'Silent Success', kick: 'ENDING 2 · सन्नाटा',     img: 'assets/room_neon.jpg',  line: '8:00 AM. Ship ho gaya. Ghar shaant hai. Thoda zyada hi shaant.', bonus: 300 },
  chappal: { name: 'Chappal Ending', kick: 'ENDING 3 · चप्पल',       img: 'assets/end_chappal.jpg', line: 'Parry miss. Chappal ne apna kaam kar diya.', bonus: 0 },
  kal:     { name: 'Kal Pakka',      kick: 'ENDING 4 · कल पक्का',    img: 'assets/room_ink.jpg',   line: 'Productivity: 0. "Kal pakka karunga."', bonus: 0 }
};
// The ending beat: freeze on the moment (ink room, slow zoom, letterbox, stamped callout) and hold
// before the result card slides in, so the loss or the win lands.
const OVER = {
  chappal: ['खेल ख़त्म!', 'CHAPPAL ENDING'], kal: ['कल पक्का...', 'PRODUCTIVITY ZERO'],
  home: ['सुबह हो गई!', '8:00 AM · SHIP HO GAYA'], silent: ['सुबह हो गई!', '8:00 AM · SHIP HO GAYA']
};
function end(kind) {
  if (G.ended) return; G.ended = true; G.mode = 'over'; G.endKind = kind; setCoding(false);
  const lose = kind === 'chappal' || kind === 'kal', o = OVER[kind];
  ['reels', 'call', 'food', 'bedOv', 'kal'].forEach(i => $('#' + i).classList.add('hide')); $('#bugs').innerHTML = ''; toastEl.innerHTML = '';
  clearTimeout(cineT); stage.classList.remove('ink2', 'zoom', 'danger', 'neon', 'gaming'); $('#hint').classList.add('hide');
  stage.classList.add('over', lose ? 'lose' : 'win'); if (lose) stage.classList.add('ink');
  calloutEl.textContent = o[0]; calloutEl.className = 'sm over';
  const sub = $('#overSub'); sub.textContent = o[1]; cls(sub, 'on');
  if (lose) { A.duck(0.12); A.boom(); A.tone(520, 1.6, 'sawtooth', 0.13, 50); A.tone(98, 1.8, 'sine', 0.35, 49, 0.2); flash('red'); shake(); vib([0, 220, 90, 320]); }
  else { A.win(); A.bell(); flash('gold'); cls(mudraEl, 'on', 820); vib([0, 60, 60, 60, 60, 200]); }
  setTimeout(() => { clearNight(); showResult(kind); }, lose ? 1900 : 1600);
}
function showResult(kind) {
  const e = ENDINGS[kind], c = fmtClock(G.t);
  const rows = [
    ['Survived ' + Math.floor(G.t) + 's', Math.floor(G.t) * 10], ['Productivity', Math.round(clamp(G.p, 0, 100)) * 5], ['Bond', Math.round(G.bond) * 2],
    ['Perfect parry ×' + G.parries, G.parries * 150], ['Boss' + (G.endless ? ' ×' + G.bossKills : ''), G.bossKills * 300], ['Dopamine', G.dop],
    ['Kalorant ×' + G.kal, G.kal * 50], ['Chappal ×' + G.chappal, -G.chappal * 100], ['Ending bonus', e.bonus]
  ];
  const base = rows.reduce((s, r) => s + r[1], 0), dm = D().mult;
  if (dm !== 1) rows.push([D().name + ' mode ×' + dm, Math.round(base * (dm - 1))]); // harder runs earn more, easier ones less
  G.score = Math.max(0, rows.reduce((s, r) => s + r[1], 0)); G.timeStr = G.endless ? c.hm : c.hm + ' ' + c.ap; BOARD = G.endless ? 'endless' : 'classic';
  $('#rBg').src = e.img; $('#rKick').textContent = (G.endless ? 'ENDLESS · ' : '') + D().name.toUpperCase() + ' · ' + e.kick; $('#rTitle').textContent = e.name;
  $('#rLine').textContent = e.line + (G.endless ? ' (Survived ' + G.timeStr + ')' : ' (' + G.timeStr + ')');
  const st = $('#rStats'); st.innerHTML = '';
  rows.forEach(r => { const d = document.createElement('div'); const b = document.createElement('b'); b.textContent = (r[1] > 0 ? '+' : '') + r[1]; d.append(r[0], b); st.append(d); });
  $('#nameIn').value = localStorage.getItem('kp_name') || ''; $('#btnSubmit').disabled = false; $('#btnSubmit').textContent = '🏆 Board pe daalo';
  show('result');
  let n = 0; const target = G.score, el = $('#rScore'); const step = () => { n = Math.min(target, n + Math.max(7, target / 40)); el.textContent = Math.floor(n); if (n < target) requestAnimationFrame(step); }; step();
}
function shareText() {
  return (G.endless ? 'I survived ' + G.timeStr + ' in Endless Raat' : 'I survived till ' + G.timeStr) + ' [' + D().name + ']. Ending: ' + ENDINGS[G.endKind].name + '. Score: ' + G.score;
}

// Two boards: the classic 90 second night and Endless Raat. Scores are not comparable, so each has its own list.
let BOARD = 'classic', boardTok = 0;
const LS_KEY = { classic: 'kp_scores', endless: 'kp_scores_endless' }, REMOTE = { classic: 'scores', endless: 'endless' };
function localScores(m = BOARD) { try { return JSON.parse(localStorage.getItem(LS_KEY[m]) || '[]'); } catch (e) { return []; } }
async function loadBoard(m = BOARD) {
  if (LEADERBOARD_URL) {
    try {
      const r = await fetch(LEADERBOARD_URL + '/' + REMOTE[m] + '.json?orderBy=%22s%22&limitToLast=20');
      if (r.ok) { const j = await r.json(); return { src: 'Global', list: Object.values(j || {}) }; }
    } catch (e) {}
  }
  return { src: LEADERBOARD_URL ? 'Offline: is device ke scores' : 'Is device ke scores', list: localScores(m) };
}
async function submitScore() {
  const name = ($('#nameIn').value || '').trim().slice(0, 12) || 'Anaam';
  if (G.submitted) return openBoard(G.entry);
  G.submitted = true; localStorage.setItem('kp_name', name);
  const m = G.endless ? 'endless' : 'classic'; BOARD = m;
  const entry = { n: name, s: G.score, e: ENDINGS[G.endKind].name, d: Date.now() }; G.entry = entry;
  const all = localScores(m); all.push(entry); all.sort((a, b) => b.s - a.s); localStorage.setItem(LS_KEY[m], JSON.stringify(all.slice(0, 20)));
  $('#btnSubmit').textContent = '...';
  if (LEADERBOARD_URL) { try { await fetch(LEADERBOARD_URL + '/' + REMOTE[m] + '.json', { method: 'POST', body: JSON.stringify(entry) }); } catch (e) {} }
  openBoard(entry);
}
async function openBoard(me) {
  const m = BOARD, tok = ++boardTok;
  $('#tabClassic').classList.toggle('on', m === 'classic'); $('#tabEndless').classList.toggle('on', m === 'endless');
  show('board'); const ol = $('#boardList'); ol.innerHTML = ''; $('#boardSrc').textContent = 'Loading...';
  const b = await loadBoard(m); if (tok !== boardTok) return; // a newer tab tap took over while this one was loading
  $('#boardSrc').textContent = b.src;
  const list = b.list.filter(x => x && typeof x.s === 'number').sort((a, c) => c.s - a.s).slice(0, 20);
  if (!list.length) { const li = document.createElement('li'); li.textContent = 'Abhi koi nahi. Pehle tum!'; ol.append(li); }
  list.forEach((x, i) => {
    const li = document.createElement('li'), r = document.createElement('i'), n = document.createElement('span'), e = document.createElement('em'), s = document.createElement('b');
    r.textContent = i + 1; n.textContent = String(x.n || 'Anaam').slice(0, 12); e.textContent = String(x.e || '').slice(0, 16); s.textContent = x.s;
    if (me && x.d === me.d && x.n === me.n) li.className = 'me';
    li.append(r, n, e, s); ol.append(li);
  });
  const mine = ol.querySelector('.me'); if (mine) mine.scrollIntoView({ block: 'center' });
}
$('#tabClassic').onclick = () => { A.tap(); BOARD = 'classic'; openBoard(G.entry); };
$('#tabEndless').onclick = () => { A.tap(); BOARD = 'endless'; openBoard(G.entry); };

/* ---------------- buttons ---------------- */
function begin() { A.init(); primeClips(); A.tap(); startIntro(); }
function paintMode() {
  document.querySelectorAll('#diffRow [data-d]').forEach(b => b.classList.toggle('on', b.dataset.d === DIFF));
  const c = $('#chkEndless'); c.classList.toggle('on', ENDLESS); c.setAttribute('aria-checked', ENDLESS ? 'true' : 'false');
}
function setMode(d, e) { DIFF = d; ENDLESS = e; try { localStorage.setItem('kp_diff', d); localStorage.setItem('kp_endless', e ? '1' : '0'); } catch (x) {} paintMode(); }
document.querySelectorAll('#diffRow [data-d]').forEach(b => { b.onclick = () => { A.tap(); setMode(b.dataset.d, ENDLESS); }; });
$('#chkEndless').onclick = () => { A.tap(); setMode(DIFF, !ENDLESS); };
paintMode();
$('#btnStart').onclick = begin;
$('#btnReplay').onclick = begin;        // replay keeps whichever mode you just played
$('#btnBoardPlay').onclick = () => { setMode(DIFF, BOARD === 'endless'); begin(); }; // KHELO plays the mode whose board you are looking at
$('#btnBoard').onclick = () => { A.init(); openBoard(); };
$('#btnHow').onclick = () => { try { localStorage.removeItem('kp_tut'); } catch (e) {} begin(); };
/* opening cinematic: drop assets/intro.mp4 in and it plays after the first tap, then the title shows */
const introV = $('#introV'); let introOk = false;
introV.addEventListener('loadeddata', () => { introOk = true; }); introV.addEventListener('error', () => { introOk = false; }); introV.src = 'assets/intro.mp4';
function endIntroV() { introV.pause(); $('#cineV').classList.add('hide'); show('title'); }
introV.onended = endIntroV; $('#introSkip').onclick = endIntroV;
$('#splash').onclick = () => {
  A.init(); primeClips();
  if (!introOk) return show('title');
  show('none'); $('#cineV').classList.remove('hide'); introV.currentTime = 0; const p = introV.play(); if (p) p.catch(endIntroV);
};
$('#btnBoardBack').onclick = () => { if (G.mode === 'over') show('result'); else show('title'); };
$('#btnSubmit').onclick = submitScore;
$('#nameIn').addEventListener('keydown', e => { if (e.key === 'Enter') { e.target.blur(); submitScore(); } });
$('#btnShare').onclick = async () => {
  const text = shareText();
  try { if (navigator.share) await navigator.share({ text, url: location.href.split('?')[0] }); else { await navigator.clipboard.writeText(text + ' ' + location.href.split('?')[0]); toast('Copy ho gaya!'); } }
  catch (e) { toast(text); }
};

/* ---------------- debug + design sheet (?debug=1, ?sheet=1) ---------------- */
function quickNight(skipFood) {
  A.init(); primeClips(); clearNight(); G = newG(); G.cur = 'chai'; G.sips = 3;
  if (skipFood) { G.foodSkipped = true; G.hunger = 25; G.hungerRate = 2; }
  startNight(); G.next = 999;
}
function needNight() { if (G.mode !== 'night') quickNight(); }
if (DEBUG || SHEET) {
  if (DEBUG) document.body.classList.add('debug');
  const d = document.createElement('div'); d.id = 'dbg';
  const acts = {};
  const add = (label, fn) => { if (fn) acts[label] = fn; if (!fn) { const b = document.createElement('b'); b.textContent = label; d.append(b); return; } const b = document.createElement('button'); b.textContent = label; b.onclick = fn; d.append(b); };
  add('SCREENS');
  add('Title', () => { clearNight(); G = newG(); show('title'); });
  add('Mom intro', begin); add('Tutorial', () => { clearNight(); G = newG(); tutorial(); }); add('Bed', () => { quickNight(true); G.food = { stage: 'apps' }; pickApp('Bomato'); }); add('Night', () => { ENDLESS = false; quickNight(); }); add('Endless', () => { ENDLESS = true; quickNight(); }); add('Board', () => openBoard());
  add('INTERRUPTIONS');
  add('Mom', () => { needNight(); momStart(); }); add('Reels', () => { needNight(); reelsStart(); });
  add('Call', () => { needNight(); kalCall(); }); add('Kalorant', () => { needNight(); gameStart(); G.game.t = 2.9; }); add('Wi-Fi', () => { needNight(); wifiStart(); });
  add('Battery', () => { needNight(); battStart(); }); add('Boss', () => { needNight(); if (!G.boss) bossStart(); });
  add('Hungry+apps', () => { quickNight(true); }); add('Rider', () => { needNight(); G.food = { app: 'Bomato', stage: 'wait' }; riderCall(); });
  add('IMPACT / FX');
  add('Parry', () => { needNight(); impact('प्रहार!', 'parry'); }); add('Code impact', () => { needNight(); impact('धड़ाम!'); });
  add('Caught', () => { needNight(); momBurst(); }); add('Throw', () => { needNight(); throwChappal(); }); add('Cut-in', () => cutin('<span>चप्पल काउंट 1/3</span>', 'mom'));
  add('Neon', () => stage.classList.toggle('neon')); add('Ink', () => stage.classList.toggle('ink'));
  add('ENDINGS');
  add('Home', () => { needNight(); G.bond = 80; end('home'); }); add('Silent', () => { needNight(); G.bond = 30; end('silent'); });
  add('Chappal', () => { needNight(); G.chappal = 1; end('chappal'); }); add('Kal Pakka', () => { needNight(); G.p = 0; end('kal'); });
  add('TIME');
  add('Sim', () => { quickNight(); G.next = T.quiet; for (const k in clips) clips[k].ok = false; for (let i = 0; i < 1800 && G.mode === 'night'; i++) tick(0.05); console.warn('sim end t=' + G.t.toFixed(1) + ' chappal=' + G.chappal + ' p=' + G.p.toFixed(0)); });
  add('HitTest', () => { quickNight(); for (const k in clips) clips[k].ok = false; G.p = 30; G.t = 89.5; throwChappal(); for (let i = 0; i < 60 && G.mode === 'night'; i++) tick(0.05); console.warn('hittest mode=' + G.mode + ' ended=' + G.ended); setTimeout(() => console.warn('hittest final mode=' + G.mode + ' kind=' + G.endKind + ' result=' + !$('#result').classList.contains('hide')), 4500); });
  add('+15s', () => { G.t += 15; }); add('Auto spawn', () => { G.next = G.t + 1; });
  document.body.append(d);
  const go = Q.get('go'); // e.g. ?sheet=1&go=Night,Mom runs those buttons on load
  if (go) { if (Q.has('nopanel')) d.style.display = 'none'; go.split(',').forEach((l, i) => setTimeout(() => acts[l] && acts[l](), 400 + i * 500)); }
}

// QR on the opening screen so people nearby can scan and play on their own phone.
// Uses the supplied image assets/qr.jpg; if that is missing, one is generated locally for the current address.
(function () {
  const box = $('#qrBox'), holder = $('#qr');
  const generated = () => {
    try {
      if (typeof qrcode !== 'function' || !/^https?:$/.test(location.protocol)) return;
      const q = qrcode(0, 'M'); q.addData(location.origin + location.pathname); q.make();
      holder.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); box.classList.remove('hide');
    } catch (e) {}
  };
  const img = new Image(); img.alt = 'Scan to play'; img.draggable = false;
  img.onload = () => { holder.innerHTML = ''; holder.append(img); box.classList.remove('hide'); };
  img.onerror = generated; img.src = 'assets/qr.jpg';
})();
buildHotspots(); loadClips(); show('splash'); requestAnimationFrame(frame);
