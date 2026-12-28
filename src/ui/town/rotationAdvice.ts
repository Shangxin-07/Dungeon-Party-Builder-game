import {commandIssue} from "../../sim/leadership";
import type {Hero} from "../../sim/hero";
import type {Index} from "../../sim/library";
import {cantLaunch,nextCommand,outingOf,partyOnFile,pickParty,type TownState} from "../../sim/town";
import {departureWatch,dutyChanges} from "../../sim/town/career";
import {forwardCamp} from "../../sim/town/digging";
import {pendingLeave} from "../../sim/town/leave";
import {onTownDuty} from "../../sim/town/loyalty";
import {crewKey,pickAvailable,readyForRotation} from "../../sim/town/parties";
import {forecastWords,maxHp,routeDays} from "../../sim/town/read";
import {crewCapacity,restDays,trained} from "./rotation";

export {crewKey};

export function rotationChoices(t:TownState){
  const keys=t.parties.map(p=>crewKey(p.heroes));
  const selected=(t.rotationPair??[]).filter(key=>key&&keys.includes(key));
  return t.parties.map((p,i)=>{
    const key=keys[i]!;
    const checked=selected.includes(key);
    const overlap=t.parties.some((other,j)=>selected.includes(keys[j]!)&&other.heroes.some(id=>p.heroes.includes(id)));
    const reason=checked?"":!key?"Empty crew":overlap?"Shares heroes":selected.length>=2?"Two crews selected":"";
    return {key,checked,reason,included:!selected.length||checked,
      toggle:checked?selected.filter(k=>k!==key):[...selected,key]};
  });
}

export function reliefPool(ix:Index,t:TownState){
  return trained(ix,t).filter(h=>!h.untrained&&!t.parties.some(p=>p.heroes.includes(h.id))&&!onTownDuty(t,h)&&
    readyForRotation(ix,t,h)&&h.hp>=maxHp(ix,h));
}

export function rotationAdvice(ix:Index,t:TownState){
  const choices=rotationChoices(t);
  const rows=t.parties.flatMap((p,slot)=>{
    if(!choices[slot]!.included)return [];
    const {heroes,porters}=partyOnFile(t,slot);
    const crew=[...heroes,...porters];
    const fatigue=Math.max(0,...crew.map(h=>h.fatigue));
    const blocks:string[]=[];
    const duties:string[]=[];
    const details:string[]=[];
    const last=Math.max(0,...t.trips.filter(r=>!r.account&&r.party.length===p.heroes.length&&
      r.party.every(h=>p.heroes.includes(h.id))).map(r=>r.day));
    if(!heroes.length||crew.length!==p.heroes.length+p.porters.length||p.former?.some(f=>!f.replacement))
      blocks.push("Review missing members.");
    const out=crew.map(h=>outingOf(t,h.id)).find(Boolean);
    if(out)blocks.push(out.name+(t.day>out.expected?" overdue since day ":" expected back day ")+out.expected+".");
    for(const h of crew){
      const leave=t.personal?.away.find(a=>a.id===h.id);
      if(leave){blocks.push(h.name+" on leave until day "+leave.back+".");continue;}
      if(outingOf(t,h.id))continue;
      const hp=maxHp(ix,h);
      const healing=Math.ceil((hp-h.hp)/Math.ceil(hp*ix.lib.town.restPercent/100));
      const nights=Math.max(restDays(ix,h,t),healing);
      if(nights>0)blocks.push(h.name+" · "+[h.injuries.length?"injured":"",h.hp<hp?h.hp+"/"+hp+" HP":"",
        h.fatigue>=ix.lib.wear.tiers[0]!.at?"fatigue "+h.fatigue:""].filter(Boolean).join(", ")+" · full rest to day "+(t.day+nights)+".");
    }
    if(!blocks.length){
      const draft=pickParty(ix,t,slot);
      const why=cantLaunch(ix,draft);
      if(why)blocks.push(why);
      if(heroes.length===1||!heroes.some(h=>h.row==="front"))blocks.push("Review formation.");
      const issue=commandIssue(nextCommand(ix,draft));
      if(issue)blocks.push(issue);
      const kit=heroes.filter(h=>!h.equipment.weapon||(h.row==="front"&&!h.equipment.armor));
      if(kit.length)blocks.push("Check kit · "+kit.map(h=>h.name).join(", ")+".");
      if(!why&&!t.orders.rescue){
        const floor=draft.orders.targetFloor;
        const {walls,ride,tonight,risk,raid}=departureWatch(ix,draft,floor===1);
        const back=t.day+routeDays(ix,draft,draft.orders,ride.lift,forwardCamp(ix,t),ride.emergency);
        details.push("Est. home day "+back+" · "+walls+" defence left · "+(tonight?"forecast "+forecastWords(tonight):raid?"siege day "+raid.day:"no forecast tonight"));
        if(risk&&risk.gap>0)blocks.push(risk.blind?"Miners hear trouble. Review the wall.":"Tonight’s forecast exceeds defence by "+risk.gap+".");
        if(raid&&raid.day<=back){
          if(raid.threat>raid.wall)blocks.push(raid.text);
          else details.push(raid.text);
        }
        duties.push(...dutyChanges(ix,draft));
        for(const q of pendingLeave(t)){
          const h=crew.find(h=>h.id===q.id);
          if(h&&q.due<=back)blocks.push(h.name+" needs leave by day "+q.due+".");
        }
      }
    }
    return [{slot,name:p.name,fatigue,last,blocks,duties,details}];
  });
  const next=t.orders.rescue?undefined:rows.filter(r=>!r.blocks.length)
    .sort((a,b)=>a.duties.length-b.duties.length||a.last-b.last||a.fatigue-b.fatigue)[0];
  return {rows,next,choices};
}

