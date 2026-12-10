// ============================================================
//  engine.js — 牌・点数計算・対局進行（UIに依存しない純粋ロジック）
// ============================================================
'use strict';

// ---------- 牌 ----------
// 牌種 0-8:萬子 9-17:筒子 18-26:索子 27-30:東南西北 31-33:白發中
// 牌ID 0-135（牌種 = id>>2）
const HONOR_NAMES = ['東', '南', '西', '北', '白', '發', '中'];
const SUIT_NAMES = ['萬', '筒', '索'];
const tType = id => id >> 2;
const isHonor = t => t >= 27;
const isTerm = t => t < 27 && (t % 9 === 0 || t % 9 === 8);
const isYao = t => t >= 27 || t % 9 === 0 || t % 9 === 8;
const YAO = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
const GREEN = [19, 20, 21, 23, 25, 32];
const BAKAZE = 27, JIKAZE = 29; // 場風=東, 自風=西（固定）

function tileName(t) {
  if (t < 27) return (t % 9 + 1) + SUIT_NAMES[Math.floor(t / 9)];
  return HONOR_NAMES[t - 27];
}
function doraOf(ind) {
  if (ind < 27) return Math.floor(ind / 9) * 9 + (ind % 9 + 1) % 9;
  if (ind <= 30) return 27 + (ind - 27 + 1) % 4;
  return 31 + (ind - 31 + 1) % 3;
}
function countsOf(types) {
  const c = new Array(34).fill(0);
  for (const t of types) c[t]++;
  return c;
}
const sortTypes = a => a.slice().sort((x, y) => x - y);
const sortIds = a => a.slice().sort((x, y) => x - y);

// ---------- 乱数（シード付き・決定的） ----------
function hashStr(s) {
  let h = 1779033703 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}
