import type {Index} from "../../sim/library";
import {awaySet,cantLaunch,nextCommand,outingOf,partyOnFile,pickParty,type TownState} from "../../sim/town";
import {departureWatch} from "../../sim/town/career";
import {forwardCamp} from "../../sim/town/digging";
import {pendingLeave} from "../../sim/town/leave";
import {onTownDuty} from "../../sim/town/loyalty";
import {readyForRotation} from "../../sim/town/parties";
import {forecastWords,maxHp,usualDays} from "../../sim/town/read";
import {canStudy,deskTopic,researchDesks} from "../../sim/town/research";
import {benchWarnings} from "../../sim/town/workshops";
import {staffedPosts} from "./overviewStatus";
import {restDays,trained} from "./rotation";

export const crewKey=(ids:string[])=>[...ids].sort().join("|");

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

function dutyChanges(ix:Index,t:TownState){
  const away=awaySet(t);
  const after=new Set([...away,...t.party,...t.porters]);
  const remaining=staffedPosts(ix,t,after);
  const posts=staffedPosts(ix,t,away).filter((p,i)=>p.working&&!remaining[i]?.working);
  const readers=t.research.desks.slice(0,researchDesks(ix,t)).filter(d=>{
    const h=t.roster.find(x=>x.id===d.hero);
    return h&&canStudy(h,away)&&after.has(h.id)&&deskTopic(ix,t,d);
  });
  return [...benchWarnings(ix,t).map(w=>w.warning),...posts.map(p=>p.name+" left unstaffed."),
    ...readers.map(d=>t.roster.find(h=>h.id===d.hero)!.name+" leaves a Library desk.")];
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
      if(nextCommand(ix,draft).over>0)blocks.push("Over command.");
      const kit=heroes.filter(h=>!h.equipment.weapon||(h.row==="front"&&!h.equipment.armor));
      if(kit.length)blocks.push("Check kit · "+kit.map(h=>h.name).join(", ")+".");
      if(!why&&!t.orders.rescue){
        const floor=draft.orders.targetFloor;
        const {walls,ride,tonight,risk,raid}=departureWatch(ix,draft,floor===1);
        const back=t.day+usualDays(ix,draft.orders,ride.lift,forwardCamp(ix,t),ride.emergency);
        details.push("Est. home day "+back+" · "+walls+" defence left · "+(tonight?"forecast "+forecastWords(tonight):"no forecast"));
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
