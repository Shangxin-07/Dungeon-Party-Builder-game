// Thirty nightly decisions with each opening and the same campaign seeds.
// Follow the family past the comparison window until the first retirement
// opportunity or the end of year one. No edited balances, ages or trip counts.
import assert from "node:assert/strict";
import {campaignNames as names} from "../src/content/names";
import {exportSave,importSave} from "../src/sim/save";
import {assignPost,autoStart,cantLaunch,chooseLevelClass,chooseLevelUp,hire,kitParty,launch,materialsShort,
  nextLevel,owedTotal,repair,repairCost,rest,sell,settleByRule,toggleParty,trade,trainMiners,underConstruction,
  upgrade,type TownState} from "../src/sim/town";
import {cashFlow} from "../src/sim/town/accounts";
import {chooseLegacy} from "../src/sim/town/afterStone";
import {answerRaise} from "../src/sim/town/days";
import {familyTree} from "../src/sim/town/familyTree";
import {grant,pendingLeave} from "../src/sim/town/leave";
import {businesses,jobs,localOrder,workerIndex} from "../src/sim/town/localWork";
import {openCampaign,openings,type Opening} from "../src/sim/town/openings";
import {readyForRotation} from "../src/sim/town/parties";
import {retire,retireBlock} from "../src/sim/town/settlement";
import {beneficiary,writeWill} from "../src/sim/town/wills";
import {DAYS_PER_YEAR} from "../src/sim/town/year";
import {ix} from "../src/ui/game";

function reload(t:TownState){
  const raw=exportSave(t,new Date(0));
  const r=importSave(ix,raw);
  assert.deepEqual(JSON.parse(exportSave(r,new Date(0))),JSON.parse(raw));
  return r;
}

function buildCamp(t:TownState){
  if(t.day===1)for(const [i,h] of t.roster.entries())t=assignPost(ix,t,h.id,i<2?"salvage":"seam");
  for(const id of ["palisade","guild-hall"]){
    if(t.buildings[id]||underConstruction(t,id))continue;
    const plan=nextLevel(ix,t,id)!;
    while(materialsShort(ix,t,plan.materials)&&(t.materials["iron-ore"]??0)>=2)t=trade(ix,t,0);
    if(t.gold>=plan.cost&&!materialsShort(ix,t,plan.materials))t=upgrade(ix,t,id);
  }
  return t;
}

function orders(t:TownState){
  if(t.camp)return buildCamp(t);
  if(t.freeHires)t=autoStart(ix,t);
  for(const q of pendingLeave(t))t=grant(t,q.id,q.kind);
  for(const h of t.roster)if(h.raiseAsk&&!h.raiseAsk.deferred)t=answerRaise(ix,t,h.id,true);
  for(const id of t.damaged)if(!underConstruction(t,id)&&repairCost(ix,t,id)<=t.gold)t=repair(ix,t,id);
  if(t.afterStone){
    if(!t.afterStone.legacy)t=chooseLegacy(t,t.afterStone.way==="mended"?"school":"rampart");
    for(const {shop,active} of businesses(t)){
      if(!active||shop.order)continue;
      const {eligible}=workerIndex(t);
      for(const h of t.roster){
        const job=jobs.findIndex((_,j)=>eligible(h,shop.home,j));
        if(job>=0){t=localOrder(t,shop.home,h.id,job);break;}
      }
    }
    return t;
  }
  if(t.outings.length)return t;
  if(t.guildOpened===t.day)t=trainMiners(ix,t);
  for(const h of t.roster){
    if(!readyForRotation(ix,t,h))continue;
    if(!t.party.includes(h.id))t=toggleParty(ix,t,h.id);
    if(!h.levelUps.length)continue;
    if(!h.levelUps[0]!.classId)t=chooseLevelClass(ix,t,h.id,h.classId);
    const up=t.roster.find(x=>x.id===h.id)!.levelUps[0]!;
    t=chooseLevelUp(ix,t,h.id,up.wants??up.offers[0],up.freeStat?ix.cls(h.classId).mainStats[0]:undefined);
  }
  if(t.party.length<3||cantLaunch(ix,t))return t;
  return launch(ix,kitParty(ix,t,t.gold>100),names);
}

function run(opening:Opening,seed:number,sellStores=false){
  let t=reload(openCampaign(ix,names,seed,opening));
  const start=t.day,gold=t.gold,arrears=owedTotal(t);
  const child=opening==="family"?t.recruits[0]:undefined;
  const parent=child?.roots?.sponsor;
  let low=gold,unpaid=0,net=0,shared=0;
  for(let n=0;n<(parent?DAYS_PER_YEAR:30);n++){
    const day=t.day,before=t.gold;
    // Each booking for this interval falls on the outgoing or incoming
    // date. Subtract this morning's existing entries before adding both.
    const booked=cashFlow(t.ledger.filter(l=>l.day===day)).net;
    if(sellStores&&n===0){
      for(const item of t.stash)t=sell(ix,t,item);
      t={...t,reserveDays:3};
    }
    if(child&&parent&&n===0)t=writeWill(hire(ix,t,child.id),parent,child.id);
    const launched=t.career?.launched;
    t=orders(t);
    if(child&&parent&&t.career?.launched!==launched&&
        t.outings.some(o=>o.heroes.includes(parent)&&o.heroes.includes(child.id)))shared++;
    low=Math.min(low,t.gold);
    t=settleByRule(ix,rest(ix,t,names,({missed})=>{if(missed)unpaid++;}),"sell");
    const flow=cashFlow(t.ledger.filter(l=>l.day>=day)).net-booked;
    net+=flow;
    low=Math.min(low,t.gold);
    assert.equal(t.day,day+1);
    assert.equal(t.gold-before,flow);
    assert(t.gold>=0&&!t.closed);
    if(n===14||n===29||n%60===59)t=reload(t);
    if(n===29){
      assert(!t.camp&&t.gold===gold+net);
      assert.equal(owedTotal(t),0,`${opening} seed ${seed} still owes shares after 30 nights`);
      if(sellStores)assert.equal(unpaid,0,`Debt seed ${seed} missed payroll after selling stores`);
      console.log(JSON.stringify({opening,seed,sellStores,start,gold,arrears,net,low,end:t.gold,owed:owedTotal(t),unpaid,
        opened:t.guildOpened,launches:t.career?.launched,shared,heroes:t.roster.length}));
    }
    if(n<29||!child||!parent)continue;
    const veteran=t.roster.find(h=>h.id===parent);
    if(veteran&&!retireBlock(t,veteran))t=retire(t,parent);
    const retired=t.settlement?.retired.find(r=>r.hero.id===parent)?.day;
    if(!retired&&n+1<DAYS_PER_YEAR)continue;
    t=reload(t);
    assert(shared>0&&t.records[parent]?.will?.primary.id===child.id);
    assert(familyTree(t,child.id).links.some(p=>p.id===parent&&p.branch==="Parents"));
    const heir=beneficiary(t,parent)?.id===child.id;
    assert(retired&&heir);
    console.log(JSON.stringify({familySeed:seed,day:t.day,retired,shared,heir,parentTrips:t.records[parent]?.trips,
      childTrips:t.records[child.id]?.trips,gold:t.gold,unpaid}));
    break;
  }
}
for(const seed of [4,17,42]){
  for(const id of Object.keys(openings) as Opening[])run(id,seed);
  run("debt",seed,true);
}
