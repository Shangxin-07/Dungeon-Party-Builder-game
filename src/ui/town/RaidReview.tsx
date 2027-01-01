import type {PitNight,TownState} from "../../sim/town";
import {awaySet} from "../../sim/town";
import type {RaidReport} from "../../sim/raid";
import {captive,rescueOrder} from "../../sim/town/breach";
import {safetySummary} from "../../sim/town/safety";
import {ix} from "../game";
import {Badge} from "./Alignment";
import {Portrait} from "../art/Portrait";
import {showFold} from "../Fold";
import "./raidReview.css";

export const notableNight=(n:PitNight)=>!!(n.attack||n.intercepted||n.outcome!=="held");

export function nightTitle(n:PitNight){
  const source=n.attack??n.watch?.source;
  const name=source?ix.floor(source.floor).name+(source.siege?" siege":n.watch?.source?.allies?" joint raid":" war band"):"Night watch";
  const result=n.result??({held:"Held",repelled:"Repelled",overrun:"Overrun",unopposed:"Unopposed"} as const)[n.outcome];
  return name+" · "+(n.intercepted?"Intercepted"+(n.outcome==="held"?"":" · Overflow "+result):result);
}

// Detailed fights and the pit ledger have different retention limits.
export function reportNights(t:TownState){
  const nights=t.pit.filter(notableNight);
  for(const r of t.raids){
    if(!nights.some(n=>n.day===r.day))nights.push({...r,damage:r.damaged});
  }
  return nights.sort((a,b)=>b.day-a.day);
}

export function RaidReview({town,night:n,go=showFold,onWatch}:{
  town:TownState;night:PitNight;go?:(fold:string,target:string)=>void;onWatch:(raid:RaidReport)=>void;
}){
  const raid=town.raids.find(r=>r.day===n.day);
  const w=n.watch, first=w?.source?.firstEstimate, parts=w?.parts;
  const gap=Math.max(0,n.strength-n.defence);
  const raiders=w?.raiders??raid?.raiders;
  const stolen=w?.stolen??raid?.goldStolen;
  const loss=town.civilianLosses?.find(l=>l.day===n.day);
  const away=awaySet(town);
  const guard=w?.guard??raid?.defenders.map(h=>{
    const after=raid.after.find(a=>a.id===h.id);
    return {...h,died:after?.condition==="dead",lostHp:Math.max(0,h.hp-(after?.hp??h.hp)),
      kills:raid.heroKills[h.id]??0,injury:undefined};
  });
  return <article className="night-account" aria-label={"Raid report for night "+n.day}>
    <h2>Night {n.day} · {nightTitle(n)}</h2>
    {n.attack?<p>Marched from floor {n.attack.floor} · {ix.floor(n.attack.floor).name}.
      {n.attack.floor===1?" The Diggings lie above the first gateway. Hunt here to thin the next war band.":" Patrol the source floor or close a gateway above it."}</p>:
      n.climbed>0&&<p>Overflow from the Diggings reached the surface. The first gateway is below this floor.</p>}
    {first&&<p>Day {first.day} warning · {first.strength} projected attack before further patrols · {n.strength} reached the wall{first.strength!==n.strength&&" after changes to the approaches or patrols"}</p>}
    {w?.source?.allies&&!n.intercepted&&<p>Reinforcements from {ix.floor(w.source.allies).name}</p>}
    {w?.source?.cutOff&&<p>Reinforcements from {ix.floor(w.source.cutOff).name} were cut off before the march.</p>}
    {n.intercepted&&<p>The war band scattered. Only ordinary overflow could reach the wall.</p>}
    <div className="night-counts">
      <span>Attack<b>{n.strength}</b></span><span>Defence<b>{n.defence}</b></span>
      <span className={gap?"bad":""}>Through<b>{gap}</b></span>
    </div>
    {!!w?.shaft&&<p>Attack includes +{w.shaft} from the cage shaft.</p>}
    {parts&&<p>Buildings {parts.buildings} · Posts {parts.posts}
      {!!parts.watch&&" · Stair watch +"+parts.watch}{!!parts.cage&&" · Grate +"+parts.cage}{!!parts.brace&&" · Brace +"+parts.brace}{!!parts.muster&&" · Muster +"+parts.muster}</p>}
    {!gap?<p>The wall held. No fighting in town.</p>:<>
      <p>{gap} strength broke through{raiders?" · "+raiders.length+(raiders.length===1?" raider":" raiders"):""}.
        {n.outcome==="unopposed"?" Nobody was fit to fight.":n.outcome==="repelled"?" The guard drove them back.":" The guard was overwhelmed."}
        {n.outcome==="repelled"&&!!n.damage?.length&&" The siege still damaged buildings."}
        {stolen!==undefined&&" "+stolen+" gold stolen."}</p>
      {!!raiders?.length&&<details><summary>Raiders</summary>{raiders.map(id=>ix.monster(id).name).join(", ")}</details>}
      {!!raid?.log.length&&<button className="btn" onClick={()=>onWatch(raid)}>Watch the fight</button>}
    </>}
    {(n.damage??raid?.damaged)?.map(id=><div key={id}>{town.damaged.includes(id)?
      <button className="btn" onClick={()=>go("buildings","building-"+id)}>{ix.building(id).name} · Review repairs</button>:
      ix.building(id).name+" · Repaired"}</div>)}
    {loss&&<p className="night-loss"><strong>{loss.person.name} · {loss.person.relation} · {loss.fate} at {loss.address}</strong>
      {loss.rescued?" · Rescued by "+loss.rescued.by+" on day "+loss.rescued.day:
        loss.fate==="taken"&&<><br/>{rescueOrder}
          {captive(town)===loss?<button className="btn" onClick={()=>go("party","party-heading")}>Plan expedition for {loss.person.name}</button>:
          " First rescue "+captive(town)?.person.name+"."}</>}</p>}
    {n.safety&&<details><summary>Households · {n.safety.protectedCount} protected · {n.safety.exposed} exposed</summary>
      {safetySummary(n.safety)}</details>}
    {!!guard?.length&&<h3>At the wall</h3>}
    {guard?.some(h=>h.died)&&<p className="night-loss">Fallen · {guard.filter(h=>h.died).map(h=>h.name).join(", ")}</p>}
    {guard?.map(h=><div key={h.id} className="night-guard">
      <Portrait hero={h} size={48}/>
      <div><strong>{h.name}</strong> <Badge hero={h} mini/>
        <div>{h.died?"Fell at the wall":h.lostHp?h.lostHp+" HP lost":"No HP lost"} · {h.kills} {h.kills===1?"kill":"kills"}{h.injury&&" · "+h.injury}</div>
        {town.roster.some(x=>x.id===h.id)&&<button className="link" onClick={()=>go("roster",away.has(h.id)?"roster-heading":"hero-card-"+h.id)}>Review {h.name}</button>}
      </div>
    </div>)}
    {guard?.some(h=>h.died&&town.bodies.some(b=>b.hero.id===h.id))&&
      <button className="btn" onClick={()=>go("fallen","fallen-heading")}>Review the fallen</button>}
    <button className="btn" onClick={()=>go("pit","wall-plan")}>Review defences</button>
  </article>;
}