function makeRng(seedStr) {
  let a = hashStr(String(seedStr));
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ---------- 和了判定 ----------
function isChiitoi(c) {
  let p = 0;
  for (let i = 0; i < 34; i++) { if (c[i] === 2) p++; else if (c[i] !== 0) return false; }
  return p === 7;
}
function isKokushi(c) {
  let pair = false, total = 0;
  for (let i = 0; i < 34; i++) total += c[i];
  if (total !== 14) return false;
  for (const t of YAO) {
    if (c[t] === 0) return false;
    if (c[t] === 2) { if (pair) return false; pair = true; } else if (c[t] !== 1) return false;
  }
  return pair;
}
function meldsOk(c, i) {
  while (i < 34 && c[i] === 0) i++;
  if (i >= 34) return true;
  if (c[i] >= 3) { c[i] -= 3; const ok = meldsOk(c, i); c[i] += 3; if (ok) return true; }
  if (i < 27 && i % 9 <= 6 && c[i + 1] && c[i + 2]) {
    c[i]--; c[i + 1]--; c[i + 2]--;
    const ok = meldsOk(c, i);
    c[i]++; c[i + 1]++; c[i + 2]++;
    if (ok) return true;
  }
  return false;
}
function isStd(c) {
  for (let p = 0; p < 34; p++) if (c[p] >= 2) {
    c[p] -= 2; const ok = meldsOk(c, 0); c[p] += 2;
    if (ok) return true;
  }
  return false;
}
function isAgari(c) { return isStd(c) || isChiitoi(c) || isKokushi(c); }

function calcWaits(types13) {
  const c = countsOf(types13), w = [];
  for (let t = 0; t < 34; t++) {
    if (c[t] >= 4) continue;
    c[t]++; if (isAgari(c)) w.push(t); c[t]--;
  }
  return w;
}

function meldRec(c, i, melds, out, pair) {
  while (i < 34 && c[i] === 0) i++;
  if (i >= 34) { out.push({ pair, melds: melds.slice() }); return; }
  if (c[i] >= 3) { c[i] -= 3; melds.push(['k', i]); meldRec(c, i, melds, out, pair); melds.pop(); c[i] += 3; }
  if (i < 27 && i % 9 <= 6 && c[i + 1] && c[i + 2]) {
    c[i]--; c[i + 1]--; c[i + 2]--; melds.push(['s', i]);
    meldRec(c, i, melds, out, pair);
    melds.pop(); c[i]++; c[i + 1]++; c[i + 2]++;
  }
}
function standardDecomps(c) {
  const out = [];
  for (let p = 0; p < 34; p++) if (c[p] >= 2) { c[p] -= 2; meldRec(c, 0, [], out, p); c[p] += 2; }
  return out;
}

// ---------- 点数 ----------
const LIMITS = [
  { min: 13, mult: 4, name: '数え役満', pts: 32000 },
  { min: 11, mult: 3, name: '三倍満', pts: 24000 },
  { min: 8, mult: 2, name: '倍満', pts: 16000 },
  { min: 6, mult: 1.5, name: '跳満', pts: 12000 },
];
function limitOf(han, fu) {
  for (const L of LIMITS) if (han >= L.min) return { mult: L.mult, name: L.name, pts: L.pts };
  const basic = fu * Math.pow(2, han + 2);
  if (han >= 5 || basic >= 2000) return { mult: 1, name: '満貫', pts: 8000 };
  return { mult: 0, name: '', pts: Math.ceil(basic * 4 / 100) * 100 };
}
function yakumanResult(names) {
  const n = names.length;
  return {
    yakuman: names.slice(), yaku: names.map(x => [x, '役満']), han: 13 * n, fu: 0, dora: 0, ura: 0,
    mult: 4 * n, pts: 32000 * n, name: n >= 2 ? (n === 2 ? 'ダブル役満' : n + '倍役満') : '役満',
  };
}

function handYakuman(c) {
  const ym = [];
  let honorsOnly = true, termOnly = true, greenOnly = true;
  for (let i = 0; i < 34; i++) {
    if (!c[i]) continue;
    if (i < 27) honorsOnly = false;
    if (!isTerm(i)) termOnly = false;
    if (!GREEN.includes(i)) greenOnly = false;
  }
  if (honorsOnly) ym.push('字一色');
  if (termOnly) ym.push('清老頭');
  if (greenOnly) ym.push('緑一色');
  for (let s = 0; s < 3; s++) {
    let only = true;
    for (let i = 0; i < 34; i++) if (c[i] && Math.floor(i / 9) !== s) { only = false; break; }
    if (!only) continue;
    const base = [3, 1, 1, 1, 1, 1, 1, 1, 3];
    if (base.every((b, k) => c[s * 9 + k] >= b)) ym.push('九蓮宝燈');
  }
  return ym;
}

// 標準形の1解釈を評価
function evalStd(d, place, c) {
  const trips = d.melds.filter(m => m[0] === 'k').map(m => m[1]);
  const seqs = d.melds.filter(m => m[0] === 's').map(m => m[1]);
  const ankou = trips.length - (place.kind === 'shanpon' ? 1 : 0);
  const ym = handYakuman(c);
  if (ankou === 4) ym.push('四暗刻');
  if (c[31] >= 3 && c[32] >= 3 && c[33] >= 3) ym.push('大三元');
  const windTrips = trips.filter(t => t >= 27 && t <= 30).length;
  if (windTrips === 4 || (windTrips === 3 && d.pair >= 27 && d.pair <= 30)) ym.push('四喜和');
  if (ym.length) return { yakuman: ym };

  const yaku = [];
  const yakuhaiPair = p => p >= 31 || p === BAKAZE || p === JIKAZE;
  const pinfu = seqs.length === 4 && !yakuhaiPair(d.pair) && place.kind === 'ryanmen';
  if (pinfu) yaku.push(['平和', 1]);
  let allSimple = true, allYao = true, hasHonor = false;
  const suits = new Set();
  for (let i = 0; i < 34; i++) if (c[i]) {
    if (isYao(i)) allSimple = false; else allYao = false;
    if (i >= 27) hasHonor = true; else suits.add(Math.floor(i / 9));
  }
  if (allSimple) yaku.push(['断么九', 1]);
  // 一盃口・二盃口
  const sc = {};
  for (const s of seqs) sc[s] = (sc[s] || 0) + 1;
  let peiko = 0;
  for (const k in sc) peiko += Math.floor(sc[k] / 2);
  if (peiko >= 2) yaku.push(['二盃口', 3]);
  else if (peiko === 1) yaku.push(['一盃口', 1]);
  // 飜牌
  for (const t of trips) {
    if (t === 31) yaku.push(['役牌 白', 1]);
    if (t === 32) yaku.push(['役牌 發', 1]);
    if (t === 33) yaku.push(['役牌 中', 1]);
    if (t === BAKAZE) yaku.push(['場風 東', 1]);
    if (t === JIKAZE) yaku.push(['自風 西', 1]);
  }
  if (trips.length === 4) yaku.push(['対々和', 2]);
  if (ankou === 3) yaku.push(['三暗刻', 2]);
  for (let n = 0; n < 7; n++) if (seqs.includes(n) && seqs.includes(n + 9) && seqs.includes(n + 18)) { yaku.push(['三色同順', 2]); break; }
  for (let n = 0; n < 9; n++) if (trips.includes(n) && trips.includes(n + 9) && trips.includes(n + 18)) { yaku.push(['三色同刻', 2]); break; }
  const dragonTrips = trips.filter(t => t >= 31).length;
  if (dragonTrips === 2 && d.pair >= 31) yaku.push(['小三元', 2]);
  if (allYao) yaku.push(['混老頭', 2]);
  for (let s = 0; s < 3; s++) if (seqs.includes(s * 9) && seqs.includes(s * 9 + 3) && seqs.includes(s * 9 + 6)) { yaku.push(['一気通貫', 2]); break; }
  if (!allYao && seqs.length > 0 && isYao(d.pair) && trips.every(isYao) && seqs.every(s => s % 9 === 0 || s % 9 === 6)) {
    if (hasHonor) yaku.push(['混全帯么九', 2]); else yaku.push(['純全帯么九', 3]);
  }
  if (suits.size === 1) { if (hasHonor) yaku.push(['混一色', 3]); else yaku.push(['清一色', 6]); }

  // 符
  let fu;
  if (pinfu) fu = 30;
  else {
    fu = 30; // 副底20 + 門前ロン10
    trips.forEach((t, idx) => {
      const isRonTrip = place.kind === 'shanpon' && t === place.tile && idx === trips.indexOf(place.tile);
      const b = isYao(t) ? 8 : 4;
      fu += isRonTrip ? b / 2 : b;
    });
    if (d.pair >= 31) fu += 2;
    if (d.pair === BAKAZE) fu += 2;
    if (d.pair === JIKAZE) fu += 2;
    if (place.kind === 'tanki' || place.kind === 'kanchan' || place.kind === 'penchan') fu += 2;
    fu = Math.ceil(fu / 10) * 10;
  }
  return { yaku, fu, wait: place.kind };
}

function evalChiitoi(c) {
  const ym = handYakuman(c).filter(x => x === '字一色');
  if (ym.length) return { yakuman: ym };
  const yaku = [['七対子', 2]];
  let allSimple = true, allYao = true, hasHonor = false;
  const suits = new Set();
  for (let i = 0; i < 34; i++) if (c[i]) {
    if (isYao(i)) allSimple = false; else allYao = false;
    if (i >= 27) hasHonor = true; else suits.add(Math.floor(i / 9));
  }
  if (allSimple) yaku.push(['断么九', 1]);
  if (allYao) yaku.push(['混老頭', 2]);
  if (suits.size === 1) { if (hasHonor) yaku.push(['混一色', 3]); else yaku.push(['清一色', 6]); }
  return { yaku, fu: 25, wait: 'tanki' };
}

function placements(d, win) {
  const out = [];
  if (d.pair === win) out.push({ kind: 'tanki', tile: win });
  for (const m of d.melds) {
    if (m[0] === 'k' && m[1] === win) out.push({ kind: 'shanpon', tile: win });
    if (m[0] === 's') {
      const s = m[1];
      if (win === s + 1) out.push({ kind: 'kanchan', tile: win });
      else if (win === s) out.push({ kind: s % 9 === 6 ? 'penchan' : 'ryanmen', tile: win });
      else if (win === s + 2) out.push({ kind: s % 9 === 0 ? 'penchan' : 'ryanmen', tile: win });
    }
  }
  return out;
}

/**
 * ロン和了の評価（全解釈から最高点を返す）
 * ctx: { riichi, ippatsu, houtei, doraInds:[牌種], uraInds:[牌種] | null }
 * 戻り値 null = 和了形でない or 役なし
 */
function evalWin(types13, win, ctx) {
  ctx = ctx || {};
  const c = countsOf(types13); c[win]++;
  const interps = [];
  if (isKokushi(c)) interps.push({ yakuman: ['国士無双'] });
  if (isChiitoi(c)) interps.push(evalChiitoi(c));
  for (const d of standardDecomps(c)) for (const pl of placements(d, win)) interps.push(evalStd(d, pl, c));
  let best = null;
  for (const it of interps) {
    const r = finalize(it, c, ctx);
    if (!r) continue;
    if (!best || r.mult > best.mult || (r.mult === best.mult && (r.pts > best.pts || (r.pts === best.pts && r.han > best.han)))) best = r;
  }
  return best;
}
function finalize(it, c, ctx) {
  if (it.yakuman) return yakumanResult(it.yakuman);
  const yaku = [];
  if (ctx.riichi) yaku.push(['立直', 1]);
  if (ctx.ippatsu) yaku.push(['一発', 1]);
  if (ctx.houtei) yaku.push(['河底撈魚', 1]);
  yaku.push(...it.yaku);
  let han = yaku.reduce((a, y) => a + y[1], 0);
  if (han === 0) return null;
  let dora = 0, ura = 0;
  for (const ind of ctx.doraInds || []) dora += c[doraOf(ind)];
  if (ctx.uraInds) for (const ind of ctx.uraInds) ura += c[doraOf(ind)];
  if (dora) yaku.push(['ドラ', dora]);
  if (ura) yaku.push(['裏ドラ', ura]);
  han += dora + ura;
  const L = limitOf(han, it.fu);
  return { yaku, han, fu: it.fu, dora, ura, mult: L.mult, pts: L.pts, name: L.name, yakuman: null, wait: it.wait };
}
function fmtScore(r) {
  if (!r) return '役なし';
  if (r.yakuman) return r.name;
  if (r.name) return r.name + `（${r.han}翻）`;
  return `${r.han}翻${r.fu}符 ${r.pts}点`;
}

// ============================================================
//  対局状態と進行（決定的リデューサ）
// ============================================================
const DEFAULT_CFG = {
  initMoney: 1000000, maxRounds: 10, handTime: 300, discardTime: 60, maxProposals: 3,
};

function newMatch(cfg) {
  const S = {
    cfg: Object.assign({}, DEFAULT_CFG, cfg),
    players: [0, 1].map(i => ({ name: cfg.names[i], money: cfg.initMoney || DEFAULT_CFG.initMoney, loan: null })),
    round: 0, carry: 0, base: 0, history: [], phase: 'init', winner: null,
  };
  startRound(S);
  return S;
}

function betRange(S) {
  const init = S.cfg.initMoney;
  let min = Math.max(1000, Math.round(init * 0.01 / 1000) * 1000);
  const max = Math.max(1000, Math.floor(Math.min(S.players[0].money, S.players[1].money) / 1000) * 1000);
  if (min > max) min = max;
  return { min, max };
}

function startRound(S) {
  S.round++;
  const rng = makeRng(S.cfg.seed + ':round:' + S.round);
  const ids = shuffle([...Array(136).keys()], rng);
  S.walls = [0, 1, 2, 3].map(w => ids.slice(w * 34, w * 34 + 34));
  // サイコロ：合計が大きい方が先攻（同点は振り直し）
  let d;
  do {
    d = [0, 1].map(() => [1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6)]);
  } while (d[0][0] + d[0][1] === d[1][0] + d[1][1]);
  S.dice = d;
  S.first = (d[0][0] + d[0][1] > d[1][0] + d[1][1]) ? 0 : 1;
  S.hands = [null, null]; S.pools = [null, null]; S.waits = [[], []];
  S.discards = [[], []]; S.riichi = [false, false]; S.furiten = [false, false];
  S.missed = [[], []]; // 見逃した当たり牌（UI表示用）
  S.dora = null; S.result = null; S.turn = S.first; S.loanP = null;
  if (S.carry > 0) {
    S.base = S.carry * 2;
    S.carryRound = true;
    S.bet = null;
    S.phase = 'dice';
  } else {
    S.carryRound = false;
    S.base = 0;
    S.bet = { proposer: (S.round - 1) % 2, offer: null, by: null, left: [S.cfg.maxProposals, S.cfg.maxProposals], log: [] };
    S.phase = 'bet';
  }
}

