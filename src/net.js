// ============================================================
//  net.js — オンライン対戦（Firebase Realtime Database）
//  rooms/{CODE} = { cfg, host:{name,cid}, guest:{name,cid}, presence:{host,guest}, actions:{pushId: action} }
//  両端末が同じシードと同じアクション列を再生して同じ状態になる
// ============================================================
'use strict';
const FB_VER = '10.12.2';
const FB_ROOT = 'games/seventeen/rooms/';

function loadScript(src) {
  return new Promise((res, rej) => {
    if (document.querySelector(`script[src="${src}"]`)) return res();
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => rej(new Error('読み込み失敗: ' + src));
    document.head.appendChild(s);
  });
}

// 「const firebaseConfig = { apiKey: "..." ... }」をそのまま貼っても読めるようにする
function parseFirebaseConfig(text) {
  if (!text) return null;
  text = String(text).trim();
  try { const o = JSON.parse(text); if (o && o.apiKey) return o; } catch (e) { /* JS形式 */ }
  const o = {};
  const re = /["']?(\w+)["']?\s*:\s*["']([^"']*)["']/g;
  let m;
  while ((m = re.exec(text))) o[m[1]] = m[2];
  return o.apiKey ? o : null;
}

const Net = {
  db: null, app: null, code: null, role: null, refs: [],
  config() {
    const saved = parseFirebaseConfig(localStorage.getItem('seventeen_fbcfg'));
    if (saved) return saved;
    const c = window.FIREBASE_CONFIG;
    return c && c.apiKey ? c : null;
  },
  cid() {
    let id = localStorage.getItem('seventeen_cid');
    if (!id) { id = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('seventeen_cid', id); }
    return id;
  },
  async init() {
    if (this.db) return;
    const cfg = this.config();
    if (!cfg) throw new Error('Firebase の設定がまだありません（設定画面で貼り付けてください）');
    if (!cfg.databaseURL) throw new Error('Firebase 設定に databaseURL がありません（Realtime Database を有効にしてください）');
    const base = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
    await loadScript(base + 'firebase-app-compat.js');
    await Promise.all([loadScript(base + 'firebase-database-compat.js'), loadScript(base + 'firebase-auth-compat.js')]);
    this.app = firebase.apps.find(a => a.name === 'seventeen') || firebase.initializeApp(cfg, 'seventeen');
    try { await this.app.auth().signInAnonymously(); } catch (e) { console.warn('匿名ログインなしで続行:', e.message); }
    this.db = this.app.database();
  },
  ref(p) { return this.db.ref(FB_ROOT + p); },
  async createRoom(cfg, name) {
    await this.init();
    const CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let tries = 0; tries < 10; tries++) {
      let code = '';
      for (let i = 0; i < 5; i++) code += CH[Math.floor(Math.random() * CH.length)];
      const snap = await this.ref(code + '/host').get();
      if (snap.exists()) continue;
      await this.ref(code).set({ cfg, host: { name, cid: this.cid() }, created: firebase.database.ServerValue.TIMESTAMP });
      return code;
    }
    throw new Error('ルームを作れませんでした');
  },
  async joinRoom(code, name) {
    await this.init();
    code = code.toUpperCase().trim();
    const host = await this.ref(code + '/host').get();
    if (!host.exists()) throw new Error('ルーム ' + code + ' が見つかりません');
    const cid = this.cid();
    if (host.val().cid === cid) return 'host';
    const r = await this.ref(code + '/guest').transaction(cur => {
      if (cur == null) return { name, cid };
      if (cur.cid === cid) return cur;
      return undefined;
    });
    if (!r.committed) throw new Error('このルームはもう満員です');
    return 'guest';
  },
  // ルームを購読。onRoom(room) はホスト/ゲスト情報が揃うたび、onAction(action, replay) はアクションごと
  watch(code, role, h) {
    this.leave();
    this.code = code; this.role = role;
    const on = (ref, ev, fn) => { ref.on(ev, fn); this.refs.push([ref, ev, fn]); };
    const pres = this.ref(code + '/presence/' + role);
    pres.set(true); pres.onDisconnect().remove();
    on(this.db.ref('.info/connected'), 'value', s => { if (s.val()) { pres.set(true); pres.onDisconnect().remove(); } });
    on(this.ref(code + '/presence'), 'value', s => h.onPresence(s.val() || {}));
    let started = false;
    const metaFn = async () => {
      if (started) return;
      const [cfg, host, guest] = await Promise.all(['cfg', 'host', 'guest'].map(k => this.ref(code + '/' + k).get()));
      if (!cfg.exists() || !host.exists()) { h.onError('ルームが存在しません'); return; }
      h.onRoom({ cfg: cfg.val(), host: host.val(), guest: guest.val() });
      if (guest.exists() && !started) {
        started = true;
        const acts = this.ref(code + '/actions');
        let replay = true;
        on(acts, 'child_added', s => h.onAction(s.val(), replay));
        acts.once('value').then(() => { replay = false; h.onReplayDone(); });
      }
    };
    on(this.ref(code + '/guest'), 'value', metaFn);
  },
  push(a) {
    if (!this.code) return;
    this.ref(this.code + '/actions').push(a).catch(e => toast('送信失敗: ' + e.message));
  },
  leave() {
    for (const [ref, ev, fn] of this.refs) ref.off(ev, fn);
    this.refs = [];
    if (this.code && this.db) { try { this.ref(this.code + '/presence/' + this.role).remove(); } catch (e) { /* noop */ } }
    this.code = null;
  },
};
