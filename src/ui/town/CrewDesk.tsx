import {PayrollWarning} from "./PayrollWarning";
import {refuses} from "../../sim/town/loyalty";
import {Loadout} from "./Loadout";
import {coverTerms} from "./rotation";
import { TrainingPreview } from "./Training";
import {RotationPanel} from "./RotationPanel";
import { useState } from "react";
import { bestClass, trainRecruit, type Hero } from "../../sim/hero";
import { openClasses } from "../../sim/training";
import { awaySet, freePartyName, hirePrice, kitOut, pickParty, retainer, rosterSize, type TownState } from "../../sim/town";
import { filedAway, pickAvailable, readyForRotation } from "../../sim/town/parties";
import { ix } from "../game";
import { Portrait } from "../art/Portrait";
import { showFold } from "../Fold";
import { formations, signals } from "../../sim/crewTactics";
import { partyCommand } from "../../sim/leadership";
import { OutlookPreview } from "./Outlook";
import { Badge, Mix } from "./Alignment";
import { filedReadiness } from "./advice";
import { crewCapacity, crewLine, joining, trained } from "./rotation";
import { fillVacancy, openings, recruitmentBlock, vacancies } from "./crewPlan";
import { ApplicantStanding, RecruitPersonality } from "./Recruits";
import type { Act } from "./shared";

type Props={town:TownState;act:Act};
type Place={slot:number;role:string;replace?:string};
function focus(id:string){
  requestAnimationFrame(()=>{const e=document.getElementById(id);e?.focus({preventScroll:true});e?.scrollIntoView({block:"start"});});
}

function GearReview({town,hero,away}:{town:TownState;hero:Hero;away:boolean}){
  const [open,setOpen]=useState(false);
  return <details onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>{hero.name} · {hero.equipment.weapon?ix.item(hero.equipment.weapon).name:"Unarmed"}</summary>
    {away&&<p>Compare replacements when {hero.name} returns.</p>}
    {open&&<Loadout town={town} h={hero} preview={!away}/>}
  </details>;
}

