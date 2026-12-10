// ============================================================
//  ai.js — CPU（手牌作り・打牌・賭け金）
// ============================================================
'use strict';
if (typeof module !== 'undefined' && typeof tType === 'undefined') {
  // Node テスト用
  Object.assign(globalThis, require('./engine.js'));
}

const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * 34枚のヤマからテンパイ形の13枚を探索して評価する
 * opts: { budget(ms), doraInd(牌種), rng }
 */
function searchHands(wallIds, opts) {
  const rng = opts.rng || Math.random;
  const budget = opts.budget || 300;
  const deadline = nowMs() + budget;
  const wc = countsOf(wallIds.map(tType));
  const doraInds = opts.doraInd != null ? [opts.doraInd] : [];
  const seen = new Set();
  const out = [];

  const consider = (c13) => {
    const key = c13.join('');
    if (seen.has(key)) return;
    seen.add(key);
    const types = [];
    for (let t = 0; t < 34; t++) for (let k = 0; k < c13[t]; k++) types.push(t);
    const cand = evaluateHand(types, wc, doraInds);
    if (cand) out.push(cand);
  };

  // 面子候補
  const melds = [];
  for (let t = 0; t < 34; t++) if (wc[t] >= 3) melds.push(['k', t]);
  for (let t = 0; t < 27; t++) if (t % 9 <= 6 && wc[t] && wc[t + 1] && wc[t + 2]) melds.push(['s', t]);
  shuffle(melds, rng);
  const c = wc.slice();
  const used = new Array(34).fill(0);
  let steps = 0;
  const timeUp = () => ((++steps & 63) === 0 && nowMs() > deadline);
  let stop = false;

  function dfs(start, depth) {
    if (stop) return;
    if (timeUp()) { stop = true; return; }
    if (depth === 4) {
      for (let p = 0; p < 34; p++) {
        if (c[p] < 2) continue;
        used[p] += 2;
        for (let x = 0; x < 34; x++) {
          if (!used[x]) continue;
          used[x]--; consider(used); used[x]++;
        }
        used[p] -= 2;
        if (nowMs() > deadline) { stop = true; return; }
      }
      return;
    }
    for (let i = start; i < melds.length; i++) {
      const [k, t] = melds[i];
      if (k === 'k') {
        if (c[t] < 3) continue;
        c[t] -= 3; used[t] += 3; dfs(i, depth + 1); c[t] += 3; used[t] -= 3;
      } else {
        if (!(c[t] && c[t + 1] && c[t + 2])) continue;
        c[t]--; c[t + 1]--; c[t + 2]--; used[t]++; used[t + 1]++; used[t + 2]++;
        dfs(i, depth + 1);
        c[t]++; c[t + 1]++; c[t + 2]++; used[t]--; used[t + 1]--; used[t + 2]--;
      }
      if (stop) return;
    }
  }

  // 七対子（ランダムサンプリング）
  const pairs = [];
  for (let t = 0; t < 34; t++) if (wc[t] >= 2) pairs.push(t);
  if (pairs.length >= 6) {
    const tries = Math.min(400, pairs.length * 30);
    for (let k = 0; k < tries; k++) {
      const ps = shuffle(pairs.slice(), rng).slice(0, 6);
      const singles = [];
      for (let t = 0; t < 34; t++) if (wc[t] >= 1 && !ps.includes(t)) singles.push(t);
      if (!singles.length) continue;
      const s = singles[Math.floor(rng() * singles.length)];
      const c13 = new Array(34).fill(0);
      ps.forEach(p => c13[p] = 2); c13[s] = 1;
      consider(c13);
    }
  }
  // 国士無双
  const yaoHave = YAO_T.filter(t => wc[t] >= 1);
  if (yaoHave.length >= 12) {
    if (yaoHave.length === 13) {
      const c13 = new Array(34).fill(0); YAO_T.forEach(t => c13[t] = 1); consider(c13);
    }
    const omitList = yaoHave.length === 13 ? YAO_T : YAO_T.filter(t => !wc[t]);
    for (const miss of omitList) for (const dup of yaoHave) {
      if (dup === miss || wc[dup] < 2) continue;
      const c13 = new Array(34).fill(0);
      yaoHave.forEach(t => { if (t !== miss) c13[t] = 1; }); c13[dup]++;
      consider(c13);
    }
  }

  dfs(0, 0);
  // 候補から牌IDを割り当て
  for (const cand of out) {
    const pool = wallIds.slice();
    cand.ids = cand.types.map(t => { const i = pool.findIndex(id => tType(id) === t); return pool.splice(i, 1)[0]; });
  }
  return out;
}
const YAO_T = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];