// 現在「操作すべき」プレイヤー（同時手番の build は null）
function actorOf(S) {
  switch (S.phase) {
    case 'bet': return S.bet.offer == null ? S.bet.proposer : 1 - S.bet.by;
    case 'dice': return S.first;
    case 'play': case 'final': return S.turn;
    case 'loan': return S.loanP;
    default: return null;
  }
}

function lastOppDiscard(S, p) {
  const d = S.discards[1 - p];
  return d.length ? d[d.length - 1] : null;
}

function ronContext(S, p, withUra) {
  const ctx = {
    riichi: S.riichi[p],
    ippatsu: S.riichi[p] && S.discards[p].length === 1,
    houtei: S.phase === 'final',
    doraInds: [tType(S.dora.ind)],
    uraInds: withUra ? [tType(S.dora.ura)] : null,
  };
  return ctx;
}

// ロン可能か（理由つき）
function ronCheck(S, p) {
  if (!(S.phase === 'play' || S.phase === 'final') || S.turn !== p) return { ok: false };
  const id = lastOppDiscard(S, p);
  if (id == null) return { ok: false };
  const t = tType(id);
  if (!S.waits[p].includes(t)) return { ok: false };
  if (S.furiten[p]) return { ok: false, hit: true, reason: 'furiten' };
  const r = evalWin(S.hands[p].map(tType), t, ronContext(S, p, false));
  if (!r) return { ok: false, hit: true, reason: 'noyaku' };
  if (r.mult < 1) return { ok: false, hit: true, reason: 'cheap', eval: r };
  return { ok: true, hit: true, eval: r, tile: id };
}

