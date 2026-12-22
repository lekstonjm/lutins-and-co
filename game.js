'use strict';
/* =====================================================================
   LUTINS & CO — jeu de poche LCD (esprit années 80)
   Écran logique 800x450. Chaque élément mobile est un « segment » LCD :
   toutes les positions possibles sont dessinées en gris très pâle,
   la position courante en noir.
   ===================================================================== */

const W = 800, H = 450, RES = 2;
const INK = '#141912';
const GHOST = 0.075;      // opacité des segments éteints
const DECOR = 0.30;       // opacité du décor « imprimé »

const canvas = document.getElementById('lcd');
canvas.width = W * RES; canvas.height = H * RES;
const ctx = canvas.getContext('2d');
ctx.scale(RES, RES);

/* ---------------------------------------------------------------------
   Niveaux : vitesse de chaque tapis (ms par pas, du haut vers le bas),
   intervalle aléatoire d'arrivée des cadeaux, objectif de livraisons.
   --------------------------------------------------------------------- */
const LEVELS = [
  // bombs : part des objets envoyés par l'usine qui sont des bombes (à ne pas attraper !)
  { speeds: [680, 680, 680, 680],                spawn: [2800, 4400], goal: 8,  max: 3, tuto: true },
  // burst : probabilité qu'un objet suive le précédent de très près (coïncidences)
  { speeds: [640, 460, 700, 520],                spawn: [2200, 3800], goal: 10, max: 6, burst: 0.4 },
  { speeds: [620, 480, 680, 520],                spawn: [2200, 3600], goal: 12, max: 6, burst: 0.3, bombs: 0.2 },
  { speeds: [620, 540, 660, 560, 620, 580],      spawn: [2200, 3500], goal: 12, max: 8, bombs: 0.22 },
  { speeds: [560, 440, 640, 480, 580, 500],      spawn: [2000, 3200], goal: 12, max: 8, bombs: 0.25 },
  { speeds: [510, 390, 590, 430, 530, 450],      spawn: [1800, 3000], goal: 14, max: 9, bombs: 0.28 },
  { speeds: [450, 340, 540, 370, 470, 400],      spawn: [1600, 2700], goal: 15, max: 9, bombs: 0.30 },
  { speeds: [390, 300, 460, 310, 410, 340],      spawn: [1400, 2300], goal: 18, max: 10, bombs: 0.30 },
];
const MAX_MISS = 3;

/* ---------------------------------------------------------------------
   Géométrie
   --------------------------------------------------------------------- */
const L = 7;                       // positions par tapis
const SLOT_X0 = 152, SLOT_X1 = 648;
const BELT_X0 = 121, BELT_X1 = 679;
const LADDER = [52, 748];          // x des échelles (gauche, droite)
const FLOOR = 445;
const BELT_TOP = 138, BELT_BOTTOM = 372;
const PIPE_X = SLOT_X0, PIPE_Y = 110;
const ELF_SCALE = 1.15;

function beltY(i, k) { return k === 1 ? BELT_TOP : BELT_TOP + i * (BELT_BOTTOM - BELT_TOP) / (k - 1); }

/* ---------------------------------------------------------------------
   Sprites (rendus une fois hors écran, puis affichés allumés / éteints)
   --------------------------------------------------------------------- */
function makeSprite(w, h, ax, ay, fn) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * RES); c.height = Math.ceil(h * RES);
  const g = c.getContext('2d');
  g.scale(RES, RES); g.translate(ax, ay);
  g.fillStyle = g.strokeStyle = INK; g.lineCap = 'round'; g.lineJoin = 'round';
  fn(g);
  return { c, w, h, ax, ay };
}
function hole(g, fn) { g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = g.strokeStyle = '#000'; fn(g); g.restore(); }
function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }

function drawSprite(s, x, y, on, opt = {}) {
  ctx.save();
  ctx.globalAlpha = on ? 1 : GHOST;
  ctx.translate(x, y);
  if (opt.flip) ctx.scale(-1, 1);
  if (opt.rot) ctx.rotate(opt.rot);
  if (opt.scale) ctx.scale(opt.scale, opt.scale);
  ctx.drawImage(s.c, -s.ax, -s.ay, s.w, s.h);
  ctx.restore();
}

/* Lutin : silhouette LCD (grosse tête ronde, gros nez), bonnet pointu à pompon.
   Origine : entre les pieds, au sol. Regarde vers la droite. */
