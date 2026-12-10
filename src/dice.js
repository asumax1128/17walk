// ============================================================
//  dice.js — 3Dサイコロ（物理っぽい転がり・音）
//  出目はエンジン側で決まっている（S.dice）。演出はその目で止まるように逆算する。
// ============================================================
'use strict';

const DieFX = (() => {
  const SIZE = 46;
  // 各面を正面（=真上から見た上面）に向けるための回転
  const ORIENT = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 5: [-90, 0], 2: [90, 0] };
  const PIPS = {
    1: [[2, 2]], 2: [[1, 3], [3, 1]], 3: [[1, 3], [2, 2], [3, 1]], 4: [[1, 1], [1, 3], [3, 1], [3, 3]],
    5: [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3]], 6: [[1, 1], [2, 1], [3, 1], [1, 3], [2, 3], [3, 3]],
  };
  const FACES = [['front', 1], ['back', 6], ['right', 3], ['left', 4], ['top', 5], ['bottom', 2]];

  function faceHTML(n) {
    return PIPS[n].map(([r, c]) => `<i class="pip${n === 1 ? ' one' : ''}" style="grid-row:${r};grid-column:${c}"></i>`).join('');
  }
  function dieHTML(id, st) {
    const tf = st ? posTF(st) : 'translate(-200px,-200px)';
    const rot = st ? rotTF(st) : '';
    return `<div class="die3" id="${id}" style="transform:${tf}"><div class="dshadow"></div><div class="cube" style="transform:${rot}">${FACES.map(([c, n]) => `<div class="face ${c}">${faceHTML(n)}</div>`).join('')}</div></div>`;
  }
  const posTF = s => `translate(${s.x.toFixed(1)}px,${(s.y - (s.h || 0) * .35).toFixed(1)}px) scale(${(1 + (s.h || 0) * .004).toFixed(3)})`;
  const rotTF = s => `rotateZ(${s.rz.toFixed(1)}deg) rotateX(${s.rx.toFixed(1)}deg) rotateY(${s.ry.toFixed(1)}deg)`;

  // ---------- 音（WebAudio でカラカラ鳴らす） ----------
  let ac = null;
  function clack(vol, pitch = 1) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const len = 0.045;
      const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * len), ac.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 7);
      const src = ac.createBufferSource(); src.buffer = buf;
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = (1800 + Math.random() * 1600) * pitch; f.Q.value = 4;
      const g = ac.createGain(); g.gain.value = Math.min(0.55, vol);
      src.connect(f).connect(g).connect(ac.destination); src.start();
    } catch (e) { /* 音なしで続行 */ }
  }

  // ---------- 物理シミュレーション ----------
  // area: {x0,y0,w,h}（その中を転がる）、2個のサイコロを同時に投げる
  function simulate(area, from, faces) {
    const dt = 1 / 120, G = 2600, D = SIZE;
    const ds = faces.map((f, i) => {
      const dir = from === 'bottom' ? -1 : 1;
      return {
        x: area.x0 + (from === 'bottom' ? 6 + i * 30 : area.w - D - 6 - i * 30) + Math.random() * 10,
        y: area.y0 + (from === 'bottom' ? area.h - D - 4 : 4) - dir * Math.random() * 4,
        vx: (from === 'bottom' ? 1 : -1) * (380 + Math.random() * 320),
        vy: dir * (260 + Math.random() * 260) * (from === 'bottom' ? 1 : -1) * -1,
        h: 50 + Math.random() * 30, vh: 160 + Math.random() * 140,
        dist: 0, frames: [], face: f,
      };
    });
    // 下から投げる → 上向き（vy<0）、上から → 下向き
    ds.forEach(d => { d.vy = (from === 'bottom' ? -1 : 1) * Math.abs(d.vy); });
    const events = [];
    let t = 0;
    for (let step = 0; step < 120 * 3.6; step++) {
      t += dt;
      for (const d of ds) {
        d.vh -= G * dt; d.h += d.vh * dt;
        if (d.h <= 0) {
          d.h = 0;
          if (Math.abs(d.vh) > 140) { events.push([t, Math.min(1, Math.abs(d.vh) / 900) * .5, 1]); d.vh = -d.vh * .42; d.vx *= .86; d.vy *= .86; }
          else d.vh = 0;
        }
        const fr = d.h > 0 ? .999 : .984;
        d.vx *= fr; d.vy *= fr;
        d.x += d.vx * dt; d.y += d.vy * dt;
        const L = area.x0, R = area.x0 + area.w - D, T = area.y0, B = area.y0 + area.h - D;
        if (d.x < L) { d.x = L; if (Math.abs(d.vx) > 40) events.push([t, Math.abs(d.vx) / 2000, .8]); d.vx = Math.abs(d.vx) * .55; }
        if (d.x > R) { d.x = R; if (Math.abs(d.vx) > 40) events.push([t, Math.abs(d.vx) / 2000, .8]); d.vx = -Math.abs(d.vx) * .55; }
        if (d.y < T) { d.y = T; if (Math.abs(d.vy) > 40) events.push([t, Math.abs(d.vy) / 2000, .8]); d.vy = Math.abs(d.vy) * .55; }
        if (d.y > B) { d.y = B; if (Math.abs(d.vy) > 40) events.push([t, Math.abs(d.vy) / 2000, .8]); d.vy = -Math.abs(d.vy) * .55; }
      }
      // サイコロ同士の衝突
      const [a, b] = ds;
      const dx = b.x - a.x, dy = b.y - a.y, dd = Math.hypot(dx, dy);
      if (dd < D * .95 && dd > 0.01) {
        const nx = dx / dd, ny = dy / dd, ov = D * .95 - dd;
        a.x -= nx * ov / 2; a.y -= ny * ov / 2; b.x += nx * ov / 2; b.y += ny * ov / 2;
        const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rel > 0) {
          a.vx -= rel * nx * .9; a.vy -= rel * ny * .9; b.vx += rel * nx * .9; b.vy += rel * ny * .9;
          events.push([t, Math.min(.5, rel / 1200), 1.25]);
        }
      }
      for (const d of ds) {
        const last = d.frames[d.frames.length - 1];
        if (last) d.dist += Math.hypot(d.x - last.x, d.y - last.y) + Math.abs(d.h - last.h) * .5;
        d.frames.push({ x: d.x, y: d.y, h: d.h, dist: d.dist });
      }
      if (ds.every(d => d.h === 0 && d.vh === 0 && Math.hypot(d.vx, d.vy) < 12)) break;
    }
    // 回転：最終的に出目が上を向くように、移動距離に合わせて減速しながら回す
    for (const d of ds) {
      const [fx, fy] = ORIENT[d.face];
      const fz = Math.random() * 50 - 25;
      const turns = () => (2 + Math.floor(Math.random() * 3)) * 360 * (Math.random() < .5 ? 1 : -1);
      d.rot = { sx: fx + turns() + Math.random() * 180, sy: fy + turns() + Math.random() * 180, sz: fz + Math.random() * 200 - 100, fx, fy, fz };
      const total = d.dist || 1;
      for (const f of d.frames) {
        const p = Math.min(1, f.dist / total);
        const e = 1 - Math.pow(1 - p, 1.6);
        f.rx = d.rot.sx + (fx - d.rot.sx) * e;
        f.ry = d.rot.sy + (fy - d.rot.sy) * e;
        f.rz = d.rot.sz + (fz - d.rot.sz) * e;
      }
      const last = d.frames[d.frames.length - 1];
      last.rx = fx; last.ry = fy; last.rz = fz; last.h = 0;
    }
    return { ds, events, dur: ds[0].frames.length * dt };
  }

  // 実行：groups = [{ ids:[id,id], faces:[n,n], area, from }]。終わったら最終位置を返す
  function roll(groups, onDone) {
    const sims = groups.map(g => Object.assign({}, g, simulate(g.area, g.from, g.faces)));
    const dt = 1 / 120;
    const dur = Math.max(...sims.map(s => s.ds[0].frames.length)) * dt;
    const evs = sims.flatMap(s => s.events).sort((a, b) => a[0] - b[0]);
    let ei = 0;
    const t0 = performance.now();
    function frame(now) {
      const t = (now - t0) / 1000;
      let alive = true;
      for (const s of sims) s.ds.forEach((d, i) => {
        const el = document.getElementById(s.ids[i]);
        if (!el) { alive = false; return; }
        const f = d.frames[Math.min(d.frames.length - 1, Math.floor(t / dt))];
        el.style.transform = posTF(f);
        el.firstElementChild.style.cssText = `transform:translate(${(f.h * .25).toFixed(1)}px,${(f.h * .5).toFixed(1)}px) scale(${(1 + f.h * .006).toFixed(3)});opacity:${Math.max(.25, .55 - f.h * .003).toFixed(2)}`;
        el.lastElementChild.style.transform = rotTF(f);
      });
      while (ei < evs.length && evs[ei][0] <= t) { clack(evs[ei][1], evs[ei][2]); ei++; }
      if (alive && t < dur) requestAnimationFrame(frame);
      else onDone(sims.map(s => s.ds.map(d => { const f = d.frames[d.frames.length - 1]; return { x: f.x, y: f.y, h: 0, rx: f.rx, ry: f.ry, rz: f.rz }; })), alive);
    }
    requestAnimationFrame(frame);
  }

  // 手の中でカラカラ振る音
  let shakeTimer = null;
  function shakeStart() {
    if (shakeTimer) return;
    shakeTimer = setInterval(() => { clack(.12 + Math.random() * .1, 1.4); if (Math.random() < .6) setTimeout(() => clack(.1, 1.6), 40); }, 95);
  }
  function shakeStop() { clearInterval(shakeTimer); shakeTimer = null; }

  return { SIZE, dieHTML, roll, shakeStart, shakeStop, clack };
})();
