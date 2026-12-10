// 東勢國小向日葵班大亂鬥 - 教室大屏雙人版（支援 1P 單人 / 2P 對戰 / 2P 合作競速）
'use strict';
const W = 540, H = 960, K = W / 2, GAP = 220;
const cv = document.getElementById('cv'), g = cv.getContext('2d');
const $ = id => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;

const FONT_S = '"DFPZongYiW5-B5","DFZongYiW5-B5","GenYoGothic TW TTF Bold","Microsoft JhengHei","PingFang TC",sans-serif';
const FONT = '"DFPZongYiW9-B5","DFZongYiW9-B5","GenYoGothic TW TTF Heavy","Microsoft JhengHei","PingFang TC",sans-serif';

// ================= 世界參數 =================
const SEG = 200, DD = 210, CAMD = 0.84, Y0 = 340, LAPS = 3;
const PZ = 660, CAMH = 1180, ROADW = 1000;
const UNIT = 13.3;
const CHAR_BASE_H = 830; // 跑道人物放大基準
const LANES = 6;
const LANE_COL = Array(LANES).fill('#b0463a');
const LANE_COL2 = Array(LANES).fill('#9e3b30');
const laneX = i => -1 + (2 * i + 1) / LANES;

// ================= 圖片載入 =================
const IMG = {};
let ldTot = 0, ldGot = 0, ldLast = performance.now(), ldDone = false, ldStep = 0;
function track(p, wt) { ldTot += wt; return p.then(v => { ldGot += wt; ldLast = performance.now(); loadUI(); return v; }); }
function loadUI() {
  if (ldDone) return;
  const pct = ldTot ? Math.min(100, Math.floor(ldGot / ldTot * 100)) : 0, wait = (performance.now() - ldLast) / 1000;
  $('ldFill').style.width = pct + '%'; $('ldPct').textContent = pct + '%';
  $('ldTip').textContent = wait > 20 ? '等很久了，可能是網路斷了' : wait > 6 ? '網路比較慢，還在載入中…' : '第一次要下載圖檔，之後再開就快了（點一下可開音效）';
  $('ldRetry').style.display = wait > 20 ? 'inline-block' : 'none';
  const step = Math.floor(pct / 25);
  if (step > ldStep && step <= 3) { ldStep = step; if (actx && actx.state === 'running') beep([523, 659, 784][step - 1], .09); }
}
const ldTimer = setInterval(loadUI, 500);
const decoded = (im, fn) => { im.decode ? im.decode().then(fn, fn) : fn(); };
function loadPic(src, ok, fail) {
  const im = new Image(), webp = src.replace(/\.png(\?|$)/, '.webp$1'); let fb = webp !== src;
  im.onload = () => decoded(im, () => ok(im));
  im.onerror = () => { if (fb) { fb = false; im.src = src; } else fail(); };
  im.src = webp;
}
function loadImg(k, src) { return new Promise(r => loadPic(src, im => { IMG[k] = im; r(); }, r)); }

// ================= 音效與背景音樂（含 Web Audio 合成備援） =================
const SFX = {};
let musicEl = null, muted = false, curMusic = null, sfxN = 0, bgLoopTimer = null;
const SFX_NEW = {
  broom: 'melee', laser: 'beam', water: 'shot', spray: 'shot', horn: 'crash', wind: 'shot', spore: 'shot', quake: 'robot_beam', punch: 'hit',
  smack: 'crash', knock_out: 'ko', obstacle: 'hit', dodge: 'click', lap_bell: 'star', start_gun: 'round_start',
  sp_ten: 'charge', ten_launch: 'robot_beam', orb: 'shot', sp_syringe: 'summon', missile: 'shot', sp_cry: 'charge', sp_truck: 'truck',
};
let actx = null;
const AC = window.AudioContext || window.webkitAudioContext, SBUF = {}, SFB = {};
function ensureAudioContext() {
  if (!AC) return null;
  if (!actx) actx = new AC();
  if (actx && actx.state === 'suspended') actx.resume().catch(() => { });
  return actx;
}
function loadBuf(k, url, fb) {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  try {
    fetch(url).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(b => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no))).then(buf => { SBUF[k] = buf; }).catch(() => { if (fb) SFB[k] = fb; });
  } catch (_) { }
}
function loadSfx() {
  const pre = AC ? 'none' : 'auto';
  ['hit', 'melee', 'beam', 'truck', 'crash', 'shot', 'charge', 'ko', 'win', 'lose', 'round_start', 'click', 'star', 'summon', 'hurt', 'robot_beam'].forEach(k => { SFX[k] = new Audio('audio/' + k + '.mp3'); SFX[k].preload = pre; loadBuf(k, 'audio/' + k + '.mp3'); });
  for (const [k, fb] of Object.entries(SFX_NEW)) { const a = new Audio('audio/sfx/' + k + '.mp3'); a.preload = pre; a.onerror = () => { SFX[k] = SFX[fb]; }; SFX[k] = a; loadBuf(k, 'audio/sfx/' + k + '.mp3', fb); }
}
function synthSfx(k, vol = 0.65) {
  if (muted) return;
  const ctx = ensureAudioContext();
  if (!ctx || ctx.state !== 'running') return;
  try {
    const t0 = ctx.currentTime;
    const out = ctx.createGain();
    out.connect(ctx.destination);
    out.gain.setValueAtTime(clamp(vol * 0.32, 0.01, 0.45), t0);
    out.gain.exponentialRampToValueAtTime(0.001, t0 + 0.32);

    const osc = ctx.createOscillator();
    if (k.startsWith('sp_') || k === 'ten_launch' || k === 'cry' || k === 'summon' || k === 'charge') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(210, t0);
      osc.frequency.exponentialRampToValueAtTime(920, t0 + 0.24);
    } else if (k === 'laser' || k === 'beam' || k === 'robot_beam') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(820, t0);
      osc.frequency.exponentialRampToValueAtTime(180, t0 + 0.16);
    } else if (k === 'knock_out' || k === 'ko') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, t0);
      osc.frequency.exponentialRampToValueAtTime(65, t0 + 0.28);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(380, t0);
      osc.frequency.exponentialRampToValueAtTime(115, t0 + 0.12);
    }
    osc.connect(out);
    osc.start(t0);
    osc.stop(t0 + 0.32);
  } catch (_) { }
}
function stopSynthMusic() {
  if (bgLoopTimer) {
    clearInterval(bgLoopTimer);
    bgLoopTimer = null;
  }
}
function startSynthMusic(mode) {
  stopSynthMusic();
  if (muted || !mode) return;
  const notes = mode === 'battle'
    ? [330, 392, 440, 523, 587, 523, 440, 392]
    : mode === 'victory'
      ? [523, 659, 784, 1046, 784, 1046]
      : mode === 'defeat'
        ? [392, 349, 330, 294, 262, 247]
        : [262, 330, 392, 523, 392, 330];
  let idx = 0;
  bgLoopTimer = setInterval(() => {
    if (muted || paused || !audioUnlocked) return;
    const ctx = ensureAudioContext();
    if (!ctx || ctx.state !== 'running') return;
    try {
      const t0 = ctx.currentTime;
      const gNode = ctx.createGain();
      gNode.connect(ctx.destination);
      const duck = duckTimer ? 0.45 : 1;
      gNode.gain.setValueAtTime(0.042 * duck, t0);
      gNode.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
      const o = ctx.createOscillator();
      o.type = mode === 'battle' ? 'square' : 'triangle';
      o.frequency.setValueAtTime(notes[idx % notes.length], t0);
      o.connect(gNode);
      o.start(t0);
      o.stop(t0 + 0.19);
      idx++;
    } catch (_) { }
  }, mode === 'battle' ? 185 : 275);
}
let audioUnlocked = false;
function wakeAudio() {
  try {
    const ctx = ensureAudioContext();
    if (!audioUnlocked && !muted) {
      audioUnlocked = true;
      if (!ldDone) {
        if (ctx && ctx.state === 'running') beep(587, .09);
      } else if (state === 'title' || state === 'select') {
        if (!musicEl) music('title');
        else if (musicEl.paused) musicEl.play().catch(() => startSynthMusic('title'));
      }
    } else if (!muted && !paused && audioUnlocked) {
      if (musicEl && musicEl.paused && (state === 'title' || state === 'select' || state === 'race')) {
        musicEl.play().catch(() => startSynthMusic(curMusic));
      } else if ((!musicEl || musicEl.error) && curMusic && !bgLoopTimer) {
        startSynthMusic(curMusic);
      }
    }
  } catch (_) { }
}
addEventListener('pointerdown', wakeAudio, true); addEventListener('touchend', wakeAudio, true); addEventListener('keydown', wakeAudio, true);
function beep(freq, dur, go) {
  if (muted) return;
  try {
    const ctx = ensureAudioContext(); if (!ctx || ctx.state !== 'running') return;
    const t0 = ctx.currentTime, out = ctx.createGain(); out.connect(ctx.destination);
    out.gain.setValueAtTime(0, t0); out.gain.linearRampToValueAtTime(.28, t0 + .01);
    out.gain.setValueAtTime(.28, t0 + dur * .75); out.gain.exponentialRampToValueAtTime(.001, t0 + dur);
    for (const [type, mul, v] of [['square', 1, .55], ['triangle', 2, .35]]) {
      const o = ctx.createOscillator(), gn = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(freq * mul, t0);
      if (go) o.frequency.linearRampToValueAtTime(freq * mul * 1.02, t0 + dur);
      gn.gain.value = v; o.connect(gn); gn.connect(out); o.start(t0); o.stop(t0 + dur + .05);
    }
  } catch (_) { }
}
function sfx(k, vol, rate) {
  if (muted || sfxN > 8) return;
  const v = vol == null ? .7 : vol;
  const ctx = ensureAudioContext();
  const buf = SBUF[k] || SBUF[SFB[k]];
  if (buf && ctx && ctx.state === 'running') {
    try { const src = ctx.createBufferSource(), gn = ctx.createGain(); src.buffer = buf; if (rate) src.playbackRate.value = rate; gn.gain.value = v; src.connect(gn); gn.connect(ctx.destination); src.start(); sfxN++; setTimeout(() => sfxN = Math.max(0, sfxN - 1), 600); } catch (_) { synthSfx(k, v); }
    return;
  }
  const a = SFX[k];
  if (!a) { synthSfx(k, v); return; }
  try {
    const c = a.cloneNode();
    c.volume = clamp(v, 0, 1);
    if (rate) { c.preservesPitch = c.webkitPreservesPitch = c.mozPreservesPitch = false; c.playbackRate = rate; }
    sfxN++;
    setTimeout(() => sfxN = Math.max(0, sfxN - 1), 600);
    c.play().catch(() => synthSfx(k, v));
  } catch (e) { synthSfx(k, v); }
}
let duckTimer = 0;
function duckMusic(dur) {
  if (muted) return;
  if (musicEl) {
    const base = curMusic === 'title' ? .26 : .45;
    musicEl.volume = base * .45;
  }
  clearTimeout(duckTimer);
  duckTimer = setTimeout(() => {
    duckTimer = 0;
    if (musicEl) musicEl.volume = curMusic === 'title' ? .26 : .45;
  }, (dur || .55) * 1000);
}
function music(k) {
  curMusic = k;
  stopSynthMusic();
  if (musicEl) { musicEl.pause(); musicEl = null; }
  if (!k || muted) return;
  musicEl = new Audio('audio/m_' + k + '.mp3');
  musicEl.loop = k !== 'victory' && k !== 'defeat';
  musicEl.volume = k === 'title' ? .26 : .45;
  musicEl.play().catch(() => {
    if (audioUnlocked) startSynthMusic(k);
  });
}

// ================= 角色資料（4 位校園主角 + 5 大客製化敵人） =================
const CH = {
  witch: {
    name: '小睿睿', type: 'hero', col: '#4fc3f7', port: 'img/p_witch.png', hp: 130, h: 54,
    atk: { kind: 'broom', front: 540, back: 260, dx: .6, cd: .5, dmg: 34, n: 3, pow: 1.25, sfx: 'broom' },
    sp: { kind: 'ten', dur: 4.4, label: '飛天俯衝' },
    atkLines: ['有什麼需要我幫忙的嗎？', '紅披風甩出去！', '看招！'],
    spLine: '飛天俯衝！！有什麼需要我幫忙的嗎？',
    hurtLines: ['哎呀！裝甲震了一下！', '我還能撐住！'],
    desc: '<b>普攻・紅色披風</b>：甩出紅色披風讓敵人跌倒<br><i>絕招・飛天俯衝</i>：騰空衝刺俯衝，把前方敵人通通撞飛！'
  },
  principal: {
    name: '小晴', type: 'hero', col: '#ff5252', port: 'img/p_principal.png', hp: 120, h: 54,
    atk: { kind: 'broom', front: 500, back: 240, dx: .58, cd: .48, dmg: 34, n: 3, sfx: 'punch' },
    sp: { kind: 'syringe', dur: 4.2, label: '魔法槍召喚術' },
    atkLines: ['老師，還有數卷嗎？', '接下這一拳！', '數卷算完了沒？'],
    spLine: '魔法槍召喚術！機器人出動！',
    hurtLines: ['數卷還沒寫完啦！', '嗚哇！'],
    desc: '<b>普攻・拳頭</b>：戴著墨鏡俐落出拳打擊敵人<br><i>絕招・魔法槍召喚術</i>：舉起魔法召喚槍，召喚機器人幫忙攻擊敵人！'
  },
  editor: {
    name: '呈呈', type: 'hero', col: '#ff70a6', port: 'img/p_editor.png', hp: 130, h: 54,
    stamUse: .33, stamRegen: 1.5,
    atk: { kind: 'spray', front: 720, back: 260, dx: .72, cd: .55, dmg: 26, n: 4, pow: .9, sfx: 'star' },
    sp: { kind: 'ten', dur: 4.4, label: '愛情玫瑰花' },
    atkLines: ['喔喔喔～你是我的花朵！', '笑臉攻擊！', '墨鏡一戴誰都不愛！'],
    spLine: '喔喔喔～你是我的花朵！！愛情玫瑰花！',
    hurtLines: ['我的西裝！', '花朵差點掉了！'],
    desc: '<b>普攻・笑臉攻擊</b>：用燦爛笑臉嚇退並打擊敵人<br><i>絕招・愛情玫瑰花</i>：投擲變大的紅色玫瑰花，強力轟擊敵人！'
  },
  coach: {
    name: '東勢小武', type: 'hero', col: '#ffd23f', port: 'img/p_coach.png', hp: 130, h: 54,
    atk: { kind: 'laser', front: 950, back: 250, dx: .75, cd: .58, dmg: 32, n: 3, sfx: 'laser' },
    sp: { kind: 'cry', dur: 4.2, label: '碎碎念攻擊' },
    atkLines: ['功課還有誰沒交？！', '眼神殺氣發射！', '抬頭看我！'],
    spLine: '功課還有誰沒交？！碎碎念開始囉！',
    hurtLines: ['先去交功課再說！', '這點小事不算什麼！'],
    desc: '<b>普攻・眼神攻擊</b>：用恐怖眼神震懾並擊飛敵人<br><i>絕招・碎碎念攻擊</i>：唐三藏式碎碎念轟炸，讓敵人聽暈倒地！'
  },
  rhino: {
    name: '搗蛋鬼', type: 'kaijin', col: '#ff9800', hp: 380, h: 64, cruise: 8900, pts: 70,
    atk: { kind: 'horn', front: 820, back: 260, dx: .78, cd: .85, dmg: 38, n: 3, pow: 1.5, sfx: 'horn' },
    lines: ['勝利是我的！', '嘿嘿嘿，搗蛋時間到！', '這場勝利我拿定了！']
  },
  typhoon: {
    name: '懶惰鬼', type: 'kaijin', col: '#90a4ae', hp: 360, h: 66, cruise: 8700, pts: 70,
    atk: { kind: 'wind', front: 1050, back: 520, dx: 1.05, cd: 1.0, dmg: 34, n: 4, pow: 1.35, sfx: 'wind' },
    lines: ['不要擋我的路！', '懶得閃啦，撞過去！', '別煩我，讓我跑完！']
  },
  virus: {
    name: '固執怪', type: 'kaijin', col: '#4fc3f7', hp: 360, h: 62, cruise: 8600, pts: 70,
    atk: { kind: 'spore', front: 950, back: 500, dx: .95, cd: .95, dmg: 35, n: 3, pow: 1.3, sfx: 'spore' },
    lines: ['我要變身！', '我才不會妥協呢！', '變身完成，全力衝刺！']
  },
  president: {
    name: '魔鬼教頭', type: 'boss', col: '#ff1744', hp: 700, h: 78, cruise: 9350, pts: 200,
    atk: { kind: 'quake', front: 1180, back: 720, dx: 1.3, cd: 1.15, dmg: 48, n: 6, pow: 1.75, sfx: 'quake' },
    lines: ['國術基本功，第一式……', '馬步蹲好，全部趴下！', '這座操場我來訓練！']
  },
  minion: {
    name: '調皮作業小怪', type: 'minion', col: '#9e86c8', hp: 42, h: 42, pts: 10,
    atk: { kind: 'punch', front: 480, back: 260, dx: .56, cd: .95, dmg: 16, n: 1, pow: .95, sfx: 'punch' },
    lines: ['考卷沒寫完！', '快跑啊～', '抓不到我！']
  },
};
const HEROES = ['witch', 'principal', 'editor', 'coach'];
const N_MINION = 34;

