/** test:families runs ten years per policy. test:generations follows the same
 * child for twenty years, granting leave by default. Both accept an ending
 * (mended or bound) followed by an optional policy (grant, defer or miss). */
import {hire} from "../src/sim/town/roster";
import {toggleParty} from "../src/sim/town/parties";
import {writeWill} from "../src/sim/town/wills";
import assert from "node:assert/strict";
import {campaignNames} from "../src/content/names";
import {exportSave,importSave} from "../src/sim/save";
import {addParty,cantLaunch,launch,rest,settleByRule,type TownState} from "../src/sim/town";
import {answerRaise} from "../src/sim/town/days";
import {repair} from "../src/sim/town/buildings";
import {buyFood,foodOrder,supplies} from "../src/sim/town/folk";
import {familyTree} from "../src/sim/town/familyTree";
import {portraitPicker} from "../src/sim/portrait";
import {pageantMemory} from "../src/sim/town/pageant";
import {inviteAdult} from "../src/sim/town/generations";
import {defer,grant,pendingLeave,type Need} from "../src/sim/town/leave";
import {pageant,storyKey} from "../src/sim/town/leaveStories";
import {opinion} from "../src/sim/town/loyalty";
import {openVisit,visits} from "../src/sim/town/visitHistory";
import {DAYS_PER_YEAR} from "../src/sim/town/year";
import {ix} from "../src/ui/game";
import {timeFixture} from "./timeFixture";

const generations=process.argv[2]==="--generations";
const save=(t:TownState)=>exportSave(t,new Date(0));
const ways=["mended","bound"] as const;
const policies=["grant","defer","miss"] as const;
type Policy=typeof policies[number];

// Start with four established households and a single controlled request.
// Leave ages, names, all subsequent scheduling and the clock to the game.
function opening(way:typeof ways[number]){
  const t=addParty(ix,timeFixture(way));
  t.gold=generations?2_000_000:500_000;
  Object.assign(t.buildings,{"guild-hall":2,tavern:2,palisade:5,watchtower:5});
  for(const h of t.roster){
    t.records[h.id]!.trips=6;
    h.morale=80;
    t.buildings[h.favourite] ||= 1;
  }
  const id="h4";
  const q:Need={id,kind:"pastime",scene:pageant,due:t.day+4,next:t.day,later:0};
  const p=t.personal!;
  p.need=q;
  p.serial=5;
  openVisit(t,p,q);
  assert(q.personId);
  return {raw:save(t),id,kid:q.personId};
}