function evaluateHand(types, wallCounts, doraInds) {
  const waits = calcWaits(types);
  if (!waits.length) return null;
  const hc = countsOf(types);
  const ws = [];
  let manganLive = 0, cheapLive = 0, valueSum = 0, trapSum = 0, poolWaits = 0, allMangan = true;
  for (const w of waits) {
    const r = evalWin(types, w, { riichi: true, doraInds });
    const live = Math.max(0, 4 - wallCounts[w] - (doraInds.includes(w) ? 1 : 0));
    const inPool = wallCounts[w] - hc[w];
    poolWaits += inPool;
    const mult = r ? r.mult : 0;
    ws.push({ t: w, mult, live, inPool, r });
    // 相手が「安全そう」と思って切りやすい牌（字牌・么九牌）ほど出やすい
    const trap = w >= 27 ? 1.5 : (w % 9 === 0 || w % 9 === 8) ? 1.3 : (w % 9 === 1 || w % 9 === 7) ? 1.1 : 1;
    if (mult >= 1) { manganLive += live; valueSum += live * mult; trapSum += live * mult * trap; } else { cheapLive += live; allMangan = false; }
  }
  return { types, waits: ws, manganLive, cheapLive, valueSum, trapSum, poolWaits, allMangan };
}

function pickHand(level, wallIds, doraInd, rng) {
  rng = rng || Math.random;
  const budget = level === 'strong' ? 900 : level === 'mid' ? 450 : 120;
  const cands = searchHands(wallIds, { budget, doraInd, rng });
  if (!cands.length) {
    return shuffle(wallIds.slice(), rng).slice(0, 13);
  }
  let scoreFn;
  if (level === 'weak') {
    // 適当：満貫に届くかどうかは気にしない
    return cands[Math.floor(rng() * cands.length)].ids;
  } else if (level === 'mid') {
    scoreFn = c => (c.allMangan ? 1000 : 0) + c.manganLive * 10 + c.valueSum - c.cheapLive * 6
      - Math.max(0, c.poolWaits - 4) * 200 - c.poolWaits * 2;
  } else {
    scoreFn = c => (c.allMangan ? 1000 : 0) + c.trapSum * 10 + c.manganLive * 3 - c.cheapLive * 25
      - Math.max(0, c.poolWaits - 4) * 400 - c.poolWaits * 6;
  }
  let best = null, bs = -Infinity;
  for (const c of cands) { const s = scoreFn(c) + rng() * 0.5; if (s > bs) { bs = s; best = c; } }
  return best.ids;
}