function elfSprite(pose) {
  return makeSprite(52, 80, 24, 76, g => {
    // chaussures pointues recourbées
    const shoe = x => {
      g.beginPath(); g.moveTo(x - 5, 0); g.lineTo(x + 4, 0);
      g.quadraticCurveTo(x + 9, 0, x + 10, -7); g.quadraticCurveTo(x + 7, -3, x + 3, -5);
      g.lineTo(x - 5, -5); g.closePath(); g.fill();
    };
    shoe(-6); shoe(4);
    g.fillRect(-8, -17, 5, 13); g.fillRect(2, -17, 5, 13);           // jambes
    // tunique à ourlet dentelé
    g.beginPath(); g.moveTo(-9, -34); g.lineTo(9, -34); g.lineTo(12, -15);
    g.lineTo(8, -18); g.lineTo(4, -14); g.lineTo(0, -18); g.lineTo(-4, -14); g.lineTo(-8, -18); g.lineTo(-12, -15);
    g.closePath(); g.fill();
    hole(g, h => h.fillRect(-12, -25, 24, 2.5));                       // ceinture
    g.fillRect(-1.5, -26, 3, 4.5);                                    // boucle
    // tête, gros nez, oreille pointue
    circle(g, 1, -43, 9.5);
    circle(g, 11, -42, 4.2);
    g.beginPath(); g.moveTo(-6, -47); g.lineTo(-18, -52); g.lineTo(-6, -39); g.closePath(); g.fill();
    hole(g, h => {
      circle(h, 6, -46, 2);                                            // œil
      h.lineWidth = 1.6; h.beginPath(); h.arc(5, -40, 3.5, 0.25 * Math.PI, 0.8 * Math.PI); h.stroke(); // sourire
    });
    // bonnet : bord en fourrure + cône recourbé + pompon
    g.beginPath(); g.moveTo(-11, -49); g.lineTo(11, -49); g.lineTo(11, -53.5); g.lineTo(-11, -53.5); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-9, -55); g.lineTo(9, -55);
    g.quadraticCurveTo(4, -66, -10, -71); g.quadraticCurveTo(-17, -72, -21, -65);
    g.quadraticCurveTo(-14, -66, -9, -55); g.closePath(); g.fill();
    circle(g, -21, -63, 3.8);
    // bras
    g.lineWidth = 5;
    if (pose === 0) {           // repos : bras plié
      g.beginPath(); g.moveTo(1, -31); g.lineTo(8, -23); g.lineTo(13, -26); g.stroke();
      circle(g, 14, -26.5, 3.2);
    } else {                    // attrape : deux bras tendus
      g.beginPath(); g.moveTo(2, -32); g.lineTo(17, -31); g.stroke(); circle(g, 19, -31, 3.4);
      g.beginPath(); g.moveTo(0, -28); g.lineTo(15, -22); g.stroke(); circle(g, 17, -22, 3.4);
    }
  });
}

const SPR = {
  elf: [elfSprite(0), elfSprite(1)],
  bomb: makeSprite(34, 38, 16, 36, g => {
    circle(g, 0, -12, 11.5);                                         // corps
    g.fillRect(-4.5, -27, 9, 5);                                     // culot
    g.lineWidth = 2; g.beginPath(); g.moveTo(0, -27); g.quadraticCurveTo(3, -33, 9, -31); g.stroke(); // mèche
    g.lineWidth = 1.6;                                               // étincelle
    for (let a = 0; a < 4; a++) { const r = a * Math.PI / 4; g.beginPath(); g.moveTo(11 + Math.cos(r) * 5, -32 + Math.sin(r) * 5); g.lineTo(11 - Math.cos(r) * 5, -32 - Math.sin(r) * 5); g.stroke(); }
    hole(g, h => { h.beginPath(); h.arc(0, -12, 7.5, Math.PI * 1.05, Math.PI * 1.45); h.lineWidth = 2.2; h.stroke(); }); // reflet
  }),
  boom: makeSprite(64, 64, 32, 32, g => {
    g.beginPath();
    for (let n = 0; n < 24; n++) { const a = n * Math.PI / 12, r = n % 2 ? 15 : (n % 4 ? 27 : 31); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath(); g.fill();
    hole(g, h => {
      h.beginPath();
      for (let n = 0; n < 16; n++) { const a = n * Math.PI / 8 + 0.2, r = n % 2 ? 6 : 12; h.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      h.closePath(); h.fill();
    });
  }),
  gift: makeSprite(30, 34, 15, 32, g => {
    g.fillRect(-11, -17, 22, 17);                     // boîte
    g.fillRect(-13, -23, 26, 5);                      // couvercle
    hole(g, h => h.fillRect(-1.6, -23, 3.2, 23));     // ruban
    // nœud
    g.save(); g.translate(-5, -26.5); g.rotate(-0.45); g.beginPath(); g.ellipse(0, 0, 5.5, 3.4, 0, 0, Math.PI * 2); g.fill(); g.restore();
    g.save(); g.translate(5, -26.5); g.rotate(0.45); g.beginPath(); g.ellipse(0, 0, 5.5, 3.4, 0, 0, Math.PI * 2); g.fill(); g.restore();
    hole(g, h => {
      h.save(); h.translate(-5.5, -26.8); h.rotate(-0.45); h.beginPath(); h.ellipse(0, 0, 2.6, 1.3, 0, 0, Math.PI * 2); h.fill(); h.restore();
      h.save(); h.translate(5.5, -26.8); h.rotate(0.45); h.beginPath(); h.ellipse(0, 0, 2.6, 1.3, 0, 0, Math.PI * 2); h.fill(); h.restore();
    });
  }),
  crash: makeSprite(56, 30, 28, 27, g => {
    g.beginPath(); g.moveTo(-12, 0); g.lineTo(10, 0); g.lineTo(8, -7); g.lineTo(-9, -9); g.closePath(); g.fill(); // boîte écrasée
    g.save(); g.translate(-11, -11); g.rotate(-0.5); g.fillRect(-9, -2.5, 18, 5); g.restore();                     // couvercle
    g.save(); g.translate(15, -3); g.rotate(0.3); g.fillRect(-4, -2.5, 8, 5); g.restore();                          // éclat
    circle(g, 21, -1.5, 2); circle(g, -21, -2, 1.8);
    g.lineWidth = 2.2;                                                                                            // étoiles de choc
    for (const [a, r0, r1] of [[-2.6, 14, 22], [-2.0, 14, 24], [-1.4, 13, 22], [-0.9, 14, 23], [-0.4, 15, 22]]) {
      g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 - 3); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1 - 3); g.stroke();
    }
    hole(g, h => h.fillRect(-1.2, -9, 2.4, 9));
  }),
};

