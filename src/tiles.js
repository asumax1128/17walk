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
  const stick = (x, y, col, h = 9) =>
    `<rect x="${x - 2}" y="${y - h / 2}" width="4" height="${h}" rx="1.6" fill="${col}"/><line x1="${x - 2}" y1="${y}" x2="${x + 2}" y2="${y}" stroke="#fff" stroke-width=".8"/>`;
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
  const S = {
    2: [[15, 10, GREEN], [15, 30, GREEN]],
    3: [[15, 10, GREEN], [9, 30, GREEN], [21, 30, GREEN]],
    4: [[9, 10, GREEN], [21, 10, GREEN], [9, 30, GREEN], [21, 30, GREEN]],
    5: [[8, 10, GREEN], [22, 10, GREEN], [15, 20, RED], [8, 30, GREEN], [22, 30, GREEN]],
    6: [[7, 10, GREEN], [15, 10, GREEN], [23, 10, GREEN], [7, 30, GREEN], [15, 30, GREEN], [23, 30, GREEN]],
    7: [[15, 6, RED], [7, 20, GREEN], [15, 20, GREEN], [23, 20, GREEN], [7, 33, GREEN], [15, 33, GREEN], [23, 33, GREEN]],
    8: [[6, 10, GREEN], [12, 10, GREEN], [18, 10, GREEN], [24, 10, GREEN], [6, 30, GREEN], [12, 30, GREEN], [18, 30, GREEN], [24, 30, GREEN]],
    9: [[7, 7, GREEN], [15, 7, RED], [23, 7, GREEN], [7, 20, GREEN], [15, 20, RED], [23, 20, GREEN], [7, 33, GREEN], [15, 33, RED], [23, 33, GREEN]],
  };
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
    out.push(wrap(S[n].map(s => stick(...s)).join('')));
  }
  // 字牌
  const H = [['東', INK], ['南', INK], ['西', INK], ['北', INK]];
  for (const [ch, col] of H) out.push(wrap(`<text x="15" y="29" text-anchor="middle" font-size="22" fill="${col}" ${font}>${ch}</text>`));
  out.push(wrap(`<rect x="5" y="7" width="20" height="26" rx="2" fill="none" stroke="${NAVY}" stroke-width="2"/>`));
  out.push(wrap(`<text x="15" y="29" text-anchor="middle" font-size="22" fill="${GREEN}" ${font}>發</text>`));
  out.push(wrap(`<text x="15" y="29" text-anchor="middle" font-size="22" fill="${RED}" ${font}>中</text>`));
  return out;
})();
