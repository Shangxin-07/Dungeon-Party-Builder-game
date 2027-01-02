/** Repeat the opening and branch one May save per seed into five policies.
 * Only the first intervention differs. No guards, no bracing, grant leave. */
import assert from "node:assert/strict";
import {ix} from "../src/ui/game";
import {newMining,setPlan,staffSite} from "../src/sim/monthly/camp";
import {decodeMonth,encodeMonth} from "../src/sim/monthly/save";
import {answerMonth,assign,nextMonth,planMonth,resumeMonth,type MonthlyGame} from "../src/sim/monthly/turn";

let checkpoints=0;
function reload(game:MonthlyGame){
  const raw=encodeMonth(game),copy=decodeMonth(ix,raw);
  assert.ok(encodeMonth(copy)===raw,"Changed checkpoint on day "+game.town.day);
  checkpoints++;
  return copy;
}

function turn(game:MonthlyGame){
  let g=reload(nextMonth(ix,game));
  const decision=g.pending?.incident.kind;
  if(decision){
    const answered=reload(answerMonth(ix,g,decision!=="raid"));
    g=reload(resumeMonth(ix,answered));
  }
  return {game:reload(planMonth(g)),decision};
}

for(const seed of [4,17,42]){
  let start=reload(newMining(ix,seed));
  for(let i=0;i<4;i++){
    if(i===0||i===2)start=reload(staffSite(start));
    start=turn(start).game;
  }
  assert.equal(start.town.day,121);
  const may=encodeMonth(start);
  for(const mission of ["ignore","patrol","supply","assault","negotiate"] as const){
    let g=decodeMonth(ix,may);
    if(mission!=="ignore"){
      const first=mission==="negotiate"?2:0;
      for(const h of g.town.roster.slice(first,first+2))g=reload(assign(g,h.id,"first"));
      g=reload(setPlan(g,"first",{mission,route:"track"}));
    }
    const raids:number[]=[],injuries:string[]=[];
    let losses=0,decisions=0;
    for(let month=1;month<=12;month++){
      const result=turn(g);
      g=result.game;
      if(result.decision)decisions++;
      if(result.decision==="raid")raids.push(month);
      losses+=g.reports[0]!.lost;
      for(const h of g.town.roster)if(h.injuries.length)injuries.push(h.name);
    }
    const {status,population,leader,raidIn}=g.mine!.settlement!;
    assert.equal(leader,start.mine!.settlement!.leader);
    assert.equal(g.town.dungeon.floors[0]!.population,population);
    assert.ok(g.mine!.followed);
    console.log(JSON.stringify({seed,mission,leader,status,population,raids,raidIn,losses,injuries,
      letter:g.mine!.followed,decisions,gold:g.town.gold}));
  }
}
console.log("Monthly checkpoints reloaded",checkpoints);