/* ---------------------------------------------------------------------
   Afficheur 7 segments
   --------------------------------------------------------------------- */
const DIGITS = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
function seg(x, y, len, t, vertical) {
  const h = t / 2;
  ctx.beginPath();
  if (!vertical) {
    ctx.moveTo(x, y); ctx.lineTo(x + h, y - h); ctx.lineTo(x + len - h, y - h);
    ctx.lineTo(x + len, y); ctx.lineTo(x + len - h, y + h); ctx.lineTo(x + h, y + h);
  } else {
    ctx.moveTo(x, y); ctx.lineTo(x + h, y + h); ctx.lineTo(x + h, y + len - h);
    ctx.lineTo(x, y + len); ctx.lineTo(x - h, y + len - h); ctx.lineTo(x - h, y + h);
  }
  ctx.closePath(); ctx.fill();
}
function digit(x, y, d, w = 16, h = 30, t = 4) {
  const on = d === null ? '' : DIGITS[d];
  const hh = h / 2, g = 1.2;
  const parts = {
    a: [x + g, y, w - 2 * g, false], g: [x + g, y + hh, w - 2 * g, false], d: [x + g, y + h, w - 2 * g, false],
    f: [x, y + g, hh - 2 * g, true], b: [x + w, y + g, hh - 2 * g, true],
    e: [x, y + hh + g, hh - 2 * g, true], c: [x + w, y + hh + g, hh - 2 * g, true],
  };
  ctx.fillStyle = INK;
  for (const k in parts) {
    ctx.globalAlpha = on.includes(k) ? 1 : GHOST;
    const [px, py, len, v] = parts[k]; seg(px, py, len, t, v);
  }
  ctx.globalAlpha = 1;
}
function number(x, y, value, n, opt = {}) {
  const s = String(Math.max(0, Math.floor(value))).padStart(n, ' ').slice(-n);
  for (let i = 0; i < n; i++) {
    const ch = s[i];
    digit(x + i * ((opt.w || 16) + 9), y, ch === ' ' ? null : +ch, opt.w, opt.h, opt.t);
  }
}
function text(str, x, y, on, size = 15, align = 'center') {
  ctx.save();
  ctx.globalAlpha = on ? 1 : GHOST;
  ctx.fillStyle = INK; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.font = `bold ${size}px "Courier New", Courier, monospace`;
  ctx.fillText(str, x, y);
  ctx.restore();
}

/* ---------------------------------------------------------------------
   Sons (bips façon jeu de poche)
   --------------------------------------------------------------------- */
let actx = null, soundOn = localStorage.getItem('lutins.sound') !== '0';
function audioInit() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
  if (actx && actx.state === 'suspended') actx.resume();
}
function beep(freq, dur, when = 0, vol = 0.05, type = 'square') {
  if (!soundOn || !actx) return;
  const t = actx.currentTime + when;
  const o = actx.createOscillator(), gn = actx.createGain();
  o.type = type; o.frequency.value = freq;
  gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(gn).connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
}
const SFX = {
  move: () => beep(2000, 0.025, 0, 0.025),
  spawn: () => beep(520, 0.04, 0, 0.03),
  catch: () => beep(1320, 0.07, 0, 0.05),
  deliver: () => { beep(988, 0.08); beep(1319, 0.12, 0.09); },
  miss: () => { for (let i = 0; i < 3; i++) beep(180, 0.16, i * 0.22, 0.07, 'sawtooth'); },
  level: () => { // petit air de fête
    const E = 659, G = 784, C = 523, D = 587, n = 0.14;
    [E, E, E, 0, E, E, E, 0, E, G, C, D, E].forEach((f, i) => f && beep(f, n * 0.9, i * n, 0.05));
  },
  dud: () => beep(300, 0.06, 0, 0.04, 'triangle'),
  boom: () => { beep(90, 0.5, 0, 0.12, 'sawtooth'); beep(60, 0.6, 0.05, 0.1, 'square'); },
  over: () => { [523, 440, 349, 262].forEach((f, i) => beep(f, 0.25, i * 0.28, 0.06)); },
};

/* ---------------------------------------------------------------------
   État du jeu
   --------------------------------------------------------------------- */
