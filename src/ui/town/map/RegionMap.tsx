import {adventureFor} from "../../../sim/town/adventures";
import {SiteFinds} from "../Adventures";
import type {TownState} from "../../../sim/town/state";
import {regionalGuilds,type RegionalGuild} from "../../../sim/town/regionalGuilds";
import {Badge,Guilds} from "./Guilds";
import {VillageArt,VillageList,VillageReport,WorkshopRoofs} from "./Villages";
import {villages,livelihoods,type Village,type GuildStock} from "../../../sim/town/villages";
import {Roads,Travel,useTravel} from "./Travel";
import {jobTitle,type RoadBook} from "../../../sim/town/overland";
import {passage,roadNetwork} from "../../../sim/town/roads";
import type {ReactNode} from "react";
import {useEffect,useMemo,useRef,useState} from "react";
import {regionV1,type Landmark,type Point,type River} from "../../../sim/town/region";
import "./region.css";

function Pines(){
  return <>{[[-19,8],[15,4],[-6,-4],[1,13],[26,13]].map(([x,y],i)=>
    <g key={i} transform={`translate(${x} ${y})`} stroke="#344334" strokeLinejoin="round">
      <path fill="#694531" d="M-2 1h4v11h-4z"/>
      <path fill={i%2?"#57744e":"#3c6450"} d="M0-24L-9-8H-5L-13 4L-2 2L0 5L12 3L5-8H9Z"/>
      <path fill="#8e9b60" stroke="none" d="M0-21L-6-10L0-13L-9 1L-2-2Z"/>
    </g>)}</>;
}
function SymbolArt({kind}:{kind:Landmark["kind"]}){
  if(kind==="Forest")return <Pines/>;
  if(kind==="Mountains")return <>{[[-16,1],[16,7],[0,11]].map(([x,y],i)=>
    <g key={i} transform={`translate(${x} ${y})`}>
      <path fill="#938272" d="M-24 12L-7-14L1-27L25 12L8 8L-8 13Z"/>
      <path fill="#544e49" stroke="none" d="M1-26L23 10L8 6L3-5L-3-1Z"/>
      <path fill="#fff1c6" d="M-10-10L1-27L12-9L3-15L0-10L-4-14Z"/>
    </g>)}</>;
  if(kind==="Ruins")return <g fill="#938478">
    <path d="M-28 16V-18H-22V-12H-16V-20H-8V-7L-3-4V16H-10V5Q-16-8-22 5V16Z"/>
    <path fill="#64574e" d="M-8-20L0-15V-7L6-3V15L-3 16V-4L-8-7Z"/>
    <path d="M10 17V-3H17V-12H25V13L30 17ZM-34 20L-27 14L-20 19ZM-2 20L5 13L12 20Z"/>
    <path stroke="#53603d" strokeWidth="3" fill="none" d="M-27-15L-22-11L-21-4M25-9L20-5V3"/>
  </g>;
  if(kind==="Guild")return <g fill="#c99a5a">
    <path d="M-25 17V-15H-19V-10H-13V-15H-7V-4H7V-15H13V-10H19V-15H25V17Z"/>
    <path fill="#4d352a" d="M-6 17V8Q0-2 6 8V17ZM-19-3H-14V5H-19ZM14-3H19V5H14Z"/>
    <path fill="#a13923" d="M0-4V-30L17-25L0-19"/>
  </g>;
  return null;
}

function direction({x,y}:Point){
  const ns=y<112?"north":y>224?"south":"";
  const ew=x<240?"west":x>360?"east":"";
  return ns+ew||"centre";
}

