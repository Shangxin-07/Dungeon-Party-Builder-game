// M15.1 and M15.5. A scripted player acts at the same checkpoints on both clocks.
// With no arguments use public openings. Optional arguments are chapter exports
// from finishCampaign.ts, before choosing a legacy. Never write to the originals.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {campaignNames} from "../src/content/names";
import {DEFAULT_ORDERS} from "../src/sim/expedition";
import {exportSave,importSave} from "../src/sim/save";
import {cantLaunch,kitParty,launch,setOrders,settleByRule,toggleParty,trainMiners,type TownState} from "../src/sim/town";
import {quietMonths,stopDefaults,policyDefaults} from "../src/sim/town/administration";
import {chooseLegacy} from "../src/sim/town/afterStone";
import {insolvency} from "../src/sim/town/career";
import {setCharter} from "../src/sim/town/charter";
import {answerRaise} from "../src/sim/town/days";
import {grant} from "../src/sim/town/leave";
import {openCampaign} from "../src/sim/town/openings";
import {readyForRotation} from "../src/sim/town/parties";
import {prepare} from "../src/sim/town/services";
import {dateLabel,daysToNextMonth} from "../src/sim/town/year";
import {ix} from "../src/ui/game";
import {mailbox,preserveMail} from "../src/ui/tutorial/mail";
import {nextMorning} from "../src/ui/town/administration";
import {pause,step} from "../src/ui/town/advance";
import {GAME_VERSION} from "../src/version";
import {buildCamp} from "./dailyCamp";

const save=(t:TownState)=>exportSave(t,new Date(0));
type Counts=Record<string,number>;
function count(table:Counts,key:string){table[key]=(table[key]??0)+1;}

function decide(t:TownState,quiet:boolean,floor:number){
  const actions:string[]=[];
  const act=(next:TownState,action:string)=>{
    if(next===t)return;
    actions.push(action);
    t=preserveMail(ix,t,next);
  };
  if(t.camp)return {town:buildCamp(t,actions),actions};
  if(t.afterStone&&!t.afterStone.legacy){
    act(chooseLegacy(t,t.afterStone.way==="mended"?"cottages":"rampart"),"legacy");
    act(setCharter(t,true),"civic duty");
  }
  if(t.guildOpened===t.day)act(trainMiners(ix,t),"train miners");
  if(t.haul.length)act(settleByRule(ix,t,"sell"),"sell haul");
  for(const {m} of mailbox(ix,t).tasks){
    if(m.payroll&&m.hero)act(answerRaise(ix,t,m.hero.id,true),"raise");
    if(m.leave&&(!quiet||m.leave.kind==="family"))act(grant(t,m.leave.id,m.leave.kind),"leave/"+m.leave.kind);
  }
  if(t.dungeon.pressure?.pending&&!t.precautions){
    if((t.materials.timber??0)>=3)act(prepare(t,"brace"),"brace");
    else if(t.gold>=120)act(prepare(t,"patrol"),"muster");
  }
  if(!quiet&&!t.outings.length&&!t.dungeon.pressure?.pending){
    let draft=setOrders(ix,t,{...DEFAULT_ORDERS,targetFloor:floor});
    if(floor===1){
      for(const h of t.roster){
        if(!h.porter&&readyForRotation(ix,t,h)!==draft.party.includes(h.id))draft=toggleParty(ix,draft,h.id);
      }
    }
    if(draft.party.length>=3&&!cantLaunch(ix,draft)){
      act(launch(ix,kitParty(ix,draft,false),campaignNames),"dispatch");
    }
  }
  return {town:t,actions};
}

// Combine variable names in summaries only. Repeats require the *same* warning
// on consecutive blocked mornings. Separate the initial interruption from a
// refused restart on the same date, even when the text matches.
function cause(reason:string){
  if(reason.startsWith("Raid warning"))return "raid";
  if(reason.startsWith("Expedition news"))return "return";
  if(reason.startsWith("Family emergency"))return "family";
  if(reason.startsWith("Decisions")||reason.startsWith("Due today"))return "inbox";
  if(reason.startsWith("Review household safety"))return "safety";
  if(reason.startsWith("The gateway on the stairs"))return reason.includes("breached")?"breach":"strain";
  if(reason.startsWith("Check the Old Delve"))return "landing";
  if(reason.startsWith("Review leave"))return "leave review";
  if(reason.includes("has given notice"))return "resignation";
  return reason;
}