// ================= 跑道與校園地標 =================
const SEGS = [];
function addRoad(n, curve) {
  const ease = 60;
  for (let i = 0; i < n; i++) {
    let c = curve;
    if (curve) { if (i < ease) c = curve * (i / ease); else if (i > n - ease) c = curve * ((n - i) / ease); }
    SEGS.push({ i: SEGS.length, curve: c, deco: [] });
  }
}
addRoad(150, 0); addRoad(300, -3.4); addRoad(300, 0); addRoad(300, -3.4); addRoad(150, 0);
const NSEG = SEGS.length, LEN = NSEG * SEG;
const segAt = i => SEGS[((i % NSEG) + NSEG) % NSEG];
const wrapRel = d => { d = ((d % LEN) + LEN) % LEN; return d > LEN / 2 ? d - LEN : d; };

const DECO_W = {
  stage: 4200,
  elephant: 2200,
  pavilion: 1800,
  gym: 4600,
  bleach: 3000, tree: 1500, tree2: 1300, tree3: 1300, tree4: 1200, flag: 700
};
function deco(i, k, x) { segAt(i).deco.push({ k, x }); }
(function buildDeco() {
  deco(75, 'stage', 2.05);
  deco(580, 'elephant', 1.85);
  deco(810, 'pavilion', 1.9);
  deco(910, 'gym', 2.35);
  for (let i = 0; i < NSEG; i += 6) {
    const nearLandmark = (i > 40 && i < 115) || (i > 545 && i < 615) || (i > 780 && i < 970);
    if (!nearLandmark && i % 12 === 0) deco(i, pick(['tree', 'tree2', 'tree3', 'tree4']), rnd(1.75, 2.35));
    if (i % 24 === 8) deco(i, 'flag', -1.35);
  }
})();

let OBS = [];
function buildObs() {
  OBS = [];
  for (let n = 0; n < 22; n++) {
    const k = Math.random() < .55 ? 'hurdle' : 'cone';
    OBS.push({ k, v: pick(['', '2', '3']), z: rnd(60, NSEG - 20) * SEG, x: laneX(Math.floor(rnd(0, LANES))), w: k === 'hurdle' ? .33 : .18, broken: 0, h: 0, vh: 0, vx: 0, rot: 0 });
  }
}

// ================= 遊戲模式、狀態與雙人輸入 =================
let S = null, state = 'title', paused = false;
let mode2P = false, pvpMode = true;
let heroSel = ['witch', 'coach'];
let quizMode = 'math'; // 'math' | 'chinese' | 'all' | 'off'
const QUIZZES = [null, null];
const QUIZ_LAST = [-1, -1];

const PKEYS = [{}, {}];
const PPRESSED = [{}, {}];
const GPRESSED = {};
let hitStop = 0, hsGap = 9, smackN = 0;
function stopFor(v) { if (mode2P) v *= .45; if (hsGap < .12 && v < .09) return; hitStop = Math.max(hitStop, v); }

function clearInputs() {
  for (let p = 0; p < 2; p++) {
    for (const k in PKEYS[p]) PKEYS[p][k] = false;
    for (const k in PPRESSED[p]) PPRESSED[p][k] = false;
  }
  document.querySelectorAll('.rb').forEach(b => b.classList.remove('on'));
}

// ================= 2選1快問快答系統（大招 ±1秒、復活 ∓1秒） =================
function quizPool() {
  if (quizMode === 'off' || typeof QUIZ_BANK === 'undefined') return [];
  const m = Array.isArray(QUIZ_BANK.math) ? QUIZ_BANK.math : [];
  const c = Array.isArray(QUIZ_BANK.chinese) ? QUIZ_BANK.chinese : [];
  if (quizMode === 'math') return m;
  if (quizMode === 'chinese') return c;
  return m.concat(c);
}
function quizEnabled() { return quizPool().length > 0; }
function closeQuiz(pIdx) {
  QUIZZES[pIdx] = null;
  const box = $('quiz' + pIdx);
  if (box) box.classList.remove('on', 'sp', 'ko');
}
function closeAllQuizzes() { closeQuiz(0); closeQuiz(1); }
function openQuiz(r, kind, limit) {
  const pool = quizPool();
  if (!r || !r.isPlayer || !pool.length) return false;
  const pIdx = r.pIdx;
  let idx = Math.floor(Math.random() * pool.length);
  if (pool.length > 1 && idx === QUIZ_LAST[pIdx]) idx = (idx + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
  QUIZ_LAST[pIdx] = idx;
  const item = pool[idx];
  const flip = Math.random() < 0.5;
  const opts = flip ? [item.b, item.a] : [item.a, item.b];
  const ans = flip ? 1 : 0;
  QUIZZES[pIdx] = { r, kind, ans, t: 0, limit: limit || 4.5, done: false, closeT: 0 };

  const box = $('quiz' + pIdx);
  if (!box) return false;
  box.className = 'qbox on ' + kind;
  $('qHead' + pIdx).textContent = kind === 'sp' ? '⚡ 絕招加時｜對 +1秒・錯 -1秒' : '💫 復活加速｜對 -1秒・錯 +1秒';
  $('qBar' + pIdx).style.width = '100%';
  $('qTxt' + pIdx).textContent = item.q;
  const b0 = $('qOpt' + pIdx + '_0'), b1 = $('qOpt' + pIdx + '_1');
  b0.className = 'qopt o0'; b0.textContent = opts[0];
  b1.className = 'qopt o1'; b1.textContent = opts[1];
  $('qRes' + pIdx).textContent = '';
  return true;
}
function answerQuiz(pIdx, pickIdx) {
  const q = QUIZZES[pIdx];
  if (!q || q.done || paused || state !== 'race') return;
  q.done = true;
  q.closeT = 0.62;
  const ok = pickIdx === q.ans;
  const b0 = $('qOpt' + pIdx + '_0'), b1 = $('qOpt' + pIdx + '_1');
  const pickedBtn = pickIdx === 0 ? b0 : b1;
  const ansBtn = q.ans === 0 ? b0 : b1;
  if (ok) {
    pickedBtn.classList.add('ok');
    sfx('star', .75);
    beep(880, .14);
  } else {
    pickedBtn.classList.add('ng');
    ansBtn.classList.add('ok');
    sfx('hurt', .6);
    beep(210, .18);
  }
  const r = q.r, vw = viewOf(r);
  const resEl = $('qRes' + pIdx);
  if (q.kind === 'sp') {
    const delta = ok ? 1 : -1;
    resEl.style.color = ok ? '#69f0ae' : '#ff8a80';
    resEl.textContent = ok ? '⭕ 答對！絕招時間 +1 秒！' : '❌ 答錯！絕招時間 -1 秒！';
    if (r && !r.finished) {
      addNum(r, ok ? '絕招+1秒' : '絕招-1秒', ok ? '#5cff7a' : '#ff6b6b', true);
      launchSpecial(r, delta);
    }
  } else if (q.kind === 'ko') {
    resEl.style.color = ok ? '#69f0ae' : '#ff8a80';
    resEl.textContent = ok ? '⭕ 答對！復活等待 -1 秒！' : '❌ 答錯！復活等待 +1 秒！';
    if (r && r.ko) {
      if (ok) r.ko.t = Math.max(0.22, r.ko.t - 1.0);
      else r.ko.t += 1.0;
      addNum(r, ok ? '復活-1秒' : '復活+1秒', ok ? '#5cff7a' : '#ff6b6b', true);
      if (vw) vw.msg = { t: ok ? '答對！復活 -1 秒！' : '答錯！復活 +1 秒！', life: 1.4 };
    }
  }
}
function updateQuizzes(dt) {
  for (let p = 0; p < 2; p++) {
    const q = QUIZZES[p];
    if (!q) continue;
    if (q.done) {
      q.closeT -= dt;
      if (q.closeT <= 0) closeQuiz(p);
      continue;
    }
    q.t += dt;
    const barEl = $('qBar' + p);
    if (barEl) barEl.style.width = clamp((1 - q.t / q.limit) * 100, 0, 100) + '%';
    if (q.kind === 'ko' && (!q.r || !q.r.ko)) {
      closeQuiz(p);
      continue;
    }
    if (q.t >= q.limit) {
      const r = q.r, kind = q.kind;
      closeQuiz(p);
      if (kind === 'sp' && r && r.spPending && !r.finished) launchSpecial(r, 0);
    }
  }
}

function makeRunner(key, isPlayer, lane, dist, pIdx) {
  const d = CH[key];
  return {
    key, isPlayer, pIdx: isPlayer ? (pIdx || 0) : -1,
    d, type: d.type, name: d.name, col: d.col, isHero: d.type === 'hero',
    hp: d.hp, hpMax: d.hp, x: laneX(lane) + rnd(-.06, .06), dist, speed: 0,
    cruise: isPlayer ? 7200 : d.cruise || (d.type === 'hero' ? rnd(8200, 8900) : rnd(6000, 7200)),
    stam: 100, tired: false, gauge: isPlayer ? 25 : rnd(0, 30),
    atkT: 0, atkCd: isPlayer ? 0 : rnd(.5, 2), queuedAtk: false, queuedSide: 0, atkSide: 1, atkHit: false,
    ko: null, sp: null, spUsed: false, dodge: 0, dodgeCd: 0, dodgeDir: 1, inv: 0,
    finished: false, finishT: 0, anim: rnd(0, 4), kos: 0, pts: 0, downs: 0,
    laneT: lane, aiT: rnd(1, 3), say: null, trip: 0,
    aggr: d.type === 'minion' ? rnd(.6, 1.2) : rnd(.8, 1.3), lap: 0, scale: d.h / 48, sprintT: 0,
  };
}
function makeView(me, idx) {
  return {
    idx, me, camX: me.x * ROADW, camD: CAMD, bgOff: 0,
    shake: 0, flash: 0, punchX: 0, punchY: 0, punchT: 9, zoomP: 0,
    combo: 0, comboT: 0, comboPop: null, bestCombo: 0,
    target: null, targetT: 0, spCut: null, feed: [], msg: null,
    gaugePop: null, warn: null, banner: null, boostMsg: 0,
  };
}
function viewOf(r) { return S && S.views && r && r.isPlayer ? S.views[r.pIdx] : null; }
function nearestPlayer(r) {
  if (!S || !S.players || !S.players.length) return S ? S.me : r;
  let best = S.players[0], bestD = Math.abs(wrapRel(best.dist - r.dist));
  for (let i = 1; i < S.players.length; i++) {
    const p = S.players[i], d = Math.abs(wrapRel(p.dist - r.dist));
    if (d < bestD) { best = p; bestD = d; }
  }
  return best;
}

function startRace() {
  clearInputs();
  closeAllQuizzes();
  buildObs();
  const R = [];
  const p0 = makeRunner(heroSel[0], true, mode2P ? 1 : 2, 0, 0);
  const players = [p0];
  let aiHeroPool = HEROES.filter(k => k !== heroSel[0]);
  if (mode2P) {
    const p1 = makeRunner(heroSel[1], true, 4, 0, 1);
    players.push(p1);
    aiHeroPool = aiHeroPool.filter(k => k !== heroSel[1]);
  }
  aiHeroPool.forEach((k, i) => R.push(makeRunner(k, false, [0, 5, 3][i % 3], [900, 1500, 300][i % 3], -1)));
  ['rhino', 'typhoon', 'virus'].forEach((k, i) => R.push(makeRunner(k, false, [1, 4, 2][i], [3500, 6500, 11000][i], -1)));
  R.push(makeRunner('president', false, 3, 16000, -1));
  const NSQ = 7;
  for (let i = 0, sq = 0; i < N_MINION; sq++) {
    const n = Math.min(N_MINION - i, 4 + (sq % 3)), lane0 = Math.floor(rnd(0, LANES - 2)), z0 = 1100 + sq * (LEN * .92 / NSQ) + rnd(-200, 200);
    for (let j = 0; j < n; j++, i++) R.push(makeRunner('minion', false, lane0 + (j % 3), z0 + Math.floor(j / 3) * 140 + rnd(-50, 50), -1));
  }
  for (const p of players) R.push(p);
  const views = players.map((p, i) => makeView(p, i));
  S = {
    R, players, me: p0, views, t: 0, count: 3.4, fx: [], proj: [], nums: [],
    placeOrder: [], finishWait: 0, over: 0, resultShown: false
  };
  state = 'race'; paused = false; hitStop = 0; hsGap = 9;
  fit();
  music('battle'); sfx('round_start');
}

// 防止連點縮放
let lastTap = null;
document.addEventListener('touchend', e => {
  const point = e.changedTouches[0];
  if (!point || !e.cancelable) return;
  const previous = lastTap;
  lastTap = { x: point.clientX, y: point.clientY, time: e.timeStamp };
  if (e.target.closest('.rb,.qbox,.qopt') || e.touches.length) {
    e.preventDefault();
    return;
  }
  if (previous && e.timeStamp - previous.time < 350 &&
      Math.hypot(point.clientX - previous.x, point.clientY - previous.y) < 40) {
    e.preventDefault();
    const button = e.target.closest('button,.card,#bPause,#bMute');
    if (button && button.contains(document.elementFromPoint(point.clientX, point.clientY))) button.click();
  }
}, { passive: false });
document.addEventListener('dblclick', e => e.preventDefault());

// 鍵盤對應（1P: WASD+F/G；2P: 方向鍵+J/K；單人模式也支援方向鍵+Z/C/X）
function mapKey(code) {
  if (code === 'Escape' || code === 'KeyP') return { g: 'esc' };
  if (code === 'KeyM') return { g: 'mute' };
  const p1Map = {
    KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down', ShiftLeft: 'up',
    KeyF: 'atk', KeyZ: 'atkl', KeyC: 'atkr', KeyG: 'sp', KeyX: 'sp', Space: 'sp'
  };
  const p2Map = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    KeyJ: 'atk', KeyL: 'atk', Enter: 'atk', Slash: 'atk',
    KeyK: 'sp', ShiftRight: 'sp', Period: 'sp'
  };
  if (p1Map[code]) return { p: 0, k: p1Map[code] };
  if (p2Map[code]) return { p: mode2P ? 1 : 0, k: p2Map[code] };
  return null;
}
addEventListener('keydown', e => {
  if (state === 'race' && !paused) {
    if (QUIZZES[0] && !QUIZZES[0].done) {
      if (e.code === 'Digit1') { e.preventDefault(); answerQuiz(0, 0); return; }
      if (e.code === 'Digit2') { e.preventDefault(); answerQuiz(0, 1); return; }
    }
    if (QUIZZES[1] && !QUIZZES[1].done) {
      if (e.code === 'Digit8' || e.code === 'Numpad1') { e.preventDefault(); answerQuiz(1, 0); return; }
      if (e.code === 'Digit9' || e.code === 'Numpad2') { e.preventDefault(); answerQuiz(1, 1); return; }
    }
  }
  const m = mapKey(e.code); if (!m) return;
  e.preventDefault();
  if (m.g) { GPRESSED[m.g] = true; return; }
  if (!PKEYS[m.p][m.k]) PPRESSED[m.p][m.k] = true;
  PKEYS[m.p][m.k] = true;
});
addEventListener('keyup', e => {
  const m = mapKey(e.code); if (!m || m.g) return;
  PKEYS[m.p][m.k] = false;
});

// 大屏多點觸控獨立按鈕綁定（每個按鈕獨立追蹤 pointerId，雙人同時滑按完全不衝突）
document.querySelectorAll('.rb').forEach(b => {
  const p = Number(b.dataset.p || 0);
  const k = b.dataset.k;
  const activePtrs = new Set();
  b.addEventListener('pointerdown', e => {
    e.preventDefault();
    try { b.setPointerCapture(e.pointerId); } catch (_) { }
    activePtrs.add(e.pointerId);
    if (!PKEYS[p][k]) PPRESSED[p][k] = true;
    PKEYS[p][k] = true;
    b.classList.add('on');
  });
  const off = e => {
    if (!activePtrs.has(e.pointerId)) return;
    e.preventDefault();
    activePtrs.delete(e.pointerId);
    if (activePtrs.size === 0) {
      PKEYS[p][k] = false;
      b.classList.remove('on');
    }
  };
  b.addEventListener('pointerup', off);
  b.addEventListener('pointercancel', off);
  b.addEventListener('lostpointercapture', off);
});
document.querySelectorAll('.qopt').forEach(btn => {
  btn.addEventListener('pointerdown', e => {
    e.preventDefault();
    e.stopPropagation();
    answerQuiz(Number(btn.dataset.p || 0), Number(btn.dataset.o || 0));
  });
});

function playerInput(pIdx) {
  const pk = PKEYS[pIdx];
  return {
    steer: clamp((pk.right ? 1 : 0) - (pk.left ? 1 : 0), -1, 1),
    up: !!pk.up,
    down: !!pk.down,
  };
}