const store = {
  get best() { return +localStorage.getItem('lutins.best') || 0; },
  set best(v) { localStorage.setItem('lutins.best', v); },
  get unlocked() { return Math.max(1, +localStorage.getItem('lutins.unlocked') || 1); },
  set unlocked(v) { localStorage.setItem('lutins.unlocked', v); },
};

const S = {
  mode: 'title',     // title | play | pause | miss | levelup | over
  level: 1, selLevel: 1,
  score: 0, misses: 0, delivered: 0, goal: 8,
  belts: [], elves: [], gifts: [],
  spawnT: 0, spawn: [3000, 4000], maxGifts: 3,
  t: 0, modeT: 0, crash: null,
};

function levelDef(n) {
  const base = LEVELS[(n - 1) % LEVELS.length];
  const f = Math.pow(0.85, Math.floor((n - 1) / LEVELS.length));   // après le dernier niveau : on reboucle plus vite
  return { ...base, speeds: base.speeds.map(s => s * f), spawn: base.spawn.map(s => s * f) };
}

function setupLevel(n) {
  const d = levelDef(n), k = d.speeds.length;
  S.level = n; S.goal = d.goal; S.delivered = 0;
  S.spawn = d.spawn; S.maxGifts = d.max; S.spawnT = 1200; S.tuto = !!d.tuto; S.bombs = d.bombs || 0; S.burst = d.burst ?? 0.25;
  S.belts = d.speeds.map((sp, i) => ({ y: beltY(i, k), dir: i % 2 === 0 ? 1 : -1, interval: sp, acc: d.tuto ? 0 : Math.random() * sp, phase: 0 }));
  const lv = side => S.belts.map((b, i) => i).filter(i => endSide(i) === side);
  S.elves = [0, 1].map(side => ({ side, levels: lv(side), idx: 0, poseT: 0, lock: 0, pending: 0 }));
  S.gifts = []; S.crash = null;
}

const endSide = i => (S.belts[i].dir > 0 ? 1 : 0);
const K = () => S.belts.length;
const speedFactor = () => 1 - 0.18 * Math.min(1, S.delivered / S.goal);
const rand = (a, b) => a + Math.random() * (b - a);
// délai avant le prochain cadeau : régulier au niveau 1 (tuto), irrégulier ensuite
// (parfois deux cadeaux coup sur coup, parfois une longue pause)
function nextGap() {
  const [lo, hi] = S.spawn;
  if (S.tuto) return rand(lo, hi);
  const r = Math.random();
  if (r < S.burst) return rand(0.2, 0.45) * lo;
  if (r < S.burst + 0.55) return rand(lo, hi);
  return rand(hi, 1.7 * hi);
}

function slotX(i, j) { const st = (SLOT_X1 - SLOT_X0) / (L - 1); return S.belts[i].dir > 0 ? SLOT_X0 + j * st : SLOT_X1 - j * st; }
function teeterX(i) { return S.belts[i].dir > 0 ? BELT_X1 + 6 : BELT_X0 - 6; }
function heldX(side) { return side ? LADDER[1] - 33 : LADDER[0] + 33; }
function elfY(level) { return S.belts[level].y + 12; }
function crashX(side) { return side ? 702 : 98; }
function sleighSide() { return endSide(K() - 1); }
function sleighX() { return sleighSide() ? 590 : 210; }

const elfLevel = e => e.levels[e.idx];
const elfHolding = e => S.gifts.some(g => g.state === 'held' && g.side === e.side);
const occupied = (i, j) => S.gifts.some(g => g.state === 'belt' && g.belt === i && g.pos === j);
const teeterAt = i => S.gifts.find(g => g.state === 'teeter' && g.belt === i);
function dudX() { return sleighSide() ? 668 : 132; }

/* ---------------------------------------------------------------------
   Logique
   --------------------------------------------------------------------- */
function startGame() {
  audioInit();
  S.score = 0; S.misses = 0;
  setupLevel(S.selLevel);
  S.mode = 'play'; S.modeT = 0;
}

function tryCatch(g) {
  const side = endSide(g.belt), e = S.elves[side];
  if (elfLevel(e) !== g.belt) return false;
  if (g.kind === 'bomb') { explode(g); return true; }   // le lutin attrape la bombe : BOUM
  if (!elfHolding(e)) {
    g.state = 'held'; g.side = side; g.holdT = 230;
    e.poseT = 320; e.lock = 200;
    S.score += 1;
    SFX.catch();
    return true;
  }
  return false;
}

function stepBelt(i) {
  const b = S.belts[i];
  b.phase ^= 1;
  // en bout de tapis : le cadeau non rattrapé se casse ; la bombe tombe sur le tapis du dessous
  const t = teeterAt(i);
  if (t && t.kind !== 'bomb') { miss(t); return; }
  if (t) {
    if (i === K() - 1) { t.state = 'dud'; t.t = 700; S.score += 1; SFX.dud(); }
    else if (!occupied(i + 1, 0)) { t.state = 'belt'; t.belt = i + 1; t.pos = 0; S.score += 1; SFX.dud(); }
  }
  const onBelt = S.gifts.filter(g => g.state === 'belt' && g.belt === i).sort((a, c) => c.pos - a.pos);
  for (const g of onBelt) {
    if (g.pos === L - 1) {
      if (teeterAt(i)) continue;                       // bombe encore en bout de tapis
      g.state = 'teeter';
      tryCatch(g);
    } else if (!occupied(i, g.pos + 1)) {
      g.pos++;
    }
  }
}

