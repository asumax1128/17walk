// ============================================================
//  ui.js — 画面・演出・CPU進行・タイマー
// ============================================================
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(n).toLocaleString('ja-JP');
const LS = {
  get(k, d) { try { const v = localStorage.getItem('seventeen_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('seventeen_' + k, JSON.stringify(v)); } catch (e) { /* noop */ } },
  del(k) { try { localStorage.removeItem('seventeen_' + k); } catch (e) { /* noop */ } },
};
const DEF_SET = { name: 'あなた', name2: 'もう一人', initMoney: 1000000, maxRounds: 10, handTime: 300, discardTime: 60, maxProposals: 3, assist: true, bgm: true, se: true, vol: 0.8, mute: false };
let SET = Object.assign({}, DEF_SET, LS.get('settings', {}));

const CHARS = {
  weak: {
    name: '蟹江 タモツ', mark: '蟹', title: '借金まみれの小心者', lvl: '弱',
    start: 'へ、へへ……お手柔らかに頼むよ……な？　な……？',
    riichi: 'り、リーチっ……！　頼む……出てくれっ……出てくれぇっ……！',
    ron: 'ロ、ロンっ……！　やった……やったぞっ……！　これで……借金がっ……！',
    hit: 'そ、そんな……嘘だっ……！　俺の金が……俺の金がぁっ……！',
    pass: 'と、通った……？　へ、へへ……心臓に悪いっ……！',
  },
  mid: {
    name: '鳴海 剛三', mark: '剛', title: '場末の雀ゴロ', lvl: '中',
    start: 'ククク……素人さんか……授業料は……高くつくぜ……',
    riichi: 'リーチ……！　さあ……踏めよ……踏んでみろよっ……！',
    ron: 'ロンっ……！　ククク……甘いんだよ……その一打がっ……！',
    hit: 'バ、バカなっ……！　その待ちは……ありえねえっ……！',
    pass: 'チッ……かわしやがった……',
  },
  strong: {
    name: '白洲 冥', mark: '冥', title: '地下卓の主', lvl: '強',
    start: '17の歩みのどこかに……死は埋まっている……。さあ……始めようか……',
    riichi: '……リーチ。……君の河は……実に正直だ……',
    ron: 'ロン……。地雷は最初から……そこに埋まっていた……',
    hit: '……ほう。……面白い。実に……面白い……',
    pass: '……読み通りだ。君は……その牌を選ぶ……',
  },
};
const SHARK = { name: '蛭間 ゲンジ', mark: '蛭', title: '金貸し' };
const DIE = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

let screen = 'title';
let G = null;                 // 対局セッション
let lobby = { err: '', busy: false, code: '' };

// ---------- 小物 ----------
function tile(t, o = {}) {
  return `<div class="tile ${o.cls || ''}"${o.act ? ` data-act="${o.act}"` : ''}${o.id != null ? ` data-id="${o.id}"` : ''} title="${tileName(t)}">${TILE_SVG[t]}${o.mark ? `<span class="mk ${o.markCls || ''}">${o.mark}</span>` : ''}</div>`;
}
const back = (cls = '') => `<div class="tile back ${cls}"></div>`;
const tilesRow = (types, cls = '') => `<div class="tiles">${types.map(t => tile(t, { cls })).join('')}</div>`;

const Narr = {
  q: [], busy: false,
  push(html, cls = '', ms = 1400, burst = false, who = 'narr') {
    if (this.q.length > 3) this.q.shift();
    this.q.push({ html, cls, ms, burst, who });
    if (!this.busy) this.next();
  },
  next() {
    const box = $('#narr');
    const it = this.q.shift();
    if (!it) { this.busy = false; box.innerHTML = ''; box.className = ''; return; }
    this.busy = true;
    box.className = it.burst ? 'burst' : '';
    box.innerHTML = `<div class="n ${it.cls}">${it.html}</div>`;
    setTimeout(() => { const n = box.firstChild; if (n) n.classList.add('out'); setTimeout(() => this.next(), 260); }, it.ms);
  },
  clear() { this.q = []; },
  dismiss() { this.q = []; const box = $('#narr'); if (box) { box.innerHTML = ''; box.className = ''; } },
};
const ZAWA_WORDS = ['ざわ……', 'ざわ……', 'ざわっ', 'ざわ……ざわ……', 'ざわ……'];
const Zawa = {
  spawn(n = 6, big = false) {
    Sound.sfx.zawa(n);
    const box = $('#zawa');
    if (!box) return;
    for (let i = 0; i < n; i++) setTimeout(() => {
      if (box.childElementCount > 24) return;
      const z = document.createElement('span');
      z.className = 'zw' + (Math.random() < .55 ? ' v' : '');
      z.textContent = ZAWA_WORDS[Math.floor(Math.random() * ZAWA_WORDS.length)];
      z.style.left = (2 + Math.random() * 82) + '%';
      z.style.top = (4 + Math.random() * 80) + '%';
      z.style.fontSize = (big ? 30 : 20) + Math.random() * (big ? 26 : 16) + 'px';
      z.style.setProperty('--r', (Math.random() * 36 - 18).toFixed(0) + 'deg');
      box.appendChild(z);
      setTimeout(() => z.remove(), 2500);
    }, i * 170 + Math.random() * 120);
  },
  sfx(text) {
    Sound.sfx.boom();
    const d = document.createElement('div');
    d.className = 'sfx'; d.textContent = text;
    d.style.left = (8 + Math.random() * 40) + '%';
    d.style.top = (10 + Math.random() * 25) + '%';
    d.style.setProperty('--r', (Math.random() * 24 - 12).toFixed(0) + 'deg');
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 1200);
  },
  warp() {
    Sound.sfx.warp();
    document.body.classList.remove('warp'); void document.body.offsetWidth;
    document.body.classList.add('warp');
    setTimeout(() => document.body.classList.remove('warp'), 2300);
  },
};
function fbErr(e) {
  const m = String(e && e.message || e);
  if (/permission/i.test(m)) return 'Firebase に書き込めない……っ！　Realtime Database のルールに games/seventeen/rooms を追加してください（README 参照）。';
  return m;
}
// ---------- ロンの劇画演出（全画面・タップで飛ばせる） ----------
const RonFX = {
  active: false, timers: [], onEnd: null,
  // ギザギザのフキダシ（viewBox 0..100）。spike が大きいほど尖る
  shape(n, spike, jag) {
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2;
      const r = i % 2 ? 50 - spike * (0.55 + Math.random() * 0.45) : 50 - Math.random() * jag;
      pts.push((50 + Math.cos(a) * r).toFixed(1) + ',' + (50 + Math.sin(a) * r).toFixed(1));
    }
    return pts.join(' ');
  },
  bubble(text, o) {
    const d = document.createElement('div');
    const black = o.kind === 'black';
    d.className = 'rb' + (o.vert === false ? ' h' : '') + (black ? ' blk' : '');
    d.style.left = o.x + '%'; d.style.top = o.y + '%';
    d.style.width = o.w + 'px'; d.style.height = o.h + 'px';
    d.style.setProperty('--r', (o.rot || 0) + 'deg');
    d.style.fontSize = o.fs + 'px';
    const outer = black
      ? `<polygon points="${this.shape(34, 15, 2)}" fill="#000"/><polygon points="${this.shape(22, 9, 2)}" transform="translate(9 9) scale(.82)" fill="#fff"/>`
      : `<polygon points="${this.shape(o.n || 14, o.spike || 7, 3)}" fill="#fff" stroke="#000" stroke-width="1.3" vector-effect="non-scaling-stroke" stroke-linejoin="miter"/>`;
    d.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none">${outer}</svg><span>${text}</span>`;
    this.box.appendChild(d);
    return d;
  },
  lightning() { // 稲妻の背景
    let b = '';
    for (let k = 0; k < 9; k++) {
      let x = Math.random() * 100, y = Math.random() * 100;
      const a = Math.random() * Math.PI * 2;
      let pts = `${x.toFixed(1)},${y.toFixed(1)}`;
      for (let i = 0; i < 12; i++) {
        x += Math.cos(a) * 4 + (Math.random() - .5) * 6; y += Math.sin(a) * 4 + (Math.random() - .5) * 6;
        pts += ` ${x.toFixed(1)},${y.toFixed(1)}`;
      }
      const [sx, sy] = pts.split(' ')[0].split(',');
      b += `<ellipse cx="${sx}" cy="${sy}" rx="${7 + Math.random() * 6}" ry="${5 + Math.random() * 4}" fill="url(#rg)"/>` +
        `<polyline points="${pts}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2.2" filter="url(#gl)"/>` +
        `<polyline points="${pts}" fill="none" stroke="#fff" stroke-width="${(.5 + Math.random() * .5).toFixed(2)}"/>`;
    }
    return `<svg class="bolt" viewBox="0 0 100 100" preserveAspectRatio="none"><defs><radialGradient id="rg"><stop offset="0" stop-color="#fff"/><stop offset=".25" stop-color="#fff" stop-opacity=".8"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><filter id="gl" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1"/></filter></defs>${b}</svg>`;
  },
  at(ms, fn) { this.timers.push(setTimeout(() => { if (this.active) fn(); }, ms)); },
  shake() { this.box.classList.remove('shk'); void this.box.offsetWidth; this.box.classList.add('shk'); },
  clearBubbles() { this.box.querySelectorAll('.rb').forEach(b => b.classList.add('gone')); },
  play(S, e, decisive, onEnd) {
    this.end(true);
    this.active = true; this.onEnd = onEnd;
    const box = this.box = document.createElement('div');
    box.id = 'ronfx';
    box.innerHTML = `<div class="bg">${this.lightning()}</div><div class="flash"></div>`;
    document.body.appendChild(box);
    box.addEventListener('pointerdown', ev => { ev.stopPropagation(); this.end(); });
    const R = S.result, w = e.p;
    const hand = S.hands[w].map(tType), win = tType(R.tile);
    const U = Math.min(1.15, Math.max(.8, Math.min(innerWidth / 560, innerHeight / 760)));
    const DOTS = '……';
    // 1. 「ロンッ……！」の叩きつけ
    Sound.sfx.ron(); this.shake();
    this.bubble(`ロンッ<br>${DOTS}！`, { x: 34, y: 30, w: 270 * U, h: 380 * U, fs: 72 * U, n: 11, spike: 9, rot: -4 });
    const tag = document.createElement('div'); tag.className = 'who'; tag.textContent = nameOf(w);
    box.appendChild(tag);
    // 2. 手牌が一枚ずつ倒れ、最後に当たり牌
    const row = document.createElement('div'); row.className = 'hand';
    row.innerHTML = hand.map((t, i) => `<span class="ft" style="animation-delay:${i * 55}ms">${tile(t)}</span>`).join('') +
      `<span class="ft win" style="animation-delay:${hand.length * 55 + 260}ms">${tile(win, { cls: 'win' })}</span>`;
    this.at(650, () => {
      box.appendChild(row);
      hand.forEach((_, i) => setTimeout(() => this.active && Sound.play('slap', { gain: .45, rate: 1.05, room: .2 }), i * 55));
      setTimeout(() => { if (!this.active) return; Sound.sfx.slap(true); Sound.sfx.boom(.8); this.shake(); }, hand.length * 55 + 260);
    });
    // 3. こだまのように重なる「ロンッ……！」
    const echo = [[74, 22, .75, 8], [62, 58, .7, -6], [20, 66, .6, 5], [84, 46, .48, -9]];
    echo.forEach(([x, y, k, r], i) => this.at(1900 + i * 230, () => {
      this.bubble(`ロンッ<br>${DOTS}！`, { x, y, w: 260 * U * k, h: 370 * U * k, fs: 68 * U * k, n: 11, spike: 9, rot: r });
      Sound.sfx.boom(.55 - i * .1);
    }));
    let t = 3000;
    if (decisive) {
      // 4. 画面が反転し、引き伸ばされた「ロォーーンッ……！」
      this.at(t, () => {
        this.clearBubbles(); box.classList.add('inv'); Sound.sfx.warp(); this.shake();
        this.bubble(`ロォーーンッ<br>${DOTS}${DOTS}！`, { x: 70, y: 40, w: 270 * U, h: 600 * U, fs: 70 * U, n: 16, spike: 6, rot: 2 });
      });
      this.at(t + 600, () => {
        Sound.sfx.boom(.7);
        this.bubble(`ロォーーンッ<br>${DOTS}${DOTS}！`, { x: 30, y: 52, w: 240 * U, h: 560 * U, fs: 62 * U, n: 16, spike: 6, rot: -3 });
      });
      t += 1700;
      this.at(t, () => { box.classList.remove('inv'); box.classList.add('lines'); this.clearBubbles(); });
    }
    // 5. 振り込んだ側の動揺
    const awa = [[20, 22, -6], [76, 18, 5], [64, 44, 3]];
    awa.forEach(([x, y, r], i) => this.at(t + i * 200, () => {
      this.bubble(`あわっ<br>${DOTS}！`, { x, y, w: 160 * U, h: 250 * U, fs: 44 * U, n: 13, spike: 5, rot: r });
      Sound.play('slap', { gain: .3, rate: .8, room: .3 });
    }));
    this.at(t + 750, () => {
      Sound.sfx.lose(); this.shake();
      this.bubble(`バカなっ<br>${DOTS}！`, { x: 30, y: 68, w: 300 * U, h: 360 * U, fs: 58 * U, kind: 'black', rot: -8 });
    });
    t += 1800;
    if (decisive) {
      // 6. 周囲の驚愕
      this.at(t, () => {
        this.clearBubbles(); Sound.sfx.boom(1); this.shake();
        this.bubble(`ありえねぇ<br>${DOTS}！`, { x: 66, y: 30, w: 320 * U, h: 400 * U, fs: 60 * U, kind: 'black', rot: 3 });
      });
      this.at(t + 550, () => {
        Sound.sfx.boom(.8);
        this.bubble(`こんな<br>ことがっ<br>${DOTS}！`, { x: 36, y: 63, w: 330 * U, h: 420 * U, fs: 56 * U, kind: 'black', rot: -4 });
      });
      t += 1900;
    }
    this.at(t, () => this.end());
  },
  end(silent) {
    this.timers.forEach(clearTimeout); this.timers = [];
    if (!this.active) return;
    this.active = false;
    const box = this.box;
    if (box) { box.classList.add('out'); setTimeout(() => box.remove(), 350); }
    const f = this.onEnd; this.onEnd = null;
    if (!silent && f) f();
  },
};
// 緊張している場面では、ときどき勝手にざわつく
function tension() {
  if (!G || !G.S || screen !== 'game' || G.mode === 'practice' || G.replaying) return 0;
  const S = G.S;
  if (G.mode === 'hot' && coverNeeded()) return 0;
  if ((S.phase === 'play' || S.phase === 'final') && (S.riichi[0] || S.riichi[1])) return S.phase === 'final' ? 3 : 2;
  if (S.phase === 'build' && G.timer && G.timer.deadline - Date.now() < 30000) return 2;
  if (S.phase === 'bet' && S.bet.offer != null && S.bet.offer >= betRange(S).max * 0.3) return 1;
  return 0;
}
setInterval(() => { const t = tension(); if (t && Math.random() < 0.35 + t * 0.15) Zawa.spawn(t); }, 2200);

function toast(msg) {
  const d = document.createElement('div');
  d.textContent = msg; $('#toast').appendChild(d);
  setTimeout(() => d.remove(), 2400);
}
function say(p, key) { // CPUのセリフ
  if (!G || G.mode !== 'cpu' || p === G.me) return;
  const C = CHARS[G.level];
  if (C && C[key]) Narr.push(`<div style="font-size:13px;letter-spacing:.1em"><small>${esc(C.name)}</small></div>「${esc(C[key])}」`, '', 2300, false, G.level);
}

// ---------- セッション ----------
function freshUI() { return { sel: [], pick: null, coverDone: null, dice: {}, diceFinal: {}, diceRolling: false, diceAuto: null, ura: {}, betAmt: null, lastViewer: 0, prac: null }; }
function cfgFromSettings(seed, names) {
  return {
    seed, names, initMoney: +SET.initMoney, maxRounds: +SET.maxRounds, handTime: +SET.handTime,
    discardTime: +SET.discardTime, maxProposals: +SET.maxProposals,
  };
}
const newSeed = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function startLocal(mode, level) {
  Narr.clear();
  const names = mode === 'cpu' ? [SET.name, CHARS[level].name] : [SET.name, SET.name2];
  G = { mode, level, me: 0, S: newMatch(cfgFromSettings(newSeed(), names)), ui: freshUI(), timer: null, cpuKey: null };
  screen = 'game';
  render();
  onEvents([{ k: 'round', round: 1 }]);
  if (mode === 'cpu') setTimeout(() => say(1, 'start'), 1700);
  scheduleCpu();
}

function startPractice() {
  Narr.clear();
  const seed = newSeed();
  const S = newMatch(cfgFromSettings(seed, [SET.name, '-']));
  const rng = makeRng(seed + ':prac');
  const w = 2 + Math.floor(rng() * 2), s = Math.floor(rng() * 17);
  S.dora = { wall: w, stack: s, ind: S.walls[w][s * 2], ura: S.walls[w][s * 2 + 1] };
  S.phase = 'build';
  G = { mode: 'practice', me: 0, S, ui: freshUI(), timer: null };
  G.ui.prac = { judged: false, cpu: null, key: seed };
  screen = 'game';
  render();
}

function viewer() {
  if (G.mode !== 'hot') return G.me;
  const S = G.S;
  switch (S.phase) {
    case 'bet': case 'dice': case 'play': case 'final': case 'loan': return actorOf(S);
    case 'build': return S.hands[0] ? 1 : 0;
    default: return G.ui.lastViewer || 0;
  }
}
const isLocal = p => G.mode === 'hot' || G.mode === 'practice' || p === G.me;
function coverKey() {
  if (G.mode !== 'hot') return null;
  const S = G.S, v = viewer();
  if (S.phase === 'build') return `b${S.round}-${v}`;
  if (S.phase === 'play' || S.phase === 'final') return `p${S.round}-${S.discards[0].length + S.discards[1].length}-${S.phase}`;
  return null;
}
function coverNeeded() { const k = coverKey(); return k && G.ui.coverDone !== k; }

// ---------- アクション送信 ----------
function send(a) {
  if (!G || !G.S) return;
  a.r = G.S.round;
  if (G.mode === 'online') {
    const k = JSON.stringify(a);
    if (G.sent === k) return;
    G.sent = k;
    Net.push(a);
    return;
  }
  commit(a, false);
}
function commit(a, replay) {
  const ev = applyAction(G.S, a);
  if (!ev) return false;
  for (const e of ev) {
    if (e.k === 'round') { G.ui.sel = []; G.ui.pick = null; G.ui.betAmt = null; }
    if (e.k === 'handset' && isLocal(e.p)) G.ui.sel = [];
    if (e.k === 'discard' || e.k === 'offer') { G.ui.pick = null; G.ui.betAmt = null; }
  }
  if (!replay) { onEvents(ev); render(); scheduleCpu(); }
  return true;
}

function nameOf(p) { return G.S.players[p].name; }
function onEvents(ev) {
  if (!G || !G.S) return;
  const S = G.S;
  const priv = p => G.mode !== 'hot' && p === G.me;  // 自分だけが知ってよい情報
  for (const e of ev) {
    switch (e.k) {
      case 'round':
        Narr.push(`第${S.round}局<small>${S.carryRound ? '持ち越しの……死闘っ……！' : '地獄の17歩……開幕っ……！'}</small>`, 'big', 1600);
        break;
      case 'offer': {
        Sound.sfx.offer();
        toast(`${nameOf(e.p)}：${fmt(e.amount)} ペリカ……！`);
        if (e.amount >= betRange(S).max * 0.3) Zawa.spawn(5);
        break;
      }
      case 'betfix':
        Sound.sfx.boom(.7);
        Narr.push(`賭け金……\n${fmt(e.amount)} ペリカっ……！\nこの一局に……金が懸かるっ……！`, '', 1900);
        Zawa.spawn(6);
        break;
      case 'dora': Sound.sfx.swish(); toast(`ドラ表示牌……${tileName(tType(e.ind))}っ……！`); break;
      case 'handset': if (e.auto && isLocal(e.p)) toast('時間切れっ……！　手牌は……自動で埋められた……'); break;
      case 'playstart':
        Sound.sfx.gong(.6);
        Narr.push('踏むか……踏ませるか……\n地獄の17歩……開始っ……！', 'vert', 1800);
        Zawa.spawn(5);
        break;
      case 'riichi':
        Sound.sfx.stinger();
        Narr.push(`リーチっ……！<small>${esc(nameOf(e.p))}</small>`, 'big', 1300); Zawa.spawn(7, true); say(e.p, 'riichi');
        break;
      case 'discard': {
        Sound.sfx.slap();
        if (e.auto && isLocal(e.p)) toast('時間切れっ……！　自動で……切らされたっ……！');
        // 相手が打牌した＝こちらの直前の打牌は通った
        const me = 1 - e.p;
        if (G.mode !== 'hot' && me === G.me && S.riichi[e.p] && S.discards[e.p].length >= 2 && S.discards[me].length) {
          const mine = tType(S.discards[me][S.discards[me].length - 1]);
          const before = S.discards[e.p].slice(0, -1).map(tType).concat(S.discards[me].slice(0, -1).map(tType));
          if (!before.includes(mine)) {
            Narr.push(['通った……っ！', '通ったっ……！\n生きてる……まだ……生きてるっ……！', 'セーフっ……！\n首の皮……一枚っ……！'][Math.floor(Math.random() * 3)], '', 1100);
            if (Math.random() < 0.4) say(e.p, 'pass');
          }
        }
        break;
      }
      case 'miss': if (priv(e.p)) { Sound.sfx.lose(); Narr.push('見逃し……っ！\nフリテンっ……！　もう……アガれないっ……！', '', 1900); Zawa.spawn(4); } break;
      case 'selffuriten': if (priv(e.p)) { Sound.sfx.lose(); Narr.push('自ら……当たり牌をっ……！\nフリテンっ……！', '', 1900); Zawa.spawn(4); } break;
      case 'final': Zawa.spawn(6, true); break;
      case 'ron': {
        const R = S.result, P = S.players;
        const decisive = P[R.loser].money <= 0 || R.notes.some(n => n.k === 'loanlost' || n.k === 'bankrupt') ||
          (S.cfg.maxRounds > 0 && S.round >= S.cfg.maxRounds && !P.some(x => x.loan));
        Narr.dismiss();
        RonFX.play(S, e, decisive, () => { if (screen === 'game') render(); say(e.p, 'ron'); say(1 - e.p, 'hit'); });
        break;
      }
      case 'draw': Sound.sfx.gong(.8); Narr.push('17打……！\n誰も……踏まなかったっ……！\n賭け金は……卓に残るっ……！', '', 2000); Zawa.spawn(4); break;
      case 'loanshark':
        Sound.sfx.lose(); Narr.push('破産……っ！\nだが……そこに……\n悪魔が囁くっ……！', 'vert', 2100); Zawa.spawn(8, true);
        Narr.push('「ククク……破産か……いい顔だ……金なら……貸してやるぜ……」', '', 2600, false, 'shark');
        break;
      case 'loan': Sound.sfx.coins(); Narr.push(`借りた……っ！\n${fmt(e.amount)} ペリカ……\n悪魔の金っ……！`, '', 1800); break;
      case 'over': Zawa.sfx('ドンッ'); Sound.sfx.gong(1); Narr.push('決着っ……！', 'big', 1600, true); if (G.mode === 'online') LS.del('room'); break;
    }
  }
}

// ---------- CPU ----------
function stateKey(S) {
  return [S.round, S.phase, S.bet ? S.bet.log.length : '', S.hands.map(h => h ? 1 : 0).join(''), S.discards[0].length, S.discards[1].length].join('|');
}
function scheduleCpu() {
  if (!G || G.mode !== 'cpu') return;
  const S = G.S, c = 1 - G.me;
  let delay;
  switch (S.phase) {
    case 'bet': if (actorOf(S) !== c) return; delay = 1000; break;
    case 'dice': if (S.first !== c || !G.ui.dice[S.round]) return; delay = 1600; break;
    case 'build': if (S.hands[c]) return; delay = 500; break;
    case 'play': case 'final': if (S.turn !== c) return; delay = 700 + Math.random() * 800; break;
    case 'loan': if (S.loanP !== c) return; delay = 2200; break;
    default: return;
  }
  const key = stateKey(S);
  if (G.cpuKey === key) return;
  G.cpuKey = key;
  const g = G;
  setTimeout(() => { if (G === g && stateKey(G.S) === key) cpuAct(c); }, delay);
}
function cpuAct(c) {
  const S = G.S, lv = G.level;
  switch (S.phase) {
    case 'bet': send(cpuBetAction(S, c, lv)); break;
    case 'dice': send({ t: 'dora', p: c, wall: 2 + Math.floor(Math.random() * 2), stack: Math.floor(Math.random() * 17) }); break;
    case 'build': send({ t: 'hand', p: c, ids: pickHand(lv, S.walls[c], tType(S.dora.ind)) }); break;
    case 'play':
      if (ronCheck(S, c).ok) send({ t: 'ron', p: c });
      else send({ t: 'discard', p: c, n: S.discards[c].length, id: chooseDiscard(S, c, lv) });
      break;
    case 'final': send(ronCheck(S, c).ok ? { t: 'ron', p: c } : { t: 'pass', p: c }); break;
    case 'loan': send({ t: 'loan', p: c, accept: true }); break;
  }
}

// ---------- 自動操作（時間切れ） ----------
function autoBuild(p) {
  const S = G.S;
  if (S.phase !== 'build' || S.hands[p]) return;
  const sel = (isLocal(p) && viewer() === p) ? G.ui.sel : [];
  send({ t: 'hand', p, ids: autoFillHand(S, p, sel), auto: true });
}
function autoPlay(p) {
  const S = G.S;
  if (S.turn !== p) return;
  if (ronCheck(S, p).ok) return send({ t: 'ron', p });
  if (S.phase === 'final') return send({ t: 'pass', p });
  if (S.phase === 'play') send({ t: 'discard', p, n: S.discards[p].length, id: chooseDiscard(S, p, 'auto'), auto: true });
}

// ---------- タイマー ----------
function timerSpec() {
  if (!G || screen !== 'game' || !G.S || G.replaying) return null;
  const S = G.S;
  if (G.mode === 'practice') {
    if (S.cfg.handTime > 0 && !G.ui.prac.judged) return { key: 'prac' + G.ui.prac.key, secs: S.cfg.handTime, fire: pracTimeUp };
    return null;
  }
  if (coverNeeded()) return null;
  const v = viewer();
  if (S.phase === 'build' && !S.hands[v] && isLocal(v) && S.cfg.handTime > 0)
    return { key: `b${S.round}-${v}`, secs: S.cfg.handTime, fire: () => autoBuild(v) };
  if ((S.phase === 'play' || S.phase === 'final') && S.turn === v && isLocal(v) && S.cfg.discardTime > 0)
    return { key: `d${S.round}-${S.discards[0].length + S.discards[1].length}-${S.phase}`, secs: S.cfg.discardTime, fire: () => autoPlay(v) };
  if (G.mode === 'online') { // 相手が切断したときの代理操作
    const o = 1 - G.me;
    if (S.phase === 'build' && !S.hands[o] && S.cfg.handTime > 0)
      return { key: `ob${S.round}`, secs: S.cfg.handTime + 20, fire: () => autoBuild(o), hidden: true };
    if ((S.phase === 'play' || S.phase === 'final') && S.turn === o && S.cfg.discardTime > 0)
      return { key: `od${S.round}-${S.discards[0].length + S.discards[1].length}-${S.phase}`, secs: S.cfg.discardTime + 15, fire: () => autoPlay(o), hidden: true };
  }
  return null;
}
const fmtTime = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function tick() {
  const sp = timerSpec();
  if (!sp) { if (G) G.timer = null; return; }
  if (!G.timer || G.timer.key !== sp.key) G.timer = { key: sp.key, deadline: Date.now() + sp.secs * 1000, fired: false, secs: sp.secs };
  const left = (G.timer.deadline - Date.now()) / 1000;
  const el = $('#timer');
  if (el && !sp.hidden) {
    el.textContent = '⏱ ' + fmtTime(left);
    el.classList.toggle('warn', left <= 10);
    const bar = $('#timebar');
    if (bar) bar.style.width = Math.max(0, left / sp.secs * 100) + '%';
  }
  const sec = Math.ceil(left);
  if (!sp.hidden && sec <= 10 && sec > 0 && G.timer.lastTick !== sec) { G.timer.lastTick = sec; if (sec <= 5) Sound.sfx.heart(.7); else Sound.sfx.tick(); }
  if (left <= 0 && !G.timer.fired) { G.timer.fired = true; sp.fire(); }
}
setInterval(tick, 250);
const timerHTML = () => {
  const sp = timerSpec();
  if (!sp || sp.hidden) return '<span class="timer muted">⏱ 無制限</span>';
  return '<span class="timer" id="timer"></span>';
};

// ============================================================
//  画面
// ============================================================
function bgmMode() {
  if (screen !== 'game' || !G || !G.S) return 'title';
  const S = G.S;
  if (G.mode === 'practice') return 'calm';
  if (S.phase === 'over') return 'title';
  if (S.phase === 'loan' || S.phase === 'result') return 'none';
  return tension() >= 2 ? 'tense' : 'calm';
}
setInterval(() => Sound.setMode(bgmMode()), 1000);
function render() {
  let h = '';
  switch (screen) {
    case 'title': h = vTitle(); break;
    case 'settings': h = vSettings(); break;
    case 'rules': h = vRules(); break;
    case 'online': h = vOnline(); break;
    case 'game': h = G.mode === 'practice' ? vPractice() : vGame(); break;
  }
  $('#app').innerHTML = h;
  Sound.setMode(bgmMode());
  tick();
}

function vTitle() {
  const room = LS.get('room', null);
  return `<div class="title-wrap">
    <div class="logo"><span class="n">17</span><span class="k">歩</span><span class="sub">地雷ゲーム</span></div>
    <div class="tagline"><span class="narration">テンパイから始まる……<br>ロンだけの麻雀っ……！<br>十七の歩みの先に……<br>地雷は……埋まっているっ……！</span></div>
  </div>
  <div class="menu">
    ${room ? `<button class="btn red" data-act="resume">対局に復帰する<small>ルーム ${esc(room.code)}</small></button>` : ''}
    <button class="btn black" data-act="go" data-to="online">オンライン対戦<small>ルームを作る・参加する</small></button>
    <div class="panel tight"><div class="cap" style="font-size:17px">CPU対戦</div>
      <div class="lvl">${['weak', 'mid', 'strong'].map(l => `<button class="btn" data-act="cpu" data-lv="${l}"><div class="emb" style="margin:0 auto 4px">${CHARS[l].mark}</div>${CHARS[l].lvl}<small style="display:block;font-size:11px;font-family:var(--serif)">${esc(CHARS[l].name)}</small></button>`).join('')}</div>
    </div>
    <button class="btn" data-act="hot">同じ端末で2人対戦<small>手番ごとに画面を隠す</small></button>
    <button class="btn" data-act="practice">手牌作り練習<small>1人で13枚を組む</small></button>
    <div class="row"><button class="btn small" data-act="mute">${SET.mute ? "🔇 音なし" : "♪ 音あり"}</button><button class="btn small" data-act="go" data-to="rules">ルール</button><button class="btn small" data-act="go" data-to="settings">設定</button></div>
  </div>`;
}

function vSettings() {
  const sel = (k, opts) => `<select data-set="${k}">${opts.map(([v, l]) => `<option value="${v}"${String(SET[k]) === String(v) ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  const fbRaw = localStorage.getItem('seventeen_fbcfg') || '';
  const fbOk = Net.config();
  return `<div class="hud"><button class="q" data-act="go" data-to="title">←</button><span>設定</span></div>
  <div class="panel form">
    <div class="cap">プレイヤー</div>
    <label>あなたの名前</label><input data-set="name" value="${esc(SET.name)}" maxlength="12">
    <label>2人対戦の相手の名前（同じ端末）</label><input data-set="name2" value="${esc(SET.name2)}" maxlength="12">
  </div>
  <div class="panel form">
    <div class="cap">対局ルール<small>ルーム作成時・CPU戦に適用</small></div>
    <label>初期の持ち金</label>${sel('initMoney', [[300000, '30万'], [500000, '50万'], [1000000, '100万（既定）'], [3000000, '300万'], [10000000, '1000万']])}
    <label>局数の上限</label>${sel('maxRounds', [[3, '3局'], [5, '5局'], [10, '10局（既定）'], [20, '20局'], [0, '無制限（破産まで）']])}
    <label>手牌作りの制限時間</label>${sel('handTime', [[180, '3分'], [300, '5分（既定）'], [600, '10分'], [0, '無制限']])}
    <label>打牌の持ち時間</label>${sel('discardTime', [[30, '30秒'], [60, '60秒（既定）'], [0, '無制限']])}
    <label>賭け金の提示回数の上限（1人あたり）</label>${sel('maxProposals', [[1, '1回'], [2, '2回'], [3, '3回（既定）'], [5, '5回']])}
    <label>アシスト表示（待ち・点数・フリテン警告）</label>${sel('assist', [['true', 'あり'], ['false', 'なし（上級者向け）']])}
  </div>
  <div class="panel form">
    <div class="cap">サウンド</div>
    <label>BGM</label>${sel('bgm', [['true', 'あり'], ['false', 'なし']])}
    <label>効果音</label>${sel('se', [['true', 'あり'], ['false', 'なし']])}
    <label>音量</label>${sel('vol', [[0.4, '小'], [0.8, '中'], [1, '大']])}
  </div>
  <div class="panel form">
    <div class="cap">Firebase<small>${fbOk ? '設定済み' : '未設定'}</small></div>
    <div class="muted">オンライン対戦用。index.html に埋め込むか、ここに firebaseConfig を貼り付ける（この端末だけに保存）。Realtime Database の databaseURL が必要。</div>
    <textarea data-fb rows="7" placeholder='const firebaseConfig = { apiKey: "...", authDomain: "...", databaseURL: "...", projectId: "..." };'>${esc(fbRaw)}</textarea>
  </div>`;
}

function vRules() {
  return `<div class="hud"><button class="q" data-act="go" data-to="title">←</button><span>ルール</span></div>
  <div class="panel rules">
    <div class="cap">17歩（地雷ゲーム）</div>
    <p class="narration">ツモは無い。相手の捨て牌でロンするだけ。<br>しかも満貫以上でなければアガれない――</p>
    <h3>1局の流れ</h3>
    <ul>
      <li><b>賭け金の交渉</b>：交互に額を提示し、相手が承諾すれば決定。提示できる回数には上限がある。</li>
      <li><b>サイコロ</b>：合計の大きい方が先攻。</li>
      <li><b>ドラ</b>：先攻が両隣のヤマから1か所を選んでめくる。その下が裏ドラ表示牌。</li>
      <li><b>手牌作り</b>：自分のヤマ34枚から13枚を選ぶ。時間切れなら足りない分は自動で補う。</li>
      <li><b>打牌</b>：残り21枚から1枚ずつ、先攻から交互に各17打。テンパイなら第1打で自動リーチ（ダブリーにはならない）。</li>
      <li><b>ロン</b>：相手の捨て牌でのみ。ロンした時点で満貫以上が確定していること（裏ドラは含めない）。</li>
      <li><b>流局</b>：互いに17打してアガリが無ければ、賭け金は卓に残り、同額を積んで次局で決着。</li>
    </ul>
    <h3>役と判定</h3>
    <ul>
      <li>役：立直・一発・河底撈魚・平和・断么九・一盃口・飜牌・対々和・三色同順・三色同刻・三暗刻・小三元・混老頭・一気通貫・混全帯么九・七対子・混一色・二盃口・純全帯么九・清一色、役満（四暗刻・四喜和・清老頭・大三元・国士無双・字一色・緑一色・九蓮宝燈）</li>
      <li>場風は東・自風は西（両者とも）。カン・流し満貫・赤ドラなし。</li>
      <li>満貫は符計算あり（子のロンで8000点以上）。切り上げ満貫なし。</li>
      <li><b>フリテン</b>：自分の当たり牌を切っていたらロンできない。当たり牌を見逃した場合（満貫に届かない当たり牌を含む）も、以後はフリテン。</li>
      <li>裏ドラはアガリ後にめくるボーナス。</li>
    </ul>
    <h3>支払い（賭け金＝1単位）</h3>
    <ul><li>満貫×1／跳満×1.5／倍満×2／三倍満×3／役満（数え役満を含む）×4／ダブル役満×8</li><li>通貨は架空のペリカ。</li></ul>
    <h3>対戦の終わり</h3>
    <ul>
      <li>どちらかが破産するか、上限の局数に達したら終了。支払いが持ち金を超えたら全額を払って破産。</li>
      <li>破産したとき、30%の確率で金貸しが現れる。初期持ち金の半分を利息2割で借りて、もう一局だけ戦える。勝てば1.2倍を返済して復活、負ければそのまま終了。</li>
    </ul>
    <h3>ヒント</h3>
    <ul>
      <li>手牌は最後まで変わらない。だから<b>第1打でリーチしなかった相手は、最後までアガれない</b>。</li>
      <li>相手の捨て牌と同じ牌（現物）は、相手がフリテンになるので安全。自分が通した牌も以後は安全。</li>
      <li>自分の当たり牌が残り21枚の中にあると、切ればフリテン。切らずに済むのは4枚まで。</li>
    </ul>
  </div>`;
}

function vOnline() {
  const cfg = Net.config();
  const head = `<div class="hud"><button class="q" data-act="go" data-to="title">←</button><span>オンライン対戦</span></div>`;
  if (!cfg) return head + `<div class="panel"><div class="cap">準備中</div>
    <p>Firebase の設定がまだありません。<code>index.html</code> の <code>FIREBASE_CONFIG</code> に貼るか、設定画面に貼り付けてください。</p>
    <button class="btn" data-act="go" data-to="settings">設定へ</button></div>`;
  const mr = +SET.maxRounds;
  return head + `
  ${lobby.err ? `<div class="warn">${esc(lobby.err)}</div>` : ''}
  <div class="panel form">
    <label>あなたの名前</label><input data-set="name" value="${esc(SET.name)}" maxlength="12">
  </div>
  <div class="panel">
    <div class="cap">ルームを作る</div>
    <div class="muted">初期 ${fmt(SET.initMoney)} ペリカ／${mr ? mr + '局' : '局数無制限'}／手牌作り ${+SET.handTime ? fmtTime(SET.handTime) : '無制限'}／打牌 ${+SET.discardTime ? SET.discardTime + '秒' : '無制限'}
      <a href="#" data-act="go" data-to="settings">変更</a></div>
    <button class="btn black block" data-act="create" ${lobby.busy ? 'disabled' : ''}>ルームを作る</button>
  </div>
  <div class="panel form">
    <div class="cap">ルームに参加</div>
    <div class="row"><input id="joinCode" data-bind="joinCode" value="${esc(lobby.code)}" placeholder="コード（5文字）" maxlength="5" style="text-transform:uppercase;font-family:var(--heavy);letter-spacing:.2em">
    <button class="btn" data-act="join" ${lobby.busy ? 'disabled' : ''}>参加</button></div>
  </div>`;
}

// ---------- 対局画面 ----------
function emb(p) {
  const S = G.S;
  if (G.mode === 'cpu' && p !== G.me) return `<div class="emb">${CHARS[G.level].mark}</div>`;
  const ch = (S.players[p].name || '?').trim().charAt(0) || '?';
  return `<div class="emb${p === G.me || G.mode === 'hot' ? ' me' : ''}">${esc(ch)}</div>`;
}
function plate(p, v) {
  const S = G.S, P = S.players[p];
  const b = [];
  if (p === v && G.mode !== 'hot') b.push('<span class="badge dark">YOU</span>');
  if (S.first === p && ['dice', 'build', 'play', 'final'].includes(S.phase)) b.push('<span class="badge">先攻</span>');
  if (S.riichi[p] && ['play', 'final', 'result'].includes(S.phase)) b.push('<span class="badge on">リーチ</span>');
  if (P.loan) b.push(`<span class="badge on">借金 ${fmt(P.loan.debt)}</span>`);
  if (G.mode === 'online' && p !== G.me && G.oppOnline === false) b.push('<span class="badge">切断中</span>');
  return `<div class="plate" style="flex:1;min-width:0">${emb(p)}<div style="min-width:0">
    <div class="nm">${esc(P.name)}</div><div class="money">${fmt(P.money)}<small> ペリカ</small></div><div>${b.join('')}</div></div></div>`;
}
function vHud(v) {
  const S = G.S, mr = S.cfg.maxRounds;
  const label = { cpu: `CPU・${CHARS[G.level] ? CHARS[G.level].lvl : ''}`, hot: '2人対戦', online: 'オンライン' }[G.mode] || '';
  return `<div class="hud"><button class="q" data-act="quit" title="中断">✕</button><button class="q" data-act="mute" title="音">${SET.mute ? "🔇" : "♪"}</button>
    <span>第${S.round}局${mr ? ' / ' + mr : ''}</span><span class="muted">${label}</span>
    <span class="pot">${S.base ? '賭け金 ' + fmt(S.base) : '賭け金 交渉中'}</span></div>
    <div class="row" style="margin-top:8px;flex-wrap:nowrap">${plate(1 - v, v)}${plate(v, v)}</div>`;
}

function vGame() {
  const S = G.S;
  if (!S) return vOnlineWait();
  if (coverNeeded()) return vCover();
  const v = viewer();
  G.ui.lastViewer = v;
  let body = '';
  switch (S.phase) {
    case 'bet': body = vBet(v); break;
    case 'dice': body = vDice(v); break;
    case 'build': body = vBuild(v); break;
    case 'play': case 'final': body = vPlay(v); break;
    case 'result': body = vResult(v); break;
    case 'loan': body = vLoan(v); break;
    case 'over': body = vOver(v); break;
  }
  const replay = G.replaying ? '<div class="info">対局データを読み込み中……</div>' : '';
  return vHud(v) + replay + body;
}

function vOnlineWait() {
  return `<div class="hud"><button class="q" data-act="quit">✕</button><span>オンライン対戦</span></div>
  <div class="panel center slash"><div class="speed"></div>
    <div class="muted">ルームコード</div><div class="code">${esc(G.code || '')}</div>
    <p class="narration">相手に……このコードを伝えろっ……！<br>……卓に着く者を……待っている……</p>
  </div>`;
}

function vCover() {
  const v = viewer();
  return `<div class="cover"><div class="emb big me">${esc(nameOf(v).charAt(0))}</div>
    <div class="narration" style="font-size:18px">${esc(nameOf(v))} の番だ……！<br>相手は……画面から目を逸らせっ……！</div>
    <button class="btn black huge" data-act="uncover">見る</button></div>`;
}

function vBet(v) {
  const S = G.S, B = S.bet, a = actorOf(S), { min, max } = betRange(S);
  const log = B.log.map(x => `<div>${esc(nameOf(x.p))}：${x.accept ? '<b>承諾</b>' : fmt(x.amount) + ' ペリカ'}</div>`).join('');
  let ctl = '';
  if (isLocal(a)) {
    const def = G.ui.betAmt != null ? G.ui.betAmt : (B.offer != null ? B.offer : Math.min(max, min * 5));
    G.ui.betAmt = def;
    const input = `<div class="row"><input id="betAmt" data-bind="betAmt" type="number" inputmode="numeric" step="1000" min="${min}" max="${max}" value="${def}" style="width:180px;font-family:var(--heavy);font-size:20px"> ペリカ</div>
      <div class="quick">${[['min', '最低'], ['-10000', '−1万'], ['+10000', '+1万'], ['+100000', '+10万'], ['half', '½'], ['dbl', '×2'], ['max', '全額']].map(([op, l]) => `<button class="btn small" data-act="betq" data-op="${op}">${l}</button>`).join('')}</div>
      <div class="muted">範囲：${fmt(min)} 〜 ${fmt(max)} ペリカ</div>`;
    if (B.offer == null) {
      ctl = `<p class="narration">${esc(nameOf(a))}……賭け金を……提示しろっ……！</p>${input}
        <button class="btn black block" data-act="betoffer">この額を提示する（残り${B.left[a]}回）</button>`;
    } else {
      ctl = `<p class="narration">${esc(nameOf(B.by))} の提示……っ！</p><div class="amount">${fmt(B.offer)} ペリカ</div>
        <button class="btn red block" data-act="betaccept">承諾する</button>
        ${B.left[a] > 0 ? `<hr style="border:none;border-top:2px dashed #111"><div class="muted">または対案を出す</div>${input}
        <button class="btn block" data-act="betoffer">対案を出す（残り${B.left[a]}回）</button>` : '<div class="warn">対案の権利は……もう無いっ……！　呑むしかないっ……！</div>'}`;
    }
  } else {
    ctl = `<p class="narration">${esc(nameOf(a))} が……考えている……<span class="zawa-in">ざわ……</span></p>${B.offer != null ? `<div class="amount">${fmt(B.offer)} ペリカ</div><div class="muted">あなたの提示に返答待ち</div>` : ''}`;
  }
  return `<div class="panel"><div class="cap">賭け金の交渉っ……！<small>満貫1回分＝この額</small></div>
    ${log ? `<div class="betlog">${log}</div>` : ''}${ctl}
    <div class="muted" style="margin-top:10px">支払い：満貫×1／跳満×1.5／倍満×2／三倍満×3／役満×4／ダブル役満×8</div></div>`;
}

function diceAreas() {
  const el = $('#tray');
  const w = el ? el.clientWidth : 340, h = el ? el.clientHeight : 300;
  return [{ x0: 8, y0: 8, w: w - 16, h: h / 2 - 12 }, { x0: 8, y0: h / 2 + 4, w: w - 16, h: h / 2 - 12 }];
}
function throwDice() {
  if (!G || !G.S || G.S.phase !== 'dice') return;
  const S = G.S, r = S.round;
  if (G.ui.dice[r] || G.ui.diceRolling) return;
  clearTimeout(G.ui.diceAuto); G.ui.diceAuto = null;
  G.ui.diceRolling = true;
  Narr.dismiss();
  const v = viewer();
  render();
  const [top, bottom] = diceAreas();
  const g = G;
  DieFX.roll([
    { ids: ['d-t0', 'd-t1'], faces: S.dice[1 - v], area: top, from: 'top' },
    { ids: ['d-b0', 'd-b1'], faces: S.dice[v], area: bottom, from: 'bottom' },
  ], finals => {
    if (G !== g) return;
    g.ui.diceFinal[r] = { v, pos: finals };
    g.ui.dice[r] = true; g.ui.diceRolling = false;
    const d = Math.abs(S.dice[0][0] + S.dice[0][1] - S.dice[1][0] - S.dice[1][1]);
    if (d <= 2) Zawa.spawn(5);
    if (screen === 'game' && G.S.phase === 'dice') render();
    scheduleCpu();
  });
}
function vDice(v) {
  const S = G.S, r = S.round, rolled = G.ui.dice[r], rolling = G.ui.diceRolling;
  if (!rolled && !rolling && !G.ui.diceAuto) {
    const g = G;
    G.ui.diceAuto = setTimeout(() => { if (G === g) { g.ui.diceAuto = null; throwDice(); } }, 8000);
  }
  const fin = G.ui.diceFinal[r];
  const top = fin && fin.v === v ? fin.pos[0] : null, bot = fin && fin.v === v ? fin.pos[1] : null;
  const sum = p => S.dice[p][0] + S.dice[p][1];
  const label = (p, pos) => `<div class="tlabel ${pos}">${esc(nameOf(p))}${rolled ? `<b>${sum(p)}</b>` : ''}</div>`;
  const tray = `<div class="tray" id="tray">
    <div class="tdiv"></div>${label(1 - v, 'top')}${label(v, 'bot')}
    ${DieFX.dieHTML('d-t0', top && top[0])}${DieFX.dieHTML('d-t1', top && top[1])}
    ${DieFX.dieHTML('d-b0', bot && bot[0])}${DieFX.dieHTML('d-b1', bot && bot[1])}
  </div>`;
  let ctl = '';
  if (!rolled && !rolling) {
    ctl = `<button class="btn black block shakebtn" data-act="throw" data-shake>サイコロを振るっ……！</button>
      <div class="muted center">長押しで手の中で振り、離すと投げる（8秒で自動）</div>`;
  } else if (rolling) {
    ctl = `<div class="center"><span class="narration">転がる……っ！<span class="zawa-in">ざわ……</span></span></div>`;
  } else if (S.first === v && isLocal(v)) {
    ctl = `<div class="narration">先攻……${esc(nameOf(S.first))}っ……！</div>
      <div class="cap" style="margin-top:14px">ドラ表示牌を……めくれっ……！<small>両隣のヤマから1か所</small></div>
      ${[2, 3].map(w => `<div class="muted">${w === 2 ? '左' : '右'}のヤマ</div><div class="wallrow">${[...Array(17).keys()].map(s => `<button class="stack" data-act="dora" data-w="${w}" data-s="${s}" aria-label="${w === 2 ? '左' : '右'}${s + 1}">${back()}${back()}</button>`).join('')}</div>`).join('')}
      <div class="muted">上の牌がドラ表示牌、その下が裏ドラ表示牌になる。</div>`;
  } else ctl = `<div class="narration">先攻……${esc(nameOf(S.first))}っ……！</div><p class="narration">${esc(nameOf(S.first))} がドラ表示牌を……選んでいる……</p>`;
  return `<div class="panel"><div class="cap">先攻・後攻<small>出目の合計が大きい方が先攻</small></div>
    ${S.carryRound ? `<div class="info">前局は流局。賭け金 <b>${fmt(S.base / 2)}</b> に同額を積み、この局は <b>${fmt(S.base)}</b> ペリカの勝負。</div>` : ''}
    ${tray}<div style="text-align:left">${ctl}</div></div>`;
}

function doraHTML(showUra) {
  const S = G.S;
  if (!S.dora) return '';
  return `<div class="row"><span class="muted">ドラ表示</span>${tile(tType(S.dora.ind), { cls: 's' })}
    ${showUra === undefined ? '' : `<span class="muted">裏</span>${showUra ? tile(tType(S.dora.ura), { cls: 's flip' }) : back('s')}`}
    <span class="muted">→ ドラ ${tileName(doraOf(tType(S.dora.ind)))}</span></div>`;
}

// 手牌分析（アシスト）
function anaHTML(ids, wallIds, opts = {}) {
  const S = G.S;
  if (ids.length < 13) return `<div class="info">あと <b>${13 - ids.length}</b> 枚選ぶ</div>`;
  const types = ids.map(tType);
  const wc = countsOf(wallIds.map(tType));
  const c = evaluateHand(types, wc, [tType(S.dora.ind)]);
  if (!c) return `<div class="warn"><b>ノーテン</b>――リーチはつかず、この局はアガれない。守りに徹する手だ。</div>`;
  const rows = c.waits.map(w => `<tr><td>${tile(w.t, { cls: 'xs' })}</td>
    <td>${w.r ? fmtScore(w.r) : '役なし'}${opts.detail && w.r ? `<div class="muted">${w.r.yaku.map(y => y[0] + (typeof y[1] === 'number' ? y[1] : '')).join('・')}${w.r.fu && !w.r.yakuman ? '／' + w.r.fu + '符' : ''}</div>` : ''}</td>
    <td>${w.mult >= 1 ? `<span class="ok">◯ ×${w.mult}</span>` : '<span class="ng">× 満貫未満</span>'}</td>
    <td>${w.live}</td><td>${w.inPool ? `<span class="ng">${w.inPool}</span>` : '0'}</td></tr>`).join('');
  const warns = [];
  if (c.poolWaits > 4) warns.push(`<div class="warn">当たり牌が捨て牌候補（残り21枚）に <b>${c.poolWaits}枚</b>。切らずに残せるのは4枚まで――<b>いずれ必ずフリテン</b>になる。</div>`);
  else if (c.poolWaits > 0) warns.push(`<div class="warn">当たり牌が捨て牌候補に <b>${c.poolWaits}枚</b>。最後まで切らずに残すこと（残せるのは4枚まで）。</div>`);
  if (!c.allMangan) warns.push(`<div class="warn">満貫に届かない待ちがある。その牌が出たら見逃すしかなく、<b>以後フリテン</b>。</div>`);
  if (c.allMangan && c.poolWaits === 0) warns.push(`<div class="info">全ての待ちで満貫以上。</div>`);
  return `<div class="ana"><table><tr><th>待ち</th><th>点数（立直込・裏なし）</th><th>判定</th><th>見えない枚数</th><th>自分の捨て候補</th></tr>${rows}</table>
    ${warns.join('')}<div class="muted">※第1打の自動リーチ込み。一発・河底・裏ドラは含まない。</div></div>`;
}

function vBuild(v) {
  const S = G.S;
  if (S.hands[v]) {
    return `<div class="panel"><div class="cap">手牌……確定っ……！</div>${doraHTML()}
      <div class="zone"><h4>あなたの手牌</h4>${tilesRow(S.hands[v].map(tType))}</div>
      ${SET.assist ? anaHTML(S.hands[v], S.walls[v]) : ''}
      <p class="narration">${esc(nameOf(1 - v))} が……手牌を組んでいる……<span class="zawa-in">ざわ……</span></p></div>`;
  }
  return buildPanel(v, 'build');
}
function buildPanel(v, mode) {
  const S = G.S, sel = G.ui.sel;
  const wall = sortIds(S.walls[v]);
  const groups = [0, 1, 2, 3].map(g => wall.filter(id => Math.min(3, Math.floor(tType(id) / 9)) === g));
  const wallHTML = groups.filter(g => g.length).map(g => `<div class="tiles gap" style="margin:6px 0">${g.map(id => tile(tType(id), { id, act: 'seltile', cls: 'click' + (sel.includes(id) ? ' sel' : '') })).join('')}</div>`).join('');
  const handHTML = sel.length ? sortIds(sel).map(id => tile(tType(id), { id, act: 'seltile', cls: 'click' })).join('') : '<span class="muted">ヤマから13枚をタップ</span>';
  const assist = mode === 'practice' ? (SET.assist || G.ui.prac.judged) : SET.assist;
  return `<div class="panel">
    <div class="row between"><div class="cap" style="margin:0">手牌を作れっ……！<small>34枚から13枚</small></div>${timerHTML()}</div>
    <div class="timebar"><i id="timebar" style="width:100%"></i></div>
    <div style="margin-top:8px">${doraHTML()}</div>
    <div class="zone"><h4>あなたのヤマ（34枚）</h4>${wallHTML}</div>
    <div class="zone"><h4>手牌（${sel.length}/13）</h4><div class="tiles" style="min-height:60px">${handHTML}</div></div>
    ${assist ? anaHTML(sel, S.walls[v], { detail: mode === 'practice' }) : ''}
  </div>
  <div class="actionbar">
    <button class="btn small" data-act="buildclear">クリア</button>
    <span class="spacer"></span>
    ${mode === 'practice' ? '' : `<button class="btn black" data-act="buildok" ${sel.length === 13 ? '' : 'disabled'}>この13枚で勝負</button>`}
  </div>`;
}

function riverHTML(p) {
  const S = G.S;
  const lastP = S.phase === 'play' || S.phase === 'final' ? 1 - S.turn : -1;
  const d = S.discards[p];
  return d.map((id, i) => tile(tType(id), { cls: 's' + (i === 0 && S.riichi[p] ? ' side' : '') + (p === lastP && i === d.length - 1 ? ' last' : '') })).join('');
}

function vPlay(v) {
  const S = G.S, o = 1 - v;
  const myTurn = S.turn === v && isLocal(v);
  const chk = S.turn === v ? ronCheck(S, v) : { ok: false };
  const pool = S.pools[v].filter(id => !S.discards[v].includes(id));
  const oppDiscT = new Set(S.discards[o].map(tType));
  const myWaits = S.waits[v];
  const canPick = myTurn && S.phase === 'play';
  const poolHTML = pool.map(id => {
    const t = tType(id);
    let mark = '', mc = '';
    if (SET.assist) {
      if (myWaits.includes(t)) { mark = '当'; mc = 'hit'; }
      else if (oppDiscT.has(t)) { mark = '現'; mc = 'safe'; }
    }
    return tile(t, { id, act: canPick ? 'pick' : null, cls: (canPick ? 'click' : '') + (G.ui.pick === id ? ' pick' : ''), mark, markCls: mc });
  }).join('');
  let waitInfo = '';
  if (SET.assist) {
    if (!myWaits.length) waitInfo = '<span class="badge">ノーテン</span>';
    else waitInfo = `<span class="muted">待ち</span> ${myWaits.map(t => tile(t, { cls: 'xs' })).join('')}${S.furiten[v] ? '<span class="badge on">フリテン</span>' : ''}`;
  } else if (S.furiten[v]) waitInfo = '<span class="badge on">フリテン</span>';
  let msg = '';
  if (S.turn === v && chk.hit && !chk.ok && SET.assist) {
    if (chk.reason === 'cheap') msg = `<div class="warn">当たり牌っ……！　だが……<b>${fmtScore(chk.eval)}</b>……満貫に届かないっ……！　見逃せば<b>フリテン</b>っ……！</div>`;
    else if (chk.reason === 'furiten') msg = `<div class="warn">当たり牌っ……！　だが……フリテンっ……！　アガれないっ……！</div>`;
    else if (chk.reason === 'noyaku') msg = `<div class="warn">当たり牌だが役が無い。見逃せば<b>フリテン</b>。</div>`;
  }
  let bar = '';
  if (myTurn) {
    if (chk.ok) bar += `<button class="btn red huge" data-act="ron">ロン</button>`;
    if (S.phase === 'final') bar += `<button class="btn" data-act="pass">${chk.ok ? '見送る' : '流局へ'}</button>`;
    else if (G.ui.pick != null) bar += `<button class="btn black" data-act="discard">${tile(tType(G.ui.pick), { cls: 'xs' })} を切る</button>`;
    else bar += `<span class="muted">切る牌を選べ（もう一度タップで打牌）</span>`;
  } else bar += `<span class="narration" style="font-size:14px">${esc(nameOf(S.turn))} の番……<span class="zawa-in">ざわ……</span></span>`;
  const mono = monologue(S, v, chk);
  const finalNote = S.phase === 'final' ? `<div class="info">最後の一打っ……！　${esc(nameOf(S.turn))} がロンしなければ流局……！　ロンすれば<b>河底撈魚</b>っ……！</div>` : '';
  return `
    <div class="zone"><h4>${esc(nameOf(o))} の捨て牌（${S.discards[o].length}/17）</h4><div class="river">${riverHTML(o)}</div></div>
    <div class="mid">${doraHTML()}<span class="spacer"></span><span class="turnflag">${S.turn === v ? 'あなたの番' : '相手の番'}</span></div>
    <div class="zone"><h4>${esc(nameOf(v))} の捨て牌（${S.discards[v].length}/17）</h4><div class="river">${riverHTML(v)}</div></div>
    <div class="zone"><h4>手牌</h4>${tilesRow(S.hands[v].map(tType))}<div class="row" style="margin-top:4px">${waitInfo}</div></div>
    <div class="zone"><h4>捨て牌候補（残り${pool.length}枚／あと${17 - S.discards[v].length}打）</h4><div class="tiles gap">${poolHTML}</div></div>
    ${mono}${msg}${finalNote}
    <div class="actionbar">${bar}<span class="spacer"></span>${S.turn === v ? timerHTML() : ''}</div>`;
}

const MONO = {
  danger: ['落ち着け……っ！　現物だ……現物を切れば……死にはしないっ……！', 'どれだ……どれが地雷だっ……！？', '考えろ……考えろっ……！　奴の河に……答えはあるっ……！',
    'この一打に……全てが懸かっているっ……！', '震えるな……指……震えるなっ……！', '筋か……壁か……それとも……っ！', '通せ……通してくれっ……！'],
  free: ['奴はリーチしていない……！　つまり……ノーテンっ……！　何を切っても……通るっ……！', 'ククク……奴に牙は無い……！　安心して……切れるっ……！'],
  furiten: ['くっ……フリテン……！　もう……アガれないっ……！　耐えろ……耐えるんだっ……！', 'アガリは消えた……っ！　あとは……生き延びるだけっ……！'],
  ron: ['来たっ……！　当たり牌っ……！　これを……待っていたっ……！', 'あった……っ！　地雷は……奴の手の中にっ……！'],
  cheap: ['当たり牌……なのに……満貫に届かないっ……！　くそっ……！'],
  wait: ['頼む……出せ……出せっ……！　その牌を……出せっ……！', '待つ……ただ……待つっ……！', '奴の指が……止まった……？'],
  calm: ['……奴の番だ……。', '……静かだ……嵐の前の……静けさっ……！'],
};
function monologue(S, v, chk) {
  if (!S.hands[v]) return '';
  const o = 1 - v, n = S.discards[0].length + S.discards[1].length;
  const pick = arr => arr[(n * 7 + S.round * 3) % arr.length];
  let key, danger = false;
  if (S.turn === v) {
    if (chk.ok) key = 'ron';
    else if (chk.hit && chk.reason === 'cheap') key = 'cheap';
    else if (S.discards[o].length > 0 && !S.riichi[o]) key = 'free';
    else if (S.furiten[v] && S.waits[v].length) key = 'furiten';
    else { key = 'danger'; danger = true; }
  } else key = S.riichi[v] && !S.furiten[v] ? 'wait' : 'calm';
  return `<div class="mono${danger ? ' danger' : ''}">${pick(MONO[key])}</div>`;
}

function vResult(v) {
  const S = G.S, R = S.result;
  const handOf = p => S.hands[p].map(tType);
  const nextBtn = `<button class="btn black block" data-act="next">次へ</button>`;
  if (R.type === 'draw') {
    return `<div class="panel"><div class="cap">流局っ……！</div>
      <p class="narration">17打……！　誰も……地雷を踏まなかったっ……！<br>賭け金 ${fmt(R.base)} ペリカは……卓に残るっ……！</p>
      <div class="info">次の局は同額を積んで <b>${fmt(R.base * 2)}</b> ペリカの勝負。</div>
      ${[0, 1].map(p => `<div class="zone"><h4>${esc(nameOf(p))} の手牌${S.waits[p].length ? '（待ち：' + S.waits[p].map(tileName).join('・') + '）' : '（ノーテン）'}</h4>${tilesRow(handOf(p))}</div>`).join('')}
      ${doraHTML(true)}</div>${nextBtn}`;
  }
  const w = R.winner, l = R.loser;
  const flipped = G.ui.ura[S.round];
  if (!flipped && !G.ui.uraTimer && !RonFX.active) {
    G.ui.uraTimer = setTimeout(() => { G.ui.ura[S.round] = true; G.ui.uraTimer = null; Sound.sfx.swish(); setTimeout(() => Sound.sfx.coins(), 500); if (screen === 'game') render(); }, 1900);
  }
  const E = flipped ? R.eval : R.evalNoUra;
  const yakuRows = E.yaku.map(y => `<tr><td>${esc(y[0])}</td><td>${typeof y[1] === 'number' ? y[1] + '翻' : y[1]}</td></tr>`).join('');
  const total = E.yakuman ? E.name : `${E.han}翻${E.fu ? ' ' + E.fu + '符' : ''}　${E.name || ''}`;
  const notes = R.notes.map(n => {
    if (n.k === 'repay') return `<div class="info">${esc(nameOf(n.p))} は借金 ${fmt(n.debt)} ペリカを……返したっ……！　生還っ……！</div>`;
    if (n.k === 'bankrupt') return `<div class="warn"><b>${esc(nameOf(n.p))}……破産っ……！</b>　持ち金が……尽きたっ……！</div>`;
    if (n.k === 'loanlost') return `<div class="warn">${esc(nameOf(n.p))} は……借金を返せなかった……っ！</div>`;
    return '';
  }).join('');
  return `<div class="panel slash"><div class="speed"></div>
    <div class="row between"><div class="bigname">ロンっ……！！</div><div class="narration">${esc(nameOf(w))} ← ${esc(nameOf(l))}</div></div>
    <div class="zone"><h4>${esc(nameOf(w))} の手牌</h4><div class="tiles">${handOf(w).map(t => tile(t)).join('')}<span class="wingap"></span>${tile(tType(R.tile), { cls: 'win' })}</div></div>
    ${doraHTML(!!flipped)}
    ${flipped ? '' : '<p class="narration">裏ドラ……めくるっ……！<span class="zawa-in">ざわ……ざわ……</span></p>'}
    <table class="yaku">${yakuRows}</table>
    <div class="row between" style="margin-top:8px"><div class="pay">${total}</div><div class="pay">×${E.mult}</div></div>
    ${flipped ? `<div class="panel tight" style="margin:10px 0 0"><div class="pay">${esc(nameOf(l))} → ${esc(nameOf(w))}</div>
      <div>${fmt(R.base)} × ${R.eval.mult} = <b>${fmt(R.due)}</b> ペリカ${R.pay < R.due ? `<br><span class="red">足りないっ……！　持ち金……全額 ${fmt(R.pay)} ペリカっ……！</span>` : ''}</div></div>${notes}` : ''}
    <div class="zone"><h4>${esc(nameOf(l))} の手牌${S.waits[l].length ? '（待ち：' + S.waits[l].map(tileName).join('・') + '）' : '（ノーテン）'}</h4>${tilesRow(handOf(l))}</div>
  </div>${flipped ? nextBtn : ''}`;
}

function vLoan(v) {
  const S = G.S, p = S.loanP;
  const amt = Math.floor(S.cfg.initMoney / 2), debt = Math.floor(amt * 1.2);
  const mine = isLocal(p);
  return `<div class="panel slash center"><div class="speed"></div>
    <div class="emb big" style="margin:0 auto">${SHARK.mark}</div>
    <div class="nm" style="font-family:var(--heavy);font-size:20px;margin-top:6px">${SHARK.name}<small class="muted">　${SHARK.title}</small></div>
    <div class="bubble" style="margin:14px auto;max-width:480px;text-align:left">「ククク……破産か……${esc(nameOf(p))}……いい顔だ……。<br>
      金がない……だが……まだ卓には座っていたい……そうだろう……？<br>
      <b>${fmt(amt)}</b> ペリカ……貸してやる……。利息は2割……<b>${fmt(debt)}</b> で返してもらう……。<br>
      チャンスは……一局だけだ……。勝てば返して終わり……。負けたら……ククク……分かってるな……？」</div>
    ${mine ? `<div class="row" style="justify-content:center"><button class="btn red" data-act="loan" data-a="1">借りるっ……！</button><button class="btn" data-act="loan" data-a="0">断る</button></div>`
      : `<p class="narration">${esc(nameOf(p))} の返答を……待っている……<span class="zawa-in">ざわ……</span></p>`}
  </div>`;
}

function vOver(v) {
  const S = G.S;
  const reason = { rounds: '規定の局数……終了っ……！', bankrupt: '破産……っ！　勝負は……決したっ……！', loanlost: '借金を返せず……卓を去った……っ！' }[S.overReason] || '';
  const wn = S.winner === -1 ? '引き分け' : esc(nameOf(S.winner)) + ' の勝ち';
  const meP = G.mode === 'hot' ? -2 : G.me;
  const verdict = S.winner === -1 || meP === -2 ? '' : `<div class="verdict">${S.winner === meP ? '圧倒的……勝利っ……！' : '敗北っ……！　圧倒的……敗北っ……！'}</div>`;
  const hist = S.history.map(h => `<tr><td>第${h.round}局</td><td>${fmt(h.base)}</td><td>${h.type === 'draw' ? '流局' : esc(nameOf(h.winner)) + '：' + esc(h.name)}</td><td>${h.pay ? fmt(h.pay) : ''}</td></tr>`).join('');
  return `<div class="panel slash center"><div class="speed"></div>
    <div class="cap">決着っ……！</div><p class="narration">${reason}</p>
    <div class="bigname">${wn}</div>${verdict}
    <div class="row" style="justify-content:center;margin-top:10px">${[0, 1].map(p => `<div class="plate">${emb(p)}<div><div class="nm">${esc(nameOf(p))}</div><div class="money">${fmt(S.players[p].money)}<small> ペリカ</small></div></div></div>`).join('')}</div>
  </div>
  <div class="panel"><div class="cap" style="font-size:17px">対局の記録</div><table class="hist"><tr><th>局</th><th>賭け金</th><th>結果</th><th>支払い</th></tr>${hist}</table></div>
  <button class="btn black block" data-act="totitle">タイトルへ</button>`;
}

// ---------- 練習 ----------
function vPractice() {
  const S = G.S, pr = G.ui.prac;
  let extra = '';
  if (pr.judged && G.ui.sel.length === 13) {
    const pool = S.walls[0].filter(id => !G.ui.sel.includes(id)).map(tType).sort((a, b) => a - b);
    extra += `<div class="panel"><div class="cap" style="font-size:17px">捨て牌候補になる21枚</div>${tilesRow(pool, 's')}</div>`;
  }
  if (pr.cpu) {
    extra += `<div class="panel"><div class="cap" style="font-size:17px">${CHARS.strong.name}（強）ならこう組む</div>
      ${tilesRow(sortIds(pr.cpu).map(tType))}${anaHTML(pr.cpu, S.walls[0], { detail: true })}
      <button class="btn small" data-act="praccopy">この手を自分の手牌にする</button></div>`;
  }
  return `<div class="hud"><button class="q" data-act="totitle">✕</button><span>手牌作り練習</span></div>
    ${buildPanel(0, 'practice')}${extra}
    <div class="row" style="margin-top:10px">
      <button class="btn black" data-act="pracjudge" ${G.ui.sel.length === 13 ? '' : 'disabled'}>判定する</button>
      <button class="btn" data-act="praccpu">CPU（強）の手を見る</button>
      <button class="btn" data-act="practice">新しいヤマ</button>
    </div>`;
}
function pracTimeUp() {
  G.ui.sel = autoFillHand(G.S, 0, G.ui.sel);
  G.ui.prac.judged = true;
  toast('時間切れ――足りない牌を自動で補った');
  render();
}

// ============================================================
//  操作
// ============================================================
const ACT = {
  mute() { SET.mute = !SET.mute; LS.set('settings', SET); Sound.apply(); render(); },
  go(el) { lobby.err = ''; screen = el.dataset.to; render(); },
  totitle() { leaveGame(); screen = 'title'; render(); },
  cpu(el) { startLocal('cpu', el.dataset.lv); },
  hot() { startLocal('hot'); },
  practice() { startPractice(); },
  quit() {
    if (G && G.S && G.S.phase !== 'over' && !confirm(G.mode === 'online' ? '対局を中断してタイトルに戻りますか？（後で「対局に復帰」できます）' : '対局を中断してタイトルに戻りますか？')) return;
    leaveGame(); screen = 'title'; render();
  },
  throw() { throwDice(); },
  uncover() { G.ui.coverDone = coverKey(); render(); },
  betq(el) {
    const { min, max } = betRange(G.S);
    let v = +G.ui.betAmt || min;
    const op = el.dataset.op;
    if (op === 'min') v = min; else if (op === 'max') v = max; else if (op === 'half') v = v / 2; else if (op === 'dbl') v = v * 2; else v += +op;
    v = Math.min(max, Math.max(min, Math.round(v / 1000) * 1000));
    G.ui.betAmt = v;
    const inp = $('#betAmt'); if (inp) inp.value = v;
  },
  betoffer() {
    const S = G.S, { min, max } = betRange(S);
    const v = Math.min(max, Math.max(min, Math.round((+G.ui.betAmt || min) / 1000) * 1000));
    send({ t: 'offer', p: actorOf(S), amount: v });
  },
  betaccept() { send({ t: 'accept', p: actorOf(G.S) }); },
  dora(el) { send({ t: 'dora', p: G.S.first, wall: +el.dataset.w, stack: +el.dataset.s }); },
  seltile(el) {
    const id = +el.dataset.id, sel = G.ui.sel, i = sel.indexOf(id);
    if (i >= 0) sel.splice(i, 1); else if (sel.length < 13) sel.push(id); else return toast('13枚まで');
    if (G.mode === 'practice') G.ui.prac.judged = false;
    render();
  },
  buildclear() { G.ui.sel = []; render(); },
  buildok() { if (G.ui.sel.length === 13) send({ t: 'hand', p: viewer(), ids: G.ui.sel.slice() }); },
  pick(el) {
    const id = +el.dataset.id;
    if (G.ui.pick === id) return ACT.discard();
    G.ui.pick = id; render();
  },
  discard() {
    const S = G.S, v = viewer();
    if (G.ui.pick == null) return;
    send({ t: 'discard', p: v, n: S.discards[v].length, id: G.ui.pick });
  },
  ron() { send({ t: 'ron', p: viewer() }); },
  pass() { send({ t: 'pass', p: viewer() }); },
  next() { send({ t: 'next', p: viewer() }); },
  loan(el) { send({ t: 'loan', p: G.S.loanP, accept: el.dataset.a === '1' }); },
  pracjudge() { G.ui.prac.judged = true; render(); },
  praccpu() {
    toast('考えている……');
    setTimeout(() => { G.ui.prac.cpu = pickHand('strong', G.S.walls[0], tType(G.S.dora.ind)); render(); }, 30);
  },
  praccopy() { G.ui.sel = G.ui.prac.cpu.slice(); G.ui.prac.judged = true; render(); },
  async create() {
    lobby.busy = true; lobby.err = ''; render();
    try {
      const cfg = cfgFromSettings(newSeed(), null);
      delete cfg.names;
      const code = await Net.createRoom(cfg, SET.name);
      LS.set('room', { code, role: 'host' });
      startOnline(code, 'host');
    } catch (e) { lobby.err = fbErr(e); }
    lobby.busy = false; render();
  },
  async join() {
    const code = (lobby.code || '').toUpperCase().trim();
    if (code.length < 5) { lobby.err = 'コードを入力してください'; return render(); }
    lobby.busy = true; lobby.err = ''; render();
    try {
      const role = await Net.joinRoom(code, SET.name);
      LS.set('room', { code, role });
      startOnline(code, role);
    } catch (e) { lobby.err = fbErr(e); }
    lobby.busy = false; render();
  },
  async resume() {
    const room = LS.get('room', null);
    if (!room) return;
    try { await Net.init(); startOnline(room.code, room.role); } catch (e) { lobby.err = fbErr(e); screen = 'online'; render(); }
  },
};

function leaveGame() {
  if (G && G.mode === 'online') Net.leave();
  if (G && G.S && G.S.phase === 'over' && G.mode === 'online') LS.del('room');
  G = null; Narr.clear();
}

function startOnline(code, role) {
  Narr.clear();
  G = { mode: 'online', me: role === 'host' ? 0 : 1, S: null, ui: freshUI(), timer: null, replaying: true, oppOnline: true, code };
  screen = 'game';
  render();
  const g = G;
  Net.watch(code, role, {
    onRoom(room) {
      if (G !== g) return;
      if (!g.S && room.guest) g.S = newMatch(Object.assign({}, room.cfg, { names: [room.host.name, room.guest.name] }));
      render();
    },
    onAction(a, replay) { if (G === g && g.S) commit(a, replay); },
    onReplayDone() {
      if (G !== g) return;
      g.replaying = false;
      render();
      if (g.S.phase === 'bet' && g.S.bet.log.length === 0) onEvents([{ k: 'round', round: g.S.round }]);
      else toast(`第${g.S.round}局に復帰した`);
    },
    onPresence(p) {
      if (G !== g) return;
      const was = g.oppOnline;
      g.oppOnline = !!p[role === 'host' ? 'guest' : 'host'];
      if (g.S && was !== g.oppOnline) { toast(g.oppOnline ? '相手が戻ってきた' : '相手の接続が切れた'); render(); }
    },
    onError(msg) { if (G === g) { LS.del('room'); lobby.err = msg; leaveGame(); screen = 'online'; render(); } },
  });
}

// ---------- イベント ----------
// 最初の操作で音を解禁（ブラウザの自動再生制限）
document.addEventListener('pointerdown', () => { Sound.unlock(); }, true);
document.addEventListener('keydown', () => { Sound.unlock(); }, true);
// サイコロ：長押しで振る → 離して投げる
let shaking = null;
document.addEventListener('pointerdown', e => {
  const el = e.target.closest('[data-shake]');
  if (!el) return;
  shaking = el; el.classList.add('shaking'); DieFX.shakeStart();
});
const endShake = () => { if (!shaking) return; shaking.classList.remove('shaking'); shaking = null; DieFX.shakeStop(); throwDice(); };
document.addEventListener('pointerup', endShake);
document.addEventListener('pointercancel', endShake);

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const f = ACT[el.dataset.act];
  const a = el.dataset.act;
  if (a === 'seltile' || a === 'pick') Sound.sfx.select(); else if (a !== 'throw' && a !== 'dora') Sound.sfx.click();
  if (f) { e.preventDefault(); f(el); }
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.bind === 'betAmt' && G) G.ui.betAmt = +el.value;
  if (el.dataset.bind === 'joinCode') lobby.code = el.value.toUpperCase();
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.set) {
    const k = el.dataset.set;
    let v = el.value;
    if (typeof DEF_SET[k] === 'boolean') v = v === 'true';
    else if (typeof DEF_SET[k] === 'number') v = +v;
    else v = String(v).trim().slice(0, 12) || DEF_SET[k];
    SET[k] = v; LS.set('settings', SET);
    Sound.apply();
  }
  if (el.hasAttribute('data-fb')) {
    const txt = el.value.trim();
    if (!txt) { localStorage.removeItem('seventeen_fbcfg'); toast('Firebase設定を消去'); }
    else if (parseFirebaseConfig(txt)) { localStorage.setItem('seventeen_fbcfg', txt); toast('Firebase設定を保存した'); }
    else toast('設定を読み取れない（apiKey が見つからない）');
    render();
  }
});

render();

// デバッグ用（ブラウザのコンソールから状態を覗ける）
window.__seventeen = { RonFX, get G() { return G; }, pickHand, chooseDiscard, ronCheck, tType, render, Zawa, Narr, Sound };
