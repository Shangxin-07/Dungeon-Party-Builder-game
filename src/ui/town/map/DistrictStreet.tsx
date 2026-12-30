import {useState} from "react";
import {showFold} from "../../Fold";
import {ix} from "../../game";
import type {TownState} from "../../../sim/town";
import {census,grants} from "../../../sim/town/expansion";
import {neighbourhoods} from "../../../sim/town/neighbourhoods";
import {operating,project,projects,type DistrictJob} from "../../../sim/town/districts";
import {civicProjects,type CivicId} from "../../../sim/town/civic";
import {standing} from "../../../sim/town/read";
import {Sprite} from "./draw";
import "./street.css";

function Building({id,x,y,w,level=1}:{id:string;x:number;y:number;w:number;level?:number}){
  const art=ix.building(id).art!;
  return <g transform={`translate(${x} ${y}) scale(${w/128})`}>
    <Sprite art={art} x={0} y={0} level={level}/>
  </g>;
}

function Vacant({x}:{x:number}){
  return <g transform={`translate(${x} 80)`}>
    <path d="M-30 1L-21 -7H25L32 1Z" fill="#786345" stroke="#b89a62" strokeDasharray="4 3"/>
    <path d="M0 0V-18M-8 -12H8" stroke="#30241c" strokeWidth="4"/>
    <path d="M-8 -13H8" stroke="#d4b379" strokeWidth="3"/>
  </g>;
}

function Workplace({job}:{job?:DistrictJob}){
  if(!job)return <Vacant x={160}/>;
  if(job==="district:road")return <g transform="translate(160 76)">
    <path fill="#74462a" stroke="#2b201b" strokeWidth="2" d="M-27 -17H26V-4H-27ZM26 -8H43V-5H26Z"/>
    <path fill="#debe89" stroke="#48372a" strokeWidth="2" d="M-26 -17V-29Q-26 -41 -15 -41H12Q24 -41 24 -29V-17Z"/>
    <path stroke="#a67452" strokeWidth="3" fill="none" d="M-16 -40V-18M-1 -40V-18M13 -40V-18"/>
    {[-16,15].map(x=><circle key={x} cx={x} r="8" stroke="#201c19" strokeWidth="4" fill="#a57c49"/>)}
  </g>;
  return <Building id={{"district:market":"market","district:industry":"blacksmith","district:grain":"farm"}[job]} level={2} x={160} y={83} w={82}/>;
}

function Landmark({id}:{id?:CivicId}){
  if(!id)return <Vacant x={264}/>;
  if(id==="aqueduct")return <g transform="translate(221 44)">
    <path fill="#9e927c" stroke="#413e3b" strokeWidth="2" d="M0 0H86V37H78V24A15 15 0 0 0 48 24V37H38V24A15 15 0 0 0 8 24V37H0Z"/>
    <path d="M0 0H86" stroke="#72c3cf" strokeWidth="4"/>
    <path d="M0 5H86M0 25H8M38 25H48M78 25H86" stroke="#655e56" strokeWidth="2"/>
  </g>;
  return <g>
    <Building id={{school:"library",hospital:"temple",theatre:"guild-hall",baths:"tavern"}[id]} x={260} y={81} w={id==="theatre"?57:80} level={2}/>
    <g transform="translate(289 64)">
      <path fill="#282330" stroke="#d3a965" d="M-10 -10H10V7L0 14L-10 7Z"/>
      {id==="school"?<path fill="#f5dc95" d="M-7 -5L-1 -3V7L-7 5ZM7 -5L1 -3V7L7 5Z"/>:
        id==="hospital"?<path stroke="#9ce0b4" strokeWidth="4" d="M0 -6V8M-7 1H7"/>:
        id==="theatre"?<path fill="#ff9a82" d="M-7 -6H7V7Q1 2 2 -4H-2Q-1 2 -7 7Z"/>:
        <path fill="none" stroke="#91d7ee" strokeWidth="2" d="M-7 2Q0 12 7 2ZM-3 0Q0 -2 -3 -6M3 0Q6 -2 3 -6"/>}
    </g>
  </g>;
}

// Geography follows the grant, independent of the order of purchases.
function Landscape({index}:{index:number}){
  switch(index){
    case 0:return <g transform="translate(66 23)">
      <path d="M-7 27L-4 0H4L7 27Z" fill="#827461"/>
      <path d="M-12 -10L12 10M-10 12L10 -12" stroke="#3a3230" strokeWidth="4"/>
      <path d="M-12 -11L-4 -4M5 3L12 9M-11 11L-5 4M4 -6L9 -13" stroke="#e1c99b" strokeWidth="3"/>
    </g>;
    case 1:return <g>
      <path d="M0 64L135 53L114 47L211 39L155 48L181 56L0 78Z" fill="#467582"/>
      <path d="M0 67L117 56M135 47L182 42" stroke="#85ada5" strokeWidth="2"/>
    </g>;
    case 2:return <g fill="#b89853">
      {Array.from({length:12},(_,i)=><path key={i} d={`M${i*28} 68l20 -22h9l-12 22Z`}/>)}
    </g>;
    case 3:return <path d="M97 40H110L139 49L87 85H49L124 49Z" fill="#968058"/>;
    default:return <path d="M0 44H320V61H0Z" stroke="#68665b" strokeWidth="6" strokeDasharray="8 5" fill="#595950"/>;
  }
}