function explode(g) {
  g.state = 'boom'; g.side = endSide(g.belt);
  S.crash = g; S.misses++;
  S.mode = 'miss'; S.modeT = 0;
  SFX.boom();
  if (navigator.vibrate) navigator.vibrate([200, 50, 120]);
}

function miss(g) {
  g.state = 'crash'; g.side = endSide(g.belt);
  S.crash = g; S.misses++;
  S.mode = 'miss'; S.modeT = 0;
  SFX.miss();
  if (navigator.vibrate) navigator.vibrate([60, 60, 60]);
}

function moveElf(side, dir) {
  if (S.mode === 'title') {           // sur l'écran titre : choix du niveau
    const n = Math.min(store.unlocked, Math.max(1, S.selLevel - dir));
    if (n !== S.selLevel) { S.selLevel = n; setupLevel(n); SFX.move(); }
    return;
  }
  if (S.mode !== 'play' && S.mode !== 'miss' && S.mode !== 'levelup') return;
  const e = S.elves[side];
  if (e.lock > 0) { e.pending = dir; return; }
  const ni = e.idx + dir;
  if (ni < 0 || ni >= e.levels.length) return;
  e.idx = ni; SFX.move();
  if (S.mode === 'play') {
    const t = S.gifts.find(g => g.state === 'teeter' && endSide(g.belt) === side && g.belt === elfLevel(e));
    if (t) tryCatch(t);
  }
}

function update(dt) {
  S.t += dt; S.modeT += dt;
  for (const e of S.elves) {
    if (e.poseT > 0) e.poseT -= dt;
    if (e.lock > 0) { e.lock -= dt; if (e.lock <= 0 && e.pending) { const p = e.pending; e.pending = 0; moveElf(e.side, p); } }
  }

  if (S.mode === 'miss') {
    if (S.modeT > 1800) {
      S.gifts = S.gifts.filter(g => g !== S.crash); S.crash = null;
      if (S.misses >= MAX_MISS) {
        S.mode = 'over'; S.modeT = 0;
        if (S.score > store.best) store.best = S.score;
        SFX.over();
      } else { S.mode = 'play'; S.modeT = 0; }
    }
    return;
  }
  if (S.mode === 'levelup') {
    if (S.modeT > 2800) {
      const n = S.level + 1;
      if (n > store.unlocked) store.unlocked = n;
      S.selLevel = Math.min(n, store.unlocked);
      setupLevel(n); S.mode = 'play'; S.modeT = 0;
    }
    return;
  }
  if (S.mode !== 'play') return;

  const sf = speedFactor();

  // arrivée aléatoire des cadeaux par le tuyau de l'usine
  S.spawnT -= dt;
  const active = S.gifts.filter(g => g.state !== 'sleigh' && g.state !== 'dud').length;
  const inPipe = S.gifts.some(g => g.state === 'pipe');
  if (S.spawnT <= 0 && !inPipe) {
    if (active < S.maxGifts) {
      // tuto : un cadeau reste un pas dans le tuyau ; ensuite, de 1 à 3 pas au hasard
      const hold = S.tuto ? 1 : rand(0.6, 2.8);
      const kind = Math.random() < S.bombs ? 'bomb' : 'gift';
      S.gifts.push({ state: 'pipe', kind, t: S.belts[0].interval * sf * hold });
      S.spawnT = nextGap() * sf;
      SFX.spawn();
    } else if (!S.tuto) {
      // trop de cadeaux en jeu : on retire un délai au hasard plutôt que de relancer
      // dès qu'une place se libère (sinon les cadeaux arrivent par vagues)
      S.spawnT = rand(0.3, 1) * S.spawn[0] * sf;
    }
  }
  for (const g of S.gifts) {
    if (g.state === 'pipe') {
      g.t -= dt;
      if (g.t <= 0 && !occupied(0, 0)) { g.state = 'belt'; g.belt = 0; g.pos = 0; }
    }
  }

  // tapis (chacun à sa propre vitesse)
  for (let i = 0; i < K(); i++) {
    const b = S.belts[i];
    b.acc += dt;
    const iv = b.interval * sf;
    while (b.acc >= iv) { b.acc -= iv; stepBelt(i); if (S.mode !== 'play') return; }
  }

  // les lutins descendent automatiquement le cadeau au tapis inférieur
  for (const g of S.gifts) {
    if (g.state === 'held') {
      g.holdT -= dt;
      if (g.holdT > 0) continue;
      if (g.belt === K() - 1) {
        g.state = 'sleigh'; g.t = 700;
        S.delivered++; S.score += 3; SFX.deliver();
      } else if (!occupied(g.belt + 1, 0)) {
        g.state = 'belt'; g.belt++; g.pos = 0;
      }
    } else if (g.state === 'sleigh' || g.state === 'dud') {
      g.t -= dt;
    }
  }
  S.gifts = S.gifts.filter(g => !((g.state === 'sleigh' || g.state === 'dud') && g.t <= 0));

  if (S.delivered >= S.goal) {
    S.mode = 'levelup'; S.modeT = 0;
    S.gifts = S.gifts.filter(g => g.state === 'sleigh');
    S.misses = Math.max(0, S.misses - 1);   // bonus : une faute effacée
    SFX.level();
  }
}