/** アクションを適用。無効なら null、有効ならイベント配列を返す */
function applyAction(S, a) {
  if (!a || a.r !== S.round) return null;
  const ev = [];
  const P = S.players;
  switch (a.t) {
    case 'offer': {
      if (S.phase !== 'bet') return null;
      const B = S.bet;
      const who = B.offer == null ? B.proposer : 1 - B.by;
      if (a.p !== who || B.left[a.p] <= 0) return null;
      const { min, max } = betRange(S);
      const amt = Math.round(a.amount);
      if (!(amt >= min && amt <= max)) return null;
      B.offer = amt; B.by = a.p; B.left[a.p]--;
      B.log.push({ p: a.p, amount: amt });
      ev.push({ k: 'offer', p: a.p, amount: amt });
      return ev;
    }
    case 'accept': {
      if (S.phase !== 'bet') return null;
      const B = S.bet;
      if (B.offer == null || a.p === B.by) return null;
      S.base = B.offer;
      B.log.push({ p: a.p, accept: true });
      S.phase = 'dice';
      ev.push({ k: 'betfix', amount: S.base });
      return ev;
    }
    case 'dora': {
      if (S.phase !== 'dice' || a.p !== S.first) return null;
      if (!(a.wall === 2 || a.wall === 3) || !(a.stack >= 0 && a.stack < 17)) return null;
      const w = S.walls[a.wall];
      S.dora = { wall: a.wall, stack: a.stack, ind: w[a.stack * 2], ura: w[a.stack * 2 + 1] };
      S.phase = 'build';
      ev.push({ k: 'dora', ind: S.dora.ind });
      return ev;
    }
    case 'hand': {
      if (S.phase !== 'build' || S.hands[a.p]) return null;
      const ids = a.ids;
      if (!Array.isArray(ids) || ids.length !== 13 || new Set(ids).size !== 13) return null;
      const wall = S.walls[a.p];
      if (!ids.every(id => wall.includes(id))) return null;
      S.hands[a.p] = sortIds(ids);
      S.pools[a.p] = sortIds(wall.filter(id => !ids.includes(id)));
      S.waits[a.p] = calcWaits(S.hands[a.p].map(tType));
      ev.push({ k: 'handset', p: a.p, auto: !!a.auto });
      if (S.hands[0] && S.hands[1]) { S.phase = 'play'; S.turn = S.first; ev.push({ k: 'playstart' }); }
      return ev;
    }
    case 'discard': {
      if (S.phase !== 'play' || S.turn !== a.p || a.n !== S.discards[a.p].length) return null;
      const p = a.p;
      if (!S.pools[p].includes(a.id) || S.discards[p].includes(a.id)) return null;
      // 相手の直前の打牌が当たり牌なのに見逃した → フリテン
      const last = lastOppDiscard(S, p);
      if (last != null && S.waits[p].includes(tType(last)) && !S.furiten[p]) {
        S.furiten[p] = true; S.missed[p].push(last);
        ev.push({ k: 'miss', p, id: last });
      }
      if (S.discards[p].length === 0 && S.waits[p].length > 0) {
        S.riichi[p] = true; ev.push({ k: 'riichi', p });
      }
      if (S.waits[p].includes(tType(a.id)) && !S.furiten[p]) { S.furiten[p] = true; ev.push({ k: 'selffuriten', p }); }
      S.discards[p].push(a.id);
      ev.push({ k: 'discard', p, id: a.id, auto: !!a.auto });
      S.turn = 1 - p;
      if (S.discards[0].length + S.discards[1].length >= 34) { S.phase = 'final'; ev.push({ k: 'final' }); }
      return ev;
    }
    case 'ron': {
      const chk = ronCheck(S, a.p);
      if (!chk.ok) return null;
      const w = a.p, l = 1 - a.p;
      const full = evalWin(S.hands[w].map(tType), tType(chk.tile), ronContext(S, w, true));
      const due = Math.round(S.base * full.mult);
      const pay = Math.min(due, P[l].money);
      P[l].money -= pay; P[w].money += pay;
      const R = { type: 'ron', winner: w, loser: l, tile: chk.tile, eval: full, evalNoUra: chk.eval, base: S.base, due, pay, notes: [] };
      if (P[w].loan) {
        const debt = P[w].loan.debt;
        P[w].money -= debt; P[w].loan = null;
        R.notes.push({ k: 'repay', p: w, debt });
        if (P[w].money < 0) P[w].money = 0;
      }
      if (P[l].loan) R.notes.push({ k: 'loanlost', p: l });
      if (P[l].money <= 0) R.notes.push({ k: 'bankrupt', p: l });
      if (P[w].money <= 0) R.notes.push({ k: 'bankrupt', p: w });
      S.result = R; S.carry = 0; S.phase = 'result';
      S.history.push({ round: S.round, type: 'ron', winner: w, name: full.name || fmtScore(full), pay, base: S.base });
      ev.push({ k: 'ron', p: w, houtei: full.yaku.some(y => y[0] === '河底撈魚') });
      return ev;
    }
    case 'pass': {
      if (S.phase !== 'final' || S.turn !== a.p) return null;
      const last = lastOppDiscard(S, a.p);
      if (last != null && S.waits[a.p].includes(tType(last))) { S.furiten[a.p] = true; S.missed[a.p].push(last); }
      S.result = { type: 'draw', base: S.base, notes: [] };
      S.carry = S.base; S.phase = 'result';
      S.history.push({ round: S.round, type: 'draw', base: S.base });
      ev.push({ k: 'draw' });
      return ev;
    }
    case 'next': {
      if (S.phase !== 'result') return null;
      resolveRound(S, ev);
      return ev;
    }
    case 'loan': {
      if (S.phase !== 'loan' || a.p !== S.loanP) return null;
      if (a.accept) {
        const amt = Math.floor(S.cfg.initMoney / 2);
        P[a.p].money = amt;
        P[a.p].loan = { debt: Math.floor(amt * 1.2), amount: amt };
        ev.push({ k: 'loan', p: a.p, amount: amt });
        startRound(S);
        ev.push({ k: 'round', round: S.round });
      } else {
        endMatch(S, 'bankrupt', a.p); ev.push({ k: 'over' });
      }
      return ev;
    }
  }
  return null;
}