// ================= 戰鬥 =================
function say(r, t, dur) { r.say = { t, life: dur || 1.6 }; }
function addNum(r, t, col, big) { S.nums.push({ r, y: 700 * r.scale, t: 0, txt: t, col, big, k: S.nums.filter(n => n.t < .05).length, pos: [null, null] }); }
function addFeed(v, name, who, tag, tagCol, pts, big) {
  if (!v) return;
  v.feed.unshift({ who, name, tag, tagCol, pts, life: 3.5, t: 0, big });
  if (v.feed.length > 5) v.feed.length = 5;
}
function gainGauge(r, v) {
  if (r.sp) return;
  const b = r.gauge; r.gauge = Math.min(100, r.gauge + v);
  const vw = viewOf(r);
  if (vw && r.gauge > b) vw.gaugePop = { v: Math.round((vw.gaugePop && vw.gaugePop.t < .5 ? vw.gaugePop.v : 0) + r.gauge - b), t: 0 };
}
function camPunch(vw, dir, amp, zoom) {
  if (!vw) return;
  if (amp >= Math.abs(vw.punchX) * Math.exp(-vw.punchT * 14)) { vw.punchX = dir * amp; vw.punchY = -amp * .35; vw.punchT = 0; }
  vw.zoomP = Math.max(vw.zoomP, zoom);
}
function hitBurst(t, big) { addFx({ k: 'hit', fol: t, z: t.dist, x: t.x, y: 380 * t.scale, life: big ? .2 : .15, big, rot: rnd(0, 6) }); }
function smack(out) { if (smackN++ < 2) sfx(out ? 'knock_out' : 'smack', out ? .45 : .5, rnd(.92, 1.1)); }

function knock(t, dir, pow, by, dmg, chain) {
  if (t.ko || t.sp || t.inv > 0 || t.dodge > 0) return false;
  // 合作競速模式：禁止 1P 與 2P 互相傷害
  if (mode2P && !pvpMode && by && by.isPlayer && t.isPlayer) return false;
  if (t.type === 'boss') pow *= .7;
  const heavyT = t.type !== 'minion' && !t.isPlayer;
  const light = !!by && by.isPlayer && !by.sp && pow < 1.3 && !chain;
  const fin = light && heavyT && t.stagBy === by && t.stagT > 0 && (t.stagN || 0) >= 2;
  dmg = Math.round(dmg * rnd(.9, 1.15) * (t.isPlayer && by && by.sp ? .5 : 1) * (fin ? 1.5 : 1));
  t.hp -= dmg;
  const out = t.hp <= 0, oneShot = out && t.hp + dmg >= t.hpMax;
  const mine = (by && by.isPlayer) || t.isPlayer;
  const byV = viewOf(by), tV = viewOf(t);

  if (t.isPlayer && !out && !(by && by.sp)) {
    t.speed *= .55; t.inv = .55; t.hitT = .16; t.atkT = 0; t.x = clamp(t.x + dir * .15, -1.45, 1.45);
    addNum(t, '-' + dmg, '#ff6b6b', false); smack(false);
    if (by) {
      gainGauge(by, 8);
      if (byV) { byV.target = t; byV.targetT = 5; }
    }
    hitBurst(t, false);
    stopFor(.05);
    if (tV) { tV.shake = Math.max(tV.shake, .12); camPunch(tV, dir, 7, .02); }
    if (Math.random() < .5) say(t, pick(['好痛！', '哇！', '可惡！', '別擋路！']), .8);
    if (navigator.vibrate) try { navigator.vibrate(20); } catch (_) { }
    return false;
  }
  if (by) {
    gainGauge(by, 8);
    if (byV) { byV.target = t; byV.targetT = 5; }
  }
  if (by && !by.ko) {
    const heal = out ? (t.type === 'minion' ? 3 : t.type === 'boss' ? 20 : 10) : 1;
    const before = by.hp; by.hp = Math.min(by.hpMax, by.hp + heal);
    if (out) { by.boost = Math.max(by.boost || 0, t.type === 'minion' ? 1.2 : 2.2); by.speed = Math.max(by.speed, by.cruise + 1500); }
    if (byV && out && by.hp > before) addNum(by, '+' + Math.round(by.hp - before), '#5cff7a', true);
    if (byV && out) byV.boostMsg = 1;
  }
  if ((light || chain) && heavyT && !out && !fin) {
    if (light) { t.stagN = t.stagBy === by && t.stagT > 0 ? (t.stagN || 0) + 1 : 1; t.stagBy = by; t.stagT = .65; }
    t.stun = chain ? .1 : t.stagN >= 2 ? .16 : .12; t.stunDir = dir; t.hitT = .14; t.atkT = 0; t.atkCd = Math.max(t.atkCd, .45);
    if (by) { if (t.preSp == null) t.preSp = t.speed; t.speed = by.speed; }
    t.x = clamp(t.x + dir * .03, -1.45, 1.45);
    addNum(t, '-' + dmg, by && by.isPlayer ? '#ffe14d' : '#ff6b6b', false); smack(false); hitBurst(t, false);
    if (mine && !chain) {
      stopFor(.04);
      if (byV) { camPunch(byV, dir, 3, .012); byV.shake = Math.max(byV.shake, .05); }
      if (navigator.vibrate) try { navigator.vibrate(15); } catch (_) { }
    }
    if (t.isHero && Math.random() < .25) say(t, pick(t.d.hurtLines));
    return false;
  }
  const carried = !t.isPlayer && !!by && by.isPlayer;
  t.stagN = 0; t.stun = 0; t.preSp = null; t.aura = 0; t.auraOn = false; t.auraPop = 0;
  const playerKoBase = t.isPlayer && out ? (quizEnabled() ? 3.2 : 2.2) : 3.2;
  t.ko = {
    t: out ? (t.isPlayer ? playerKoBase : 3.2) : 1.1 + pow * .2, h: 0, vh: (out ? 1900 : 1300) * (fin ? 1.25 : 1) * pow / Math.max(1, t.scale * .9),
    vx: dir * (carried ? .75 : 1.5) * pow, spin: 0, dir, out, by: carried ? by : null, rel: out || fin ? 1500 : 1100, bowl: !!by && by.isPlayer && !chain
  };
  if (t.isPlayer && out && quizEnabled()) {
    t.spPending = false;
    openQuiz(t, 'ko', playerKoBase);
  }
  if (carried) { t.speed = by.speed + t.ko.rel; t.ko.t += t.ko.vh / 1800; } else t.speed *= .25;
  t.atkT = 0; t.gauge = Math.min(100, t.gauge + 6);
  addNum(t, '-' + dmg, by && by.isPlayer ? '#ffe14d' : '#ff6b6b', out);
  if (out) {
    t.downs++;
    if (by) {
      const pts = t.isPlayer ? 120 : (t.d.pts || 50);
      by.kos++; by.pts += pts; gainGauge(by, t.type === 'minion' ? 10 : 18);
      if (byV) {
        const tag = t.isPlayer ? ['擊倒對手', '#ff1744'] : by.sp ? ['絕招', '#ff4fa3'] : t.type === 'boss' ? ['討伐', '#9c4dff'] : chain ? ['撞飛', '#00a3c4'] : oneShot ? ['秒殺', '#ff3d3d'] : pow >= 1.3 ? ['擊飛', '#ff8f00'] : ['擊破', '#e53935'];
        const dispName = t.isPlayer ? (t.pIdx + 1) + 'P ' + t.name : t.name;
        addFeed(byV, dispName, t.key, tag[0], tag[1], pts, t.type !== 'minion');
        byV.combo++; byV.comboT = 3; byV.comboPop = 0; byV.bestCombo = Math.max(byV.bestCombo, byV.combo);
        if (t.type !== 'minion') { byV.msg = { t: '擊破 ' + dispName + '！', life: 1.8 }; byV.flash = .15; }
      }
    }
  }
  smack(out);
  if (fin && byV) addFx({ k: 'tag', fol: t, z: t.dist, x: t.x, y: 620 * t.scale, life: .6, txt: '重擊！', col: '#ff8f00', big: true });
  t.hitT = .14;
  const big = out || fin || heavyT;
  hitBurst(t, big);
  if (mine && !chain) {
    const top = out && heavyT;
    stopFor(top ? .1 : big ? .07 : .05);
    if (byV) camPunch(byV, dir, top ? 9 : big ? 6 : 4, top ? .035 : .02);
    if (navigator.vibrate) try { navigator.vibrate(out ? 45 : 25); } catch (_) { }
  }
  if (tV) { tV.shake = .35; if (out) tV.msg = { t: '被擊倒了！', life: 1.6 }; else if (Math.random() < .6) say(t, pick(t.d.hurtLines)); }
  else if (byV) { byV.shake = Math.max(byV.shake, out ? .16 : .08); if (t.isHero && Math.random() < .5) say(t, pick(t.d.hurtLines)); }
  return out;
}

function zoneTargets(r, def, side) {
  const out = [];
  const isAi = !r.isPlayer;
  const isEnemy = !r.isPlayer && !r.isHero;
  const dxLimit = isAi ? def.dx * 1.45 : def.dx;
  const frontLimit = isAi ? def.front * 1.25 : def.front;
  const backLimit = isAi ? def.back * 1.25 : def.back;
  for (const o of S.R) {
    if (o === r || o.ko || o.sp) continue;
    if (mode2P && !pvpMode && r.isPlayer && o.isPlayer) continue;
    if (!r.isPlayer && !o.isPlayer && o.type === r.type && r.type !== 'hero') continue;
    if (isEnemy && !o.isPlayer && !o.isHero) continue;
    const dz = wrapRel(o.dist - r.dist), dx = o.x - r.x;
    if (dz < -backLimit || dz > frontLimit || Math.abs(dx) > dxLimit) continue;
    if (side) {
      if (dz < -120) continue;
      if (dx * side < -.2) continue;
    }
    const prio = (!r.isPlayer && o.isPlayer) ? -0.45 : 0;
    out.push({ o, dz, dx, d: Math.abs(dz) / 1000 + Math.abs(dx) + prio });
  }
  return out.sort((a, b) => a.d - b.d);
}
function attack(r, forceSide) {
  if (r.atkCd > 0 || r.ko || r.sp || r.trip > 0 || r.stun > 0) return false;
  const def = r.d.atk, c = zoneTargets(r, def, forceSide || 0);
  const side = forceSide || (c.length ? (Math.sign(c[0].dx) || (r.x > 0 ? -1 : 1)) : (r.face || r.atkSide));
  r.atkSide = side; r.atkT = .34; r.atkCd = r.isPlayer ? .20 : def.cd; r.atkHit = false;
  r.atkTg = r.isPlayer ? c.map(e => e.o) : null;
  sfx(def.sfx, r.isPlayer ? .75 : .25);
  if (r.isPlayer && Math.random() < .3) say(r, pick(r.d.atkLines), 1.2);
  else if (!r.isPlayer && r.type !== 'minion' && Math.random() < .25) say(r, pick(r.isHero ? r.d.atkLines : r.d.lines), 1.4);
  const tg = c.length ? c[0].o : null, k = def.kind;
  if (k === 'laser') addFx({ k: 'laser', owner: r, tgt: tg, side, life: .32 });
  if (k === 'water') for (let i = 0; i < 12; i++) addFx({ k: 'drop', z: r.dist + 120, x: r.x + side * .12, y: 380, vz: r.speed + rnd(1500, 3200), vx: side * rnd(.9, 1.6) + (tg ? (tg.x - r.x) * .5 : 0), vy: rnd(-100, 500), life: rnd(.35, .55), delay: i * .015 });
  if (k === 'spray' || k === 'spore' || k === 'wind') for (let i = 0; i < 12; i++) addFx({ k: k === 'spray' ? 'mist' : k === 'spore' ? 'spore' : 'dust', z: r.dist + rnd(0, 300), x: r.x + side * rnd(.1, .3), y: rnd(250, 500), vz: r.speed + rnd(300, 1200), vx: side * rnd(.4, 1) * (k === 'wind' ? 1.6 : 1), vy: rnd(-60, 120), life: rnd(.6, 1), r0: rnd(60, 110) });
  if (k === 'broom' || k === 'punch' || k === 'horn') addFx({ k: 'swoosh', owner: r, side, life: .19, small: k === 'punch' });
  if (k === 'quake') {
    addFx({ k: 'ring', z: r.dist, x: r.x, life: .6, col: '#ff5252' });
    for (const vw of S.views) { const d = wrapRel(vw.me.dist - r.dist); if (d < 2500 && d > -2500) vw.shake = Math.max(vw.shake, .3); }
  }
  return true;
}
function resolveAttack(r) {
  const def = r.d.atk, c = zoneTargets(r, def, def.kind === 'quake' ? 0 : r.atkSide);
  if (r.atkTg) for (const o of r.atkTg) {
    if (o.ko || o.sp || c.some(e => e.o === o)) continue;
    if (mode2P && !pvpMode && r.isPlayer && o.isPlayer) continue;
    const dz = wrapRel(o.dist - r.dist), dx = o.x - r.x;
    if (dz > -def.back - 320 && dz < def.front + 320 && Math.abs(dx) <= def.dx + .1) c.push({ o, dz, dx, d: 9 });
  }
  let kos = 0; c.slice(0, def.n || 1).forEach(t => { if (knock(t.o, Math.sign(t.dx) || r.atkSide, def.pow || 1, r, def.dmg)) kos++; });
  const vw = viewOf(r);
  if (vw && kos >= 3) { addFeed(vw, '一整群', null, '全滅', '#7c4dff', kos * 40, true); r.pts += kos * 40; vw.msg = { t: kos + ' 人全滅！', life: 1.3 }; }
}
function launchSpecial(r, deltaSec) {
  if (!r || r.sp || !r.isHero) return false;
  const d = r.d.sp;
  r.spPending = false;
  r.ko = null;
  r.gauge = 0;
  const dur = Math.max(1.5, d.dur + (deltaSec || 0));
  r.sp = { kind: d.kind, t: 0, dur, n: 0, fired: false };
  r.atkT = 0; r.trip = 0; r.spUsed = true;
  say(r, r.d.spLine, 2.8);
  const vw = viewOf(r);
  if (vw) {
    vw.flash = .35;
    vw.shake = .25;
    const tag = deltaSec > 0 ? ' (+1秒！)' : deltaSec < 0 ? ' (-1秒)' : '！';
    vw.msg = { t: '絕招・' + d.label + tag, life: 2.0 };
    vw.spCut = { r, t: 0, dur: mode2P ? .95 : 1.25 };
  }
  sfx('sp_' + d.kind, r.isPlayer ? .95 : .4);
  return true;
}
function special(r) {
  if (r.sp || r.spPending || r.ko || !r.isHero || r.gauge < 100) return false;
  if (r.isPlayer && quizEnabled()) {
    r.spPending = true;
    r.inv = Math.max(r.inv, 4.6);
    if (openQuiz(r, 'sp', 4.5)) {
      sfx('click', .8);
      return true;
    }
    r.spPending = false;
  }
  return launchSpecial(r, 0);
}
const SPD = 60;
function updateSpecial(r, dt) {
  const s = r.sp; s.t += dt;
  const vw = viewOf(r);
  if (s.kind === 'ten') {
    if (s.t >= .5) {
      if (!s.fired) { s.fired = true; sfx('ten_launch', r.isPlayer ? .7 : .3); if (vw) { vw.flash = .2; vw.shake = .2; } }
      s.n -= dt;
      if (s.n <= 0) {
        s.n = .11;
        const near = S.R.filter(o => o !== r && !o.ko && !o.sp && !(mode2P && !pvpMode && r.isPlayer && o.isPlayer) && wrapRel(o.dist - r.dist) > -300 && wrapRel(o.dist - r.dist) < 6000).sort((a, b) => wrapRel(a.dist - r.dist) - wrapRel(b.dist - r.dist));
        const tg = near.length ? near[Math.floor(Math.random() * Math.min(5, near.length))] : null, sd = Math.random() < .5 ? -1 : 1;
        addProj({ k: 'orb', owner: r, tgt: tg, z: r.dist + 100, x: r.x + sd * .12, y: 560, vz: r.speed + rnd(4500, 6500), vx: sd * rnd(.6, 1.4), life: 1.6 });
        if (Math.random() < .5) sfx('orb', r.isPlayer ? .22 : .08);
      }
      if (Math.random() < .6) addFx({ k: 'steam', z: r.dist - 150, x: r.x + rnd(-.08, .08), y: rnd(380, 520), vz: r.speed * .7, vx: rnd(-.15, .15), vy: rnd(-60, 60), life: .5, r0: rnd(30, 55) });
      ram(r, 250, .35, 1.2);
    }
  }
  if (s.kind === 'syringe') {
    s.n -= dt;
    if (s.n <= 0) {
      s.n = .18;
      const ahead = S.R.filter(o => o !== r && !o.ko && !o.sp && !(mode2P && !pvpMode && r.isPlayer && o.isPlayer) && wrapRel(o.dist - r.dist) > -200 && wrapRel(o.dist - r.dist) < 7000).sort((a, b) => wrapRel(a.dist - r.dist) - wrapRel(b.dist - r.dist));
      const tg = ahead.length ? ahead[Math.floor(Math.random() * Math.min(4, ahead.length))] : null;
      addProj({ k: 'missile', owner: r, tgt: tg, z: r.dist + 200, x: r.x + rnd(-.15, .15), y: 450, vz: r.speed + 6000, vx: rnd(-.6, .6), life: 1.8 });
      sfx('missile', r.isPlayer ? .3 : .12);
    }
    ram(r, 300, .4, 1.3);
  }
  if (s.kind === 'cry') {
    if (!r.say || r.say.life <= 0) say(r, pick(['功課還有誰沒交？！', '快去寫功課！', '念念念念…', '交功課了沒？']), .9);
    if (Math.random() < .15) addFx({ k: 'tear', z: r.dist + 50, x: r.x + rnd(-.08, .08), y: 560, vz: r.speed * .8, vx: rnd(-.9, .9), vy: rnd(300, 600), life: .6 });
    s.n -= dt;
    if (s.n <= 0) {
      s.n = .32; addFx({ k: 'ring', z: r.dist, x: r.x, life: .45 });
      for (const o of S.R) { if (o === r) continue; const dz = wrapRel(o.dist - r.dist), dx = o.x - r.x; if (dz > -500 && dz < 700 && Math.abs(dx) < .75) knock(o, Math.sign(dx) || 1, 1.4, r, SPD); }
    }
  }
  if (s.kind === 'truck') {
    if (s.t > 2.2 && !s.fired) { s.fired = true; say(r, '衝阿～！大家閃開～！', 1.6); }
    if (Math.random() < .5) addFx({ k: 'dust', z: r.dist - 100, x: r.x + rnd(-.3, .3), y: 30, vz: r.speed * .6, vx: rnd(-.3, .3), vy: rnd(60, 160), life: .6, r0: rnd(50, 90) });
    ram(r, 650, .62, 1.6);
  }
  if (s.t >= s.dur) { r.sp = null; r.speed = Math.min(r.speed, 10500); }
}
function ram(r, front, dxw, pow) {
  for (const o of S.R) { if (o === r) continue; const dz = wrapRel(o.dist - r.dist), dx = o.x - r.x; if (dz > -150 && dz < front && Math.abs(dx) < dxw) knock(o, Math.sign(dx) || (Math.random() < .5 ? -1 : 1), pow, r, SPD); }
  for (const ob of OBS) { if (ob.broken > 0) continue; const dz = wrapRel(ob.z - r.dist), dx = ob.x - r.x; if (dz > -100 && dz < front && Math.abs(dx) < dxw + ob.w / 2) breakObs(ob, Math.sign(dx) || 1); }
}
function breakObs(ob, dir) { ob.broken = 10; ob.h = 0; ob.vh = 1400; ob.vx = dir * 1.2; ob.rot = 0; sfx('obstacle', .3); }
function addFx(f) { f.t = 0; S.fx.push(f); }
function addProj(p) { p.t = 0; S.proj.push(p); }