function compare(start:TownState,quiet:boolean,floor:number,nights:number,trace=false){
  const raw=save({...start,administration:{...stopDefaults,...policyDefaults,pay:true,...(quiet?quietMonths:{})}});
  let fast=importSave(ix,raw),manual=importSave(ix,raw);
  let until=0,runs=0,full=0,interrupted=0,onTarget=0,singles=0,hidden=0,automatic=0;
  let decisionDays=0,forcedSingles=0,waits=0,manualMs=0,fastMs=0,priorBlock:string|undefined;
  const orders:Counts={},stops:Counts={},blocks:Counts={},repeats:Counts={};
  const end=start.day+nights;
  const startGold=start.gold;
  while(fast.day<end){
    const day=fast.day;
    let actions:string[]=[];
    let hold:string|undefined;
    if(!until){
      // A policy review is shared. Recompute the actual orders on each town.
      const a=decide(fast,quiet,floor),b=decide(manual,quiet,floor);
      assert.deepEqual(a.actions,b.actions);
      fast=a.town;
      manual=b.town;
      actions=a.actions;
      if(actions.length)decisionDays++;
      for(const action of actions)count(orders,action);
      assert(!fast.closed&&!insolvency(ix,fast));
      hold=fast.camp?undefined:pause(fast);
      if(fast.camp)hidden++;
      else if(hold){
        singles++;
        count(blocks,cause(hold));
        if(hold===priorBlock)count(repeats,cause(hold));
      }else{
        runs++;
        until=day+daysToNextMonth(day);
      }
      if(!until&&!actions.length)forcedSingles++;
      priorBlock=hold;
    }
    // Single outstanding project or crew, with no answer or order this morning.
    // Other activities outside this policy may still be possible.
    if(!actions.length&&fast.construction.length+fast.outings.length+(fast.overland?.active.length??0)===1)waits++;
    const tick=performance.now();
    const daily=ordinaryStep(manual);
    manual=daily.town;
    manualMs+=performance.now()-tick;
    const before=fast;
    const clock=performance.now();
    const result=until?step(before):ordinaryStep(before);
    fastMs+=performance.now()-clock;
    fast=result.town;
    assert.deepEqual(result.notes,daily.notes);
    automatic+=result.notes.length;
    if(until&&(result.reason||fast.day===until)){
      if(result.reason)count(stops,cause(result.reason));
      if(fast.day===until){
        full++;
        if(result.reason)onTarget++;
      }else interrupted++;
      until=0;
    }
    assert.equal(fast.day,day+1);
    assert.ok(save(fast)===save(manual),"Different saves on day "+fast.day);
    if(trace)console.log(JSON.stringify({day,date:dateLabel(day),orders:actions,gold:before.gold,
      hold,jobs:before.construction,away:before.outings.map(o=>[o.left,o.expected]),nextGold:fast.gold,
      returned:fast.trips.filter(r=>r.back===fast.day).length,warning:fast.dungeon.pressure?.pending,
      stop:result.reason}));
  }
  assert.equal(runs,full+interrupted+Number(!!until));
  assert.equal(Object.values(stops).reduce((a,b)=>a+b,0),interrupted+onTarget);
  assert.ok(!fast.closed&&fast.afterStone?.way===start.afterStone?.way);
  if(start.camp)assert.ok(fast.guildOpened&&orders.dispatch);
  console.log(JSON.stringify({version:GAME_VERSION,opening:start.opening??start.afterStone?.way??"camp",
    seed:start.regionSeed,quiet,from:start.day,to:fast.day,opened:fast.guildOpened,startGold,gold:fast.gold,orders,
    decisions:Object.values(orders).reduce((a,b)=>a+b,0),decisionDays,automatic,waits,
    runs,full,onTarget,interrupted,truncated:!!until,hidden,singles,forcedSingles,
    timeCommands:runs+hidden+singles,stops,blocks,repeats,
    manualMs:Math.round(manualMs),fastMs:Math.round(fastMs)}));
}

// Next day applies the outer action archive in TownGame as well.
function ordinaryStep(t:TownState){
  const result=nextMorning(t);
  return {...result,town:preserveMail(ix,t,result.town),reason:undefined};
}

const files=process.argv.slice(2);
if(!files.length){
  for(const seed of [4,17,42]){
    compare(openCampaign(ix,campaignNames,seed,"camp"),false,1,30,seed===4);
    for(const opening of ["peace","watch"] as const){
      const start=openCampaign(ix,campaignNames,seed,opening);
      for(const quiet of [true,false])compare(start,quiet,1,100);
    }
  }
}
for(const file of files){
  const t=importSave(ix,readFileSync(file,"utf8"));
  assert(t.afterStone?.finish===t.day&&!t.afterStone.legacy,"Supply a pending legacy on its first morning");
  for(const quiet of [true,false])compare(t,quiet,10,100);
}
