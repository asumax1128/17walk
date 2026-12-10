// ============================================================
//  sound.js — BGM・効果音・ナレーション音声（すべてその場で合成）
//  音源ファイルは使わない。WebAudio で鳴らし、声は端末の読み上げ機能を使う。
// ============================================================
'use strict';

const Sound = (() => {
  let ctx = null, comp, master, bgmG, sfxG, rev, noise = null;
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
    bgmG = ctx.createGain(); bgmG.connect(comp); bgmG.connect(rev);
    sfxG = ctx.createGain(); sfxG.connect(comp);
    const sr = ctx.createGain(); sr.gain.value = .25; sfxG.connect(sr).connect(rev);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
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

  // ---------- 効果音 ----------
  const sfx = {
    click() { if (!ok()) return; const t = now(); osc('square', 1500, t, .025, .08, null, { lp: 3000 }); nz(t, .02, .1, 'highpass', 3000, .7); },
    select() { if (!ok()) return; const t = now(); nz(t, .03, .22, 'bandpass', 3200, 3); osc('sine', 900, t, .04, .06); },
    slap() { // 牌を叩きつける「パチッ」
      if (!ok()) return; const t = now();
      nz(t, .07, .7, 'bandpass', 2400 + Math.random() * 500, 2.2);
      nz(t, .03, .5, 'highpass', 5000, .5);
      osc('sine', 190, t, .07, .35, null, { to: 80 });
    },
    boom(peak = 1) { // ドンッ
      if (!ok()) return; const t = now();
      osc('sine', 120, t, .9, peak, null, { to: 32, glide: .7 });
      osc('triangle', 70, t, .6, peak * .5, null, { to: 30 });
      nz(t, .45, peak * .55, 'lowpass', 500, .8);
    },
    stinger() { // リーチ：不協和の一撃
      if (!ok()) return; const t = now();
      this.boom(.8);
      for (const f of [55, 58.27, 82.41, 116.54, 155.56, 233.08, 246.94]) osc('sawtooth', f, t, 1.8, .07, null, { lp: 2400, a: .01, detune: Math.random() * 14 - 7 });
      nz(t, 1.2, .18, 'bandpass', 900, .6, null, .01);
    },
    ron() {
      if (!ok()) return; const t = now();
      this.boom(1.1);
      for (const f of [220, 233.08, 311.13, 329.63, 466.16]) {
        const s = osc('sawtooth', f, t + .05, 2.4, .05, null, { lp: 3200, a: .02 });
        const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 13; lg.gain.value = 18;
        l.connect(lg).connect(s.detune); l.start(t); l.stop(t + 2.6);
      }
      for (const f of [41.2, 43.65]) osc('sawtooth', f, t, 2.5, .12, null, { lp: 300 });
    },
    gong(peak = .5) {
      if (!ok()) return; const t = now();
      for (const [f, g] of [[65, 1], [131.3, .6], [197.4, .4], [273.1, .3], [361, .2]]) osc('sine', f, t, 3.5, peak * g * .5, null, { a: .01 });
      nz(t, .3, peak * .3, 'lowpass', 1200, .5);
    },
    lose() {
      if (!ok()) return; const t = now();
      [392, 369.99, 349.23, 329.63].forEach((f, i) => osc('sawtooth', f, t + i * .14, .5, .05, null, { lp: 1400, to: f * .94 }));
      osc('sine', 90, t, 1.2, .3, null, { to: 40 });
    },
    coins() { // ペリカの音
      if (!ok()) return; const t = now();
      for (let i = 0; i < 12; i++) {
        const tt = t + Math.random() * .7, f = 2600 + Math.random() * 1600;
        osc('sine', f, tt, .25, .06, null, { rel: .25 }); osc('sine', f * 1.47, tt, .18, .03, null, { rel: .18 });
        nz(tt, .015, .08, 'highpass', 6000, .5);
      }
    },
    tick() { if (!ok()) return; const t = now(); osc('sine', 1100, t, .05, .18); nz(t, .02, .15, 'bandpass', 2000, 6); },
    heart(peak = .6) { // ドクン
      if (!ok()) return; const t = now();
      osc('sine', 62, t, .18, peak, null, { to: 38 }); osc('sine', 55, t + .2, .22, peak * .75, null, { to: 34 });
    },
    zawa(n = 3) { // ざわ……（ささやき声のようなノイズ）
      if (!ok()) return;
      const t = now();
      for (let i = 0; i < Math.min(6, n + 1); i++) {
        const tt = t + i * .2 + Math.random() * .15;
        const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        const out = pan || sfxG;
        if (pan) { pan.pan.value = Math.random() * 1.6 - .8; pan.connect(sfxG); }
        for (const [f, q] of [[700 + Math.random() * 300, 7], [1500 + Math.random() * 600, 9], [2600 + Math.random() * 400, 8]]) {
          const fl = nz(tt, .32, .13, 'bandpass', f, q, out, .06);
          fl.frequency.setValueAtTime(f, tt); fl.frequency.linearRampToValueAtTime(f * .8, tt + .15); fl.frequency.linearRampToValueAtTime(f * 1.1, tt + .3);
        }
      }
    },
    warp() { // ぐにゃあ
      if (!ok()) return; const t = now();
      for (const f of [196, 207.65, 293.66]) {
        const s = osc('sawtooth', f, t, 2.2, .07, null, { lp: 1500, to: f * .45, glide: 2, a: .05 });
        const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.setValueAtTime(3, t); l.frequency.linearRampToValueAtTime(9, t + 2);
        lg.gain.value = 60; l.connect(lg).connect(s.detune); l.start(t); l.stop(t + 2.4);
      }
      osc('sine', 80, t, 2, .3, null, { to: 30 });
    },
    swish() { if (!ok()) return; const t = now(); const f = nz(t, .35, .25, 'bandpass', 600, 1.5, null, .1); f.frequency.exponentialRampToValueAtTime(4000, t + .3); },
  };
  function clack(vol, pitch = 1) { // サイコロ
    if (!ok()) return; const t = now();
    nz(t, .04, Math.min(.6, vol), 'bandpass', (1800 + Math.random() * 1600) * pitch, 4);
  }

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

// ---------- ナレーション音声（端末の読み上げ機能） ----------
const Voice = (() => {
  const has = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const PRESET = {
    narr: [.55, .88], weak: [1.35, 1.12], mid: [.8, .98], strong: [.6, .82], shark: [.4, .85],
  };
  let voice = null;
  function pick() {
    if (!has) return null;
    const vs = speechSynthesis.getVoices().filter(v => /^ja/i.test(v.lang));
    voice = vs.find(v => /Otoya|Ichiro|Keita|Hattori|男/i.test(v.name)) || vs.find(v => /Google/i.test(v.name)) || vs[0] || null;
    return voice;
  }
  if (has) { pick(); speechSynthesis.onvoiceschanged = pick; }
  function clean(html) {
    return String(html).replace(/<small>.*?<\/small>/g, '').replace(/<[^>]+>/g, '\n')
      .replace(/&[a-z]+;/g, '').replace(/[「」『』]/g, '')
      .replace(/っ?[…‥]+[っ]?/g, '、').replace(/――|—/g, '、')
      .replace(/っ([！？!?])/g, '$1').replace(/\s+/g, '、').replace(/、+/g, '、').replace(/^、|、$/g, '');
  }
  function speak(html, who = 'narr') {
    const c = typeof SET !== 'undefined' ? SET : {};
    if (!has || !c.voice || c.mute) return;
    const text = clean(html);
    if (!text) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ja-JP';
    if (voice || pick()) u.voice = voice;
    const [pitch, rate] = PRESET[who] || PRESET.narr;
    u.pitch = pitch; u.rate = rate; u.volume = Math.min(1, (+c.vol || .8) + .2);
    speechSynthesis.speak(u);
  }
  function unlock() { if (has && !unlock.done) { unlock.done = true; try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch (e) { /* */ } } }
  return { has, speak, unlock, stop() { if (has) speechSynthesis.cancel(); } };
})();