// ================= 更新 =================
function updateRunner(r, dt, inp) {
  r.atkCd -= dt; r.dodgeCd -= dt; r.inv -= dt; r.hitT = (r.hitT || 0) - dt;
  const vw = viewOf(r);
  if (r.say) { r.say.life -= dt; if (r.say.life <= 0) r.say = null; }
  if (r.stagT > 0) { r.stagT -= dt; if (r.stagT <= 0) r.stagN = 0; }
  if (r.ko) {
    const k = r.ko; k.t -= dt; k.vh -= 3600 * dt; k.h += k.vh * dt;
    if (k.h <= 0) {
      if (!k.landed) {
        k.landed = true;
        for (let i = 0; i < 4; i++) addFx({ k: 'dust', z: r.dist + rnd(-60, 60), x: r.x + rnd(-.08, .08), y: 20, vz: r.speed * .5, vx: rnd(-.4, .4), vy: rnd(60, 160), life: .4, r0: rnd(40, 70) });
        for (const pv of S.views) if (!r.isPlayer && Math.abs(wrapRel(r.dist - pv.me.dist)) < 1800) pv.shake = Math.max(pv.shake, .05);
      }
      if (k.vh < -900 && !k.bounced) { k.bounced = true; k.h = 1; k.vh *= -.3; }
      else { k.h = 0; k.vh = 0; }
    }
    const air = k.h > 0;
    if (air && k.by && !k.bounced) { k.rel *= Math.pow(.04, dt); if (!k.by.ko) r.speed = k.by.speed + k.rel; }
    else r.speed = air ? Math.max(0, r.speed - 3600 * dt) : Math.max(0, r.speed * Math.pow(.002, dt) - 6000 * dt);
    if (air) k.airT = (k.airT || 0) + dt; else k.tLand = (k.tLand || 0) + dt;
    r.x += k.vx * dt; k.vx *= Math.pow(.2, dt); k.spin += dt * (air && k.airT > .14 ? 14 : 0) * k.dir;
    r.x = clamp(r.x, -1.7, 1.7); r.dist += r.speed * dt;
    if (air && k.bowl) for (const o of S.R) {
      if (o === r || o === k.by || o.ko || o.sp || o.isPlayer || o.inv > 0) continue;
      if (Math.abs(wrapRel(o.dist - r.dist)) < 170 && Math.abs(o.x - r.x) < .16) { k.bowl = false; knock(o, Math.sign(o.x - r.x) || k.dir, .9, k.by, 16, true); break; }
    }
    if (k.t <= 0) { r.ko = null; r.speed = 1500; r.inv = r.isPlayer ? 2.2 : 1; if (k.out) r.hp = r.hpMax; }
    return;
  }
  if (r.trip > 0) { r.trip -= dt; r.speed = Math.max(0, r.speed - (r.isPlayer ? 5000 : 12000) * dt); r.dist += r.speed * dt; return; }
  if (r.stun > 0) {
    r.stun -= dt; r.dist += r.speed * dt; r.anim += dt * 3;
    if (r.stun <= 0 && r.preSp != null) { r.speed = Math.min(r.speed, r.preSp * .9); r.preSp = null; }
    return;
  }
  if (r.sp) updateSpecial(r, dt);
  const sprinting = inp.up && !r.tired && !r.sp && !r.finished;
  if (sprinting) { r.stam -= 24 * (r.d.stamUse || 1) * dt; if (r.stam <= 0) { r.stam = 0; r.tired = true; } }
  else { r.stam = Math.min(100, r.stam + 15 * (r.d.stamRegen || 1) * dt); if (r.tired && r.stam >= 35) r.tired = false; }
  const auraOn = sprinting || r.boost > 0;
  if (auraOn && !r.auraOn && (r.aura || 0) < .3) { r.auraPop = 1; if (vw) { vw.zoomP = Math.max(vw.zoomP, .018); sfx('wind', .3, 1.3); } }
  r.auraOn = auraOn; r.aura = clamp((r.aura || 0) + (auraOn ? dt * 6 : -dt * 3.5), 0, 1);
  if (r.auraPop > 0) r.auraPop = Math.max(0, r.auraPop - dt * 2.8);
  let tgt = r.cruise;
  if (sprinting) tgt = r.isPlayer ? 10400 : r.cruise + 2400;
  if (inp.down) tgt = 3800;
  if (Math.abs(r.x) > 1.14) tgt = Math.min(tgt, 4200);
  if (r.boost > 0) {
    r.boost -= dt; tgt = Math.max(tgt, (r.isPlayer ? 10400 : r.cruise + 2400) + 2600);
    if (Math.random() < .5) addFx({ k: 'dust', z: r.dist - 120, x: r.x + rnd(-.1, .1), y: 30, vz: r.speed * .5, vx: rnd(-.2, .2), vy: rnd(40, 120), life: .4, r0: rnd(40, 70) });
  }
  if (r.sp) tgt = { syringe: 17500, cry: 16000, truck: 15500, ten: 15000 }[r.sp.kind];
  if (r.finished) tgt = r.isPlayer ? 3000 : 5200;
  const acc = r.speed < tgt ? (r.sp || r.boost > 0 ? 14000 : 5200) : 7000;
  r.speed = r.speed < tgt ? Math.min(tgt, r.speed + acc * dt) : Math.max(tgt, r.speed - acc * dt);
  if (r.dodge > 0) { r.dodge -= dt; r.x += r.dodgeDir * 3.2 * dt; }
  r.x += (inp.steer || 0) * (r.sp ? 1.9 : 1.45) * dt;
  r.x -= segAt(Math.floor(r.dist / SEG)).curve * (r.speed / 10000) * (r.speed / 10000) * dt * .1;
  r.x = clamp(r.x, -1.45, 1.45);
  r.dist += r.speed * dt;
  r.anim += dt * (2 + r.speed / 900);
  const stp = Math.floor(r.anim);
  if (stp !== r._stp) { r._stp = stp; if (r.isPlayer && !r.sp && (sprinting || r.boost > 0)) addFx({ k: 'dust', z: r.dist - 60, x: r.x + rnd(-.05, .05), y: 14, vz: r.speed * .3, vx: rnd(-.14, .14), vy: rnd(50, 110), life: .28, r0: rnd(24, 38) }); }
  r.lean = (r.lean || 0) + ((inp.steer || 0) - (r.lean || 0)) * Math.min(1, dt * 8);
  if (!r.face) r.face = r.isPlayer ? 1 : (Math.random() < .5 ? -1 : 1);
  if (r.lean < -.2) r.face = -1; else if (r.lean > .2) r.face = 1;
  r.gauge = Math.min(100, r.gauge + (r.isPlayer ? 2.4 : 1.5) * dt);
  if (r.atkT > 0) { r.atkT -= dt * (r.isPlayer ? 1.5 : 1); if (!r.atkHit && r.atkT < .22) { r.atkHit = true; resolveAttack(r); } }
  if (!r.sp && r.dodge <= 0) for (const ob of OBS) {
    if (ob.broken > 0) continue;
    const dz = wrapRel(ob.z - r.dist);
    if (dz > -r.speed * dt - 10 && dz <= 0 && Math.abs(ob.x - r.x) < ob.w / 2 + .06) {
      if (r.type === 'boss' || r.type === 'kaijin') { breakObs(ob, r.x > ob.x ? -1 : 1); break; }
      r.trip = r.isPlayer ? .35 : .75; r.speed *= r.isPlayer ? .6 : .3; breakObs(ob, r.x > ob.x ? -1 : 1); ob.broken = 6;
      if (vw) { vw.shake = .25; say(r, pick(['哎呀！', '誰放的跨欄！', '痛痛痛…']), 1.2); }
      break;
    }
  }
}

function aiInput(r, dt) {
  const inp = { up: false, down: false, steer: 0 };
  if (r.finished) return inp;
  r.aiT -= dt;
  const np = nearestPlayer(r);
  const behind = np.dist - r.dist, base = r.cruise0 || (r.cruise0 = r.cruise);
  if (r.type === 'minion') {
    r.cruise = clamp(base + (behind > 4000 ? 2200 : behind < -9000 ? -1500 : 0), 4500, 9200);
  } else if (r.type === 'boss') {
    r.cruise = clamp(base + (behind > 2000 ? 2200 : behind < -7000 ? -600 : 800), 7800, 10800);
  } else if (r.type === 'kaijin') {
    r.cruise = clamp(base + (behind > 2200 ? 2000 : behind < -7000 ? -700 : 600), 7400, 10400);
  } else {
    r.cruise = clamp(base + (behind > 2000 ? 2100 : behind < -7000 ? -700 : 500), 7500, 10500);
  }
  const sprintChance = r.type === 'minion' ? .3 : .75;
  if (r.stam > 45 && Math.random() < dt * sprintChance) r.sprintT = rnd(1.4, 3.2);
  if (r.sprintT > 0) { r.sprintT -= dt; inp.up = true; }
  if (r.type !== 'boss' && r.type !== 'kaijin') for (const ob of OBS) {
    if (ob.broken > 0) continue;
    const dz = wrapRel(ob.z - r.dist);
    if (dz > 0 && dz < 2600 && Math.abs(ob.x - laneX(r.laneT)) < ob.w / 2 + .12) { r.laneT = clamp(r.laneT + (r.laneT < 3 ? 1 : -1) * (Math.random() < .8 ? 1 : -1), 0, LANES - 1); break; }
  }
  if (r.aiT <= 0) {
    r.aiT = rnd(0.7, 1.5);
    const meRel = wrapRel(np.dist - r.dist);
    const seekChance = r.isHero ? .55 : .88;
    if (Math.abs(meRel) < 3800 && Math.random() < seekChance * r.aggr) {
      r.laneT = clamp(Math.round((np.x + 1) * LANES / 2 - .5), 0, LANES - 1);
    } else {
      const near = zoneTargets(r, { front: 2400, back: 850, dx: 1.5 }, 0)[0];
      if (near && Math.random() < .68 * r.aggr) r.laneT = clamp(Math.round((near.o.x + 1) * LANES / 2 - .5), 0, LANES - 1);
      else if (Math.random() < .45) r.laneT = clamp(r.laneT + (Math.random() < .5 ? -1 : 1), 0, LANES - 1);
    }
  }
  const tx = laneX(r.laneT);
  inp.steer = r.x < tx - .04 ? .9 : r.x > tx + .04 ? -.9 : 0;
  if (r.atkCd <= 0 && zoneTargets(r, r.d.atk, 0).length && Math.random() < dt * 9.5 * r.aggr) attack(r);
  if (r.isHero && !r.spUsed && r.gauge >= 100 && S.t > 20 && Math.random() < dt * .5) special(r);
  return inp;
}