export function reserveStatus(ix:Index,t:TownState,h:Hero){
  const trip=outingOf(t,h.id);
  const leave=t.personal?.away.find(l=>l.id===h.id);
  const jobs=[
    ...Object.keys(t.posts).filter(k=>t.posts[k]?.includes(h.id)).map(k=>ix.post(k).name),
    ...Object.keys(t.workshops).filter(k=>t.workshops[k]?.workers.includes(h.id)).map(k=>ix.building(k).name),
    ...(t.research.desks.some(d=>d.hero===h.id)?["Library desk"]:[])
  ];
  const hp=maxHp(ix,h);
  const nights=Math.max(restDays(ix,h,t),Math.ceil((hp-h.hp)/Math.ceil(hp*ix.lib.town.restPercent/100)));
  const status=trip?trip.name+(t.day>trip.expected?" overdue since day ":" · expected day ")+trip.expected:
    leave?(leave.returns===undefined?"On leave until day ":"Expect word day ")+leave.back:
    h.condition!=="ok"?"Needs care":nights>0?"Full rest around day "+(t.day+nights):"Ready now";
  return {status,duty:jobs.join(" · ")||"No town duty",available:readyForRotation(ix,t,h)&&h.hp>=hp};
}

/** Make a one-trip draft only. Saved orders and the rotation remain untouched. */
export function coverDraft(ix:Index,t:TownState,slot:number,h:Hero){
  const p=t.parties[slot];
  if(!p||t.orders.rescue||!reserveStatus(ix,t,h).available||
     !partyOnFile(t,slot).heroes.some(x=>readyForRotation(ix,t,x)))return;
  const draft=pickAvailable(ix,t,slot);
  if(h.porter){
    if(draft.porters.includes(h.id)||draft.porters.length>=ix.lib.town.porters.slots)return;
    draft.porters.push(h.id);
  }else{
    if(!trained(ix,t).includes(h)||h.untrained||t.parties.some(f=>f.heroes.includes(h.id))||
       draft.party.length>=Math.max(p.heroes.length,crewCapacity(ix,t)))return;
    draft.party.push(h.id);
  }
  delete draft.restoreCrew;
  return draft;
}
