const E = require('../src/engine.js'); const A = require('../src/ai.js');
const levels = (process.argv[2]||'strong,mid').split(',');
const N = +(process.argv[3]||20);
const stats = {ron:[0,0], draw:0, rounds:0, mults:{}, over:{}};
for (let g=0; g<N; g++){
  const rng = E.makeRng('sim'+g);
  const S = E.newMatch({seed:'g'+g, names:levels, initMoney:1000000, maxRounds:10});
  let guard=0;
  while (S.phase!=='over' && guard++<5000){
    let a;
    const act = E.actorOf(S);
    switch(S.phase){
      case 'bet': a = A.cpuBetAction(S, act, levels[act]); break;
      case 'dice': a = {t:'dora', p:S.first, wall:2+Math.floor(rng()*2), stack:Math.floor(rng()*17), r:S.round}; break;
      case 'build': { const p = S.hands[0]?1:0; a={t:'hand',p,ids:A.pickHand(levels[p], S.walls[p], E.tType(S.dora.ind), rng), r:S.round}; break; }
      case 'play': { const p=S.turn; if (E.ronCheck(S,p).ok) a={t:'ron',p,r:S.round}; else a={t:'discard',p,n:S.discards[p].length,id:A.chooseDiscard(S,p,levels[p],rng),r:S.round}; break; }
      case 'final': { const p=S.turn; a = E.ronCheck(S,p).ok?{t:'ron',p,r:S.round}:{t:'pass',p,r:S.round}; break; }
      case 'result':
        if (S.result.type==='ron'){ stats.ron[S.result.winner]++; const k=S.result.eval.name; stats.mults[k]=(stats.mults[k]||0)+1; } else stats.draw++;
        stats.rounds++; a={t:'next',p:0,r:S.round}; break;
      case 'loan': a={t:'loan',p:S.loanP,accept:true,r:S.round}; break;
    }
    if (!E.applyAction(S,a)) { console.log('INVALID', S.phase, JSON.stringify(a)); process.exit(1); }
  }
  stats.over[S.overReason]=(stats.over[S.overReason]||0)+1;
  console.log(`game ${g}: ${S.overReason} money=${S.players.map(p=>p.money)} rounds=${S.round}`);
}
console.log(JSON.stringify(stats));