function update(dt) {
  if (S.count > 0) {
    const before = Math.ceil(S.count); S.count -= dt; const after = Math.ceil(S.count);
    if (after !== before && after > 0) beep(440, .32);
    if (S.count <= 0) { beep(880, .9, true); sfx('start_gun', .7); }
    return;
  }
  // 單人模式放大招定格特寫（雙人模式則不凍結對方，直接於該側畫面演出）
  if (!mode2P && S.views[0].spCut) {
    const sc = S.views[0].spCut;
    sc.t += dt;
    S.views[0].flash = Math.max(S.views[0].flash, .12);
    if (sc.t >= sc.dur) S.views[0].spCut = null;
    return;
  }
  for (const vw of S.views) {
    if (vw.spCut) {
      vw.spCut.t += dt;
      if (vw.spCut.t >= vw.spCut.dur) vw.spCut = null;
    }
  }
  updateQuizzes(dt);

  const R = S.R;
  for (const p of S.players) {
    const pr = PPRESSED[p.pIdx];
    if (p.ko || p.sp || p.trip > 0 || p.finished) { p.queuedAtk = false; p.queuedSide = 0; }
    else {
      if (pr.atkl || pr.atkr) { p.queuedAtk = true; p.queuedSide = pr.atkr ? 1 : -1; }
      else if (pr.atk) { p.queuedAtk = true; p.queuedSide = 0; }
    }
  }
  for (const vw of S.views) vw.punchT += dt;
  smackN = 0;
  if (hitStop > 0) {
    hitStop -= dt; hsGap = 0;
    for (const f of S.fx) if (f.fol) f.t = Math.min(f.life * .98, f.t + dt);
    for (const n of S.nums) n.t = Math.min(.85, n.t + dt);
    return;
  }
  for (const vw of S.views) vw.zoomP *= Math.pow(.00002, dt);
  hsGap += dt;
  S.t += dt;

  // 玩家攻擊與絕招觸發
  for (const p of S.players) {
    if (p.finished) continue;
    const pk = PKEYS[p.pIdx], pr = PPRESSED[p.pIdx];
    if (pr.sp && special(p)) { p.queuedAtk = false; p.queuedSide = 0; }
    const heldSide = pk.atkl && pk.atkr ? p.atkSide : pk.atkl ? -1 : pk.atkr ? 1 : 0;
    const wantAtk = p.queuedAtk || pk.atk || heldSide !== 0;
    const side = p.queuedAtk ? p.queuedSide : heldSide;
    if (wantAtk && p.atkCd <= 0 && attack(p, side)) { p.queuedAtk = false; p.queuedSide = 0; }
  }

  for (const r of R) updateRunner(r, dt, r.isPlayer ? (r.finished ? { up: false, down: false, steer: 0 } : playerInput(r.pIdx)) : aiInput(r, dt));

  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
    const a = R[i], b = R[j]; if (a.ko || b.ko) continue;
    const dz = wrapRel(a.dist - b.dist); if (dz > 160 || dz < -160) continue;
    const dx = a.x - b.x, mn = .12 * Math.max(a.scale, b.scale);
    if (Math.abs(dx) < mn) { const p = (mn - Math.abs(dx)) * .5 * (dx >= 0 ? 1 : -1); a.x += p; b.x -= p; }
  }

  for (const r of R) {
    const lap = Math.floor(r.dist / LEN);
    if (lap > r.lap) {
      r.lap = lap;
      const vw = viewOf(r);
      if (vw && lap < LAPS) {
        vw.banner = { t: lap === LAPS - 1 ? '最後一圈' : '第 ' + (lap + 1) + ' 圈', sub: lap === LAPS - 1 ? '最後衝刺！擋路的全部打飛！' : '還剩 ' + (LAPS - lap) + ' 圈・擊破 ' + r.kos + ' 人', t0: 0 };
        sfx('lap_bell', .7);
      }
    }
    if (!r.finished && !r.ko && r.dist >= LAPS * LEN) {
      r.finished = true; r.finishT = S.t; S.placeOrder.push(r);
      const vw = viewOf(r);
      if (vw) {
        sfx(S.placeOrder.length <= 3 ? 'win' : 'lose', .8);
        vw.msg = { t: '終點！第 ' + S.placeOrder.length + ' 名', life: 3 };
        if (!mode2P) {
          S.over = .01;
        } else {
          const allDone = S.players.every(pl => pl.finished);
          if (allDone) {
            S.over = Math.max(S.over, .01);
          } else if (S.finishWait <= 0) {
            S.finishWait = 10;
            const other = S.views[1 - r.pIdx];
            if (other) other.msg = { t: (r.pIdx + 1) + 'P 抵達終點！剩 10 秒！', life: 2.5 };
          }
        }
      }
    }
  }
  if (mode2P && S.finishWait > 0 && S.over <= 0) {
    S.finishWait -= dt;
    if (S.finishWait <= 0) S.over = .01;
  }

  // 超越提示與怪人逼近警告（各視角獨立）
  if (S.count <= 0) for (const vw of S.views) {
    const me = vw.me;
    if (me.finished) continue;
    for (const o of R) {
      if (o === me || o.type === 'minion') continue;
      const ahead = o.dist > me.dist;
      const ak = '_ahead' + vw.idx, pk = '_passT' + vw.idx, wk = '_warnT' + vw.idx;
      if (o[ak] != null && o[ak] !== ahead && Math.abs(o.dist - me.dist) < 600 && S.t - (o[pk] || -9) > 3) {
        o[pk] = S.t;
        const oName = o.isPlayer ? (o.pIdx + 1) + 'P ' + o.name : o.name;
        if (ahead) addFeed(vw, oName, o.key, '被超越', '#6d4c9f', 0, false);
        else { addFeed(vw, oName, o.key, '超越', '#2e9e4f', 20, o.type !== 'hero'); me.pts += 20; }
      }
      o[ak] = ahead;
      if ((o.type === 'kaijin' || o.type === 'boss') && !o.ko) {
        const behind = me.dist - o.dist;
        if (behind > 0 && behind < 2000 && o.speed > me.speed + 200 && S.t - (o[wk] || -99) > 25) {
          o[wk] = S.t; vw.warn = { t: '⚠ ' + o.name + '逼近！', life: 2.4, t0: 0 };
        }
      }
    }
  }

  if (S.over > 0) { S.over += dt; if (S.over > (mode2P ? 2.2 : 3) && !S.resultShown) showResult(); }

  for (const p of S.proj) {
    p.t += dt;
    if ((p.k === 'missile' || p.k === 'orb') && p.tgt && !p.tgt.ko) { const dz = wrapRel(p.tgt.dist - p.z); p.vx += clamp((p.tgt.x - p.x) * 14, -12, 12) * dt; p.vx *= Math.pow(.25, dt); if (dz < 0) p.vz = p.tgt.speed; }
    p.z += p.vz * dt; p.x += p.vx * dt;
    for (const o of R) {
      if (o === p.owner || o.ko || o.sp) continue;
      if (mode2P && !pvpMode && p.owner && p.owner.isPlayer && o.isPlayer) continue;
      if (Math.abs(wrapRel(o.dist - p.z)) < 260 && Math.abs(o.x - p.x) < .2) { knock(o, Math.sign(o.x - p.owner.x) || 1, 1.4, p.owner, SPD); p.t = 99; addFx({ k: 'boom', z: p.z, x: p.x, y: 350, life: .35 }); break; }
    }
  }
  S.proj = S.proj.filter(p => p.t < p.life);
  for (const f of S.fx) { f.t += dt; if (f.fol) { f.z = f.fol.dist; f.x = f.fol.x; } if (f.vz != null) { f.z += f.vz * dt; f.x += (f.vx || 0) * dt; f.y += (f.vy || 0) * dt; if (f.k === 'drop' || f.k === 'tear') f.vy -= 1800 * dt; } }
  S.fx = S.fx.filter(f => f.t < f.life); if (S.fx.length > 350) S.fx.splice(0, S.fx.length - 350);
  for (const n of S.nums) n.t += dt; S.nums = S.nums.filter(n => n.t < .9);
  for (const ob of OBS) if (ob.broken > 0) { ob.broken -= dt; ob.vh -= 3600 * dt; ob.h = Math.max(0, ob.h + ob.vh * dt); ob.x += ob.vx * dt; ob.vx *= .97; ob.rot += dt * 8; if (ob.broken <= 0) { ob.h = 0; ob.x = clamp(ob.x, -.9, .9); ob.rot = 0; } }

  // 各視角鏡頭與 HUD 計時更新
  for (const vw of S.views) {
    const me = vw.me;
    for (const f of vw.feed) { f.life -= dt; f.t = (f.t || 0) + dt; } vw.feed = vw.feed.filter(f => f.life > 0);
    if (vw.comboPop != null) vw.comboPop += dt;
    if (vw.gaugePop) vw.gaugePop.t += dt;
    if (vw.comboT > 0) { vw.comboT -= dt; if (vw.comboT <= 0) vw.combo = 0; }
    if (vw.targetT > 0) vw.targetT -= dt;
    if (vw.warn) { vw.warn.life -= dt; vw.warn.t0 += dt; if (vw.warn.life <= 0) vw.warn = null; }
    if (vw.banner) { vw.banner.t0 += dt; if (vw.banner.t0 > 2) vw.banner = null; }
    if (vw.msg) { vw.msg.life -= dt; if (vw.msg.life <= 0) vw.msg = null; }
    vw.camX = lerp(vw.camX, me.x * ROADW, 1 - Math.pow(.0005, dt));
    vw.camD += (CAMD - .05 * clamp((me.speed - 8000) / 2400, 0, 1) - .03 * clamp((me.speed - 10400) / 4000, 0, 1) - vw.camD) * Math.min(1, dt * 4);
    if (vw.boostMsg > 0) vw.boostMsg -= dt / .9;
    vw.bgOff += segAt(Math.floor(me.dist / SEG)).curve * me.speed * dt * .0012;
    vw.shake = Math.max(0, vw.shake - dt);
    vw.flash = Math.max(0, vw.flash - dt);
  }
}

// ================= 繪圖（支援單視角與雙視角分割渲染） =================
let P = [], basePct = 0, camZ = 0, activeCamX = 0, activeCamD = CAMD;
function scr(xw, z, yw) { const s = activeCamD / z; return { x: K + (xw - activeCamX) * s * K, y: Y0 + (CAMH - yw) * s * K, s }; }
function drawBg(vw) {
  const sky = g.createLinearGradient(0, 0, 0, Y0);
  sky.addColorStop(0, '#2f8fe8'); sky.addColorStop(1, '#bfe6ff');
  g.fillStyle = sky; g.fillRect(0, 0, W, Y0 + 2);
  const im = IMG.bg_far || IMG.bg;
  if (im) {
    const far = im === IMG.bg_far, sh = far ? im.height : 400, dh = far ? Y0 + 10 : 260, dw = im.width * dh / sh;
    const off = ((-vw.bgOff * 60) % dw + dw) % dw;
    g.imageSmoothingEnabled = true;
    for (let x = off - dw, n = Math.floor((-vw.bgOff * 60) / dw); x < W; x += dw, n--) {
      if (far && (n & 1)) { g.save(); g.translate(x + dw, 0); g.scale(-1, 1); g.drawImage(im, 0, 0, im.width, sh, 0, Y0 - dh + 6, dw, dh); g.restore(); }
      else g.drawImage(im, 0, 0, im.width, sh, x, Y0 - dh + 6, dw, dh);
    }
  }
}
function computeSegs(vw) {
  activeCamX = vw.camX;
  activeCamD = vw.camD;
  camZ = vw.me.dist - PZ;
  const baseIdx = Math.floor(camZ / SEG); basePct = (camZ - baseIdx * SEG) / SEG;
  let x = 0, dx = -segAt(baseIdx).curve * basePct;
  P.length = 0;
  for (let n = 0; n < DD; n++) { const seg = segAt(baseIdx + n), z1 = (n - basePct) * SEG; P.push({ seg, z1, z2: z1 + SEG, x1: x, x2: x + dx }); x += dx; dx += seg.curve; }
}
function curveAt(rel) { const t = rel / SEG + basePct, n = Math.floor(t); if (n < 0 || n >= P.length) return null; const p = P[n]; return lerp(p.x1, p.x2, t - n); }