function resolveRound(S, ev) {
  const R = S.result, P = S.players;
  if (R.type === 'ron' && R.notes.some(n => n.k === 'loanlost')) { endMatch(S, 'loanlost', R.loser); ev.push({ k: 'over' }); return; }
  for (const p of [0, 1]) {
    if (P[p].money <= 0) {
      const roll = makeRng(S.cfg.seed + ':loan:' + S.round)();
      if (roll < 0.3) { S.phase = 'loan'; S.loanP = p; ev.push({ k: 'loanshark', p }); return; }
      endMatch(S, 'bankrupt', p); ev.push({ k: 'over' }); return;
    }
  }
  const loanActive = P.some(x => x.loan);
  if (S.cfg.maxRounds > 0 && S.round >= S.cfg.maxRounds && S.carry === 0 && !loanActive) {
    endMatch(S, 'rounds'); ev.push({ k: 'over' }); return;
  }
  startRound(S);
  ev.push({ k: 'round', round: S.round });
}

function endMatch(S, reason, loserP) {
  S.phase = 'over';
  S.overReason = reason;
  if (loserP != null) S.winner = 1 - loserP;
  else {
    const m0 = S.players[0].money, m1 = S.players[1].money;
    S.winner = m0 === m1 ? -1 : (m0 > m1 ? 0 : 1);
  }
}

