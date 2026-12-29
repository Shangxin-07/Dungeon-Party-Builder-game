/** M14.1–5. Read exports only. See docs/M14.5.md for the campaign policy. */
import assert from "node:assert/strict";
import {isDeepStrictEqual} from "node:util";
import {readFileSync} from "node:fs";
import {campaignNames} from "../src/content/names";
import {DEFAULT_ORDERS} from "../src/sim/expedition";
import {exportSave,importSave,missingContent} from "../src/sim/save";
import {cantLaunch,launch,rest,setOrders,settleByRule,TOWN_VERSION,type TownState} from "../src/sim/town";
import {cashFlow} from "../src/sim/town/accounts";
import {chooseLegacy} from "../src/sim/town/afterStone";
import {pendingLeave} from "../src/sim/town/leave";
import {ix} from "../src/ui/game";
import {GAME_VERSION} from "../src/version";

const encode=(t:TownState)=>exportSave(t,new Date(0));
function reload(t:TownState){
  const raw=encode(t);
  const restored=importSave(ix,raw);
  // Compare all persisted fields including family links, decisions and RNG.
  assert.ok(isDeepStrictEqual(JSON.parse(encode(restored)),JSON.parse(raw)),
    "Reload changed day "+t.day);
  assert.deepEqual(missingContent(ix,restored),[]);
  return restored;
}
function snapshot(t:TownState){
  return {day:t.day,heroes:t.roster.length,gold:t.gold,bytes:Buffer.byteLength(encode(t)),
    families:t.families?.length,people:Object.keys(t.people??{}).length,awayCrews:t.outings.length,
    leave:pendingLeave(t).length,
    raises:t.roster.filter(h=>h.raiseAsk).length,way:t.afterStone?.way,legacy:t.afterStone?.legacy};
}
function compare(raw:string,active:boolean){
  let t=importSave(ix,raw);
  const start=t, lines:TownState["ledger"]=[];
  let elapsed=0, launches=0;
  for(let i=0;i<100;i++){
    const before=t;
    const clock=performance.now();
    if(active&&!t.outings.length){
      t=setOrders(ix,t,{...DEFAULT_ORDERS,targetFloor:10});
      if(!cantLaunch(ix,t)){
        t=launch(ix,t,campaignNames);
        launches++;
      }
    }
    t=settleByRule(ix,rest(ix,t,campaignNames),"sell");
    elapsed+=performance.now()-clock;
    assert.equal(t.day,before.day+1);
    assert.ok(!t.closed);
    // The rolling ledger combines entries by day and kind. Capture changes
    // on both sides of midnight before any of them can age out.
    for(const line of t.ledger){
      if(line.day<before.day)continue;
      const prior=before.ledger.find(l=>l.day===line.day&&l.kind===line.kind);
      const amount=line.amount-(prior?.amount??0);
      if(amount)lines.push({...line,amount});
    }
  }
  const flow=cashFlow(lines);
  assert.equal(flow.net,t.gold-start.gold);
  assert.equal(t.afterStone?.legacy,start.afterStone?.legacy);
  assert.equal(t.dungeon.hearts.emberstone?.way?.id,start.afterStone?.way);
  if(active)assert.ok(launches,"Draft never launched");
  console.log(JSON.stringify({active,launches,...snapshot(reload(t)),msPerDay:+(elapsed/100).toFixed(2),
    net:flow.net,trips:flow.trips,running:flow.running,other:flow.other,items:Object.fromEntries(flow.totals)}));
}

assert.ok(process.argv.length>2,"Pass one or more save paths");
console.log(GAME_VERSION,process.version);
for(const file of process.argv.slice(2)){
  const raw=readFileSync(file,"utf8"), old=JSON.parse(raw).town;
  const t=reload(importSave(ix,raw));
  assert.equal(t.version,TOWN_VERSION);
  assert.equal(t.day,old.day);
  assert.equal(t.gold,old.gold);
  assert.deepEqual(t.roster.map(h=>h.id),old.roster.map((h:{id:string})=>h.id));
  for(const prior of (old.families??[]) as NonNullable<TownState["families"]>){
    const family=t.families?.find(f=>f.members.includes(prior.members[0]!));
    assert.ok(family,"Lost household");
    assert.deepEqual(family.members,prior.members);
    for(const [role,kin] of Object.entries(prior.kin)){
      assert.equal(family.kin[role]?.state,kin.state);
      if(kin.personId)assert.equal(family.kin[role]?.personId,kin.personId);
    }
  }
  if(old.version===TOWN_VERSION)assert.ok(isDeepStrictEqual(JSON.parse(encode(t)).town,old),
    "Import changed day "+t.day);
  console.log(JSON.stringify({from:old.version,...snapshot(t)}));
  if(t.afterStone?.finish&&!t.afterStone.legacy){
    assert.equal(t.outings.length,0,"Use a settled chapter for matched runs");
    const chosen=reload(chooseLegacy(t,t.afterStone.way==="mended"?"cottages":"rampart"));
    console.log(JSON.stringify({shared:snapshot(chosen)}));
    const shared=encode(chosen);
    for(const active of [false,true])compare(shared,active);
  }else{
    assert.equal(reload(rest(ix,t,campaignNames)).day,t.day+1);
  }
}
