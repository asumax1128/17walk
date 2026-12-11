// ============================================================
//  sound.js — BGM・効果音（すべてその場で合成）
//  音源ファイルは使わない。効果音の波形は sfxgen.js で作る。
// ============================================================
'use strict';

const Sound = (() => {
  let ctx = null, comp, master, bgmG, sfxG, rev, room, noise = null, warpLfo = null;
  const bank = {};
  const cfg = () => (typeof SET !== 'undefined' ? SET : { bgm: true, se: true, vol: 0.8, mute: false });

  function impulse(sec, decay) {
    const len = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return b;
  }
  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.connect(ctx.destination);
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .2;
    comp.connect(master);
    rev = ctx.createConvolver(); rev.buffer = impulse(3.2, 2.6);
    const revG = ctx.createGain(); revG.gain.value = .32; rev.connect(revG).connect(comp);
    // 卓まわりの短い残響（打牌などは乾いた部屋の響きで）
    room = ctx.createConvolver(); room.buffer = impulse(0.35, 5);
    const roomG = ctx.createGain(); roomG.gain.value = .5; room.connect(roomG).connect(comp);
    // BGM は遅延線を通す（ぐにゃあの時だけ遅延時間を揺らして音程を歪ませる）
    bgmG = ctx.createGain();
    const wd = ctx.createDelay(0.2); wd.delayTime.value = 0.03;
    warpLfo = ctx.createGain(); warpLfo.gain.value = 0;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 2.3; lfo.connect(warpLfo).connect(wd.delayTime); lfo.start();
    bgmG.connect(wd); wd.connect(comp); wd.connect(rev);
    sfxG = ctx.createGain(); sfxG.connect(comp);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    buildBank();
    apply();
    document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend(); else ctx.resume(); });
    return true;
  }
  function apply() {
    if (!ctx) return;
    const c = cfg(), t = ctx.currentTime;
    master.gain.setTargetAtTime(c.mute ? 0 : (+c.vol || .8), t, .05);
    bgmG.gain.setTargetAtTime(c.bgm ? .5 : 0, t, .3);
    sfxG.gain.setTargetAtTime(c.se ? .95 : 0, t, .05);
  }
  function unlock() {
    if (!init()) return;
    if (ctx.state === 'suspended') ctx.resume();
    if (!BGM.timer) BGM.timer = setInterval(schedule, 30);
  }
  const ok = () => ctx && ctx.state === 'running';
  const now = () => ctx.currentTime;

  // ---------- 部品 ----------
  function env(g, t, a, peak, dur, rel = dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + rel);
  }
  function osc(type, f, t, dur, peak, dest, o = {}) {
    const s = ctx.createOscillator(), g = ctx.createGain();
    s.type = type; s.frequency.setValueAtTime(f, t);
    if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || dur));
    if (o.detune) s.detune.value = o.detune;
    env(g, t, o.a || .005, peak, dur, o.rel || dur);
    let n = s;
    if (o.lp) { const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = o.lp; f2.Q.value = o.q || .7; s.connect(f2); n = f2; }
    n.connect(g).connect(dest || sfxG);
    s.start(t); s.stop(t + (o.a || .005) + (o.rel || dur) + .05);
    return s;
  }
  function nz(t, dur, peak, type, freq, q, dest, a = .002) {
    const s = ctx.createBufferSource(); s.buffer = noise;
    s.playbackRate.value = .8 + Math.random() * .4;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); env(g, t, a, peak, dur);
    s.connect(f).connect(g).connect(dest || sfxG);
    s.start(t, Math.random()); s.stop(t + a + dur + .05);
    return f;
  }

  // ---------- 効果音（生成した波形を鳴らす） ----------
  function toBuf(d) { const b = ctx.createBuffer(1, d.length, ctx.sampleRate); b.copyToChannel(d, 0); return b; }
  function make(name, n, ...args) { bank[name] = []; for (let i = 0; i < n; i++) bank[name].push(toBuf(SFXGen[name](ctx.sampleRate, ...args))); }
  function buildBank() {
    const sr = ctx.sampleRate;
    make('slap', 8); make('tap', 6); make('die', 8); make('stick', 2); make('topple', 2);
    make('taiko', 3); make('hyoshigi', 2); make('tick', 3); make('heart', 1);
    bank.bills = [toBuf(SFXGen.bills(sr, 3)), toBuf(SFXGen.bills(sr, 10))];
    bank.babble = [];
    // ざわめきは生成に少し時間がかかるので後回し
    let k = 0;
    const more = () => { if (k++ < 4) { bank.babble.push(toBuf(SFXGen.babble(sr))); setTimeout(more, 60); } };
    setTimeout(more, 200);
  }
  const pickBuf = name => { const a = bank[name]; return a && a.length ? a[Math.floor(Math.random() * a.length)] : null; };
  // o: { gain, rate, pan, room(残響量), hall(大きな残響), delay }
  function play(name, o = {}) {
    if (!ok()) return null;
    const buf = typeof name === 'string' ? (o.index != null ? bank[name][o.index] : pickBuf(name)) : name;
    if (!buf) return null;
    const t = now() + (o.delay || 0);
    const src = ctx.createBufferSource(); src.buffer = buf;
    src.playbackRate.value = o.rate || (1 + (Math.random() - .5) * .06);
    const g = ctx.createGain(); g.gain.value = o.gain == null ? 1 : o.gain;
    let n = src.connect(g);
    if (o.pan != null && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; n = n.connect(p); }
    n.connect(sfxG);
    const send = (bus, amt) => { if (amt) { const s2 = ctx.createGain(); s2.gain.value = amt; n.connect(s2).connect(bus); } };
    send(room, o.room == null ? .35 : o.room); send(rev, o.hall || 0);
    src.start(t);
    return src;
  }
  const sfx = {
    click() { play('tap', { gain: .35, rate: 1.15 }); },
    select() { play('tap', { gain: .6 }); },
    slap(strong = false) { play('slap', { gain: strong ? 1 : .85, pan: (Math.random() - .5) * .3 }); },
    boom(peak = 1) { play('taiko', { gain: peak, hall: .5, rate: .97 + Math.random() * .06 }); },
    stinger() { // リーチ：強打＋リーチ棒＋太鼓
      play('slap', { gain: 1 }); play('stick', { gain: .75, delay: .2 }); play('taiko', { gain: .85, hall: .5, delay: .02 });
    },
    ron() { // 太鼓＋手牌を倒す音
      play('taiko', { gain: 1, hall: .6 }); play('taiko', { gain: .5, hall: .6, delay: .09, rate: .92 });
      play('topple', { gain: .9, delay: .14 });
    },
    gong(peak = .6) { play('hyoshigi', { gain: peak + .2, hall: .7 }); play('hyoshigi', { gain: peak, hall: .7, delay: .42 }); },
    lose() { play('taiko', { gain: .55, hall: .5, rate: .82 }); },
    coins() { play('bills', { index: 1, gain: .8 }); },
    offer() { play('bills', { index: 0, gain: .7 }); },
    tick() { play('tick', { gain: .8, room: .1 }); },
    heart(peak = .6) { play('heart', { gain: peak + .3, room: .1 }); },
    zawa(n = 3) {
      if (!bank.babble || !bank.babble.length) return;
      play('babble', { gain: .45 + Math.min(n, 8) * .05, rate: .92 + Math.random() * .16, pan: (Math.random() - .5) * 1.2, room: .2, hall: .5 });
    },
    warp() { // ぐにゃあ：BGM そのものの音程を揺らし、ざわめきを引き伸ばす
      if (!ok()) return;
      const t = now();
      warpLfo.gain.cancelScheduledValues(t);
      warpLfo.gain.setValueAtTime(0, t); warpLfo.gain.linearRampToValueAtTime(0.012, t + .5); warpLfo.gain.linearRampToValueAtTime(0, t + 2.3);
      play('taiko', { gain: .7, hall: .6, rate: .7 });
      const b = play('babble', { gain: .5, hall: .6, rate: .7 });
      if (b) b.playbackRate.linearRampToValueAtTime(.35, t + 2.2);
    },
    swish() { play('tap', { gain: .55 }); play('slap', { gain: .35, delay: .05 }); },
  };
  function clack(vol, pitch = 1) { play('die', { gain: Math.min(1, vol * 1.8), rate: pitch * (.95 + Math.random() * .1), room: .25 }); }

  // ---------- BGM（シーケンサ） ----------
  const BGM = { mode: 'none', layer: null, step: 0, next: 0, timer: null, rise: 0 };
  const ST = n => Math.pow(2, n / 12);
  const C2 = 65.41;
  const BPM = { title: 56, calm: 76, tense: 100 };
  function fadeLayer(L) {
    if (!L) return;
    const t = now();
    L.out.gain.cancelScheduledValues(t); L.out.gain.setTargetAtTime(0, t, .6);
    setTimeout(() => L.nodes.forEach(n => { try { n.stop(); } catch (e) { /* */ } }), 4000);
  }
  function sustain(L, type, f, gain, lp, lfoRate = 0, lfoDepth = 0, detune = 0) {
    const s = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
    s.type = type; s.frequency.value = f; s.detune.value = detune;
    fl.type = 'lowpass'; fl.frequency.value = lp; g.gain.value = gain;
    s.connect(fl).connect(g).connect(L.out); s.start(); L.nodes.push(s);
    if (lfoRate) {
      const l = ctx.createOscillator(), lg = ctx.createGain();
      l.frequency.value = lfoRate; lg.gain.value = lfoDepth; l.connect(lg).connect(g.gain); l.start(); L.nodes.push(l);
    }
    return s;
  }
  function makeLayer(m) {
    const L = { out: ctx.createGain(), nodes: [], osc: [] };
    L.out.gain.value = 0; L.out.connect(bgmG); L.out.gain.setTargetAtTime(1, now(), 1.2);
    if (m === 'title') {
      sustain(L, 'sawtooth', C2, .09, 220, .07, .05, -8); sustain(L, 'sawtooth', C2 * 1.5, .06, 260, .05, .04, 7);
      sustain(L, 'sine', C2 / 2, .2, 200);
    } else if (m === 'calm') {
      sustain(L, 'sawtooth', C2 * 2, .022, 700, .11, .02); sustain(L, 'sawtooth', C2 * 2 * ST(1), .018, 700, .09, .018);
      sustain(L, 'sine', C2, .1, 200);
    } else if (m === 'tense') {
      for (const n of [0, 1, 6]) L.osc.push(sustain(L, 'sawtooth', C2 * 4 * ST(n), .026, 2200, 9.5, .024, Math.random() * 10 - 5));
      L.osc.push(sustain(L, 'sawtooth', C2, .07, 260));
    }
    return L;
  }
  function setMode(m) {
    if (m === BGM.mode) return;
    BGM.mode = m;
    if (!ctx) return;
    fadeLayer(BGM.layer); BGM.layer = null;
    if (m !== 'none') BGM.layer = makeLayer(m);
    BGM.step = 0; BGM.rise = 0; BGM.next = now() + .15;
  }
  const PIANO = [[0, 12], [6, 15], [12, 13], [24, 12], [30, 8], [40, 7], [48, 13], [54, 12], [58, 11], [62, 12]];
  const OST = [0, 0, 0, 1, 0, 0, -5, -4];
  function piano(f, t, g = .09) {
    osc('triangle', f, t, 2.2, g, BGM.layer.out, { a: .004, rel: 2.2 });
    osc('sine', f * 2, t, 1.2, g * .35, BGM.layer.out, { a: .004, rel: 1.2 });
  }
  function kick(t, g) { osc('sine', 90, t, .35, g, BGM.layer.out, { to: 35, glide: .25 }); }
  function bass(f, t, dur, g) { osc('sawtooth', f, t, dur, g, BGM.layer.out, { lp: 420, q: 4, a: .008, rel: dur }); }
  function playStep(st, t) {
    const m = BGM.mode, L = BGM.layer;
    if (!L) return;
    const s16 = 60 / BPM[m] / 4;
    if (m === 'title') {
      const p = st % 64;
      for (const [pos, n] of PIANO) if (pos === p) piano(C2 * 4 * ST(n), t);
      if (p === 0) kick(t, .45);
      if (p === 32 && Math.random() < .6) nz(t, 1.6, .05, 'bandpass', 300, 1, L.out, .3);
    } else if (m === 'calm') {
      if (st % 2 === 0) bass(C2 * ST(OST[(st / 2) % 8]), t, s16 * 1.8, .16);
      if (st % 16 === 0) kick(t, .35);
      if (st % 16 === 8) kick(t, .2);
      if (st % 4 === 2) nz(t, .03, .03, 'highpass', 7000, .5, L.out);
      if (st % 128 === 64) piano(C2 * 8 * ST(1), t, .05);
    } else if (m === 'tense') {
      const tr = BGM.rise;
      bass(C2 * ST(OST[Math.floor(st / 2) % 8] + tr), t, s16 * .9, .15);
      if (st % 8 === 0) { osc('sine', 62, t, .16, .55, L.out, { to: 38 }); osc('sine', 55, t + .17, .2, .42, L.out, { to: 34 }); }
      if (st % 32 === 28) nz(t, s16 * 4, .08, 'bandpass', 1500, 1.5, L.out, s16 * 3);
      if (st % 32 === 31) {
        BGM.rise = (BGM.rise + 1) % 5;
        L.osc.forEach((o, i) => { const base = i < 3 ? C2 * 4 * ST([0, 1, 6][i]) : C2; o.frequency.setTargetAtTime(base * ST(BGM.rise), t + s16, .05); });
      }
    }
  }
  function schedule() {
    if (!ctx || BGM.mode === 'none' || !BGM.layer || ctx.state !== 'running') return;
    const s16 = 60 / BPM[BGM.mode] / 4;
    if (BGM.next < now() - 1) BGM.next = now() + .05;
    while (BGM.next < now() + .15) { playStep(BGM.step, BGM.next); BGM.next += s16; BGM.step++; }
  }

  return { unlock, apply, sfx, clack, setMode, get mode() { return BGM.mode; } };
})();