export function CrewDesk({town:t,act,send}:Props & {send:(slot:number)=>void}){
  const [place,setPlace]=useState<Place>();
  const [selected,setSelected]=useState<string>();
  const [notice,setNotice]=useState("");
  const limit=crewCapacity(ix,t);
  const away=awaySet(t);
  const members=trained(ix,t);
  const concerns=members.flatMap(h=>{
    const files=t.parties.filter(p=>p.heroes.includes(h.id));
    if(!files.length)return [];
    const reason=away.has(h.id)?"away":h.injuries.length?"injured":
      files.some(p=>refuses({...t,orders:p.orders,party:p.heroes},h.id))?"low trust · review Readiness":"";
    return reason?[h.name+" · "+reason+" ("+files.map(p=>p.name).join(", ")+")"]:[];
  });
  const pool=members.filter(h=>!away.has(h.id)&&!t.parties.some(p=>p.heroes.includes(h.id)));
  const count=rosterSize(ix,t);
  const prices=t.recruits.map(h=>hirePrice(ix,t,h)).sort((a,b)=>a-b);
  const spots=count-t.roster.length;
  const planned=t.parties.slice(0,2).flatMap((_,i)=>vacancies(t,i));
  for(let slot=t.parties.length;slot<2;slot++)planned.push(...vacancies(t,slot));
  // A trained, unassigned guild member can cover a role without a new signing.
  for(const h of pool){
    const i=planned.indexOf(h.classId);
    if(i>=0)planned.splice(i,1);
  }
  const file=place&&t.parties[place.slot];
  const name=file?.name??freePartyName(t);
  const choice=t.recruits.find(h=>h.id===selected);
  const context={...t,party:file?.heroes??[],orders:t.orders.rescue?t.orders:file?.orders??t.orders,leader:file?.leader,deputy:file?.deputy,porters:file?.porters??[]};
  function back(message=""){
    setNotice(message);
    setPlace(undefined);
    setSelected(undefined);
    focus("crew-"+place?.slot);
  }
  function assign(h:Hero,role?:string){
    if(!place)return;
    act(town=>{
      const next=fillVacancy(town,place.slot,h,role,place.replace);
      back(h.name+" joined "+name+". "+(role?"Review equipment before sending.":""));
      return next;
    });
  }
  function edit(slot:number,temporary=false){
    act(town=>temporary?pickAvailable(ix,town,slot):pickParty(ix,town,slot));
    showFold("party","party-heading");
  }
  return <section className={"crew-desk"+(place?" recruiting":"")} aria-label="Crew planning">
    <div className="crew-files">
      <h2>Plan the rotation</h2>
      {concerns.length>0&&<details><summary>Availability · {concerns.length} affected</summary>
        {concerns.map(s=><p key={s}>{s}</p>)}</details>}
      <p>Guild {t.roster.length}/{count} · Two crews of {limit} + {count-2*limit} reserves · {pool.length} unassigned at home
        {spots>0&&prices.length>0&&<> · Signing from {prices[0]} gold each before kit</>}</p>
      {!!planned.length&&<p>Recruitment gaps · {Array.from(new Set(planned)).map(id=>planned.filter(x=>x===id).length+" × "+ix.cls(id).name).join(" · ")}
        {spots>0&&prices.length>0&&!t.freeHires&&<> · About {Math.min(spots,planned.length)*prices[0]!} gold for {Math.min(spots,planned.length)} at today’s lowest fee, plus kit</>}</p>}
      {t.roster.some(h=>!h.porter&&!members.includes(h))&&
        <button className="btn" onClick={()=>showFold("roster","roster-heading")}>Train the miners in Roster</button>}
      <RotationPanel town={t} act={act}/>
      <div role="status">{notice}</div>
      <div className="crew-pair">
      {Array.from({length:t.parties.length+(t.parties.length<2?1:0)},(_,slot)=>{
        const p=t.parties[slot];
        const info=p?filedReadiness(ix,t,slot):undefined;
        const heroes=info?.heroes??[];
        const cmd=partyCommand(ix,heroes,p?.leader);
        const gaps=openings(t,slot);
        const locked=filedAway(t,slot);
        const available=heroes.filter(h=>readyForRotation(ix,t,h)).length;
        return <article className="crew-sheet" id={"crew-"+slot} tabIndex={-1} key={slot}>
          <h3>{p?.name??freePartyName(t)} · {heroes.length}/{limit}</h3>
          <Mix heroes={heroes}/>
          {heroes.map(h=><div className="member" key={h.id}>
            <Portrait hero={h} size={48}/><div><strong>{h.name}</strong> <Badge hero={h}/>
              <div>{ix.cls(h.classId).name} · L{h.level} · {h.row} · morale {h.morale}</div></div>
          </div>)}
          {vacancies(t,slot).map((role,i)=><button className="place btn" key={i} disabled={locked}
            onClick={()=>{setPlace({slot,role,replace:gaps[i]?.id});setSelected(undefined);focus("candidate-list")}}>
            {gaps[i]?"Replace "+gaps[i]!.name+" ("+gaps[i]!.reason+")":"+ Recruit or assign"} · {ix.cls(role).name} suggested</button>)}
          {p&&<>
            <p>Floor {p.orders.targetFloor} · {heroes.filter(h=>h.row==="front").length} front · {crewLine(ix,t,heroes,"filed",p.leader)}</p>
            <p>{cmd.leader?.name} · Command {cmd.used}/{cmd.command}{p.deputy && p.deputy!==cmd.leader?.id && ' · Deputy '+(heroes.find(h=>h.id===p.deputy)?.name ?? 'unavailable')} · Scouts {heroes.filter(h=>h.classes.scout).length}</p>
            {(p.orders.formation || p.orders.signal) && <p>{[
              p.orders.formation && formations[p.orders.formation],
              p.orders.signal && signals[p.orders.signal],
            ].filter(Boolean).join(" · ")}</p>}
            {heroes.length>0&&<OutlookPreview town={t} party={heroes} leader={p.leader}/>}
            {heroes.length<p.heroes.length&&<button className="link" onClick={()=>showFold("parties-on-file","filed-"+slot)}>Review missing members &amp; replacements</button>}
            <p>{info?.why||info?.issues[0]}</p>
            <div className="crew-actions">
              <button className="btn btn-main" disabled={!!info?.why||!heroes.length} onClick={()=>send(slot)}>Send crew</button>
              <button className="btn" disabled={locked||!heroes.length} onClick={()=>edit(slot)}>Edit crew &amp; kit</button>
              <button className="btn" disabled={!available} onClick={()=>edit(slot,true)}>Temporary changes · {available}/{heroes.length}</button>
            </div>
            {!!heroes.length&&<details className="crew-preview">
              <summary>Compare gear · read only</summary>
              {heroes.map(h=><GearReview key={h.id} town={{...t,orders:p.orders}} hero={h} away={away.has(h.id)}/>)}
            </details>}
            {locked&&<small>Permanent changes unlock when everyone returns.</small>}
          </>}
        </article>;
      })}
      </div>
    </div>
    {place&&<section className="candidates" id="candidate-list" tabIndex={-1}>
      <button className="link" onClick={()=>back()}>← Back to crews</button>
      <h2>{name} · {ix.cls(place.role).name} wanted</h2>
      {place.replace&&<p>Permanent replacement for {openings(t,place.slot).find(g=>g.id===place.replace)?.name}. Saved orders stay the same. The current draft is separate.</p>}
      <p>{context.party.map(id=>t.roster.find(h=>h.id===id)?.name).filter(Boolean).join(" · ")||"First member"} · {t.gold} gold</p>
      <div className="candidate-grid">
      <div>
        {pool.length>0&&<h3>Already in the guild</h3>}
        {pool.map(h=><button key={h.id} className="btn candidate" onClick={()=>assign(h)}>
          <Portrait hero={h} size={48}/> Assign {h.name} · {ix.cls(h.classId).name} <Badge hero={h}/> · No signing fee
          <small>{coverTerms(context,h)}</small><small>{joining(ix,context,h)?.text}</small></button>)}
        <h3>Looking for work</h3>
        {!prices.length&&<p>No applicants today. Check tomorrow.</p>}
        {t.recruits.map(h=>{
          const role=suggest(h,place.role);
          const preview=h.untrained?trainRecruit(ix,h,role):h;
          return <button className="btn candidate" key={h.id} aria-pressed={selected===h.id}
            onClick={()=>{setSelected(h.id);focus("signing")}}>
            <Portrait hero={preview} size={48}/> {h.name} <Badge hero={h}/> · {hirePrice(ix,t,h)} gold
            <small>{ix.cls(role).name} · {joining(ix,context,preview)?.text??"Starts this crew"}</small>
          </button>;
        })}
      </div>
      {choice&&<Signing key={choice.id+place.role} town={context} name={name} recruit={choice} role={place.role} sign={assign}/>}
      </div>
    </section>}
  </section>;
}