/* ---------------------------------------------------------------------
   Rendu
   --------------------------------------------------------------------- */
function decor(fn) { ctx.save(); ctx.globalAlpha = DECOR; ctx.strokeStyle = ctx.fillStyle = INK; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; fn(); ctx.restore(); }
function rrect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }

function drawBackground() {
  const gr = ctx.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#cfd3b8'); gr.addColorStop(1, '#bcc1a2');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.65);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(40,50,30,0.18)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}

function drawDecor() {
  const k = K();
  decor(() => {
    // usine
    ctx.beginPath();
    ctx.moveTo(8, 104); ctx.lineTo(8, 46); ctx.lineTo(30, 34); ctx.lineTo(30, 46); ctx.lineTo(52, 34); ctx.lineTo(52, 46);
    ctx.lineTo(74, 34); ctx.lineTo(74, 46); ctx.lineTo(96, 46); ctx.lineTo(96, 104); ctx.closePath(); ctx.stroke();
    ctx.strokeRect(80, 18, 10, 28);                       // cheminée
    for (const [x, y, r] of [[92, 10, 4], [100, 5, 3], [107, 2, 2]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); }
    for (let i = 0; i < 3; i++) ctx.strokeRect(16 + i * 25, 58, 14, 12);
    ctx.strokeRect(40, 82, 18, 22);
    ctx.font = 'bold 9px "Courier New", monospace'; ctx.textAlign = 'center'; ctx.fillText('USINE', 52, 79);
    // tuyau de sortie
    ctx.beginPath();
    ctx.moveTo(96, 54); ctx.lineTo(PIPE_X - 4, 54); ctx.quadraticCurveTo(PIPE_X + 16, 54, PIPE_X + 16, 72); ctx.lineTo(PIPE_X + 16, 80);
    ctx.moveTo(96, 68); ctx.lineTo(PIPE_X - 6, 68); ctx.quadraticCurveTo(PIPE_X - 16, 68, PIPE_X - 16, 74); ctx.lineTo(PIPE_X - 16, 80);
    ctx.stroke();
    ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(PIPE_X - 20, 80); ctx.lineTo(PIPE_X + 20, 80); ctx.stroke(); ctx.lineWidth = 1.6;
    // échelles
    for (let s = 0; s < 2; s++) {
      const x = LADDER[s], top = s ? 74 : 110;
      ctx.beginPath(); ctx.moveTo(x - 13, top); ctx.lineTo(x - 13, FLOOR); ctx.moveTo(x + 13, top); ctx.lineTo(x + 13, FLOOR);
      for (let y = top + 8; y < FLOOR; y += 14) { ctx.moveTo(x - 13, y); ctx.lineTo(x + 13, y); }
      ctx.stroke();
    }
    // tapis roulants
    for (let i = 0; i < k; i++) {
      const y = S.belts[i].y;
      rrect(BELT_X0, y, BELT_X1 - BELT_X0, 14, 7); ctx.stroke();
      for (const x of [BELT_X0 + 7, BELT_X1 - 7]) { ctx.beginPath(); ctx.arc(x, y + 7, 5, 0, 7); ctx.stroke(); }
      // flèche de sens sous le tapis
      const d = S.belts[i].dir, cx = 358;
      ctx.beginPath(); ctx.moveTo(cx - 14 * d, y + 22); ctx.lineTo(cx + 14 * d, y + 22);
      ctx.moveTo(cx + 8 * d, y + 18); ctx.lineTo(cx + 14 * d, y + 22); ctx.lineTo(cx + 8 * d, y + 26); ctx.stroke();
      // pieds du tapis
      ctx.beginPath(); ctx.moveTo(200, y + 14); ctx.lineTo(194, y + 30); ctx.moveTo(600, y + 14); ctx.lineTo(606, y + 30); ctx.stroke();
    }
    // sol
    ctx.beginPath(); ctx.moveTo(0, FLOOR); ctx.lineTo(W, FLOOR); ctx.stroke();
    for (let x = 6; x < W; x += 18) { ctx.beginPath(); ctx.moveTo(x, FLOOR + 1); ctx.lineTo(x - 5, FLOOR + 5); ctx.stroke(); }
    // traîneau (hotte de livraison)
    const sx = sleighX(), f = sleighSide() ? 1 : -1;
    ctx.beginPath();
    ctx.moveTo(sx - 42 * f, 404); ctx.lineTo(sx + 30 * f, 404); ctx.quadraticCurveTo(sx + 44 * f, 404, sx + 46 * f, 392);
    ctx.lineTo(sx + 40 * f, 430); ctx.lineTo(sx - 40 * f, 430); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx - 52 * f, 436); ctx.lineTo(sx + 44 * f, 436); ctx.quadraticCurveTo(sx + 56 * f, 436, sx + 54 * f, 426);
    ctx.moveTo(sx - 30 * f, 430); ctx.lineTo(sx - 30 * f, 436); ctx.moveTo(sx + 26 * f, 430); ctx.lineTo(sx + 26 * f, 436); ctx.stroke();
    // libellés HUD
    ctx.font = 'bold 13px "Courier New", monospace'; ctx.textAlign = 'left';
    ctx.fillText('NIV', 176, 30);
    ctx.fillText('MISS', 560, 30);
    ctx.fillText('CADEAUX', 176, 58);
  });
}