// ---------- 危険度 ----------
// 相手 opp の当たり牌である可能性の目安（0=安全）
function dangerMap(S, p, level) {
  const opp = 1 - p;
  const D = new Array(34).fill(1);
  const oppDisc = S.discards[opp];
  const oppDiscTypes = new Set(oppDisc.map(tType));
  const myDiscTypes = new Set(S.discards[p].map(tType));
  // 相手がリーチしていない（＝テンパイしていない）なら全て安全
  if (oppDisc.length > 0 && !S.riichi[opp]) return D.fill(0);
  // 見えている枚数
  const vis = new Array(34).fill(0);
  for (const id of S.walls[p]) vis[tType(id)]++;
  for (const id of oppDisc) vis[tType(id)]++;
  if (S.dora) vis[tType(S.dora.ind)]++;
  const unknown = t => Math.max(0, 4 - vis[t]);
  for (let t = 0; t < 34; t++) {
    if (oppDiscTypes.has(t)) { D[t] = 0; continue; }               // 現物（相手フリテン）
    if (myDiscTypes.has(t)) { D[t] = 0; continue; }                // 自分が通した牌：以後も安全
    if (level === 'mid') {
      if (t >= 27) { D[t] = 1; continue; }
      const n = t % 9;
      const sujiL = n >= 3 ? oppDiscTypes.has(t - 3) : true;
      const sujiR = n <= 5 ? oppDiscTypes.has(t + 3) : true;
      D[t] = (sujiL && sujiR) ? 1.2 : (n === 0 || n === 8) ? 2 : 3;
      continue;
    }
    // strong：両面・嵌張・辺張・単騎/シャボの成立可能性を数える
    if (t >= 27) {
      D[t] = unknown(t) >= 1 ? 1 + unknown(t) * 0.4 : 0.05;
      continue;
    }
    const n = t % 9;
    let d = 0;
    const has = k => unknown(k) >= 1;
    // 両面（左側の搭子 n-2,n-1 待ち n-3/n）
    if (n >= 2) {
      const a = t - 2, b = t - 1;
      if (has(a) && has(b)) {
        if (n === 2) d += 1;                                  // 辺張(12待ち3)
        else if (!oppDiscTypes.has(t - 3)) d += 3;            // 筋でなければ両面
      }
    }
    if (n <= 6) {
      const a = t + 1, b = t + 2;
      if (has(a) && has(b)) {
        if (n === 6) d += 1;                                  // 辺張(89待ち7)
        else if (!oppDiscTypes.has(t + 3)) d += 3;
      }
    }
    if (n >= 1 && n <= 7 && has(t - 1) && has(t + 1)) d += 1;  // 嵌張
    if (unknown(t) >= 1) d += 0.8 + unknown(t) * 0.3;         // 単騎・シャボ
    D[t] = d;
  }
  // ドラは相手が抱えていそう → 少し危険
  if (S.dora) { const dt = doraOf(tType(S.dora.ind)); if (D[dt] > 0) D[dt] += 0.6; }
  return D;
}

function chooseDiscard(S, p, level, rng) {
  rng = rng || Math.random;
  const pool = S.pools[p].filter(id => !S.discards[p].includes(id));
  if (level === 'weak') return pool[Math.floor(rng() * pool.length)];
  const D = dangerMap(S, p, level === 'auto' ? 'mid' : level);
  const myWaits = S.waits[p];
  let best = null, bs = Infinity;
  for (const id of pool) {
    const t = tType(id);
    let s = D[t];
    if (myWaits.includes(t) && !S.furiten[p]) s += 100;   // 自分の当たり牌は切らない（フリテン回避）
    s += rng() * 0.01;
    if (s < bs) { bs = s; best = id; }
  }
  return best;
}

// 賭け金：CPUの性格ごとの希望額
function cpuBetPref(S, p, level) {
  const { min, max } = betRange(S);
  const m = S.players[p].money;
  const r = level === 'strong' ? 0.12 : level === 'mid' ? 0.06 : 0.03;
  let v = Math.round(m * r / 1000) * 1000;
  return Math.min(max, Math.max(min, v));
}
function cpuBetAction(S, p, level) {
  const B = S.bet;
  const pref = cpuBetPref(S, p, level);
  if (B.offer == null) return { t: 'offer', p, amount: pref, r: S.round };
  const o = B.offer;
  const lo = level === 'weak' ? pref * 0.2 : pref * 0.5;
  const hi = level === 'weak' ? pref * 6 : level === 'strong' ? pref * 2.5 : pref * 2;
  if ((o >= lo && o <= hi) || B.left[p] <= 0) return { t: 'accept', p, r: S.round };
  const { min, max } = betRange(S);
  let counter = Math.round(((o + pref) / 2) / 1000) * 1000;
  counter = Math.min(max, Math.max(min, counter));
  if (counter === o) return { t: 'accept', p, r: S.round };
  return { t: 'offer', p, amount: counter, r: S.round };
}

if (typeof module !== 'undefined') module.exports = { searchHands, pickHand, chooseDiscard, dangerMap, cpuBetAction, evaluateHand };
