// ============================================================
//  sfxgen.js — 効果音の波形生成（物理モデル風・音源ファイル不要）
//  牌や太鼓の「固有振動（モード）」を減衰する正弦波の和で作り、
//  打撃の瞬間のノイズ・卓（フェルト）の鈍い響き・跳ね返りを重ねる。
//  ここは AudioContext に依存しない（Node でも動く）。
// ============================================================
'use strict';

const SFXGen = (() => {
  const TAU = Math.PI * 2;
  const R = Math.random;
  const jit = (v, p) => v * (1 + (R() * 2 - 1) * p);
  const arr = (sr, dur) => new Float32Array(Math.ceil(sr * dur));

  // 減衰正弦波の束（[周波数, 減衰時間(秒), 振幅]）
  function modes(d, sr, t0, list, amp, pitchEnv) {
    const i0 = Math.round(t0 * sr);
    for (const [f, dec, g] of list) {
      if (f >= sr * 0.45) continue;
      const k = Math.exp(-1 / (dec * sr));
      let a = g * amp, ph = R() * TAU;
      for (let i = i0; i < d.length && a > 1e-5; i++) {
        const ff = pitchEnv ? f * pitchEnv((i - i0) / sr) : f;
        ph += TAU * ff / sr;
        d[i] += a * Math.sin(ph);
        a *= k;
      }
    }
  }
  // 打撃のノイズ（lp:1=素通し〜0に近いほどこもる, hp:0〜1 高域強調）
  function burst(d, sr, t0, dur, amp, hp = 0, lp = 1) {
    const i0 = Math.round(t0 * sr), n = Math.max(1, Math.round(dur * sr));
    const k = Math.exp(-6 / n);
    let y = 0, prev = 0, a = amp;
    for (let i = 0; i < n && i0 + i < d.length; i++) {
      y += lp * ((R() * 2 - 1) - y);
      const h = y - prev * hp; prev = y;
      d[i0 + i] += a * h; a *= k;
    }
  }
  // 音程が少し下がる鈍い響き（卓・胴鳴り）
  function thump(d, sr, t0, fStart, fEnd, dec, amp, glide = 0.025) {
    const i0 = Math.round(t0 * sr), k = Math.exp(-1 / (dec * sr)), att = 0.0007 * sr;
    let ph = 0, a = amp;
    for (let i = i0; i < d.length && a > 1e-5; i++) {
      const t = (i - i0) / sr;
      ph += TAU * (fEnd + (fStart - fEnd) * Math.exp(-t / glide)) / sr;
      d[i] += a * Math.sin(ph) * Math.min(1, (i - i0) / att);
      a *= k;
    }
  }
  // RBJ biquad 係数
  function biq(type, f, q, sr) {
    const w = TAU * Math.min(f, sr * 0.45) / sr, c = Math.cos(w), sn = Math.sin(w), al = sn / (2 * q);
    let b0, b1, b2;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; }
    else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; }
    else { b0 = al; b1 = 0; b2 = -al; }
    const a0 = 1 + al;
    return [b0 / a0, b1 / a0, b2 / a0, -2 * c / a0, (1 - al) / a0];
  }
  // 衝撃音：減衰するノイズをフィルタ（直列）に通して足す。実物の打撃音に近い濁りが出る
  function hit(d, sr, t0, amp, decay, filters) {
    const i0 = Math.round(t0 * sr), n = Math.min(d.length - i0, Math.round((decay * 9 + 0.01) * sr));
    const k = Math.exp(-1 / (decay * sr));
    const cs = filters.map(([ty, f, q]) => biq(ty, f, q, sr)), st = filters.map(() => [0, 0, 0, 0]);
    let a = amp;
    for (let i = 0; i < n; i++) {
      let x = (R() * 2 - 1) * a;
      for (let j = 0; j < cs.length; j++) {
        const [b0, b1, b2, a1, a2] = cs[j], z = st[j];
        const y = b0 * x + b1 * z[0] + b2 * z[1] - a1 * z[2] - a2 * z[3];
        z[1] = z[0]; z[0] = x; z[3] = z[2]; z[2] = y; x = y;
      }
      d[i0 + i] += x;
      a *= k;
    }
  }
  function norm(d, peak) {
    let m = 0;
    for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i]));
    if (m > 0) for (let i = 0; i < d.length; i++) d[i] *= peak / m;
    // 末尾のプチノイズ防止
    const f = Math.min(d.length, 256);
    for (let i = 0; i < f; i++) d[d.length - 1 - i] *= i / f;
    return d;
  }

  // 麻雀牌（樹脂の小さな塊）の固有振動
  function tileModes(base) {
    const ratio = [1, 1.47, 2.03, 2.61, 3.38, 4.12, 5.05];
    const dec = [0.032, 0.022, 0.016, 0.012, 0.009, 0.007, 0.005];
    const g = [1, 0.72, 0.52, 0.38, 0.27, 0.18, 0.1];
    const out = [];
    ratio.forEach((r, i) => {
      const f = jit(base * r, 0.015), dd = jit(dec[i], 0.15) * 0.65, gg = jit(g[i], 0.2);
      out.push([f, dd, gg], [f * jit(1.008, 0.003), dd * 0.8, gg * 0.55]);   // わずかにずれた双子の振動でうなりを作る
    });
    return out;
  }

  const gen = {
    // 打牌「バシッ」：牌の角が卓に叩きつけられる鋭いクラック＋卓の短い「バン」。響きはほとんど残らない
    slap(sr, s = 1) {
      const d = arr(sr, 0.2);
      hit(d, sr, 0, 5, 0.0024, [['hp', 1500, 0.7], ['bp', jit(3000, 0.15), 0.8]]);   // 鋭いクラック
      hit(d, sr, 0, 2.5, 0.0011, [['hp', 6000, 0.7]]);                               // 最高域の「シッ」
      hit(d, sr, 0, 6, 0.007, [['bp', jit(1500, 0.15), 1.6]]);                       // 牌の硬い鳴り（濁った短音）
      hit(d, sr, 0.0004, 30, 0.02, [['lp', 900, 0.7], ['bp', jit(240, 0.15), 2.2]]);  // 卓の「バン」
      hit(d, sr, 0.0008, 40, 0.035, [['lp', 350, 0.7], ['bp', jit(115, 0.1), 1.6]]);  // 低い胴鳴り
      if (R() < 0.5) hit(d, sr, 0.01 + R() * 0.012, 0.8, 0.0012, [['bp', jit(3300, 0.1), 1]]); // 牌がわずかにカタつく
      return norm(d, 0.95 * s);
    },
    // 牌同士が触れる「カチッ」
    tap(sr, s = 1) {
      const d = arr(sr, 0.06);
      hit(d, sr, 0, 5, 0.0014, [['hp', 2000, 0.7], ['bp', jit(4200, 0.1), 1.2]]);
      hit(d, sr, 0, 4, 0.004, [['bp', jit(1900, 0.1), 3]]);
      return norm(d, 0.6 * s);
    },
    // 手牌を倒す「バラララッ」（13枚）
    topple(sr) {
      const d = arr(sr, 0.45);
      let t = 0;
      for (let i = 0; i < 13; i++) {
        const a = 0.55 + R() * 0.45;
        hit(d, sr, t, 4 * a, 0.0018, [['hp', 1500, 0.7], ['bp', jit(3300, 0.15), 0.9]]);
        hit(d, sr, t, 3 * a, 0.006, [['bp', jit(1700, 0.15), 1.8]]);
        hit(d, sr, t, 14 * a, 0.014, [['lp', 900, 0.7], ['bp', jit(260, 0.15), 2]]);
        t += 0.012 + R() * 0.012;
      }
      return norm(d, 0.9);
    },
    // サイコロが木のトレーに当たる「コッ」
    dieHit(sr) {
      const d = arr(sr, 0.08);
      hit(d, sr, 0, 5, 0.0012, [['hp', 2500, 0.7], ['bp', jit(5000, 0.15), 1]]);
      hit(d, sr, 0, 1.2, 0.006, [['bp', jit(6800, 0.08), 9]]);
      hit(d, sr, 0, 10, 0.014, [['lp', 2500, 0.7], ['bp', jit(850, 0.15), 4]]);
      return norm(d, 0.8);
    },
    // サイコロ同士がぶつかる「カチッ」
    dieClink(sr) {
      const d = arr(sr, 0.06);
      hit(d, sr, 0, 5, 0.0009, [['hp', 3000, 0.7], ['bp', jit(6500, 0.1), 1.4]]);
      hit(d, sr, 0, 1.5, 0.008, [['bp', jit(7800, 0.06), 14]]);
      hit(d, sr, 0, 1.2, 0.006, [['bp', jit(5300, 0.06), 11]]);
      return norm(d, 0.75);
    },
    // 転がるときの軽い「コロ」
    dieRoll(sr) {
      const d = arr(sr, 0.04);
      hit(d, sr, 0, 3, 0.0008, [['hp', 2000, 0.7], ['bp', jit(3800, 0.2), 1]]);
      hit(d, sr, 0, 6, 0.007, [['lp', 2000, 0.7], ['bp', jit(950, 0.2), 4]]);
      return norm(d, 0.5);
    },
    // 和太鼓「ドンッ」（膜の振動は打った直後に音程が少し高い）
    taiko(sr, s = 1) {
      const d = arr(sr, 2.0);
      const f0 = jit(70, 0.06);
      const env = t => 1 + 0.22 * Math.exp(-t / 0.045);
      modes(d, sr, 0, [[f0, 0.62, 1], [f0 * 1.59, 0.32, 0.42], [f0 * 2.14, 0.24, 0.3], [f0 * 2.3, 0.2, 0.2], [f0 * 2.65, 0.15, 0.14], [f0 * 2.92, 0.12, 0.1]], 0.6, env);
      burst(d, sr, 0, 0.018, 0.45, 0, 0.3);                              // バチの当たり
      burst(d, sr, 0, 0.01, 0.2, 0.6, 0.5);
      burst(d, sr, 0, 0.004, 0.18, 0.9, 1);
      modes(d, sr, 0, [[jit(185, 0.05), 0.12, 1], [jit(410, 0.05), 0.06, 0.4]], 0.12); // 胴鳴り
      return norm(d, 0.95 * s);
    },
    // 拍子木「カーン」（堅い木を2本打ち合わせる）
    hyoshigi(sr) {
      const d = arr(sr, 0.7);
      const block = b => [[b, 0.12, 1], [b * 2.57, 0.065, 0.55], [b * 4.62, 0.035, 0.3], [b * 6.8, 0.02, 0.15]];
      burst(d, sr, 0, 0.002, 0.5, 0.95, 1);
      modes(d, sr, 0, block(jit(1150, 0.04)), 0.35);
      modes(d, sr, 0.0015, block(jit(1260, 0.04)), 0.28);
      return norm(d, 0.85);
    },
    // ペリカ（紙幣）を数える「パラパラ」
    bills(sr, n = 8) {
      const d = arr(sr, 0.12 + n * 0.075);
      let t = 0;
      for (let i = 0; i < n; i++) {
        burst(d, sr, t, 0.035, 0.22, 0.6, 0.55);
        for (let k = 0; k < 25; k++) { const tt = t + R() * 0.03; burst(d, sr, tt, 0.0006, 0.12 * R(), 0.9, 1); }
        thump(d, sr, t, 420, 300, 0.012, 0.05);
        t += 0.055 + R() * 0.035;
      }
      return norm(d, 0.55);
    },
    // 時計の秒針「チッ」
    tick(sr) {
      const d = arr(sr, 0.06);
      burst(d, sr, 0, 0.001, 0.4, 0.95, 1);
      modes(d, sr, 0, [[jit(3900, 0.03), 0.006, 1], [jit(6100, 0.03), 0.004, 0.6], [jit(8600, 0.03), 0.003, 0.4]], 0.3);
      return norm(d, 0.45);
    },
    // 心臓「ドクン」
    heart(sr) {
      const d = arr(sr, 0.6);
      thump(d, sr, 0, 75, 46, 0.075, 0.9, 0.04); burst(d, sr, 0, 0.03, 0.08, 0, 0.05);
      thump(d, sr, 0.19, 68, 42, 0.085, 0.65, 0.04); burst(d, sr, 0.19, 0.03, 0.06, 0, 0.05);
      return norm(d, 0.8);
    },
  };
  return gen;
})();
if (typeof module !== 'undefined') module.exports = { SFXGen };
