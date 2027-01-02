// M15.21–25 · Direct simulation of the daily opening. A visible warning blocks
// new departures under this policy. Branch on the last morning when a watch can still be called.
import assert from "node:assert/strict";
import {campaignNames} from "../src/content/names";
import {DEFAULT_ORDERS} from "../src/sim/expedition";
import {exportSave,importSave} from "../src/sim/save";
import {cantLaunch,chooseLevelClass,chooseLevelUp,hire,kitParty,launch,setOrders,
  settleByRule,toggleParty,trainMiners,type TownState} from "../src/sim/town";
import {cashFlow} from "../src/sim/town/accounts";
import {insolvency} from "../src/sim/town/career";
import {answerRaise} from "../src/sim/town/days";
import {grant,pendingLeave,type Need} from "../src/sim/town/leave";
import {openCampaign} from "../src/sim/town/openings";
import {readyForRotation} from "../src/sim/town/parties";
import {prepare} from "../src/sim/town/services";
import {visits} from "../src/sim/town/visitHistory";
import {ix} from "../src/ui/game";
import {mailbox,preserveMail} from "../src/ui/tutorial/mail";
import {nextMorning} from "../src/ui/town/administration";
import {pause} from "../src/ui/town/advance";
import {buildCamp} from "./dailyCamp";

function night(t:TownState){
  const result=nextMorning(t);
  assert.equal(result.notes.length,0);
  assert.equal(result.town.day,t.day+1);
  return preserveMail(ix,t,result.town);
}

function compareWatch(t:TownState,watch:"brace"|"patrol"){
  const save=exportSave(t,new Date(0));
  function report(act:boolean){
    const start=importSave(ix,save);
    const next=night(act?preserveMail(ix,start,prepare(start,watch)):start);
    const pit=next.pit.at(-1)!;
    assert.equal(pit.day,t.day);
    assert(pit.attack);
    return {strength:pit.strength,defence:pit.defence,verdict:pit.result,damage:pit.damage,
      gold:next.gold,timber:next.materials.timber};
  }
  return {warning:t.dungeon.pressure!.pending!.firstEstimate,lastDay:t.day,watch,
    ignore:report(false),prepare:report(true)};
}

// Hold all new orders on a disposable branch so the hero stays home.
// Compare the final permitted grant with letting the same deadline pass.
function compareLeave(t:TownState,q:Need){
  let last=importSave(ix,exportSave(t,new Date(0)));
  while(last.day<q.due)last=night(last);
  const pending=pendingLeave(last).find(v=>v.id===q.id&&v.kind==="family");
  assert(pending&&pending.due===last.day&&pending.personId===q.personId);
  const missed=night(last),granted=night(preserveMail(ix,last,grant(last,q.id,q.kind)));
  const outcome=(s:TownState)=>visits(s,q.id).find(v=>v.day===t.day)?.outcome;
  assert.equal(outcome(missed),"missed");
  assert.equal(outcome(granted),"granted");
  return {lastDay:last.day,missed:missed.day};
}

