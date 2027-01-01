// Two disjoint crews. Reload every morning, including both sides of each payment.
import assert from "node:assert/strict";
import {heroNames} from "../src/content";
import {exportSave,importSave} from "../src/sim/save";
import {autoStart,newTown,rest,type TownState} from "../src/sim/town";
import {fieldPosting} from "../src/sim/town/fieldBoard";
import {tie} from "../src/sim/town/guildTies";
import {dispatchOverland,previewOverland} from "../src/sim/town/overland";
import {toggleParty} from "../src/sim/town/parties";
import {ix} from "../src/ui/game";

const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
const cash=(t:TownState,kind:"roadCosts"|"roadFees"|"shares")=>
  t.ledger.find(l=>l.day===t.day&&l.kind===kind)?.amount??0;

function advance(t:TownState,day:number){
  while(t.day<day){
    const due=t.overland?.active.find(a=>a.back===t.day+1);
    t=reload(rest(ix,t,heroNames));
    assert.equal(cash(t,"roadFees"),(due?.fee??0)+(due?.allowance??0));
  }
  return t;
}

for(const seed of [4,17,42]){
  let t=autoStart(ix,newTown(ix,heroNames,seed));
  t.gold=1500;
  Object.assign(t.buildings,{palisade:5,gate:4});
  const first=t.party.slice(0,2),reserve=t.party.slice(2);
  for(const id of reserve)t=toggleParty(ix,t,id);
  for(const kind of ["rescue","joint"] as const){
    const p=fieldPosting(seed,t.day);
    assert.equal(p.kind,kind);
    assert.equal(p.guild.id,"profit");
    const order={job:p.job,destination:p.destination,avoidFords:false,field:{week:p.week,guild:p.guild.id}};
    const {trip,block,shares}=previewOverland(ix,t,order);
    assert.equal(block,undefined);
    assert.deepEqual(trip.crew,kind==="rescue"?first:reserve);
    assert.equal(trip.returning,Math.max(trip.arrival,p.partnerArrival)+1);
    assert.equal(trip.expenses,trip.crew.length*(trip.back-t.day));
    assert.equal(trip.fee,p.fee);
    let sent=reload(dispatchOverland(ix,t,order));
    assert.equal(sent.gold,t.gold-trip.expenses);
    assert.equal(cash(sent,"roadCosts"),-trip.expenses);
    assert.equal(tie(sent,p.guild.id).field?.back,Math.max(trip.back,p.partnerBack));
    // Draft the other crew before the rescuers return. Credit belongs to the travellers.
    if(kind==="rescue")for(const id of reserve)sent=toggleParty(ix,sent,id);
    t=advance(sent,trip.back-1);
    assert.equal(tie(t,p.guild.id).history.length,kind==="rescue"?0:1);
    t=advance(t,trip.back);
    assert.equal(cash(t,"shares"),-shares);
    if(kind==="rescue")assert.throws(()=>dispatchOverland(ix,t,order),/week/);
    const link=tie(t,p.guild.id);
    assert.equal(link.score,kind==="rescue"?2:3);
    assert(link.aid);
    const entry=link.history[0]!;
    assert.equal(entry.kind,kind);
    assert.deepEqual(entry.crew,trip.crew);
    assert.deepEqual(entry.names,trip.names);
    assert(entry.text.includes(p.scout));
    for(const h of t.roster){
      const credited=t.records[h.id]?.diary?.some(d=>d.day===t.day&&d.words.includes(p.scout));
      assert.equal(!!credited,trip.crew.includes(h.id));
    }
    console.log(JSON.stringify({seed,kind,guild:p.guild.name,scout:p.scout,crew:entry.names,
      place:p.place,left:trip.left,back:trip.back,scoutBack:trip.team!.partnerBack,
      fee:p.fee,expenses:trip.expenses,shares,score:link.score}));
  }
  const record=tie(t,"profit");
  t=advance(t,t.day+14);
  assert.deepEqual(tie(t,"profit"),record);
  assert.equal(t.overland!.reports.length,2);
  assert.equal(t.overland!.active.length,0);
  for(const id of ["rescue","research"] as const)assert.deepEqual(tie(t,id),{score:0,aid:false,history:[]});
}