function repetition(t:TownState){
  const rows=Object.keys(t.records).flatMap(id=>visits(t,id).map(v=>({id,v}))).sort((a,b)=>a.v.day-b.v.day);
  const people=Object.values(t.people??{}).map(p=>p.name).sort((a,b)=>b.length-a.length);
  const names=new RegExp("\\b("+people.map(n=>n.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("|")+")\\b","gu");
  // Report both visible duplication and repeats hidden by a changed name.
  function count(normalise:boolean){
    let lines=0,same=0,other=0,recent=0,crossHousehold=0;
    const lastDay=new Map<string,Map<string,number>>();
    const frequency=new Map<string,number>();
    for(const {id,v} of rows)for(const field of ["title","report","letter"] as const){
      const text=v[field];
      if(!text)continue;
      lines++;
      const key=field+" "+(normalise?text.replace(names,"#"):text);
      const dates=lastDay.get(key)??new Map<string,number>();
      if([...dates.values()].some(day=>v.day-day<=DAYS_PER_YEAR))recent++;
      if([...dates].some(([hero,day])=>hero!==id&&v.day-day<=DAYS_PER_YEAR))crossHousehold++;
      if(dates.has(id))same++;
      else if(dates.size)other++;
      dates.set(id,v.day);
      lastDay.set(key,dates);
      frequency.set(key,(frequency.get(key)??0)+1);
    }
    const top=Array.from(frequency).sort((a,b)=>b[1]-a[1]).slice(0,3);
    return {lines,unique:lastDay.size,same,other,recent,crossHousehold,top};
  }
  return {visits:rows.length,households:new Set(rows.map(r=>r.id)).size,exact:count(false),normalised:count(true)};
}

function run(way:typeof ways[number],policy:Policy,{raw,id,kid}:ReturnType<typeof opening>){
  let t=importSave(ix,raw);
  const first=t.day,person=t.people![kid]!,name=person.name,born=person.life!.born;
  const openingRaids=t.career?.raids??0,openingDamage=t.wallRecord?.damaged??0;
  const openingOverruns=t.wallRecord?.Overrun??0;
  let trips=0,unpaid=0,expenses=0,wages=0,repairs=0;
  const decisions=[];
  const recorded=new Set<number>();
  const years=generations?20:10;
  let signed="",firstTrip=0;
  for(let i=0;i<years*DAYS_PER_YEAR;i++){
    assert(!t.closed,"Guild closed on day "+t.day);
    t=settleByRule(ix,t,"sell");
    for(const h of t.roster)if(h.raiseAsk&&!h.raiseAsk.deferred)t=answerRaise(ix,t,h.id,true);
    for(const key of t.damaged)if(!t.construction.some(c=>c.repair&&c.building===key))t=repair(ix,t,key);
    for(const q of pendingLeave(t)){
      const target=q.personId===kid&&(!q.encore&&!q.follow||q.follow?.event==="graduation");
      if(target){
        if(policy==="miss")continue; // Let the deadline pass, as in the UI.
        if(policy==="defer"&&!q.later){
          t=importSave(ix,save(defer(t,q.id)));
          assert.equal(pendingLeave(t).find(r=>r.personId===kid)?.later,1);
          continue;
        }
      }
      t=grant(t,q.id,q.kind);
    }
    if(!foodOrder(ix,t).block&&(supplies(ix,t).shortage??Infinity)<=t.day+1)t=buyFood(ix,t);
    if(generations&&i===10*DAYS_PER_YEAR){
      t=hire(ix,inviteAdult(ix,t,kid),kid);
      const recruit=t.roster.find(h=>h.id===kid)!;
      signed=recruit.roots!.memory;
      assert.deepEqual(recruit.identity,t.people![kid]!.identity);
      assert.equal(Object.values(recruit.practice??{})[0],10);
      assert.equal(t.people![kid]!.joined,t.day);
      t=importSave(ix,save(t));
    }
    if(signed&&!t.records[id]!.will)t=writeWill(t,id,kid);
    const send=way==="bound"?i%28===0:!!signed&&!firstTrip;
    // Leave removes heroes from the selected party. Reassemble the crew
    // when everyone is back, including the new hire, before checking launch.
    if(send&&signed&&!t.outings.length&&!t.personal?.away.length){
      for(const h of t.roster)if(!t.party.includes(h.id))t=toggleParty(ix,t,h.id);
    }
    if(send&&t.party.length===(signed?5:4)&&!pendingLeave(t).length&&!cantLaunch(ix,t)){
      if(signed&&!firstTrip){
        assert(t.party.includes(id)&&t.party.includes(kid));
        firstTrip=t.day;
      }
      t=launch(ix,t,campaignNames);
      trips++;
    }
    const day=t.day;
    t=rest(ix,t,campaignNames,({missed})=>{if(missed)unpaid++;});
    for(const l of t.ledger)if(l.day===day&&l.amount<0){
      expenses-=l.amount;
      if(l.kind==="wages")wages-=l.amount;
      if(l.kind==="repairs")repairs-=l.amount;
    }
    const last=t.personal?.requests?.[id]?.at(-1);
    if(last?.personId===kid&&last.report&&!recorded.has(last.day)){
      recorded.add(last.day);
      decisions.push({day:t.day,event:last.follow?.event??(last.encore?"encore":"pageant"),trust:opinion(t,id).score});
    }
    if((i+1)%DAYS_PER_YEAR===0){
      const before=save(t);
      t=importSave(ix,before);
      assert.equal(t.day,first+i+1);
      assert.equal(t.people![kid]!.name,name);
      assert.equal(t.people![kid]!.life!.born,born);
      if(signed){
        const hero=t.roster.find(h=>h.id===kid)!;
        assert.equal(hero.roots?.memory,signed);
        assert.deepEqual(hero.identity,t.people![kid]!.identity);
        assert.equal(t.records[id]!.will?.primary.id,kid);
      }
      assert.equal(save(t)===before,true,"Yearly round trip on day "+t.day);
    }
  }
  const p=t.people![kid]!;
  const arc=visits(t,id).filter(v=>v.personId===kid&&storyKey(v)==="pageant-tree");
  const events=arc.map(v=>({day:v.day,key:v.follow?.event??(v.encore?"encore":"pageant"),result:v.outcome,delay:v.deferred,back:v.returned,letter:v.letterDay}));
  assert.equal(p.school?.qualified,born+18*DAYS_PER_YEAR);
  const applicant=generations?t.roster.find(h=>h.id===kid)!:inviteAdult(ix,t,kid).recruits.find(h=>h.id===kid)!;
  if(!generations)assert.equal(Object.values(applicant.practice??{})[0],10);
  const memory=applicant.roots?.memory;
  assert(p.parent&&p.resemblance&&p.parent===p.resemblance.parent);
  assert.equal(applicant.portraitVariant,p.resemblance.variant);
  const origin=familyTree(t,kid).links.find(row=>row.id===p.parent)!;
  assert.equal(origin.branch,"Parents");
  assert.equal(portraitPicker(origin.portrait)("head",8),portraitPicker(applicant)("head",8));
  assert.deepEqual(events.map(e=>e.key),["pageant","encore","wrist","heart","graduation","frame"]);
  assert.equal(p.owner,id);
  assert.equal(p.apprentice,born+13*DAYS_PER_YEAR);
  assert.deepEqual(p.care?.filter(e=>e.kind==="setback"||e.kind==="scholarship").map(e=>e.day),
    [born+11*DAYS_PER_YEAR,born+16*DAYS_PER_YEAR]);
  assert(p.application&&p.application>=born+18*DAYS_PER_YEAR);
  assert.equal(t.records[id]?.diary?.filter(d=>d.words.startsWith(name+", ")&&d.words.includes("has asked about joining")).length,1);
  assert.equal(decisions.length,events.length);
  for(const event of events){
    const target=event.key==="pageant"||event.key==="graduation";
    const missed=target&&policy==="miss";
    assert.equal(event.result,missed?"missed":"granted");
    assert.equal(event.delay??0,target&&policy==="defer"?1:0);
    if(missed)assert(!event.back&&!event.letter);
    else assert(event.back&&event.letter&&event.letter>=event.back+6);
  }
  assert(memory&&memory.includes("scholarship")&&memory.includes("helped me hang"));
  assert(memory.includes("empty seat")===(policy==="miss"));
  assert(memory.includes("Work got in the way")===(policy==="miss"));
  assert.equal(unpaid,0);
  assert(t.visitArchive?.byHero[id]?.some(v=>v.personId===kid&&v.day===first));
  if(generations){
    assert(firstTrip&&t.records[kid]!.trips>0);
    assert.equal(t.records[id]!.will?.primary.id,kid);
    assert.equal(signed,memory);
    assert(memory.includes(pageantMemory(arc[0]!.path??0,applicant.roots!.name,policy==="miss",policy==="defer")));
    assert.equal(t.roster.filter(h=>h.id===kid).length,1);
    assert.equal(applicant.roots!.sponsor,id);
    assert.equal(applicant.civilian!.born,born);
    assert.deepEqual(applicant.identity,p.identity);
    assert.equal(inviteAdult(ix,t,kid),t);
  }else assert(way==="mended"?trips===0:trips>0);
  const stats=repetition(t);
  if(!generations)assert.equal(stats.households,4);
  console.log(JSON.stringify({way,policy,first,joined:p.joined,firstTrip,childTrips:t.records[kid]?.trips,will:t.records[id]?.will,last:t.day,name,born,care:p.care,apprentice:p.apprentice,application:p.application,
    events,decisions,memory,heroes:t.roster.length,dead:t.memorial.length,exits:t.companions.exits?.length??0,trips,unpaid,expenses,wages,repairs,gold:t.gold,
    overruns:(t.wallRecord?.Overrun??0)-openingOverruns,raids:(t.career?.raids??0)-openingRaids,damage:(t.wallRecord?.damaged??0)-openingDamage,losses:t.civilianLosses?.length??0,bytes:Buffer.byteLength(save(t)),...stats}));
}

const [ending,choice]=process.argv.slice(generations?3:2);
assert(!ending||ways.some(way=>way===ending),"Choose mended or bound");
assert(!choice||policies.some(policy=>policy===choice),"Choose grant, defer or miss");
for(const way of ways){
  if(ending&&ending!==way)continue;
  const start=opening(way);
  const selected=choice??(generations?"grant":undefined);
  for(const policy of policies)if(!selected||selected===policy)run(way,policy,start);
}