function play(seed:number){
  let t=openCampaign(ix,campaignNames,seed,"camp");
  const startGold=t.gold,ids=t.roster.map(h=>h.id);
  let hallGold=0,firstLaunch=0,overlap=0,dualNights=0,attackNights=0;
  let decisions=0,actionDays=0,waits=0,forcedSingles=0,low=startGold,net=0;
  let raid:ReturnType<typeof compareWatch>|undefined,deadline:ReturnType<typeof compareLeave>|undefined;
  let repeats=0,priorDue:number|undefined;
  const names=new Map(t.roster.map(h=>[h.id,h.name]));
  const paid:Record<string,number>={};
  const groups:Record<string,number>={};
  for(let day=1;day<=120;day++){
    const before=t.gold,booked=cashFlow(t.ledger.filter(l=>l.day===day));
    const due=t.dungeon.pressure?.pending?.due;
    if(due!==undefined&&due===priorDue)repeats++;
    priorDue=due;
    const actions:string[]=[];
    const act=(next:TownState,label:string)=>{
      if(next===t)return;
      actions.push(label);
      t=preserveMail(ix,t,next);
    };
    if(t.camp)t=buildCamp(t,actions);
    else{
      if(day===t.guildOpened){
        hallGold=t.gold;
        act(trainMiners(ix,t),"train");
        for(const recruit of t.recruits.slice(0,2)){
          act(hire(ix,t,recruit.id),"hire");
          names.set(recruit.id,recruit.name);
          ids.push(recruit.id);
        }
      }
      if(t.haul.length)act(settleByRule(ix,t,"sell"),"sell");
      for(const {m} of mailbox(ix,t).tasks){
        if(m.payroll&&m.hero)act(answerRaise(ix,t,m.hero.id,true),"raise");
        if(seed===4&&m.leave?.kind==="family")deadline??=compareLeave(t,m.leave);
        if(m.leave)act(grant(t,m.leave.id,m.leave.kind),"leave/"+m.leave.kind);
      }
      for(const h of t.roster){
        if(!h.levelUps.length||!readyForRotation(ix,t,h))continue;
        const draft=h.levelUps[0]!.classId?t:chooseLevelClass(ix,t,h.id,h.classId);
        const up=draft.roster.find(x=>x.id===h.id)!.levelUps[0]!;
        act(chooseLevelUp(ix,draft,h.id,up.wants??up.offers[0],up.freeStat?ix.cls(h.classId).mainStats[0]:undefined),"level");
      }
      const warning=t.dungeon.pressure?.pending;
      if(warning?.due===t.dungeon.days){
        const watch=(t.materials.timber??0)>=3?"brace":t.gold>=120?"patrol":undefined;
        if(watch){
          raid??=compareWatch(t,watch);
          act(prepare(t,watch),watch);
        }
      }else if(!warning){
        for(const group of [[0,1,4],[2,3,5]]){
          const selected=group.map(i=>ids[i]!);
          const crew=t.roster.filter(h=>selected.includes(h.id)&&readyForRotation(ix,t,h));
          if(crew.length<2)continue;
          let draft=setOrders(ix,t,DEFAULT_ORDERS);
          for(const h of t.roster)if(crew.includes(h)!==draft.party.includes(h.id))draft=toggleParty(ix,draft,h.id);
          if(cantLaunch(ix,draft))continue;
          act(launch(ix,kitParty(ix,draft,false),campaignNames),"dispatch");
          firstLaunch||=day;
        }
      }
    }
    const away=t.outings.flatMap(o=>o.heroes);
    assert.equal(new Set(away).size,away.length);
    if(t.outings.length===2){dualNights++;overlap||=day;}
    for(const a of actions)groups[a]=(groups[a]??0)+1;
    decisions+=actions.length;
    if(actions.length)actionDays++;
    else{
      if(t.construction.length+t.outings.length===1)waits++;
      if(pause(t))forcedSingles++;
    }
    low=Math.min(low,t.gold);
    t=night(t);
    if(t.pit.at(-1)?.attack)attackNights++;
    low=Math.min(low,t.gold);
    // The ledger rolls over. Count each evening and the following morning
    // once, backing out anything already posted when this morning began.
    const flow=cashFlow(t.ledger.filter(l=>l.day>=day));
    for(const [kind,gold] of flow.totals){
      paid[kind]=(paid[kind]??0)+gold-(booked.totals.get(kind)??0);
    }
    net+=flow.net-booked.net;
    assert.equal(t.gold-before,flow.net-booked.net);
    assert.equal(t.gold-startGold,Object.values(paid).reduce((a,b)=>a+b,0));
    assert(!t.closed&&!insolvency(ix,t));
    if(day!==30&&day!==120)continue;
    // Former members retain their letters even when absent from the roster.
    const family=ids.flatMap(id=>visits(t,id).filter(v=>v.kind==="family").map(v=>({
      hero:names.get(id),day:v.day,relative:v.relative,person:v.personId&&t.people?.[v.personId]?.name,
      outcome:v.outcome,returned:v.returned,letter:v.letterDay
    })));
    console.log(JSON.stringify({seed,nights:day,opened:t.guildOpened,hallGold,firstLaunch,
      overlap,dualNights,attackNights,raid,decisions,actionDays,waits,forcedSingles,repeats,groups,paid,deadline,
      startGold,net,gold:t.gold,low,roster:t.roster.length,memorial:t.memorial.map(m=>m.fate),
      exits:t.companions.exits?.map(x=>x.reason),family}));
  }
  assert(t.guildOpened&&firstLaunch&&overlap&&raid&&dualNights>0);
  if(seed===4)assert(deadline);
}
for(const seed of [4,17,42])play(seed);