function suggest(h:Hero,role:string){
  return !h.untrained?h.classId:openClasses(ix,h.stats).includes(role)?role:bestClass(ix,h.stats);
}

function Signing({town:t,name,recruit:h,role,sign}:{town:TownState;name:string;recruit:Hero;role:string;sign:(h:Hero,role:string)=>void}){
  const [job,setJob]=useState(()=>suggest(h,role));
  const hero=h.untrained?trainRecruit(ix,h,job):h;
  const cost=hirePrice(ix,t,h);
  const reason=recruitmentBlock(t,cost);
  const group=[...t.roster.filter(m=>t.party.includes(m.id)),hero];
  // Price the whole currently available kit, even if the guild cannot buy it yet.
  const budget={...t,roster:[...t.roster,hero],gold:100000};
  const equipped=kitOut(ix,budget,h.id);
  const kit=budget.gold-equipped.gold;
  return <article id="signing" tabIndex={-1} className="crew-sheet">
    <h3><Portrait hero={hero} size={48}/> {name} · {h.name} <Badge hero={h}/></h3>
    {h.untrained&&<label>Train as <select value={job} onChange={e=>setJob(e.target.value)}>
      {openClasses(ix,h.stats).map(id=><option key={id} value={id}>{ix.cls(id).name}{id===bestClass(ix,h.stats)?" ★":""}</option>)}
    </select> · ★ natural fit</label>}
    {h.untrained && <TrainingPreview stats={h.stats} classId={job}/> }
    <p>{joining(ix,t,hero)?.text}</p>
    <OutlookPreview town={t} party={group} leader={t.leader}/>
    <RecruitPersonality town={t} hero={hero}/>
    <ApplicantStanding town={t} hero={h}/>
    <p>Sign for {cost} gold · {retainer(ix,hero)} gold/day at home</p>
    <p>Separate kit estimate {kit} gold after stores · {ix.cls(job).startingKit.map(id=>ix.item(id).name).join(", ")}</p>
    {!reason&&<PayrollWarning town={t} cost={cost} joining={hero} kit={kit}/>}
    {!reason&&kit>t.gold-cost&&<p className="warn">You can sign now. The kit would need {kit+cost-t.gold} more gold.</p>}
    {reason&&<p role="status">{reason}</p>}
    <button disabled={!!reason} className="btn btn-main" onClick={()=>sign(h,job)}>
      Hire as {ix.cls(job).name} &amp; assign to {name} · {cost} gold</button>
  </article>;
}
