import {SiteArt} from "../BuildingPicture";
import {ItemIcon} from "../../art/Icon";
import { useState } from "react";
import type { TownState } from "../../../sim/town";
import { showFold } from "../../Fold";
import { ix } from "../../game";
import { benchActivity } from "./activity";
import type { MapBuilding } from "./scene";
import "./services.css";

function Bench({id,activity}:{id:string;activity:NonNullable<MapBuilding["bench"]>}) {
  return <button className="btn bench-link" onClick={()=>showFold("workshops","bench-"+id)}>
    <strong>{activity.output && <ItemIcon id={activity.output} size={22}/>}{activity.text}</strong>
    {activity.job && <progress aria-label={activity.job} max={100} value={activity.percent}/>}
    <span>{activity.needsWorker?"Assign worker":activity.waiting?"Review parts":activity.job?"View order":"Queue work"} →</span>
  </button>;
}

export function BenchLink({town,id}:{town:TownState;id:string}) {
  const activity=benchActivity(ix,town,id);
  return activity && <Bench id={id} activity={activity}/>;
}

// A shape as well as a colour, with the equivalent words in the accessible map caption.
export function ActivitySign({b,x,y}:{b:MapBuilding;x:number;y:number}) {
  const alert=b.damaged&&!b.work?.repair || b.plan.closed || b.bench?.needsWorker;
  if (!alert && !b.work && !b.bench) return null;
  const fill=alert?"#ffad98":b.work||b.bench?.waiting?"#ffda89":b.bench?.state==="Working"?"#99ebbb":"#c5d4e8";
  // Fixed geometry keeps the signs legible without relying on a phone's symbol font.
  const path=alert?"M-3 -13H3V4H-3ZM-3 7H3V13H-3Z":
    b.work?"M-13 -12H9L14 -3H3V14H-3V-3H-13Z":
    b.bench?.waiting?"M-11 -12H11V-7L4 0L11 7V12H-11V7L-4 0L-11 -7Z":
    b.bench?.state==="Working"?"M-8 -12L13 0L-8 12Z":"M-9 -10H-3V10H-9ZM3 -10H9V10H3Z";
  return <g aria-hidden="true" transform={`translate(${x} ${y})`} pointerEvents="none">
    <circle r="20" stroke="#182333" strokeWidth="4" fill={fill}/>
    <path d={path} fill="#162131"/>
  </g>;
}

export function ServiceList({buildings}:{buildings:MapBuilding[]}) {
  const [filter,setFilter]=useState("All");
  const [expanded,setExpanded]=useState(false);
  const urgent=buildings.filter(b=>b.work||b.damaged||b.bench?.waiting||b.bench?.needsWorker||b.plan.closed);
  const active=buildings.filter(b=>b.bench?.state==="Working").length;
  const idle=buildings.filter(b=>b.bench?.state==="Idle").length;
  const groups=[
    {name:"All",sites:buildings},
    {name:"Repairs",sites:buildings.filter(b=>b.damaged||b.work?.repair)},
    {name:"Workshops",sites:buildings.filter(b=>b.bench)},
    {name:"Upgrades ready",sites:buildings.filter(b=>b.level && !b.damaged && b.plan.canAct)},
    {name:"Construction",sites:buildings.filter(b=>b.work)},
  ];
  const sites=groups.find(g=>g.name===filter)!.sites;
  function card(b:MapBuilding) {
    const {def,level,plan,bench}=b;
    const repair=b.damaged&&!b.work?.repair;
    const label=repair?"Damaged · Review repairs":plan.status==="Open" && plan.canAct?"Upgrade available":plan.status;
    return <article key={def.id} className="service-card" data-site={def.id}>
      <button className="btn site-info" onClick={()=>showFold("buildings","building-"+def.id)}>
        <strong className="site-heading"><SiteArt building={def} level={level}/>{def.name}{level>0 && " · Level "+level}</strong>
        <span className={repair||plan.closed?"warn":""}>{b.work&&!repair?label+" · "+plan.detail:label} →</span>
        {(!b.work || repair) && <small>{repair && "Offline · "}{plan.detail}</small>}
      </button>
      {b.graves && <button className="btn bench-link" onClick={()=>showFold("memorial","memorial-heading")}>
        <strong>{b.graves.summary}</strong><span>Visit memorial →</span>
      </button>}
      {b.cage && !b.cage.offline && <button className="btn bench-link" onClick={()=>showFold("buildings","cage-controls")}>
        <strong>{b.cage.state} · {b.cage.wear}</strong>
        <span>{b.cage.action} →</span>
      </button>}
      {bench && <Bench id={def.id} activity={bench}/>}
    </article>;
  }
  return <>
    <details className="map-directory" onToggle={e=>{
      setExpanded(e.currentTarget.open);
      if(!e.currentTarget.open)setFilter("All");
    }}>
      <summary>Directory · {buildings.length} sites · Workshops {active} running · {idle} idle</summary>
      <label>Show <select value={filter} onChange={e=>setFilter(e.target.value)}>
        {groups.map(g=><option key={g.name} value={g.name}>{g.name} ({g.sites.length})</option>)}
      </select></label>
      {expanded && <div className="service-grid">
        {sites.length?[...sites].sort((a,b)=>a.def.name.localeCompare(b.def.name)).map(card):
          <span role="status">No matching sites today.</span>}
      </div>}
      <button className="btn" onClick={()=>showFold("buildings","buildings-heading")}>All building plans →</button>
    </details>
    {!expanded && !!urgent.length && <div className="service-grid">{urgent.map(card)}</div>}
  </>;
}
