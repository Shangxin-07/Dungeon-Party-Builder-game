// One prepared save per map and ending. Leave the appeals unanswered, or
// give the same answer on opening day for four consecutive fortnights.
import assert from "node:assert/strict";
import {campaignNames} from "../src/content/names";
import {exportSave,importSave} from "../src/sim/save";
import {rest,type TownState} from "../src/sim/town";
import {appealQuote,respond,sceneKey} from "../src/sim/town/appeals";
import {appealKinds,type Response} from "../src/sim/town/appealStories";
import {economyDay,weeklyEconomy} from "../src/sim/town/economy";
import {localTie} from "../src/sim/town/localTies";
import {regionV1} from "../src/sim/town/region";
import {villages} from "../src/sim/town/villages";
import {worksReport} from "../src/sim/town/villageWorks";
import {ix} from "../src/ui/game";
import {timeFixture} from "./timeFixture";

const save=(t:TownState)=>exportSave(t,new Date(0));
const stock=(t:TownState,item:string)=>item==="food"?t.folk.food:t.materials[item]??0;
const project=(t:TownState,id:string)=>t.regionLife?.villages[id]?.player??0;
const prices={
  famine:[32,"food",8],refugees:[48,"planks",4],conflict:[26,"timber",3],aid:[56,"glowcap",2]
} as const;

function reload(t:TownState){
  const restored=importSave(ix,save(t));
  assert.deepEqual(restored.appeals,t.appeals);
  assert.deepEqual(restored.localTies,t.localTies);
  assert(weeklyEconomy(restored)?.reconciled);
  return restored;
}

function run(raw:string,choice:Response|"ignore"){
  const start=importSave(ix,raw);
  const funded=choice==="fund",shared=choice==="share",answered=choice!=="ignore";
  const wait=funded?2:shared?4:7,work=funded?2:shared?1:0;
  const kinds=new Set<string>(),places:string[]=[],reports:number[]=[];
  let t=start,paid=0,diaries=0;
  for(let period=0;period<4;period++){
    const before=save(t);
    const q=appealQuote(ix,t);
    assert(q);
    assert.equal(save(t),before);
    assert.equal(q.opened,t.day);
    assert.equal(q.closes,t.day+14);
    assert.equal(q.index,0);
    kinds.add(q.kind);
    places.push(q.village);
    const [price,item,amount]=prices[q.kind];
    const points=project(t,q.id);
    const prior=localTie(t,q.id);
    if(answered){
      const plan=q.plans[choice];
      assert(!plan.block);
      assert.equal(plan.gold,funded?price:0);
      if(shared){
        assert.equal(plan.item,item);
        assert.equal(plan.amount,amount);
      }
      assert.equal(plan.due,q.day+wait);
      assert.equal(plan.work,work);
      assert.equal(plan.trust,Number(funded));
      assert.equal(plan.reputation,Number(shared));
      const old=t;
      t=reload(respond(ix,t,choice,q));
      assert.equal(save(old),before);
      assert.equal(t.gold,old.gold-plan.gold);
      paid+=plan.gold;
      assert.equal(t.ledger.find(r=>r.kind==="relief"&&r.day===q.day)?.amount??0,funded?-price:0);
      assert.equal(stock(old,item)-stock(t,item),shared?amount:0);
      assert.equal(weeklyEconomy(t)!.sent,shared&&item==="food"?amount:0);
      assert.deepEqual(t.overland,old.overland);
      assert.deepEqual(t.party,old.party);
      const current=localTie(t,q.id);
      assert.equal(current.count,prior.count);
      if(funded||shared){
        assert.equal(current.history[0].kind,funded?"aidGrant":"aidGoods");
        assert.equal(current.history[0].crew.length,0);
      }else assert.deepEqual(current,prior);
      const record=t.appeals![0];
      assert.equal(record.choice,choice);
      assert.deepEqual(record.voices,q.voices);
      assert.deepEqual(q.voices.map(v=>v.alignment).sort(),["evil","good","neutral"]);
      assert.deepEqual(q.voices.map(v=>v.backs).sort(),["decline","fund","share"]);
      for(const v of record.voices){
        const h=t.roster.find(hero=>hero.id===v.hero)!;
        const initial=old.roster.find(hero=>hero.id===v.hero)!;
        assert.equal(h.name,v.name);
        assert.equal(h.alignment,v.alignment);
        assert.equal(h.morale,Math.min(100,initial.morale+Number(v.backs===choice)));
        const entry=t.records[h.id].diary![0];
        assert.equal(entry.day,q.day);
        assert(entry.words.includes(v.line));
        diaries++;
      }
    }
    let letter:string|undefined;
    for(let night=0;night<14;night++){
      assert.equal(appealQuote(ix,t)?.opened,answered?undefined:q.opened);
      assert.equal(t.sceneCounts?.[sceneKey(q.kind)]??0,Number(answered));
      const local=localTie(t,q.id);
      assert.equal(local.trust,prior.trust+Number(funded));
      assert.equal(local.reputation,prior.reputation+Number(shared));
      assert.equal(project(t,q.id),points+(night>=wait?work:0));
      if(answered){
        assert.equal(t.appeals!.length,period+1);
        const latest=t.appeals![0];
        assert.equal(!!latest.outcome,night>=wait);
        if(night===wait){
          reports.push(t.day);
          letter=latest.outcome;
        }
        assert.equal(latest.outcome,letter);
      }else assert.equal(t.appeals,undefined);
      t=reload(rest(ix,t,campaignNames));
      assert.equal(t.day,q.day+night+1);
    }
  }
  assert.equal(kinds.size,appealKinds.length);
  assert.equal(t.day,start.day+56);
  assert.equal(t.afterStone?.way,start.afterStone?.way);
  if(start.afterStone?.way==="mended")assert.equal(t.career?.raids,start.career?.raids);
  const works=Object.values(t.regionLife!.villages);
  const points=works.reduce((n,w)=>n+w.player,0);
  const projects=villages(regionV1(t.regionSeed)).flatMap(v=>
    worksReport(v,t.regionLife!.villages[v.site.id]).filter(stage=>stage.day)
      .map(({title,day,by})=>({place:v.site.name,title,day,by})));
  assert.equal(points,4*work);
  assert.equal(diaries,answered?12:0);
  console.log(JSON.stringify({way:t.afterStone?.way,map:t.regionSeed,choice,day:t.day,places,reports,
    paid,gold:t.gold,points,projects,diaries,raids:(t.career?.raids??0)-(start.career?.raids??0)}));
  return t;
}

for(const way of ["mended","bound"] as const){
  const t=timeFixture(way);
  delete t.regionLife;
  delete t.economy;
  Object.assign(t.buildings,{palisade:5,watchtower:5,tavern:2});
  t.folk.food=16;
  Object.assign(t.materials,{planks:8,timber:8,glowcap:4});
  t.roster[1].alignment="neutral"; // Keep one voice for each outlook in this small guild.
  economyDay(t);
  for(const regionSeed of [4,17,42]){
    const raw=save({...t,regionSeed});
    const control=run(raw,"ignore");
    for(const choice of ["fund","share","decline"] as const){
      const result=run(raw,choice);
      assert.equal(result.gold,control.gold-(choice==="fund"?162:0));
      // Bind can still earn materials on the watch. Compare matching worlds.
      for(const [,item,n] of Object.values(prices))
        assert.equal(stock(control,item)-stock(result,item),choice==="share"?n:0);
    }
  }
}