const RB = [{}, {}, {}, {}, {}, {}];
function qAdd(L, c, x1, y1, w1, a, b, x2, y2, w2) { (RB[L][c] || (RB[L][c] = [])).push(x1 + a * w1, y1, x2 + a * w2, y2, x2 + b * w2, y2, x1 + b * w1, y1); }
function drawRoad() {
  let numSeg = null;
  for (let n = P.length - 1; n >= 0; n--) {
    const p = P[n]; if (p.z2 <= 30) continue;
    const a = scr(p.x1, Math.max(p.z1, 30), 0), b = scr(p.x2, p.z2, 0);
    if (b.y >= H + 2) continue;
    const w1 = ROADW * a.s * K, w2 = ROADW * b.s * K, alt = Math.floor(p.seg.i / 6) % 2, si = p.seg.i;
    const gc = alt ? '#528738' : '#477830'; (RB[0][gc] || (RB[0][gc] = [])).push(0, b.y, W, b.y, W, a.y + 1, 0, a.y + 1);
    qAdd(1, '#2a0a06', a.x, a.y, w1, -1.28, 1.56, b.x, b.y, w2);
    qAdd(2, alt ? '#c9cdc4' : '#b8bcb3', a.x, a.y, w1, -1.24, -1.16, b.x, b.y, w2);
    qAdd(2, alt ? '#8fb89e' : '#80a88f', a.x, a.y, w1, 1.16, 1.52, b.x, b.y, w2);
    qAdd(3, '#f5f5f5', a.x, a.y, w1, -1.18, 1.18, b.x, b.y, w2);
    for (let i = 0; i < LANES; i++) {
      const l0 = -1.16 + i * (2.32 / LANES);
      qAdd(4, alt ? LANE_COL[i] : LANE_COL2[i], a.x, a.y, w1, l0 + .016, l0 + 2.32 / LANES - .016, b.x, b.y, w2);
    }
    if (si === 1 || si === 5) qAdd(5, '#f5f5f5', a.x, a.y, w1, -1.16, 1.16, b.x, b.y, w2);
    if (si === 3) numSeg = { a, b, w1, w2 };
  }
  for (const layer of RB) for (const c in layer) {
    const q = layer[c]; if (!q.length) continue;
    g.fillStyle = c; g.beginPath();
    for (let i = 0; i < q.length; i += 8) { g.moveTo(q[i], q[i + 1]); g.lineTo(q[i + 2], q[i + 3]); g.lineTo(q[i + 4], q[i + 5]); g.lineTo(q[i + 6], q[i + 7]); g.closePath(); }
    g.fill(); q.length = 0;
  }
  if (numSeg) {
    const { a, b, w1, w2 } = numSeg;
    const ym = (a.y + b.y) / 2, wm = (w1 + w2) / 2, xm = (a.x + b.x) / 2, fs = wm * 0.22;
    if (fs > 8 && ym < H + 40) {
      g.save();
      g.fillStyle = 'rgba(255, 255, 255, 0.88)';
      g.font = `900 ${fs}px sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let i = 0; i < LANES; i++) {
        const lx = -1.16 + (i + 0.5) * (2.32 / LANES);
        g.save(); g.translate(xm + lx * wm, ym); g.scale(1, 0.45);
        g.fillText(String(i + 1), 0, 0); g.restore();
      }
      g.restore();
    }
  }
}

// ================= 2336x1752 倒地／空中翻飛精靈圖座標（橫排 4 格：air0, air1, ko0, ko1） =================
const KO_SHEET_W = 2336, KO_SHEET_H = 1752;
const KO_FRAME_W = Math.floor(KO_SHEET_W / 4); // 584
const KO_FRAME_H = KO_SHEET_H; // 1752
const KO_AX = Math.floor(KO_FRAME_W / 2); // 292
const KO_AY = Math.floor(KO_FRAME_H * 0.72); // 1261

const KO_CHAR_SHEETS = {
  witch: 'witch_ko',
  principal: 'principal_ko',
  editor: 'editor_ko',
  coach: 'coach_ko',
  rhino: 'rhino_ko',
  typhoon: 'typhoon_ko',
  virus: 'virus_ko',
  president: 'president_ko',
  minion: 'minion_ko',
};

(function registerKoAtlas() {
  if (typeof ATLAS === 'undefined') return;
  const names = ['air0', 'air1', 'ko0', 'ko1'];
  for (const [charKey, sheetName] of Object.entries(KO_CHAR_SHEETS)) {
    for (let idx = 0; idx < names.length; idx++) {
      const frameKey = charKey + '_' + names[idx];
      if (!ATLAS[frameKey]) {
        ATLAS[frameKey] = [sheetName, idx * KO_FRAME_W, 0, KO_FRAME_W, KO_FRAME_H, KO_AX, KO_AY];
      }
    }
  }
})();

const FR = {}, VER = '20261210-tsps17';
function loadAtlas() {
  if (typeof ATLAS === 'undefined') return Promise.resolve();
  const sheets = {};
  for (const [n, [sh, x, y, w, h, ax, ay]] of Object.entries(ATLAS)) { (sheets[sh] = sheets[sh] || []).push([n, x, y, w, h, ax, ay]); }
  return Promise.all(Object.entries(sheets).map(([sh, arr]) => track(new Promise(r => {
    loadPic('img/sheets/' + sh + '.png?v=' + VER, im => { for (const [n, x, y, w, h, ax, ay] of arr) FR[n] = { im, x, y, w, h, ax, ay, sh }; r(); }, r);
  }), Math.max(...arr.map(a => a[1] + a[3])) * Math.max(...arr.map(a => a[2] + a[4]))))).then(normSheets);
}
function normSheets() {
  const maxH = {};
  for (const f of Object.values(FR)) maxH[f.sh] = Math.max(maxH[f.sh] || 0, f.h);
  const c = document.createElement('canvas');
  const x = c.getContext('2d', { willReadFrequently: true });
  for (const [name, f] of Object.entries(FR)) {
    const m = /^(.+)_(atkl|atkr|super)$/.exec(f.sh);
    if (m && maxH[m[1] + '_run']) f.k = clamp(maxH[m[1] + '_run'] / maxH[f.sh], .75, 1.5);
    const ck = name.split('_')[0];
    if (CH[ck]) {
      try {
        c.width = f.w; c.height = f.h;
        x.clearRect(0, 0, f.w, f.h);
        x.drawImage(f.im, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
        const d = x.getImageData(0, 0, f.w, f.h).data;

        // 1. 自動偵測並裁除「鄰格跨界殘影」（貼著左右邊緣、且與主角身體間有透明縫隙的殘片）
        const colHas = new Uint8Array(f.w);
        for (let px = 0; px < f.w; px++) {
          for (let py = 0; py < f.h; py += 2) {
            if (d[(py * f.w + px) * 4 + 3] > 28) { colHas[px] = 1; break; }
          }
        }
        const segs = [];
        for (let px = 0; px < f.w; ) {
          if (!colHas[px]) { px++; continue; }
          const s = px;
          while (px < f.w) {
            if (colHas[px]) { px++; continue; }
            // 允許 2px 以內的極細微縫隙仍視為同一塊
            if (px + 1 < f.w && colHas[px + 1]) { px += 2; continue; }
            if (px + 2 < f.w && colHas[px + 2]) { px += 3; continue; }
            break;
          }
          segs.push([s, px - 1, px - s]);
        }
        let trimL = 0, trimR = 0;
        if (segs.length >= 2) {
          let main = segs[0];
          for (const sg of segs) if (sg[2] > main[2]) main = sg;
          const first = segs[0];
          if (first !== main && first[0] <= 3 && first[2] < f.w * 0.30 && (main[0] - first[1]) >= 3) {
            trimL = first[1] + 2;
          }
          const last = segs[segs.length - 1];
          if (last !== main && last[1] >= f.w - 4 && last[2] < f.w * 0.30 && (last[0] - main[1]) >= 3) {
            trimR = f.w - last[0] + 2;
          }
        }
        const scanL = trimL, scanR = f.w - trimR;

        // 2. 非空中影格自動偵測實體鞋底像素並貼地對齊
        if (!/_air\d+$/.test(name)) {
          const effW = Math.max(1, scanR - scanL);
          const minSolid = Math.max(3, Math.floor(effW * 0.015));
          let bottom = -1, top = 0;
          for (let y = f.h - 1; y >= 0; y--) {
            let cnt = 0;
            for (let px = scanL; px < scanR; px += 2) {
              if (d[(y * f.w + px) * 4 + 3] > 110) {
                if (++cnt >= minSolid) { bottom = y; break; }
              }
            }
            if (bottom >= 0) break;
          }
          if (bottom >= 0) {
            for (let y = 0; y <= bottom; y++) {
              let cnt = 0;
              for (let px = scanL; px < scanR; px += 2) {
                if (d[(y * f.w + px) * 4 + 3] > 110) {
                  if (++cnt >= minSolid) { top = y; break; }
                }
              }
              if (top > 0 || cnt >= minSolid) break;
            }
            const visH = Math.max(1, bottom - top);
            f.ay = Math.max(1, bottom - Math.round(visH * 0.025));
          }
        }

        // 套用左右裁切（同步調整 ax，確保角色在跑道上的水平中心完全不位移）
        if (trimL > 0 || trimR > 0) {
          const nw = f.w - trimL - trimR;
          if (nw > f.w * 0.4) {
            f.x += trimL;
            f.w = nw;
            f.ax -= trimL;
          }
        }
      } catch (_) {
        if (!/_air\d+$/.test(name)) f.ay = Math.round(f.h * 0.84);
      }
    }
  }
}
const F = (k, ...names) => { for (const n of names) { const f = FR[k + '_' + n]; if (f) return f; } return null; };
const propImg = (k, phase) => {
  if (phase != null && FR['pr_' + k + '1']) { const i = Math.floor(phase) % 4; return FR['pr_' + k + (i ? i : '')] || FR['pr_' + k]; }
  return FR['pr_' + k] || null;
};
const FXMAP = { ten: 'ten_aura', orb: 'light_orb', missile: 'syringe_missile', water: 'water_splash', jet: 'water_jet', mist: 'spray_mist', steam: 'pink_steam', boom: 'impact_burst', ring: 'shockwave', laser: 'eye_laser', tear: 'tears', wind: 'wind_swirl', virus: 'virus_burst', dark: 'dark_burst' };
const fxImg = (k, i) => FR['fx_' + (FXMAP[k] || k) + (i == null ? 2 : clamp(Math.floor(i), 0, 3))] || null;
const UNITC = {};
function unitOf(k) { if (UNITC[k]) return UNITC[k]; const f = F(k, 'r0', 'r1'); return UNITC[k] = f ? (CH[k] ? CH[k].h / 48 : 1) * CHAR_BASE_H / f.h : UNIT; }
function drawFrame(f, sx, sy, sc, flip, rot, alpha) {
  if (!f) return;
  if (f.k) sc *= f.k;
  const w = f.w * sc, h = f.h * sc; if (w < 1 || h < 1) return;
  g.save(); g.translate(sx, sy);
  if (alpha != null) g.globalAlpha = alpha;
  if (rot) { g.translate(0, -f.ay * sc * .5); g.rotate(rot); g.translate(0, f.ay * sc * .5); }
  if (flip) g.scale(-1, 1);
  g.imageSmoothingEnabled = true;
  g.drawImage(f.im, f.x, f.y, f.w, f.h, -f.ax * sc, -f.ay * sc, w, h);
  g.restore();
}
const WHITE = new Map();
function whiteOf(f) {
  let w = WHITE.get(f); if (w) return w;
  const c = document.createElement('canvas'); c.width = f.w; c.height = f.h; const x = c.getContext('2d');
  x.drawImage(f.im, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, f.w, f.h);
  w = { im: c, x: 0, y: 0, w: f.w, h: f.h, ax: f.ax, ay: f.ay, k: f.k }; WHITE.set(f, w); return w;
}
const RUNC = { witch: 4, principal: 4, editor: 4, coach: 4, minion: 4, rhino: 4, typhoon: 4, virus: 4, president: 4 };
const runN = k => RUNC[k] || (FR[k + '_r7'] ? 8 : 4);
const q4 = (t, dur) => Math.min(3, Math.max(0, Math.floor(t / dur * 4)));
function frameFor(r) {
  const k = r.key, n = runN(k), run = () => F(k, 'r' + (Math.floor(r.anim * n / 4) % n), 'r0');
  if (r.sp) {
    const st = r.sp.t;
    if (r.sp.kind === 'syringe') return { f: F(k, 'sp' + q4(st, r.sp.dur)) || F(k, 'sp0'), fly: true, flip: r.face < 0 };
    if (r.sp.kind === 'cry') return { f: F(k, 'sp' + q4(st, r.sp.dur)) || run(), running: true };
    if (r.sp.kind === 'ten') return { f: F(k, 'sp' + q4(st, r.sp.dur)) || F(k, 'sp0'), fly: st >= .5, flip: r.face < 0 };
  }
  if (r.ko) {
    const k0 = r.ko;
    if (k0.h > 0) {
      const airIdx = Math.floor(Math.abs(k0.spin) / 1.6) % 2;
      return { f: F(k, 'air' + airIdx, 'air0', 'r0'), air: true, flip: k0.dir < 0 };
    }
    const koIdx = Math.min(1, Math.floor((k0.tLand || 0) * 4));
    return { f: F(k, 'ko' + koIdx, 'ko0', 'r0'), flip: k0.dir < 0 };
  }
  if (r.trip > 0) return { f: F(k, 'air0', 'r0') };
  if (r.stun > 0) return { f: run(), stun: true };
  if (r.atkT > 0) {
    const i = q4(.34 - r.atkT, .34);
    return { f: r.atkSide < 0 ? F(k, 'al' + i) || F(k, 'ar' + i) : F(k, 'ar' + i) || F(k, 'al' + i), flip: r.atkSide < 0 && !F(k, 'al0'), running: true, atk: true };
  }
  if (r.finished && r.speed < 3500) return { f: F(k, 'sp2', 'r0') };
  return { f: run(), running: true };
}
function drawNameTag(r, sx, topY, s) {
  const isBoss = r.type === 'boss';
  const isKaijin = r.type === 'kaijin';
  const isHero = r.isHero;
  const minScale = isBoss || r.isPlayer ? 0.08 : (isKaijin || isHero) ? 0.11 : 0.18;
  if (s * K < minScale) return topY;

  const distFade = clamp((s * K - minScale) / 0.08, 0.25, 1);
  const fs = isBoss ? clamp(s * K * 66, 15, 22) : isKaijin || isHero ? clamp(s * K * 56, 13, 18) : clamp(s * K * 42, 10, 13);
  const label = isBoss ? '👑 ' + r.name : (mode2P && r.isPlayer ? (r.pIdx === 0 ? '1P ' : '2P ') + r.name : r.name);
  g.save();
  g.globalAlpha = distFade;
  g.font = fs + 'px ' + FONT;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const padX = Math.max(7, fs * 0.5);
  const tw = g.measureText(label).width;
  const bw = tw + padX * 2;
  const bh = fs * 1.28;
  const ty = topY - bh * 0.65 - (r.type === 'minion' ? 2 : 7);

  g.fillStyle = isBoss ? 'rgba(42, 6, 18, 0.88)' : 'rgba(20, 12, 28, 0.80)';
  g.strokeStyle = isBoss ? '#ffeb3b' : (mode2P && r.isPlayer ? (r.pIdx === 0 ? '#4fc3f7' : '#ff70a6') : '#2a0a06');
  g.lineWidth = isBoss || (mode2P && r.isPlayer) ? 3 : 2.2;
  g.beginPath();
  g.roundRect(sx - bw / 2, ty - bh / 2, bw, bh, bh / 2);
  g.fill();
  g.stroke();

  g.lineWidth = Math.max(2.5, fs * 0.2);
  g.strokeStyle = '#2a0a06';
  g.strokeText(label, sx, ty + 1);
  g.fillStyle = r.isPlayer ? (mode2P ? (r.pIdx === 0 ? '#80e5ff' : '#ff9ad5') : '#fff59d') : r.col;
  g.fillText(label, sx, ty + 1);
  g.restore();
  return ty - bh / 2;
}
function drawRunner(r, sx, sy, s, vw) {
  const u = unitOf(r.key), sc = u * s * K, fr = frameFor(r), h = r.ko ? r.ko.h : 0, hs = CHAR_BASE_H * r.scale * s * K;
  if (r.ko && r.ko.out && r.ko.t < 1 && r.hitT <= 0 && Math.floor(r.ko.t * 10) % 2) return;
  if (r.hitT > 0) sx += (Math.random() - .5) * CHAR_BASE_H * r.scale * s * K * .09;
  // 1. 先畫衝刺火焰（墊在最底層，不遮住腳底陰影）
  if (r.aura > .02 && !r.ko && !r.sp && (r.isPlayer || r.type !== 'minion')) drawAura(sx, sy, hs, r.aura * (r.isPlayer ? 1 : .6), S.t + r.scale * 7, r.auraPop || 0, r.boost > 0);
  // 2. 計算踏步微彈並畫出貼地陰影
  let rot = 0, kx = 1, ky = 1, bx = 0, bounce = 0;
  if (fr.running) {
    const ph = r.anim * Math.PI / 2, b = Math.abs(Math.sin(ph)), spd = clamp(r.speed / 6000, .3, 1.3);
    bounce = b * hs * .010 * spd;
    ky = 1 + (b - .35) * .03 * spd; kx = 1 - (b - .35) * .02 * spd;
    rot = Math.sin(ph) * .022 * spd + (r.lean || 0) * .12;
    bx = Math.sin(ph) * hs * .008;
  }
  const shs = 1 / (1 + (h * s * K + bounce) / hs * 1.8);
  g.fillStyle = '#00000099'; g.beginPath(); g.ellipse(sx, sy, hs * .23 * shs, hs * .052 * shs, 0, 0, 7); g.fill();
  let yy = sy - h * s * K - bounce;
  if (fr.fly) yy -= hs * .35 + Math.sin(r.anim * 2) * hs * .04;
  if (fr.stun) { const q = clamp(r.stun / .12, 0, 1); rot = (r.stunDir || 1) * .17 * q; ky = 1 - .07 * q; kx = 1 + .05 * q; }
  const alpha = r.inv > 0 && !r.ko ? (Math.floor(r.inv * 12) % 2 ? .5 : 1) : r.dodge > 0 ? .6 : null;
  let topY = yy - hs * 1.05;
  if (fr.f && r.hitT > .08) {
    g.save(); g.translate(sx, yy); g.scale(1.08, .92); drawFrame(fr.f, 0, 0, sc, fr.flip, rot, alpha); drawFrame(whiteOf(fr.f), 0, 0, sc, fr.flip, rot, .85); g.restore();
  } else if (fr.f) {
    if (kx !== 1 || ky !== 1) { g.save(); g.translate(sx + bx, yy); g.scale(kx, ky); drawFrame(fr.f, 0, 0, sc, fr.flip, rot, alpha); g.restore(); }
    else drawFrame(fr.f, sx, yy, sc, fr.flip, rot, alpha);
  } else {
    const w = hs * .45; g.fillStyle = r.col; g.strokeStyle = '#2a0a06'; g.lineWidth = 3; g.fillRect(sx - w / 2, yy - hs, w, hs); g.strokeRect(sx - w / 2, yy - hs, w, hs);
  }
  let bubbleBaseY = topY;
  if (s * K > .055) {
    const tagTop = drawNameTag(r, sx, topY, s);
    bubbleBaseY = Math.min(bubbleBaseY, tagTop - 4);
    const isSelf = vw && r === vw.me;
    if (!isSelf && r.type !== 'minion') {
      const bw = Math.max(40, hs * .55);
      g.fillStyle = '#000'; g.fillRect(sx - bw / 2 - 1, topY - 3, bw + 2, 6);
      g.fillStyle = r.type === 'boss' ? '#ff1744' : r.isPlayer ? (r.pIdx === 0 ? '#29b6f6' : '#ff4fa3') : '#ff9100';
      g.fillRect(sx - bw / 2, topY - 2, bw * clamp(r.hp / r.hpMax, 0, 1), 4);
      bubbleBaseY = Math.min(bubbleBaseY, topY - 8);
    }
  }
  if (r.say) drawBubble(r.say.t, sx, bubbleBaseY - (r.type === 'minion' ? 0 : 6), vw && r === vw.me);
}
function drawAura(sx, sy, hs, a, t, pop, hot) {
  const HH = hs * (.86 + (hot ? .10 : 0) + pop * .16), WW = hs * (.23 + (hot ? .03 : 0) + pop * .08);
  const layer = (k, ph, sway, nT) => {
    const H2 = HH * k, W2 = WW * k, by = sy + hs * .01, tipX = sx + sway * hs;
    g.beginPath(); g.moveTo(sx, by);
    g.bezierCurveTo(sx - W2 * 1.32, by, sx - W2 * .98, by - H2 * .55, tipX, by - H2);
    g.bezierCurveTo(sx + W2 * .98, by - H2 * .55, sx + W2 * 1.32, by, sx, by); g.closePath();
    for (let side = -1; side <= 1; side += 2) for (let i = 0; i < nT; i++) {
      const v = ((i + (side > 0 ? .5 : 0)) / nT + ph) % 1, sz = Math.pow(Math.sin(Math.PI * v), .6) * (.75 + .25 * Math.sin(i * 5.1 + side)) * hs * k * .62;
      const w = W2 * .96 * Math.pow(Math.sin(Math.PI * Math.pow(.08 + v * .84, .72)), .9), bx = sx + side * w * .84 + sway * v * v * hs, y = by - (.06 + v * .78) * H2;
      g.moveTo(bx - side * sz * .06, y + sz * .16);
      g.quadraticCurveTo(bx + side * sz * .18, y + sz * .02, bx + side * sz * .12, y - sz * .32);
      g.quadraticCurveTo(bx + side * sz * .02, y - sz * .12, bx - side * sz * .09, y - sz * .18);
      g.closePath();
    }
  };
  g.save(); g.lineJoin = 'round';
  const ph = t * .9, sway = Math.sin(t * 6.3) * .03, fl = 1 + Math.sin(t * 31) * .02;
  layer(1.06 * fl, ph, sway, 3); g.globalAlpha = a * .56; g.fillStyle = '#fffbe0'; g.fill();
  layer(fl, ph, sway, 3); g.globalAlpha = a * (.46 + pop * .14); g.fillStyle = hot ? '#ffb412' : '#ff9d00'; g.fill();
  g.restore();
}
function drawBubble(t, x, y, big) {
  g.font = (big ? 21 : 15) + 'px ' + FONT;
  const w = g.measureText(t).width + 20, h = big ? 34 : 26;
  x = clamp(x, w / 2 + 4, W - w / 2 - 4); y = clamp(y, h + 160, H - 260);
  g.fillStyle = '#fff'; g.strokeStyle = '#2a0a06'; g.lineWidth = 3;
  g.beginPath(); g.roundRect(x - w / 2, y - h, w, h, 10); g.fill(); g.stroke();
  g.fillStyle = '#2a0a06'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y - h / 2 + 1); g.textBaseline = 'alphabetic';
}
function blob(c, x, y, r, a) { g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(.5, r), 0, 7); g.fill(); g.globalAlpha = 1; }
function drawFxImg(k, x, y, size, a, rot, i) { const f = fxImg(k, i); if (!f) return false; g.save(); g.globalAlpha = clamp(a, 0, 1); g.translate(x, y); if (rot) g.rotate(rot); const hh = size * f.h / f.w; g.drawImage(f.im, f.x, f.y, f.w, f.h, -size / 2, -hh / 2, size, hh); g.restore(); return true; }

function drawEntities(vw) {
  const list = [];
  const push = (rel, x, fn) => { if (rel < 60 || rel > (DD - 2) * SEG) return; const c = curveAt(rel); if (c == null) return; list.push({ rel, x, c, fn }); };
  for (let n = 1; n < P.length; n++) for (const d of P[n].seg.deco) if (P[n].z1 > 700) push(P[n].z1, d.x, (sx, sy, s) => {
    const anim = d.k === 'bleach' || d.k === 'flag' ? performance.now() / 1000 * (d.k === 'flag' ? 7 : 4) + d.x * 3 : null;
    const im = propImg(d.k, anim), w = DECO_W[d.k] * ROADW / 1700 * s * K; if (w < 2) return;
    if (im) drawFrame(im, sx, sy, w / im.w);
    else { g.fillStyle = '#5a6b4a'; g.fillRect(sx - w / 2, sy - w * .5, w, w * .5); }
  });
  for (const ob of OBS) {
    const rel = wrapRel(ob.z - camZ); if (rel < 0) continue;
    push(rel, ob.x, (sx, sy, s) => {
      const im = (ob.broken && propImg(ob.k + '_down')) || propImg(ob.k + (ob.v || '')) || propImg(ob.k), w = (ob.k === 'hurdle' ? ob.w * ROADW * 2 * .92 : 300) * s * K;
      g.save(); g.translate(sx, sy - ob.h * s * K); if (ob.rot) g.rotate(ob.rot);
      if (im) drawFrame(im, 0, 0, w / im.w);
      else { g.fillStyle = ob.k === 'hurdle' ? '#eee' : '#ff6d00'; g.fillRect(-w / 2, -w * .4, w, w * .4); }
      g.restore();
    });
  }
  for (const r of S.R) push(wrapRel(r.dist - camZ), r.x, (sx, sy, s) => drawRunner(r, sx, sy, s, vw));
  for (const p of S.proj) {
    push(wrapRel(p.z - camZ), p.x, (sx, sy, s) => {
      const yy = sy - p.y * s * K, rr = (p.k === 'orb' ? 120 : 90) * s * K;
      const gr = g.createRadialGradient(sx, yy, 0, sx, yy, rr * 1.4);
      gr.addColorStop(0, '#fff'); gr.addColorStop(.4, p.k === 'orb' ? '#ff7ec4' : '#80deea'); gr.addColorStop(1, '#ff4fa300');
      g.fillStyle = gr; g.beginPath(); g.arc(sx, yy, rr * 1.4, 0, 7); g.fill();
    });
  }
  for (const f of S.fx) {
    if (f.k === 'laser' || f.k === 'swoosh') {
      const r = f.owner;
      push(wrapRel(r.dist - camZ) + 1, r.x, (sx, sy, s) => {
        const sc = UNIT * s * K * r.scale, a = 1 - f.t / f.life;
        if (f.k === 'swoosh') {
          const tt = f.t - .05; if (tt < 0) return;
          const p = Math.min(1, tt / (f.life - .05)), sw = Math.min(1, p * 2.4), a0 = -Math.PI / 2 - .25 * f.side, a1 = a0 + 1.9 * sw * f.side;
          const R0 = (f.small ? 15 : 27) * sc, cx = sx + f.side * 3 * sc, cy = sy - 27 * sc;
          g.save(); g.globalAlpha = 1 - p * p; g.strokeStyle = '#ffe066'; g.lineWidth = Math.max(4, R0 * .14);
          g.beginPath(); g.arc(cx, cy, R0, a0, a1, f.side < 0); g.stroke(); g.restore();
        } else {
          const ex = sx + f.side * 2 * sc, ey = sy - 42 * sc;
          g.save(); g.globalAlpha = a; g.strokeStyle = '#ffeb3b'; g.lineWidth = 8 * a + 2;
          g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex + f.side * 160 * sc * .15, ey - 20); g.stroke(); g.restore();
        }
      });
      continue;
    }
    if (f.delay && f.t < f.delay) continue;
    push(wrapRel(f.z - camZ), f.x, (sx, sy, s) => {
      const a = 1 - f.t / f.life, yy = sy - (f.y || 0) * s * K, u = s * K;
      if (f.k === 'hit') {
        const p = f.t / f.life, D = (f.big ? clamp(380 * u, 60, 104) : clamp(250 * u, 38, 64)) * (.8 + p * .45);
        const hy = yy - (f.fol && f.fol.ko ? f.fol.ko.h * u : 0);
        if (!drawFxImg('boom', sx, hy, D, 1 - p * .6, f.rot, p * 4)) blob('#ffd54f', sx, hy, D * .4, 1 - p);
      } else {
        blob('#ffe082', sx, yy, 28 * u, a * .7);
      }
    });
  }
  const vi = vw.idx;
  for (const n of S.nums) if (!n.pos[vi]) {
    push(wrapRel(n.r.dist - camZ), n.r.x, (sx, sy, s) => {
      const u = s * K;
      n.pos[vi] = {
        sx: clamp(sx + 200 * u, 30, W - 30),
        sy: sy - n.y * u - (n.r.ko ? n.r.ko.h * u : 0) - n.k * 26,
        sz: Math.max(16, Math.min(40, 100 * u)) * (n.big ? 1.3 : 1)
      };
    });
  }
  list.sort((a, b) => b.rel - a.rel);
  for (const e of list) { const q = scr(e.c + e.x * ROADW, e.rel, 0); if (q.y > H + 400) continue; e.fn(q.x, q.y, q.s); }
  for (const n of S.nums) {
    const np = n.pos[vi];
    if (!np) continue;
    const pop = n.t < .08 ? 1.5 - n.t / .08 * .5 : 1, sz = np.sz * pop, yy = np.sy - (1 - Math.pow(1 - Math.min(1, n.t / .6), 2)) * 34;
    g.globalAlpha = clamp(1 - (n.t - .5) * 2.5, 0, 1); g.font = sz + 'px ' + FONT; g.textAlign = 'center'; g.lineJoin = 'round';
    g.lineWidth = 5; g.strokeStyle = '#2a0a06'; g.strokeText(n.txt, np.sx, yy); g.fillStyle = n.col; g.fillText(n.txt, np.sx, yy); g.globalAlpha = 1;
  }
}

// ================= 放大招誇張定格特寫 =================
function drawSpCut(vw) {
  const c = vw && vw.spCut;
  if (!c) return;
  const p = clamp(c.t / c.dur, 0, 1);
  const pop = p < .18 ? lerp(.4, 1.32, p / .18) : p < .82 ? lerp(1.32, 1.18, (p - .18) / .64) : lerp(1.18, 1.55, (p - .82) / .18);
  const alpha = p > .88 ? (1 - p) / .12 : 1;

  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = 'rgba(12, 6, 22, 0.65)';
  g.fillRect(0, 0, W, H);

  g.strokeStyle = 'rgba(255, 224, 102, 0.55)';
  g.lineWidth = 4.5;
  for (let i = 0; i < 28; i++) {
    const ang = (i / 28) * Math.PI * 2 + c.t * 3.2;
    const r1 = 110 + (i % 3) * 32;
    const r2 = 490;
    g.beginPath();
    g.moveTo(W / 2 + Math.cos(ang) * r1, H * 0.56 + Math.sin(ang) * r1);
    g.lineTo(W / 2 + Math.cos(ang) * r2, H * 0.56 + Math.sin(ang) * r2);
    g.stroke();
  }

  const fr = F(c.r.key, 'sp2', 'sp1', 'sp0', 'ar2', 'r0');
  if (fr) {
    const targetH = 620 * pop;
    const sc = targetH / fr.h;
    drawFrame(fr, W / 2, H * 0.84, sc, false, Math.sin(c.t * 34) * 0.055, 1);
  }

  txt('★ 絕招發動！' + c.r.name + ' ★', W / 2, 214, 40, '#ffe066', 'center', 8);
  txt(c.r.d.sp.label, W / 2, 260, 32, '#ff80c8', 'center', 6);
  g.restore();
}

// ================= HUD =================
function panel(x, y, w, h) { g.fillStyle = '#1a1020d9'; g.strokeStyle = '#2a0a06'; g.lineWidth = 3; g.beginPath(); g.roundRect(x, y, w, h, 10); g.fill(); g.stroke(); }
function txt(t, x, y, size, col, align, stroke) { const sm = size < 24; g.font = size + 'px ' + (sm ? FONT_S : FONT); g.textAlign = align || 'left'; g.lineJoin = 'round'; g.lineWidth = stroke == null ? (sm ? Math.max(2.5, size * .2) : Math.max(4, size * .2)) : sm ? Math.min(stroke, 3) : stroke; g.strokeStyle = '#2a0a06'; if (g.lineWidth > 0 && stroke !== 0) g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); }
function bar(x, y, w, h, v, c, label) {
  g.fillStyle = '#000'; g.fillRect(x - 2, y - 2, w + 4, h + 4); g.fillStyle = '#3a2f3f'; g.fillRect(x, y, w, h);
  g.fillStyle = c; g.fillRect(x, y, w * clamp(v, 0, 1), h);
  if (label) txt(label, x + 5, y + h - 2, h - 1, '#fff', 'left', 3);
}
function drawHUD(vw) {
  const me = vw.me, order = rankOrder(), place = order.indexOf(me) + 1, total = S.R.length;
  const pPort = IMG['port_' + me.key];
  panel(8, 8, 252, 128);
  if (pPort) { g.imageSmoothingEnabled = true; g.drawImage(pPort, 16, 16, 58, 58); g.strokeStyle = mode2P ? (vw.idx === 0 ? '#4fc3f7' : '#ff70a6') : '#2a0a06'; g.lineWidth = 3; g.strokeRect(16, 16, 58, 58); }
  const titleName = mode2P ? (vw.idx === 0 ? '1P ' : '2P ') + me.name : me.name;
  txt(titleName, 82, 34, 18, mode2P ? (vw.idx === 0 ? '#7fe0ff' : '#ff9ad5') : me.col);
  bar(82, 42, 168, 14, me.hp / me.hpMax, me.hp / me.hpMax < .3 ? '#ff5252' : '#e53935', '血 ' + Math.max(0, Math.ceil(me.hp)) + '/' + me.hpMax);
  bar(82, 62, 168, 12, me.stam / 100, me.tired ? '#9e9e9e' : '#29b6f6', me.tired ? '累了…' : '體力');
  const full = me.gauge >= 100 && !me.sp;
  bar(16, 82, 234, 15, me.gauge / 100, full ? '#ff4fa3' : '#ff80c8', full ? '絕招 OK！' : '絕招・' + me.d.sp.label + ' ' + Math.floor(me.gauge) + '%');

  if (vw.gaugePop && vw.gaugePop.t < 0.75) {
    const gp = vw.gaugePop, a = 1 - gp.t / 0.75;
    g.save(); g.globalAlpha = clamp(a, 0, 1);
    txt('+' + gp.v + '%', 256, 95 - gp.t * 26, 18, '#ff9be0', 'left', 4);
    g.restore();
  }

  txt('圈 ' + Math.min(LAPS, Math.floor(me.dist / LEN) + 1) + '/' + LAPS, 16, 124, 17, '#fff');
  txt('⏱ ' + fmtT(S.t), 92, 124, 17, '#fff');
  txt('擊破 ' + me.kos, 176, 124, 17, '#ffd23f');
  panel(8, 142, 160, 46); txt('第 ' + place + ' / ' + total + ' 名', 18, 172, 24, '#ffd23f');

  if (vw.target && vw.targetT > 0 && vw.target.hp > 0) {
    const tg = vw.target, tPort = IMG['port_' + tg.key];
    panel(8, 196, 198, 56);
    if (tPort) {
      g.imageSmoothingEnabled = true;
      g.drawImage(tPort, 14, 202, 44, 44);
      g.strokeStyle = '#2a0a06'; g.lineWidth = 2; g.strokeRect(14, 202, 44, 44);
    }
    const tgName = tg.isPlayer ? (tg.pIdx + 1) + 'P ' + tg.name : tg.name;
    txt(tgName, 64, 220, 15, tg.col || '#fff', 'left', 3);
    bar(64, 228, 134, 13, tg.hp / tg.hpMax, tg.type === 'boss' ? '#ff1744' : '#ff9100', Math.max(0, Math.ceil(tg.hp)) + '/' + tg.hpMax);
  }

  panel(W / 2 - 4, 8, 86, 40); txt(String(me.pts), W / 2 + 39, 36, 22, '#ffd23f', 'center');
  panel(W - 194, 56, 186, 156);
  txt(String(Math.round(me.speed / 330)), W - 158, 96, 30, '#fff', 'center'); txt('km/h', W - 158, 114, 12, '#ccc', 'center', 2);
  const mx = W - 124, my = 66, mw = 106, mh = 136;
  g.strokeStyle = '#2a0a06'; g.lineWidth = 12; trackPath(mx, my, mw, mh); g.stroke();
  g.strokeStyle = '#b0463a'; g.lineWidth = 8; trackPath(mx, my, mw, mh); g.stroke();
  for (const r of S.R) {
    const p = mapPos(r.dist, mx, my, mw, mh);
    const isSelf = r === me;
    const rad = isSelf ? 6 : r.isPlayer ? 5.5 : r.type === 'boss' ? 5 : r.type === 'minion' ? 2.2 : 3.6;
    g.fillStyle = isSelf ? '#fff' : r.isPlayer ? (r.pIdx === 0 ? '#29b6f6' : '#ff4fa3') : r.type === 'minion' ? '#b9a5e0' : r.col;
    g.beginPath(); g.arc(p.x, p.y, rad, 0, 7); g.fill();
  }

  if (vw.feed && vw.feed.length) {
    vw.feed.forEach((f, idx) => {
      const fy = 224 + idx * 36 - (f.t < 0.15 ? (0.15 - f.t) * 55 : 0);
      const a = f.life < 0.5 ? f.life / 0.5 : 1;
      g.save(); g.globalAlpha = clamp(a, 0, 1);
      panel(W - 204, fy, 196, 30);
      g.fillStyle = f.tagCol || '#e53935';
      g.beginPath(); g.roundRect(W - 198, fy + 5, 48, 20, 5); g.fill();
      txt(f.tag, W - 174, fy + 19, 11, '#fff', 'center', 2);
      txt(f.name, W - 144, fy + 20, 13, '#fff', 'left', 2.5);
      if (f.pts) txt('+' + f.pts, W - 14, fy + 20, 14, '#ffd23f', 'right', 2.5);
      g.restore();
    });
  }

  if (vw.combo >= 2 && vw.comboT > 0) {
    const pop = vw.comboPop != null && vw.comboPop < 0.16 ? lerp(1.48, 1.0, vw.comboPop / 0.16) : 1;
    const a = vw.comboT < 0.4 ? vw.comboT / 0.4 : 1;
    g.save(); g.globalAlpha = clamp(a, 0, 1);
    g.translate(W / 2, 315); g.scale(pop, pop);
    txt(vw.combo + ' 連斬！', 0, 0, 48, '#ffd23f', 'center', 8);
    g.restore();
  }

  if (vw.warn) {
    const a = vw.warn.life < 0.4 ? vw.warn.life / 0.4 : 1;
    g.save(); g.globalAlpha = clamp(a, 0, 1);
    txt(vw.warn.t, W / 2, 185, 28, '#ff5252', 'center', 6);
    g.restore();
  }
  if (vw.msg && (!vw.combo || vw.combo < 2)) {
    const a = vw.msg.life < 0.4 ? vw.msg.life / 0.4 : 1;
    g.save(); g.globalAlpha = clamp(a, 0, 1);
    txt(vw.msg.t, W / 2, 285, 26, '#ffe066', 'center', 6);
    g.restore();
  }

  if (S.count > 0) txt(String(Math.ceil(S.count)), W / 2, 240, 72, '#ffd23f', 'center', 10);
  else if (S.t < 1.1) txt('開跑！', W / 2, 220, 56, '#ffe066', 'center', 10);
  if (mode2P && S.finishWait > 0 && !me.finished && S.over <= 0) {
    txt('終點倒數 ' + Math.ceil(S.finishWait) + ' 秒！', W / 2, 225, 30, '#ff80ab', 'center', 6);
  }
  if (vw.banner) {
    const b = vw.banner, p = b.t0 / 2, a = p < .1 ? p / .1 : p > .85 ? (1 - p) / .15 : 1;
    g.save(); g.globalAlpha = clamp(a, 0, 1);
    txt(b.t, W / 2, 240, 48, '#ffe066', 'center', 8);
    txt(b.sub, W / 2, 268, 17, '#fff', 'center', 4); g.restore();
  }

  const b = $('bSp' + vw.idx), pctEl = $('spPct' + vw.idx);
  if (b) { b.classList.toggle('full', full); if (pctEl) pctEl.textContent = full ? 'OK!' : Math.floor(me.gauge) + '%'; }
}

function fmtT(t) { const m = Math.floor(t / 60), s = Math.floor(t % 60); return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; }
function mapPos(dist, mx, my, mw, mh) {
  const u = (((dist % LEN) + LEN) % LEN) / SEG, r = mw / 2, L = mh - mw, cx = mx + r, cy0 = my + r;
  if (u < 150) return { x: cx + r, y: cy0 + L / 2 - (u / 150) * L / 2 };
  if (u < 450) { const a = -(u - 150) / 300 * Math.PI; return { x: cx + Math.cos(a) * r, y: cy0 + Math.sin(a) * r }; }
  if (u < 750) return { x: cx - r, y: cy0 + (u - 450) / 300 * L };
  if (u < 1050) { const a = Math.PI - (u - 750) / 300 * Math.PI; return { x: cx + Math.cos(a) * r, y: cy0 + L + Math.sin(a) * r }; }
  return { x: cx + r, y: cy0 + L - (u - 1050) / 150 * L / 2 };
}
function trackPath(mx, my, mw, mh) { const r = mw / 2; g.beginPath(); g.moveTo(mx + mw, my + mh - r); g.lineTo(mx + mw, my + r); g.arc(mx + r, my + r, r, 0, Math.PI, true); g.lineTo(mx, my + mh - r); g.arc(mx + r, my + mh - r, r, Math.PI, 0, true); g.closePath(); }
function rankOrder() { return S.placeOrder.concat(S.R.filter(r => !r.finished).sort((a, b) => b.dist - a.dist)); }

function renderView(vw, offX) {
  g.save();
  g.beginPath();
  g.rect(offX, 0, W, H);
  g.clip();
  const sh = vw.shake > 0 ? vw.shake * 22 : 0;
  const pk = Math.exp(-vw.punchT * 14) * Math.cos(vw.punchT * 34);
  const z = 1 + vw.zoomP;
  g.setTransform(z, 0, 0, z, offX + W / 2 * (1 - z) + rnd(-sh, sh) + vw.punchX * pk, 640 * (1 - z) + rnd(-sh, sh) + vw.punchY * pk);
  computeSegs(vw);
  drawBg(vw);
  drawRoad();
  drawEntities(vw);
  g.setTransform(1, 0, 0, 1, offX, 0);
  if (vw.flash > 0) { g.fillStyle = 'rgba(255,240,250,' + Math.min(.6, vw.flash * 2) + ')'; g.fillRect(0, 0, W, H); }
  if (!S.demo) {
    drawHUD(vw);
    drawSpCut(vw);
  }
  g.restore();
}

function drawCenterDivider() {
  const cx = W + GAP / 2;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  const bg = g.createLinearGradient(W, 0, W + GAP, H);
  bg.addColorStop(0, '#181026');
  bg.addColorStop(0.5, '#241538');
  bg.addColorStop(1, '#140c1f');
  g.fillStyle = bg;
  g.fillRect(W, 0, GAP, H);

  // 左右邊框：1P 側藍色光條、2P 側粉色光條
  g.fillStyle = '#2a0a06';
  g.fillRect(W, 0, 6, H);
  g.fillRect(W + GAP - 6, 0, 6, H);
  g.fillStyle = '#4fc3f7';
  g.fillRect(W + 1, 0, 3, H);
  g.fillStyle = '#ff70a6';
  g.fillRect(W + GAP - 4, 0, 3, H);

  // 頂部預留給 🔊 / ❚❚ 按鈕，下方顯示模式與即時戰況
  const tag = pvpMode ? '⚔️ 對戰模式' : '🤝 合作競速';
  panel(W + 18, 76, GAP - 36, 40);
  txt(tag, cx, 103, 19, pvpMode ? '#ff80ab' : '#80ffb4', 'center', 3);

  const p0 = S.players[0], p1 = S.players[1];
  if (p0 && p1) {
    const order = rankOrder();
    const r0 = order.indexOf(p0) + 1, r1 = order.indexOf(p1) + 1;

    // 1P 戰況卡
    panel(W + 18, 160, GAP - 36, 152);
    g.strokeStyle = '#4fc3f7'; g.lineWidth = 3;
    g.beginPath(); g.roundRect(W + 18, 160, GAP - 36, 152, 10); g.stroke();
    txt('◀ 1P ' + p0.name, cx, 192, 20, '#7fe0ff', 'center', 4);
    txt('第 ' + r0 + ' 名', cx, 234, 30, '#ffd23f', 'center', 5);
    txt('分數 ' + p0.pts, cx, 268, 19, '#fff', 'center', 3);
    txt('擊破 ' + p0.kos + ' 人', cx, 296, 17, '#b3e5fc', 'center', 3);

    // 中央 VS / 合作徽章
    txt(pvpMode ? 'VS' : 'GO!', cx, 386, 52, '#ffd23f', 'center', 8);

    // 2P 戰況卡
    panel(W + 18, 424, GAP - 36, 152);
    g.strokeStyle = '#ff70a6'; g.lineWidth = 3;
    g.beginPath(); g.roundRect(W + 18, 424, GAP - 36, 152, 10); g.stroke();
    txt('2P ' + p1.name + ' ▶', cx, 456, 20, '#ff9ad5', 'center', 4);
    txt('第 ' + r1 + ' 名', cx, 498, 30, '#ffd23f', 'center', 5);
    txt('分數 ' + p1.pts, cx, 532, 19, '#fff', 'center', 3);
    txt('擊破 ' + p1.kos + ' 人', cx, 560, 17, '#f8bbd0', 'center', 3);

    // 底部防誤觸分隔提示
    panel(W + 22, 650, GAP - 44, 118);
    txt('🌻 向日葵班', cx, 690, 21, '#ffd23f', 'center', 4);
    txt('大亂鬥', cx, 722, 24, '#ff8a65', 'center', 4);
    txt('1P ◀　▶ 2P', cx, 752, 15, '#cbbfe0', 'center', 2.5);
  }
  g.restore();
}

function render() {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, cv.width, cv.height);
  if (mode2P && S.views.length > 1 && !S.demo) {
    renderView(S.views[0], 0);
    renderView(S.views[1], W + GAP);
    drawCenterDivider();
  } else {
    renderView(S.views[0], 0);
    if (cv.width > W && S.demo) {
      renderView(S.views[0], W + GAP);
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#140c1f';
      g.fillRect(W, 0, GAP, H);
      g.restore();
    }
  }
}

function startDemo() {
  OBS = [];
  const R = HEROES.concat(['rhino', 'typhoon', 'virus', 'president']).map((k, i) => makeRunner(k, false, i % LANES, 500 + i * 450, -1));
  for (let i = 0; i < 12; i++) R.push(makeRunner('minion', false, i % LANES, rnd(300, 6000), -1));
  const me = makeRunner('witch', false, 2, 0, -1); R.push(me);
  const vw = makeView(me, 0);
  S = { R, players: [me], me, views: [vw], t: 0, count: 0, fx: [], proj: [], nums: [], placeOrder: [], demo: true };
}
function updateDemo(dt) {
  S.t += dt;
  for (const r of S.R) { r.speed = 5200 + (r === S.me ? 0 : (r.cruise % 7) * 60); r.dist += r.speed * dt; r.anim += dt * (2 + r.speed / 900); }
  S.views[0].bgOff += segAt(Math.floor(S.me.dist / SEG)).curve * S.me.speed * dt * .0012;
}

// ================= 畫面流程 =================
function showResult() {
  S.resultShown = true;
  clearInputs();
  closeAllQuizzes();
  const order = rankOrder();
  let head = '';
  let duelHtml = '';
  if (!mode2P) {
    const me = S.players[0], place = order.indexOf(me) + 1;
    music(place <= 3 ? 'victory' : 'defeat');
    head = place === 1 ? '🏆 第一名！' : place <= 3 ? '第 ' + place + ' 名！好棒！' : '第 ' + place + ' 名…再接再厲！';
  } else {
    const p0 = S.players[0], p1 = S.players[1];
    const r0 = order.indexOf(p0) + 1, r1 = order.indexOf(p1) + 1;
    music(Math.min(r0, r1) <= 3 ? 'victory' : 'defeat');
    let winTxt = '🤝 勢均力敵・平手！';
    if (r0 < r1) winTxt = '🏆 1P ' + p0.name + ' 獲勝！';
    else if (r1 < r0) winTxt = '🏆 2P ' + p1.name + ' 獲勝！';
    else if (p0.pts > p1.pts) winTxt = '🏆 1P ' + p0.name + ' 高分勝出！';
    else if (p1.pts > p0.pts) winTxt = '🏆 2P ' + p1.name + ' 高分勝出！';
    head = winTxt;
    const modeLabel = pvpMode ? '⚔️ 雙人對戰模式' : '🤝 雙人合作競速';
    duelHtml = `
      <div style="margin-bottom:8px;color:#ffe066;font-size:18px">${modeLabel}</div>
      <div class="duel-box">
        <div class="duel-card p1">
          <div class="dt" style="color:#7fe0ff">1P ${p0.name}（第 ${r0} 名）</div>
          分數 ${p0.pts}　擊破 ${p0.kos}<br>最高 ${S.views[0].bestCombo} 連斬　被擊倒 ${p0.downs} 次
        </div>
        <div class="duel-card p2">
          <div class="dt" style="color:#ff9ad5">2P ${p1.name}（第 ${r1} 名）</div>
          分數 ${p1.pts}　擊破 ${p1.kos}<br>最高 ${S.views[1].bestCombo} 連斬　被擊倒 ${p1.downs} 次
        </div>
      </div>`;
  }
  $('resT').textContent = head;
  const notable = order.filter(r => r.isPlayer || r.isHero || r.type === 'boss' || r.type === 'kaijin');
  const others = order.filter(r => !notable.includes(r) && (r.type !== 'minion' || r.finished));
  const boardList = notable.concat(others).slice(0, 12);
  let rows = '';
  boardList.forEach(r => {
    const rankNo = order.indexOf(r) + 1;
    const tag = r.isPlayer ? (mode2P ? (r.pIdx === 0 ? '[1P] ' : '[2P] ') : '★ ') : r.type === 'boss' ? '👑 ' : r.type === 'kaijin' ? '⚡ ' : r.isHero ? '★ ' : '';
    const cls = r.isPlayer ? (mode2P ? (r.pIdx === 0 ? 'p1' : 'p2') : 'me') : '';
    rows += `<tr class="${cls}"><td>${rankNo}</td><td>${tag}${r.name}</td><td>${r.finished ? fmtT(r.finishT) : '還在跑'}</td><td>擊破 ${r.kos}</td><td>${r.pts} 分</td></tr>`;
  });
  const soloFoot = !mode2P ? `<div style="margin-top:10px;color:#ffd23f">分數 ${S.players[0].pts}　擊破 ${S.players[0].kos}　最高 ${S.views[0].bestCombo} 連斬<br>被擊倒 ${S.players[0].downs} 次</div>` : '';
  $('resBody').innerHTML = `${duelHtml}<table>${rows}</table>${soloFoot}`;
  $('result').classList.add('on'); $('ctl').classList.remove('on');
  state = 'result';
  fit();
}

const HERO_SEL_SFX = { witch: ['broom', 1.9], principal: ['laser', 1.75], editor: ['water', 1.9], coach: ['spray', 2.0] };
function updateModeUI() {
  $('mPvp').classList.toggle('on', pvpMode);
  $('mCoop').classList.toggle('on', !pvpMode);
  const hasM = typeof QUIZ_BANK !== 'undefined' && Array.isArray(QUIZ_BANK.math) && QUIZ_BANK.math.length > 0;
  const hasC = typeof QUIZ_BANK !== 'undefined' && Array.isArray(QUIZ_BANK.chinese) && QUIZ_BANK.chinese.length > 0;
  $('qMath').style.display = hasM ? '' : 'none';
  $('qChi').style.display = hasC ? '' : 'none';
  $('qAll').style.display = (hasM && hasC) ? '' : 'none';
  if (quizMode === 'chinese' && !hasC) quizMode = hasM ? 'math' : 'off';
  if (quizMode === 'all' && !(hasM && hasC)) quizMode = hasM ? 'math' : hasC ? 'chinese' : 'off';
  $('qMath').classList.toggle('on', quizMode === 'math');
  $('qChi').classList.toggle('on', quizMode === 'chinese');
  $('qAll').classList.toggle('on', quizMode === 'all');
  $('qOff').classList.toggle('on', quizMode === 'off');
}
function buildSelectFor(pIdx) {
  const box = $('cards' + pIdx);
  box.innerHTML = '';
  const selClass = mode2P ? (pIdx === 0 ? 'sel1' : 'sel2') : 'sel';
  for (const k of HEROES) {
    const h = CH[k], d = document.createElement('div');
    d.className = 'card' + (k === heroSel[pIdx] ? ' ' + selClass : '');
    d.innerHTML = `<img src="${(IMG['port_' + k] || {}).src || h.port}"><div class="nm pop">${h.name}</div><div class="mv">${h.desc}</div>`;
    d.onclick = () => {
      heroSel[pIdx] = k; duckMusic(.6); sfx('click', 1.4);
      const hs = HERO_SEL_SFX[k]; if (hs) sfx(hs[0], hs[1], 1.05);
      box.querySelectorAll('.card').forEach(c => c.classList.remove('sel', 'sel1', 'sel2'));
      d.classList.add(selClass);
    };
    box.appendChild(d);
  }
}
function buildSelect() {
  $('selTitle').textContent = mode2P ? '雙人大屏・請各自選擇選手！' : '向日葵戰隊出動！';
  $('modeBar').classList.toggle('on', mode2P);
  $('badge0').style.display = mode2P ? 'inline-block' : 'none';
  $('selP1').style.display = mode2P ? 'block' : 'none';
  updateModeUI();
  buildSelectFor(0);
  if (mode2P) buildSelectFor(1);
}
function openSelect(is2P, isPvp) {
  closeAllQuizzes();
  mode2P = is2P;
  if (isPvp != null) pvpMode = isPvp;
  duckMusic(.5); sfx('star', 1.5);
  $('title').classList.remove('on');
  $('result').classList.remove('on');
  $('pause').classList.remove('on');
  $('ctl').classList.remove('on');
  S = null; state = 'select'; paused = false;
  $('select').classList.add('on');
  buildSelect();
  fit();
  if (!musicEl || curMusic !== 'title') music('title');
}
function toTitle() {
  clearInputs();
  closeAllQuizzes();
  sfx('click', 1.35);
  $('select').classList.remove('on');
  $('result').classList.remove('on');
  $('pause').classList.remove('on');
  $('ctl').classList.remove('on');
  S = null; state = 'title'; paused = false; mode2P = false;
  $('title').classList.add('on');
  fit();
  if (!musicEl || curMusic !== 'title') music('title');
}
function go() {
  sfx('lap_bell', 1.45);
  $('select').classList.remove('on');
  $('result').classList.remove('on');
  $('ctl').classList.add('on');
  startRace();
}
function toSelect() { openSelect(mode2P, pvpMode); }

$('bStart1P').onclick = () => openSelect(false, false);
$('bStart2PVs').onclick = () => openSelect(true, true);
$('bStart2PCoop').onclick = () => openSelect(true, false);
$('mPvp').onclick = () => { pvpMode = true; sfx('click', 1.2); updateModeUI(); };
$('mCoop').onclick = () => { pvpMode = false; sfx('click', 1.2); updateModeUI(); };
$('qMath').onclick = () => { quizMode = 'math'; sfx('click', 1.2); updateModeUI(); };
$('qChi').onclick = () => { quizMode = 'chinese'; sfx('click', 1.2); updateModeUI(); };
$('qAll').onclick = () => { quizMode = 'all'; sfx('click', 1.2); updateModeUI(); };
$('qOff').onclick = () => { quizMode = 'off'; sfx('click', 1.2); updateModeUI(); };
$('bGo').onclick = go;
$('bBackTitle').onclick = toTitle;
$('bAgain').onclick = go;
$('bSel').onclick = toSelect;
$('bResHome').onclick = toTitle;
$('bPause').onclick = () => { if (state !== 'race') return; clearInputs(); paused = true; $('pause').classList.add('on'); if (musicEl) musicEl.pause(); };
$('bResume').onclick = () => { paused = false; $('pause').classList.remove('on'); if (musicEl && !muted) { musicEl.play().catch(() => { if (audioUnlocked && curMusic) startSynthMusic(curMusic); }); } };
$('bQuit').onclick = toSelect;
$('bHome').onclick = toTitle;
$('bMute').onclick = () => {
  muted = !muted;
  $('bMute').textContent = muted ? '🔇' : '🔊';
  if (muted) { stopSynthMusic(); if (musicEl) musicEl.pause(); }
  else { music(curMusic); }
};

function curW() { return mode2P && state !== 'title' ? W * 2 + GAP : W; }
function fit() {
  const cw = curW(), wrap = $('wrap');
  wrap.classList.toggle('two', cw > W);
  wrap.style.width = cw + 'px';
  wrap.style.height = H + 'px';
  if (cv.width !== cw) { cv.width = cw; cv.style.width = cw + 'px'; }
  const s = Math.min(innerWidth / cw, innerHeight / H);
  wrap.style.transform = `translate(-50%,-50%) scale(${s})`;
}
addEventListener('resize', fit); fit();

// ================= 主迴圈 =================
let last = performance.now();
function loop(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  try {
    if (GPRESSED.esc && state === 'race') (paused ? $('bResume') : $('bPause')).onclick();
    if (GPRESSED.mute) $('bMute').onclick();
    if (state === 'race' && S && !S.demo) { if (!paused) update(dt); render(); }
    else if (state === 'result' && S) {
      for (const r of S.R) updateRunner(r, dt, r.isPlayer ? { up: false, down: false, steer: 0 } : aiInput(r, dt));
      for (const vw of S.views) vw.camX = lerp(vw.camX, vw.me.x * ROADW, .1);
      render();
    }
    else { if (!S || !S.demo) startDemo(); updateDemo(dt); render(); }
  } catch (e) { console.error(e); }
  for (const k in GPRESSED) GPRESSED[k] = false;
  for (let p = 0; p < 2; p++) for (const k in PPRESSED[p]) PPRESSED[p][k] = false;
  requestAnimationFrame(loop);
}

const PORTS = {
  minion: 'img/p_minion.png', rhino: 'img/p_rhino.png', typhoon: 'img/p_typhoon.png', virus: 'img/p_virus.png', president: 'img/p_shacho.png',
  witch: 'img/p_witch.png', principal: 'img/p_principal.png', editor: 'img/p_editor.png', coach: 'img/p_coach.png'
};
loadSfx();
Promise.all([
  loadAtlas(),
  track(loadImg('bg', 'img/bg_school.jpg'), 350000), track(loadImg('bg_far', 'img/bg_far.jpg'), 150000),
  ...Object.entries(PORTS).map(([k, u]) => track(loadImg('port_' + k, u), 100000)),
]).then(() => {
  ldDone = true; clearInterval(ldTimer); $('load').style.display = 'none';
  if (!muted) {
    sfx('star', .75);
    const ctx = ensureAudioContext();
    if (ctx && ctx.state === 'running') { beep(784, .11); setTimeout(() => beep(1046, .18), 95); }
    music('title');
  }
  requestAnimationFrame(loop);
});
$('ldRetry').onclick = () => location.reload();
loadUI();