export function Chart({sites,rivers,selected,pick,children,places,guilds,life}:ReturnType<typeof regionV1>&{life?:TownState["regionLife"];guilds:RegionalGuild[];places:Map<string,Village>;children?:ReactNode;selected:string;pick:(id:string)=>void}){
  return <svg className="region-chart" viewBox="0 0 600 336" role="group" aria-label="Regional map, north at the top">
    <rect width="600" height="336" fill="#d9bd84"/>
    <g fill="#948f52" opacity=".32">
      {sites.map(s=><ellipse key={s.id} cx={s.x} cy={s.y} rx={s.kind==="Forest"?52:38} ry="32"/>)}
    </g>
    <g fill="none" stroke="#866436" opacity=".48">
      <rect x="4" y="4" width="592" height="328" strokeWidth="2"/>
      <rect x="8" y="8" width="584" height="320"/>
      {sites.map(s=><path key={s.id} transform={`translate(${s.x} ${s.y})`}
        d="M-43-19l-4-6m4 6l2-9m1 8l4-4M29 14q8-7 16 0m-12 3q4-3 10 0M-33 20l-3-5m3 5l2-6"/>)}
    </g>
    {rivers.map((r,i)=><g key={r.id} fill="none" strokeLinejoin="round" strokeLinecap="round">
      {[selected===r.id?"#952d16":"#526458","#58909b","#b9d5c1"].map((stroke,j)=>
        <polyline key={j} stroke={stroke} strokeWidth={[selected===r.id?19:13,10,2][j]!/(1+i*.5)}
          points={r.course.map(p=>p.x+","+p.y).join(" ")}/>)}
    </g>)}
    {children}
    {sites.map(s=><g key={s.id} transform={`translate(${s.x} ${s.y})`} onClick={()=>pick(s.id)}
      aria-hidden="true" stroke="#443626" strokeWidth="1.6" strokeLinejoin="round">
      <rect x="-54" y="-43" width="108" height="88" rx="10" fill="transparent" stroke="none"/>
      <ellipse cy="16" rx="32" ry="6" fill="#685031" opacity=".37" stroke="none"/>
      <circle r="29" cy="-3" fill={selected===s.id?"#ffebaa":"#c7b17a"} stroke={selected===s.id?"#91351d":"none"} strokeWidth="3"/>
      {s.kind==="Village"?<VillageArt kind={places.get(s.id)!.kind}/>:<SymbolArt kind={s.kind}/>}
      {s.kind==="Village"&&<WorkshopRoofs count={life?.villages[s.id]?.built.length??0}/>}
      <text x="-35" y="-33" fontSize="11" textAnchor="middle" fill="#674525" stroke="none">
        {"ABCDE"[Math.floor(s.x/120)]}{1+Math.floor(s.y/112)}
      </text>
      <rect x="-48" y="24" width="96" height="18" fill="#d9bd84" stroke="none"/>
      <text y="38" textAnchor="middle" stroke="none" fill="#302419"
        fontFamily="Georgia,serif" fontWeight="bold" fontSize={s.name.length>11?12:14}>{s.name}</text>
    </g>)}
    {guilds.map(g=><g key={g.id} aria-hidden="true" pointerEvents="none"
      transform={`translate(${g.home.x+22} ${g.home.y-43})`}><Badge guild={g}/></g>)}
    {rivers.map(r=><polyline key={r.id} points={r.course.map(p=>p.x+","+p.y).join(" ")}
      fill="none" stroke="transparent" strokeWidth="22" onClick={()=>pick(r.id)} aria-hidden="true"/>)}
  </svg>;
}

function describe(place:Landmark|River,main:string){
  if(place.kind==="River"){
    const start=place.course[0]!;
    return start.y===0?"Flows from the north to the southern edge of the region.":
      "Flows from the "+(start.x===0?"west":"east")+" to join "+main+".";
  }
  if(place.kind==="Guild")return "Your guild and the Pit stand at the centre of the region.";
  const column="ABCDE"[Math.floor(place.x/120)]!;
  return "Sector "+column+(1+Math.floor(place.y/112))+", "+direction(place)+" of the guild.";
}