function drawSegments() {
  const k = K(), playing = S.mode !== 'title';
  const blink = Math.floor(S.t / 260) % 2 === 0;

  // mouvement des tapis : crans en deux phases + rayons des rouleaux
  for (let i = 0; i < k; i++) {
    const b = S.belts[i];
    ctx.fillStyle = INK;
    for (let p = 0; p < 2; p++) {
      ctx.globalAlpha = b.phase === p ? 0.9 : GHOST;
      for (let x = BELT_X0 + 18 + p * 9; x < BELT_X1 - 18; x += 18) ctx.fillRect(x, b.y + 5.5, 6, 3);
      ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
      for (const rx of [BELT_X0 + 7, BELT_X1 - 7]) {
        ctx.beginPath();
        const a = p ? Math.PI / 4 : 0;
        for (let q = 0; q < 2; q++) {
          const aa = a + q * Math.PI / 2;
          ctx.moveTo(rx - Math.cos(aa) * 4, b.y + 7 - Math.sin(aa) * 4); ctx.lineTo(rx + Math.cos(aa) * 4, b.y + 7 + Math.sin(aa) * 4);
        }
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  const has = (pred) => S.gifts.some(pred);
  // cadeau à la sortie du tuyau
  const B = S.bombs > 0;   // les emplacements de bombe n'existent qu'aux niveaux à bombes
  const isB = g => g.kind === 'bomb';
  drawSprite(SPR.gift, PIPE_X, PIPE_Y, has(g => g.state === 'pipe' && !isB(g)));
  if (B) drawSprite(SPR.bomb, PIPE_X, PIPE_Y, has(g => g.state === 'pipe' && isB(g)));
  // cadeaux sur les tapis + en bout de tapis (en équilibre)
  for (let i = 0; i < k; i++) {
    const y = S.belts[i].y;
    for (let j = 0; j < L; j++) {
      const at = g => g.state === 'belt' && g.belt === i && g.pos === j;
      drawSprite(SPR.gift, slotX(i, j), y, has(g => at(g) && !isB(g)));
      if (B) drawSprite(SPR.bomb, slotX(i, j), y, has(g => at(g) && isB(g)));
    }
    const tt = g => g.state === 'teeter' && g.belt === i;
    drawSprite(SPR.gift, teeterX(i), y + 2, has(g => tt(g) && !isB(g)), { rot: 0.38 * S.belts[i].dir });
    if (B) drawSprite(SPR.bomb, teeterX(i), y + 2, has(g => tt(g) && isB(g)), { rot: 0.3 * S.belts[i].dir });
  }
  // lutins sur les échelles (pose repos / pose attrape) + cadeau dans les mains
  for (const e of S.elves) {
    for (let n = 0; n < e.levels.length; n++) {
      const lvl = e.levels[n], x = LADDER[e.side], y = elfY(lvl);
      const here = e.idx === n;
      const catching = here && e.poseT > 0;
      drawSprite(SPR.elf[0], x, y, here && !catching, { flip: e.side === 1, scale: ELF_SCALE });
      drawSprite(SPR.elf[1], x, y, catching, { flip: e.side === 1, scale: ELF_SCALE });
      drawSprite(SPR.gift, heldX(e.side), S.belts[lvl].y - 8, has(g => g.state === 'held' && g.side === e.side && g.belt === lvl));
      if (B) drawSprite(SPR.boom, heldX(e.side) - (e.side ? 4 : -4), S.belts[lvl].y - 26, !!(S.crash && S.crash.state === 'boom' && S.crash.belt === lvl && blink));
    }
  }
  // cadeaux cassés au sol
  for (let s = 0; s < 2; s++) drawSprite(SPR.crash, crashX(s), FLOOR - 1, !!(S.crash && S.crash.state === 'crash' && S.crash.side === s && blink), { flip: s === 0 });
  // cadeau livré dans le traîneau
  drawSprite(SPR.gift, sleighX(), 406, has(g => g.state === 'sleigh'));
  if (B) drawSprite(SPR.bomb, dudX(), FLOOR - 1, has(g => g.state === 'dud'));   // bombe évitée, tombée au sol

  // HUD
  const showBest = S.mode === 'title';
  text('HI', 352, 30, showBest, 13, 'right');
  number(362, 14, showBest ? store.best : S.score, 4, { w: 15, h: 30, t: 4 });
  number(212, 16, S.level, 2, { w: 10, h: 20, t: 3 });
  for (let m = 0; m < MAX_MISS; m++) drawSprite(SPR.crash, 618 + m * 36, 40, S.misses > m, { scale: 0.55 });
  // jauge de cadeaux livrés pour le niveau
  const gaugeOn = Math.round(10 * Math.min(1, S.delivered / S.goal));
  for (let n = 0; n < 10; n++) { ctx.fillStyle = INK; ctx.globalAlpha = playing && n < gaugeOn ? 1 : GHOST; ctx.fillRect(244 + n * 9, 53, 6, 10); }
  ctx.globalAlpha = 1;

  // messages LCD
  text('GAME OVER', 300, 96, S.mode === 'over' && blink, 15);
  text('START', 400, 96, S.mode === 'title' && blink, 15);
  text('PAUSE', 482, 96, S.mode === 'pause' && blink, 15);
  text('BRAVO !', 572, 96, S.mode === 'levelup' && blink, 15);
}

function render() {
  drawBackground();
  drawDecor();
  drawSegments();
}

/* ---------------------------------------------------------------------
   Boucle
   --------------------------------------------------------------------- */
let last = performance.now();
function frame(now) {
  const dt = Math.min(100, now - last); last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}

/* ---------------------------------------------------------------------
   Contrôles : clavier + deux sticks verticaux tactiles
   --------------------------------------------------------------------- */
function pressStart() {
  audioInit();
  if (S.mode === 'title') { goFullscreen(); startGame(); }
  else if (S.mode === 'over') { S.mode = 'title'; S.selLevel = Math.min(S.selLevel, store.unlocked); setupLevel(S.selLevel); }
  else togglePause();
}
function togglePause() {
  if (S.mode === 'play') { S.mode = 'pause'; }
  else if (S.mode === 'pause') { S.mode = 'play'; last = performance.now(); }
}
function goFullscreen() {
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  if (!coarse) return;
  const el = document.documentElement;
  const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : null;
  if (p && p.then) p.then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {});
}

const KEYMAP = {
  KeyW: [0, -1], KeyZ: [0, -1], KeyS: [0, 1],
  ArrowUp: [1, -1], ArrowDown: [1, 1], KeyO: [1, -1], KeyL: [1, 1],
};
window.addEventListener('keydown', e => {
  if (KEYMAP[e.code]) { e.preventDefault(); if (!e.repeat) { audioInit(); moveElf(...KEYMAP[e.code]); } }
  else if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (!e.repeat) pressStart(); }
  else if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  else if (e.code === 'KeyM') toggleSound();
});

for (const side of document.querySelectorAll('.side')) {
  const sideIdx = +side.dataset.side;
  const stick = side.querySelector('.stick'), knob = side.querySelector('.knob');
  let pid = null, dir = 0, repeat = null;
  const travel = () => stick.clientHeight * 0.32;
  const setKnob = off => { knob.style.transform = `translate(-50%, calc(-50% + ${off}px))`; };
  const fire = () => { moveElf(sideIdx, dir); if (navigator.vibrate) navigator.vibrate(8); };
  const setDir = d => {
    if (d === dir) return;
    dir = d; clearTimeout(repeat);
    if (d) {
      fire();
      const rep = () => { repeat = setTimeout(() => { fire(); rep(); }, 190); };
      repeat = setTimeout(() => { fire(); rep(); }, 340);
    }
  };
  const track = ev => {
    const r = stick.getBoundingClientRect();
    const off = Math.max(-travel(), Math.min(travel(), ev.clientY - (r.top + r.height / 2)));
    setKnob(off);
    const th = travel() * 0.35;
    setDir(off < -th ? -1 : off > th ? 1 : 0);
  };
  side.addEventListener('pointerdown', ev => {
    if (pid !== null) return;
    ev.preventDefault(); audioInit();
    pid = ev.pointerId; side.setPointerCapture(pid); side.classList.add('active'); track(ev);
  });
  side.addEventListener('pointermove', ev => { if (ev.pointerId === pid) track(ev); });
  const end = ev => {
    if (ev.pointerId !== pid) return;
    pid = null; side.classList.remove('active'); setKnob(0); setDir(0);
  };
  side.addEventListener('pointerup', end);
  side.addEventListener('pointercancel', end);
}

const btnSound = document.getElementById('btn-sound');
function toggleSound() {
  soundOn = !soundOn; localStorage.setItem('lutins.sound', soundOn ? '1' : '0');
  btnSound.classList.toggle('off', !soundOn); audioInit(); SFX.move();
}
btnSound.classList.toggle('off', !soundOn);
btnSound.addEventListener('click', toggleSound);
document.getElementById('btn-start').addEventListener('click', pressStart);
document.getElementById('btn-pause').addEventListener('click', () => { audioInit(); togglePause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && S.mode === 'play') S.mode = 'pause'; });
document.addEventListener('contextmenu', e => e.preventDefault());

/* ---------------------------------------------------------------------
   Démarrage + service worker (hors-ligne)
   --------------------------------------------------------------------- */
S.selLevel = 1;
setupLevel(1);
requestAnimationFrame(frame);
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
window.__lutins = S; // utile pour le débogage