function StreetArt({town,index,level}:{town:TownState;index:number;level:number}){
  const land=town.land!;
  const job=land.sites?.[index];
  const lit=job&&operating(town,job);
  // The skyline reflects actual buildings. Outer residents add distant rooftops.
  return <svg viewBox="0 0 320 102" className="district-art" aria-hidden="true">
    <path fill="#48586c" d="M0 0H320V102H0Z"/>
    <circle cx="224" cy="20" r="13" fill="#f7d69a"/>
    <path fill="#9b7961" d="M0 38L60 22L103 31L152 18L207 32L277 20L320 30V60H0Z"/>
    <path fill="#343e42" d="M0 38L39 32L93 43L164 31L225 42L281 31L320 40V75H0Z"/>
    <path fill="#454936" d="M0 55H320V102H0Z"/>
    <Landscape index={index}/>
    <g opacity=".8">
      {Array.from({length:Math.min(10,Math.ceil(land.population/100))},(_,i)=>
        <Building key={i} id="cottages" x={16+i*32} y={57-(i%3)*3} w={34}/>)}
      {standing(town,"watchtower")&&[18,303].map(x=><Building key={x} id="watchtower" x={x} y={62} w={88}/>)}
      {standing(town,"market")&&<Building id="market" x={106} y={56} w={46}/>}
      {standing(town,"library")&&<Building id="library" x={206} y={56} w={55} level={town.buildings.library}/>}
    </g>
    <path fill="#8b714c" d="M0 87L72 84L152 88L257 83L320 87V99L246 93L152 98L72 94L0 100Z"/>
    <path stroke="#bea06d" strokeWidth="2" d="M23 92H49M82 90H90M136 93H150M228 90H244M266 90H273"/>
    <Building id="cottages" x={55} y={84} w={94} level={level+1}/>
    <Workplace job={job}/>
    <Landmark id={land.civic?.[index]}/>
    {job&&<g stroke="#34291d" strokeWidth="2">
      <path d="M118 84V60H126"/>
      <rect x="121" y="61" width="8" height="11" fill={lit?"#ffd572":"#474550"}/>
    </g>}
  </svg>;
}

export function DistrictStreet({town,hideArt=false}:{town:TownState;hideArt?:boolean}){
  const [selected,select]=useState(0);
  if(!town.afterStone?.finish)return null;
  const {rank,total}=census(town);
  const land=town.land;
  if(!land)return <button className="btn" onClick={()=>showFold("folk","district-land")}>
    {rank.name} · {total} residents · Review Mill Lane →</button>;
  const {districts}=neighbourhoods(town);
  const d=districts[selected]??districts[0]!;
  const site=land.sites?.[d.id];
  const work=site&&project(site);
  const civic=civicProjects.find(p=>p.id===land.civic?.[d.id]);
  const worker=site&&town.folk.residents?.find(r=>r.job===site);
  const nextWork=grants[land.sites?.length??0]?.name;
  const nextCivic=grants[land.civic?.length??0]?.name;
  return <section className="district-street" aria-label="Districts">
    <button className="btn street-census" onClick={()=>showFold("folk","district-land")}>
      {rank.name} · {total} residents · Land grants →</button>
    <div className="street-places">
      {districts.map(p=><button className="btn" key={p.id} aria-pressed={p.id===d.id}
        onClick={()=>select(p.id)}>{p.name}</button>)}
    </div>
    {!hideArt&&<StreetArt town={town} index={d.id} level={d.level}/>}
    <div aria-live="polite" className="street-links">
      <button className="btn" onClick={()=>showFold("folk","district-homes-"+d.id)}>
        <strong>{d.name} homes</strong>{d.tier.name} · {d.neighbours.length}/{d.tier.doors} doors occupied</button>
      <button className="btn" onClick={()=>showFold("folk",site?"district-work-"+d.id:"district-work")}>
        <strong>{work?.name??"Work site"}</strong>
        {site&&work?(!standing(town,work.building)?"Repair "+ix.building(work.building).name:
          worker?worker.hero.name+" · Working":"Vacant"):
          land.sites?.length===projects.length?"All projects built":"Next site · "+nextWork}</button>
      <button className="btn" onClick={()=>showFold("folk",civic?"district-civic-"+d.id:"district-civic")}>
        <strong>{civic?.name??"Civic plot"}</strong>{civic?"Review project":"Next plot · "+nextCivic}</button>
    </div>
  </section>;
}
