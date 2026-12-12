// ============================================================
//  tiles.js — 牌の絵（SVG）
// ============================================================
'use strict';
const TILE_SVG = (() => {
  const NAVY = '#1d3d7a', RED = '#c8102e', GREEN = '#167340', INK = '#111';
  const KAN = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const font = `font-family="'Noto Serif JP','Hiragino Mincho ProN','Yu Mincho',serif" font-weight="900"`;
  const wrap = body => `<svg viewBox="0 0 30 40" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
  const coin = (x, y, r, col) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${col}"/><circle cx="${x}" cy="${y}" r="${r * .62}" fill="#fff"/><circle cx="${x}" cy="${y}" r="${r * .3}" fill="${col}"/>`;
  const out = [];
  // 萬子
  for (let n = 0; n < 9; n++) {
    out.push(wrap(`<text x="15" y="16" text-anchor="middle" font-size="14" fill="${INK}" ${font}>${KAN[n]}</text>` +
      `<text x="15" y="36" text-anchor="middle" font-size="15" fill="${RED}" ${font}>萬</text>`));
  }
  // 筒子
  const P = {
    1: [[15, 20, 11, RED]],
    2: [[15, 10, 6.5, GREEN], [15, 30, 6.5, NAVY]],
    3: [[7, 8, 5.2, NAVY], [15, 20, 5.2, RED], [23, 32, 5.2, GREEN]],
    4: [[8.5, 10, 5.5, NAVY], [21.5, 10, 5.5, GREEN], [8.5, 30, 5.5, GREEN], [21.5, 30, 5.5, NAVY]],
    5: [[8, 9, 5, NAVY], [22, 9, 5, GREEN], [15, 20, 5, RED], [8, 31, 5, GREEN], [22, 31, 5, NAVY]],
    6: [[9, 7, 4.6, GREEN], [21, 7, 4.6, GREEN], [9, 20, 4.6, RED], [21, 20, 4.6, RED], [9, 33, 4.6, RED], [21, 33, 4.6, RED]],
    7: [[6.5, 6, 3.8, GREEN], [15, 10, 3.8, GREEN], [23.5, 14, 3.8, GREEN], [9, 24, 4, RED], [21, 24, 4, RED], [9, 34, 4, RED], [21, 34, 4, RED]],
    8: [[9, 5.5, 3.9, NAVY], [21, 5.5, 3.9, NAVY], [9, 15, 3.9, NAVY], [21, 15, 3.9, NAVY], [9, 25, 3.9, NAVY], [21, 25, 3.9, NAVY], [9, 34.5, 3.9, NAVY], [21, 34.5, 3.9, NAVY]],
    9: [[6, 7, 3.9, NAVY], [15, 7, 3.9, NAVY], [24, 7, 3.9, NAVY], [6, 20, 3.9, RED], [15, 20, 3.9, RED], [24, 20, 3.9, RED], [6, 33, 3.9, GREEN], [15, 33, 3.9, GREEN], [24, 33, 3.9, GREEN]],
  };
  for (let n = 1; n <= 9; n++) {
    let b = P[n].map(c => coin(...c)).join('');
    if (n === 1) b += `<circle cx="15" cy="20" r="13" fill="none" stroke="${NAVY}" stroke-width="1.6" stroke-dasharray="2 1.4"/>`;
    out.push(wrap(b));
  }
  // 索子
  // 一索：鳥
  out.push(wrap(
    `<ellipse cx="15" cy="23" rx="7" ry="9" fill="${GREEN}"/>` +
    `<circle cx="15" cy="11" r="4.4" fill="${GREEN}"/><circle cx="16.3" cy="10.2" r="1.2" fill="#fff"/>` +
    `<path d="M19 11 L24 12.5 L19 13.5 Z" fill="${RED}"/>` +
    `<path d="M10 30 L5 38 M15 32 L15 39 M20 30 L25 38" stroke="${RED}" stroke-width="2" stroke-linecap="round"/>` +
    `<path d="M11 20 Q15 26 19 20" stroke="#fff" stroke-width="1.2" fill="none"/>`));
  // 骨型の竹（両端にこぶ）。(x1,y1)→(x2,y2) に置く
  const bone = (x1, y1, x2, y2, col) => {
    const L = Math.hypot(x2 - x1, y2 - y1), a = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI - 90;
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, h = L / 2, w = 1.5, k = 1.15;
    return `<g transform="translate(${cx.toFixed(2)} ${cy.toFixed(2)}) rotate(${a.toFixed(1)})">` +
      `<rect x="${-w}" y="${-h + .6}" width="${w * 2}" height="${L - 1.2}" fill="${col}"/>` +
      `<circle cx="${-w + .2}" cy="${-h + k * .9}" r="${k}" fill="${col}"/><circle cx="${w - .2}" cy="${-h + k * .9}" r="${k}" fill="${col}"/>` +
      `<circle cx="${-w + .2}" cy="${h - k * .9}" r="${k}" fill="${col}"/><circle cx="${w - .2}" cy="${h - k * .9}" r="${k}" fill="${col}"/>` +
      `<rect x="-1.9" y="-1.1" width="3.8" height="2.2" rx=".6" fill="${col}"/>` +
      `<line x1="0" y1="${-h + 1.6}" x2="0" y2="-1.6" stroke="#fff" stroke-width=".6" stroke-linecap="round"/>` +
      `<line x1="0" y1="1.6" x2="0" y2="${h - 1.6}" stroke="#fff" stroke-width=".6" stroke-linecap="round"/>` +
      `<line x1="-1.3" y1="-.45" x2="1.3" y2="-.45" stroke="#fff" stroke-width=".45" stroke-linecap="round"/>` +
      `<line x1="-1.3" y1=".45" x2="1.3" y2=".45" stroke="#fff" stroke-width=".45" stroke-linecap="round"/></g>`;
  };
  const T2 = [3.5, 18.5], B2 = [21.5, 36.5];          // 2段のとき
  const R1 = [2.5, 13], R2 = [14.8, 25.2], R3 = [27, 37.5]; // 3段のとき
  const SB = {
    2: [[15, ...T2, GREEN], [15, ...B2, GREEN]],
    3: [[15, ...T2, GREEN], [9, ...B2, GREEN], [21, ...B2, GREEN]],
    4: [[8.5, ...T2, GREEN], [21.5, ...T2, GREEN], [8.5, ...B2, GREEN], [21.5, ...B2, GREEN]],
    5: [[6, ...T2, GREEN], [24, ...T2, GREEN], [15, 12.5, 27.5, RED], [6, ...B2, GREEN], [24, ...B2, GREEN]],
    6: [[6, ...T2, GREEN], [15, ...T2, GREEN], [24, ...T2, GREEN], [6, ...B2, GREEN], [15, ...B2, GREEN], [24, ...B2, GREEN]],
    7: [[15, ...R1, RED], [6, ...R2, GREEN], [15, ...R2, GREEN], [24, ...R2, GREEN], [6, ...R3, GREEN], [15, ...R3, GREEN], [24, ...R3, GREEN]],
    9: [[6, ...R1, GREEN], [15, ...R1, RED], [24, ...R1, GREEN], [6, ...R2, GREEN], [15, ...R2, RED], [24, ...R2, GREEN], [6, ...R3, GREEN], [15, ...R3, RED], [24, ...R3, GREEN]],
  };
  for (let n = 2; n <= 9; n++) {
    if (n === 8) {
      // 八索：上は「Λ」、下は「V」を左右の縦の竹で挟む形
      out.push(wrap(
        bone(6, 3.6, 6, 17, GREEN) + bone(24, 3.6, 24, 17, GREEN) +
        bone(13.8, 6.2, 7.4, 15.4, GREEN) + bone(16.2, 6.2, 22.6, 15.4, GREEN) +
        bone(6, 23, 6, 36.4, GREEN) + bone(24, 23, 24, 36.4, GREEN) +
        bone(7.4, 24.6, 13.8, 33.8, GREEN) + bone(22.6, 24.6, 16.2, 33.8, GREEN)));
      continue;
    }
    out.push(wrap(SB[n].map(([x, y1, y2, col]) => bone(x, y1, x, y2, col)).join('')));
  }
  // 字牌
  const H = [['東', INK], ['南', INK], ['西', INK], ['北', INK]];
  for (const [ch, col] of H) out.push(wrap(`<text x="15" y="29" text-anchor="middle" font-size="22" fill="${col}" ${font}>${ch}</text>`));
  // 白：青い太枠＋内側の細線（一般的な白の意匠）
  out.push(wrap(`<rect x="4.5" y="5.5" width="21" height="29" rx="1.2" fill="none" stroke="${NAVY}" stroke-width="2.4"/>` +
    `<rect x="7.6" y="8.6" width="14.8" height="22.8" rx=".6" fill="none" stroke="${NAVY}" stroke-width=".7"/>`));
  out.push(wrap(`<text x="15" y="29" text-anchor="middle" font-size="22" fill="${GREEN}" ${font}>發</text>`));
  out.push(wrap(`<text x="15" y="29" text-anchor="middle" font-size="22" fill="${RED}" ${font}>中</text>`));
  return out;
})();