// 自分のヤマ34枚から13枚を自動補完（時間切れ用）
function autoFillHand(S, p, selected) {
  const wall = S.walls[p];
  const sel = (selected || []).filter(id => wall.includes(id)).slice(0, 13);
  if (sel.length === 13) return sel;
  const rest = sortIds(wall.filter(id => !sel.includes(id)));
  // 選択済みの牌種に近い牌から優先して補う
  const selTypes = sel.map(tType);
  const score = id => {
    const t = tType(id);
    let s = 0;
    for (const u of selTypes) {
      if (u === t) s += 3;
      else if (t < 27 && Math.floor(u / 9) === Math.floor(t / 9) && Math.abs(u - t) <= 2) s += 2;
    }
    return s;
  };
  rest.sort((a, b) => score(b) - score(a) || a - b);
  return sel.concat(rest.slice(0, 13 - sel.length));
}

if (typeof module !== 'undefined') module.exports = {
  tType, tileName, doraOf, countsOf, isAgari, calcWaits, evalWin, limitOf, fmtScore, makeRng, shuffle,
  newMatch, startRound, applyAction, actorOf, ronCheck, ronContext, betRange, autoFillHand, lastOppDiscard,
  isYao, isHonor, isTerm, standardDecomps, sortIds, sortTypes, HONOR_NAMES,
};
