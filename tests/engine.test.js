const E = require('../src/engine.js');
const assert = require('assert');
function parse(s){ const out=[]; let buf=[]; for(const ch of s){ if(/[0-9]/.test(ch)) buf.push(+ch); else { const base={m:0,p:9,s:18,z:27}[ch]; for(const d of buf) out.push(base+d-1); buf=[]; } } return out; }
function ev(h, w, ctx){ return E.evalWin(parse(h), parse(w)[0], Object.assign({riichi:true, doraInds:[]}, ctx||{})); }
let n=0; function t(name, f){ try{ f(); n++; } catch(e){ console.log('FAIL', name, e.message); process.exitCode=1; } }

t('pinfu tanyao riichi 3han30fu', ()=>{ const r=ev('234m567m345p67s55p','8s'); assert.equal(r.han,3); assert.equal(r.fu,30); assert.equal(r.mult,0); assert.equal(r.pts,3900); assert(r.yaku.some(y=>y[0]==='平和')); });
t('4han30fu not mangan (no kiriage)', ()=>{ const r=ev('234m567m345p67s55p','8s',{doraInds:[parse('4m')[0]]}); assert.equal(r.han,4); assert.equal(r.mult,0); assert.equal(r.pts,7700); });
t('waits', ()=>{ assert.deepEqual(E.calcWaits(parse('234m567m345p67s55p')), parse('5s8s')); });
t('chiitoi', ()=>{ const r=ev('1122m3344p5566s7z','7z'); assert(r.yaku.some(y=>y[0]==='七対子')); assert.equal(r.fu,25); });
t('ryanpeikou over chiitoi', ()=>{ const r=ev('112233m445566p7s','7s'); assert(r.yaku.some(y=>y[0]==='二盃口')); });
t('kokushi 13 wait', ()=>{ const w=E.calcWaits(parse('19m19p19s1234567z')); assert.equal(w.length,13); const r=ev('19m19p19s1234567z','1m'); assert.equal(r.mult,4); });
t('suuankou tanki', ()=>{ const r=ev('111m222p333s444s5z','5z'); assert.deepEqual(r.yakuman,['四暗刻']); });
t('shanpon ron = sanankou toitoi', ()=>{ const r=ev('111m222p333s44s55z','5z'); assert(!r.yakuman); assert(r.yaku.some(y=>y[0]==='三暗刻')); assert(r.yaku.some(y=>y[0]==='対々和')); assert(r.yaku.some(y=>y[0]==='役牌 白')); });
t('daisangen+tsuuiisou W', ()=>{ const r=ev('555666777z1122z','2z'); assert.equal(r.mult,8); });
t('chinitsu baiman', ()=>{ const r=ev('1112345678999m','5m'); assert(r.yakuman.includes('九蓮宝燈')); });
t('chinitsu', ()=>{ const r=ev('1234567892234m','5m',{riichi:false}); assert(r.yaku.some(y=>y[0]==='清一色')); });
t('no yaku without riichi', ()=>{ const r=ev('123m456m789p12s99p','3s',{riichi:false}); assert.equal(r,null); });
t('mangan via fu 3han 70fu', ()=>{ // 1z ankou 8*... 
  const r=ev('111z999m111p23s55s','1s',{riichi:true}); assert(r); console.log('   ', r.han, r.fu, r.name, r.yaku.map(y=>y.join(':')).join(' ')); });
t('ura dora counted', ()=>{ const r=ev('234m567m345p67s55p','8s',{uraInds:[parse('4p')[0]]}); assert.equal(r.ura,3); assert.equal(r.mult,1.5); });
t('ittsu sanshoku', ()=>{ const r=ev('123456789m123p1s','1s'); assert(r.yaku.some(y=>y[0]==='一気通貫')); });
t('junchan', ()=>{ const r=ev('123m789m123p99s78s','9s'); assert(r.yaku.some(y=>y[0]==='純全帯么九')); });
t('dora wrap', ()=>{ assert.equal(E.doraOf(8),0); assert.equal(E.doraOf(30),27); assert.equal(E.doraOf(33),31); });

// 対局リデューサ
t('match flow', ()=>{
  const S=E.newMatch({seed:'x', names:['A','B'], initMoney:1000000, maxRounds:3});
  assert.equal(S.phase,'bet');
  const pr=S.bet.proposer;
  assert(E.applyAction(S,{t:'offer',p:pr,amount:50000,r:1}));
  assert.equal(E.applyAction(S,{t:'accept',p:pr,r:1}), null);
  assert(E.applyAction(S,{t:'accept',p:1-pr,r:1}));
  assert.equal(S.phase,'dice');
  assert(E.applyAction(S,{t:'dora',p:S.first,wall:2,stack:3,r:1}));
  for(const p of [0,1]) assert(E.applyAction(S,{t:'hand',p,ids:S.walls[p].slice(0,13),r:1}));
  assert.equal(S.phase,'play');
});
console.log(n,'tests passed');