type AtlasProps={hideArt:boolean;town:GuildStock & {day:number;regionSeed:number;overland?:RoadBook;companions?:TownState["companions"];guildTies?:TownState["guildTies"]}};
function Atlas({town,hideArt}:AtlasProps){
  const {day,regionSeed:seed}=town;
  const {sites,rivers}=useMemo(()=>regionV1(seed),[seed]);
  const [selected,pick]=useState("home");
  const all=[...sites,...rivers];
  const visits=town.overland?.visits??[];
  const visit=visits.find(v=>v.destination===selected);
  const lastFind=town.overland?.discoveries?.find(d=>d.destination===selected&&d.back===visit?.back);
  const place=all.find(s=>s.id===selected)!;
  const neighbours=useMemo(()=>villages({sites,rivers}),[sites,rivers]);
  const guilds=useMemo(()=>regionalGuilds(seed,neighbours),[seed,neighbours]);
  const places=new Map(neighbours.map(v=>[v.site.id,v]));
  const village=places.get(selected);
  const roads=useMemo(()=>roadNetwork({sites,rivers}),[sites,rivers]);
  const plan=useTravel(roads,place.kind==="River"?"home":selected,day);
  const viewport=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const el=viewport.current;
    if(!el)return;
    const x=place.kind==="River"?place.course[Math.floor(place.course.length/2)]!.x:place.x;
    el.scrollLeft=el.scrollWidth*x/600-el.clientWidth/2;
  },[place,hideArt]);
  return <>
    {!hideArt&&<div ref={viewport} className="region-scroll">
      <Chart life={town.regionLife} guilds={guilds} places={places} sites={sites} rivers={rivers} selected={selected} pick={pick}>
        <Roads roads={roads} departure={plan.departure} journey={plan.journey}/>
      </Chart>
    </div>}
    {!hideArt&&<small>Solid road · Dashed track · Dotted pass · Red route · × Closed for departure on day {plan.departure} · One red roof per village project</small>}
    <div className="region-rivers">{rivers.map(r=>
      <button type="button" className="btn small" key={r.id} aria-pressed={r.id===selected}
        onClick={()=>pick(r.id)}>{r.name} · River</button>)}</div>
    <div>Visited {visits.length} of {sites.length-1} destinations</div>
    <label>Find a place <select value={selected} onChange={e=>pick(e.target.value)}>
      {all.map(s=><option key={s.id} value={s.id}>{s.name} · {s.kind==="Village"?livelihoods[places.get(s.id)!.kind].title:s.kind}{visits.some(v=>v.destination===s.id)?" · Visited":""}</option>)}
    </select></label>
    <p aria-live="polite"><strong>{place.name} · {place.kind}</strong> · {describe(place,rivers[0]!.name)}</p>
    <Guilds life={town.regionLife} ties={town.guildTies} seed={seed} exits={town.companions?.exits} guilds={guilds} day={day} roads={roads} sites={sites} selected={selected} pick={pick}/>
    <SiteFinds log={town.overland} place={selected}/>
    {visit&&<section aria-label="Guild visits">
      <strong>{adventureFor(lastFind?.id)?.title??jobTitle(visit)} · Last return on day {visit.back}</strong>
      {visit.job==="survey"&&<>
        <div>Surveyed exits · Leaving here on day {plan.departure}</div>
        <ul>{roads.filter(r=>r.a.id===selected||r.b.id===selected).map(r=>{
          const next=r.a.id===selected?r.b:r.a;
          const leg=passage(r,plan.departure);
          return <li key={r.id}>
            <button className="btn small" onClick={()=>pick(next.id)}>{next.name}</button> · {r.kind}
            {r.crossing&&" · "+r.crossing.kind+" over "+r.crossing.river.name}
            {leg.wait>0&&" · "+leg.reasons.join(", ")+" until day "+leg.start}
            {" · "+leg.days+(leg.days===1?" day":" days")+" travelling"}
          </li>;
        })}</ul>
      </>}
    </section>}
    {place.kind!=="Guild"&&<button className="btn small" onClick={()=>pick("home")}>Compare villages</button>}
    {village&&plan.journey&&<VillageReport guilds={guilds} v={village} stock={town} day={day} arrival={plan.journey.arrival}/>}
    {place.kind==="Guild"?<><p>Choose a destination to preview travel. Winter closes passes and spring floods close fords.</p>
      <VillageList places={neighbours} day={day} stock={town} pick={pick}/></>:
      place.kind==="River"?<ul>{roads.filter(r=>r.crossing?.river.id===selected).map(r=>
        <li key={r.id}>{r.a.name} ↔ {r.b.name} · {r.crossing!.kind==="Bridge"?"Bridge":"Ford · Closed in spring"}</li>)}</ul>:
      <Travel plan={plan} day={day}/>}
  </>;
}

export function RegionMap(props:AtlasProps){
  const [open,setOpen]=useState(false);
  return <details className="region-map" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>Regional map · Beyond the guild</summary>
    {open&&<Atlas key={props.town.regionSeed} {...props}/>}
  </details>;
}
