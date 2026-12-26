import {madeItBack} from "./casualties";
import {useEffect, useRef, useState} from "react";
import type {Hero} from "../../sim/hero";
import type {TownState} from "../../sim/town";
import {safetySummary} from "../../sim/town/safety";
import {Modal} from "../Controls";
import {showFold} from "../Fold";
import {Portrait} from "../art/Portrait";
import {ix} from "../game";
import {Badge} from "./Alignment";
import type {Act} from "./shared";

export function acknowledge(t:TownState,id:string){
  return {...t,lossReports:t.lossReports?.map(x=>x.id===id?{...x,read:true}:x)};
}

type Person = Pick<Hero,"id"|"name"|"classId"|"alignment"> & Partial<Pick<Hero,"level">>;

export function RollEntry({town,hero,status,day}:{town:TownState;hero:Person;status:string;day:number}){
  const record=town.records[hero.id]??town.memorial.find(m=>m.heroId===hero.id)?.record;
  const close=town.roster.filter(h=>town.companions.bonds[h.id]?.some(b=>
    b.id===hero.id&&(b.connection||b.relationship==="friends"||b.returns>=3)));
  const witness=close.map(h=>({h,line:town.records[h.id]?.diary?.find(e=>
    e.day===day&&e.words.includes(hero.name))})).find(x=>x.line);
  return <article className="roll-entry">
    <Portrait hero={hero} size={80}/>
    <div><strong>{hero.name} · {status}</strong>
      <div>{ix.cls(hero.classId).name} {hero.level&&" · Level "+hero.level} <Badge hero={hero}/></div>
      {record&&<small>Joined day {record.joined} · {record.trips} {record.trips===1?"expedition":"expeditions"}</small>}
      {!!close.length&&<div>Close ties · {close.map(x=>x.name).join(", ")}</div>}
      {witness&&<blockquote>{witness.h.name} · “{witness.line!.words}”</blockquote>}
    </div>
  </article>;
}

// Open once when news arrives. Loading a save or navigating back leaves a review button.
export function Morning({town,act}:{town:TownState;act:Act}){
  const night=town.pit.at(-1);
  const wall=night?.day===town.day-1&&(night.attack||night.outcome!=="held"||night.intercepted)?night:undefined;
  const raid=wall&&town.raids.find(r=>r.day===wall.day);
  const losses=town.lossReports?.filter(r=>!r.read)??[];
  const risen=town.roster.filter(h=>h.revival?.day===town.day);
  const rescued=town.trips.filter(t=>madeItBack(t)&&t.back===town.day).flatMap(t=>t.result.rescued??[]);
  const fallen=raid?.after.filter(h=>h.condition==="dead")??[];
  const events=[...risen.map(h=>"raised-"+h.id),...rescued.map(h=>"saved-"+h.id),
    ...losses.map(r=>r.id+r.account),...(wall?["wall-"+wall.day]:[])];
  const previous=useRef(events);
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    if(events.some(k=>!previous.current.includes(k)))setOpen(true);
    if(!events.length)setOpen(false);
    previous.current=events;
  },[events]);
  if(!events.length)return null;
  const close=()=>setOpen(false);
  const go=(fold:string,target=fold+"-heading")=>{close();showFold(fold,target)};
  const bodies=town.bodies.some(b=>fallen.some(h=>h.id===b.hero.id)||
    losses.some(r=>r.people.some(h=>!h.resolved&&h.id===b.hero.id)));
  const title=[risen.length?"Back from the Temple":"",rescued.length?"Rescue":"",losses.length||fallen.length?"Casualty report":"",
    wall?(wall.attack?.siege?"Siege":"Night watch")+" · "+(wall.intercepted?"War band intercepted":wall.result??wall.outcome):""].filter(Boolean).join(" / ");
  return <>
    <button className="btn morning-link" onClick={()=>setOpen(true)}>{title} · Review →</button>
    {open&&<Modal name="Morning audience" close={close} kind="inbox">
      <section className="audience">
        <header><strong>Day {town.day} · Guild Hall</strong><button className="btn" onClick={close}>Close</button></header>
        {risen.map(h=><section key={h.id}>
          <h2>Back from the Temple</h2>
          <RollEntry hero={h} town={town} day={town.day} status="Resurrected"/>
          <p>{town.records[h.id]?.diary?.find(e=>e.day===town.day&&e.words.includes("Temple"))?.words}</p>
        </section>)}
        {rescued.map(h=><RollEntry key={h.id} hero={h} town={town} day={town.day} status="Rescued"/>)}
        {losses.map(r=><section key={r.id} aria-label="Casualty report">
          <h2>{r.party} · Day {r.day}</h2>
          {r.people.map(h=><RollEntry key={h.id} town={town} day={r.day} status={h.resolved??(h.state==="dead"?"Fallen":h.state==="trapped"?"Trapped":"Missing")}
            hero={town.bodies.find(b=>b.hero.id===h.id)?.hero??town.roster.find(x=>x.id===h.id)??h}/>)}
          <p>{r.account}</p>
          {r.people.some(p=>!p.resolved&&p.state!=="dead")&&town.sites.some(s=>!s.outing)&&
            <button className="btn" onClick={()=>go("lost")}>Plan a search</button>}
          <button className="btn" onClick={()=>act(t=>acknowledge(t,r.id))}>Acknowledge</button>
        </section>)}
        {wall&&<section>
          <h2>{wall.attack?ix.floor(wall.attack.floor).name+(wall.attack.siege?" siege":" war band"):"Night watch"} · {wall.intercepted?"War band intercepted":wall.result??wall.outcome}</h2>
          <p>Night {wall.day} · {wall.strength} attack against {wall.defence} defence. {wall.strength>wall.defence?
            (wall.strength-wall.defence)+" strength broke through.":"The wall held."}</p>
          {fallen.map(h=><RollEntry key={h.id} hero={h} town={town} day={wall.day} status="Fell at the wall"/>)}
          {raid&&<p>{raid.defenders.length?"Defenders · "+raid.defenders.map(h=>h.name).join(", "):"No defenders were fit to fight."} · {raid.goldStolen} gold stolen</p>}
          {wall.safety&&<p>{safetySummary(wall.safety)}</p>}
          {wall.damage?.map(id=><button key={id} className="btn" onClick={()=>go("buildings","building-"+id)}>
            {ix.building(id).name} · {town.damaged.includes(id)?"Review repairs":"Repaired"}</button>)}
          <button className="btn" onClick={()=>go("pit","wall-plan")}>Review defences</button>
        </section>}
        {bodies&&<button className="btn" onClick={()=>go("fallen")}>The fallen · Review resurrection and burial</button>}
      </section>
    </Modal>}
  </>;
}
