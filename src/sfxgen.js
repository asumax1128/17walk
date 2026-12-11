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
    // 打牌「タンッ」：牌の角が当たる→卓の鈍い響き→小さく跳ねて落ち着く
    slap(sr, s = 1) {
      const d = arr(sr, 0.32);
      burst(d, sr, 0, 0.0025, 0.6, 0.97, 0.95);                         // 打撃の瞬間
      burst(d, sr, 0, 0.009, 0.3, 0.5, 0.55);                            // 中域のノック
      modes(d, sr, 0, tileModes(jit(2750, 0.12)), 0.2);                  // 牌の鳴り
      modes(d, sr, 0, [[jit(1050, 0.15), 0.018, 1], [jit(1650, 0.1), 0.012, 0.5]], 0.15); // 牌の胴
      thump(d, sr, 0, 290, jit(165, 0.12), 0.05, 0.55);                  // 卓の響き
      modes(d, sr, 0, [[jit(330, 0.1), 0.028, 1], [jit(520, 0.1), 0.02, 0.5]], 0.12);
      burst(d, sr, 0, 0.035, 0.14, 0, 0.12);                             // フェルトの擦れ
      const tb = 0.016 + R() * 0.016;                                    // 跳ね返り
      burst(d, sr, tb, 0.0018, 0.2, 0.97, 0.95);
      modes(d, sr, tb, tileModes(jit(2850, 0.1)), 0.06);
      thump(d, sr, tb, 250, 175, 0.03, 0.13);
      if (R() < 0.6) burst(d, sr, tb + 0.012, 0.06, 0.03, 0, 0.2);       // わずかに滑る
      return norm(d, 0.92 * s);
    },
    // 牌同士が触れる「カチッ」
    tap(sr, s = 1) {
      const d = arr(sr, 0.12);
      burst(d, sr, 0, 0.0012, 0.5, 0.97, 1);
      modes(d, sr, 0, tileModes(jit(3400, 0.1)).map(m => [m[0], m[1] * 0.6, m[2]]), 0.16);
      modes(d, sr, 0.0005, tileModes(jit(3900, 0.1)).map(m => [m[0], m[1] * 0.5, m[2]]), 0.1);
      modes(d, sr, 0, [[jit(700, 0.1), 0.008, 1]], 0.05);
      return norm(d, 0.7 * s);
    },
    // 手牌を倒す「パタパタッ」（13枚）
    topple(sr) {
      const d = arr(sr, 0.55);
      let t = 0;
      for (let i = 0; i < 13; i++) {
        const a = 0.5 + R() * 0.5;
        burst(d, sr, t, 0.0015, 0.35 * a, 0.97, 0.95);
        modes(d, sr, t, tileModes(jit(3000, 0.12)).map(m => [m[0], m[1] * 0.7, m[2]]), 0.09 * a);
        thump(d, sr, t, 260, jit(190, 0.1), 0.03, 0.22 * a);
        if (R() < 0.5) modes(d, sr, t + 0.003, tileModes(jit(3600, 0.1)).map(m => [m[0], m[1] * 0.5, m[2]]), 0.04 * a);
        t += 0.011 + R() * 0.014;
      }
      burst(d, sr, 0, 0.25, 0.04, 0, 0.15);
      return norm(d, 0.9);
    },
    // リーチ棒（細いプラスチックの棒）を置く「カラン」
    stick(sr) {
      const d = arr(sr, 0.3);
      const m = [[jit(1950, 0.08), 0.05, 1], [jit(1950 * 2.76, 0.05), 0.03, 0.6], [jit(1950 * 5.4, 0.05), 0.016, 0.35], [jit(1950 * 8.9, 0.05), 0.01, 0.2]];
      [[0, 1], [0.042, 0.45], [0.071, 0.25], [0.091, 0.12]].forEach(([t, a]) => {
        burst(d, sr, t, 0.0012, 0.4 * a, 0.97, 1);
        modes(d, sr, t, m, 0.2 * a);
        thump(d, sr, t, 300, 210, 0.02, 0.15 * a);
      });
      return norm(d, 0.7);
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
    // サイコロがトレーに当たる音
    die(sr) {
      const d = arr(sr, 0.1);
      burst(d, sr, 0, 0.001, 0.45, 0.97, 1);
      modes(d, sr, 0, tileModes(jit(4300, 0.15)).map(m => [m[0], m[1] * 0.5, m[2]]), 0.15);
      thump(d, sr, 0, 430, 330, 0.014, 0.18);
      return norm(d, 0.7);
    },
    // ざわ……（大勢の小声のざわめき：声帯の振動＋息を、母音の共鳴で整える）
    babble(sr, dur = 2.4, voices = 9) {
      const d = arr(sr, dur);
      const V = [[730, 1090, 2440], [270, 2290, 3010], [300, 870, 2240], [530, 1840, 2480], [570, 840, 2410]];
      const coef = (f, bw) => { const w = TAU * f / sr, q = f / bw, al = Math.sin(w) / (2 * q), a0 = 1 + al; return [al / a0, -al / a0, -2 * Math.cos(w) / a0, (1 - al) / a0]; };
      for (let v = 0; v < voices; v++) {
        const f0 = R() < 0.6 ? 95 + R() * 50 : 170 + R() * 60;
        const gain = 0.4 + R() * 0.6, breath = 0.45 + R() * 0.35;
        const st = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
        let t = R() * 0.3, ph = 0;
        while (t < dur - 0.1) {
          const syl = 0.08 + R() * 0.12, vw = V[Math.floor(R() * V.length)];
          const cs = vw.map((f, i) => coef(jit(f, 0.08), [90, 130, 180][i]));
          const fric = R() < 0.4, i0 = Math.round(t * sr), n = Math.round(syl * sr);
          const fv = f0 * (1 + (R() - 0.5) * 0.15);
          for (let i = 0; i < n && i0 + i < d.length; i++) {
            const tt = i / n;
            const e = Math.sin(Math.PI * Math.min(1, tt * 1.4)) ** 2;
            ph += fv * (1 - 0.08 * tt) / sr; if (ph >= 1) ph -= 1;
            const glot = ph < 0.4 ? Math.sin(Math.PI * ph / 0.4) ** 2 - 0.3 : -0.3;
            let x = (glot * (1 - breath) + (R() * 2 - 1) * breath * 0.7) * e;
            let y = 0;
            for (let k = 0; k < 3; k++) {
              const [b0, b2, a1, a2] = cs[k], s2 = st[k];
              const out = b0 * x + b2 * s2[1] - a1 * s2[2] - a2 * s2[3];
              s2[1] = s2[0]; s2[0] = x; s2[3] = s2[2]; s2[2] = out;
              y += out * [1, 0.6, 0.3][k];
            }
            if (fric && tt < 0.18) y += (R() * 2 - 1) * 0.05 * (1 - tt / 0.18);
            d[i0 + i] += y * gain;
          }
          t += syl + 0.02 + R() * 0.09;
        }
      }
      // 遠くから聞こえるように少しこもらせる
      let y = 0;
      for (let i = 0; i < d.length; i++) { y += 0.35 * (d[i] - y); d[i] = y; }
      const fade = Math.round(0.25 * sr);
      for (let i = 0; i < fade; i++) { d[i] *= i / fade; d[d.length - 1 - i] *= i / fade; }
      return norm(d, 0.6);
    },
  };
  return gen;
})();
if (typeof module !== 'undefined') module.exports = { SFXGen };
