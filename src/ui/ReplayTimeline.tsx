import {useMemo,useRef,useState} from "react";
import type {CombatEvent} from "../sim/combat";
import {tripClock,type ExpeditionEvent} from "../sim/expedition";
import {ix} from "./game";
import "./replayTimeline.css";

export function clockText(hours:number,departure=1){
  const c=tripClock(ix.lib.time.startHour,hours);
  return `Day ${departure+c.day-1}, ${c.time}`;
}

const turns={
  return:"Heading home",order:"Retreat order",leader:"Leader fell",
  combat:"Emergency withdrawal",immune:"Unable to hurt the enemy",
};
const groups=["All","Route","Combat","Decisions","Finds"] as const;
type Group=typeof groups[number];
type Moment={at:number;group:Group;label:string;location:string;text:string};

const combatTags:Partial<Record<CombatEvent["kind"],string>>={
  ambush:"Surprise",exposed:"Exposed",downed:"Down",revived:"Revived",died:"Death",summon:"Summon"
};

function mark(e:ExpeditionEvent):[Group,string]|undefined{
  switch(e.kind){
    case "depart":return ["Route","Departure"];
    case "floor":return ["Route","Floor "+e.floor];
    case "camp":return ["Route","Camp"];
    case "wander":return ["Route","Climb"];
    case "home":return ["Route","Home"];
    case "raid":return ["Combat","Raid"];
    case "fight":if(e.monsters)return ["Combat","Fight"];break;
    case "combat":{
      const c=e.combat;
      if(!c)break;
      const label=combatTags[c.kind];
      if(label)return ["Combat",label];
      break;
    }
    case "trap":return ["Route","Trap"];
    case "retreat":return e.turn?.cause==="return"?["Route",turns.return]:["Decisions",e.turn?turns[e.turn.cause]:"Turn for home"];
    case "leader":return ["Decisions","Leadership"];
    case "disobey":return ["Decisions","Orders refused"];
    case "desert":return ["Decisions","Desertion"];
    case "parley":return ["Decisions","Parley"];
    case "event":return ["Decisions","Encounter"];
    case "holed":return ["Decisions","Barricade"];
    case "wipe":return ["Combat","Party fell"];
    case "site":return ["Finds","Rescue site"];
    case "moment":return ["Finds","Personal story"];
    case "shard":return ["Finds","Shard"];
    case "seal":return ["Finds","Seal"];
    case "core":return ["Finds","Heart"];
  }
}

// Reports can end at a witness's departure. Never consult the original outing.
export function replayMoments(log:readonly ExpeditionEvent[],departure:number){
  const moments:Moment[]=[];
  log.forEach((e,i)=>{
    const tag=mark(e);
    if(!tag)return;
    const location=[e.hour===undefined?"":clockText(e.hour,departure),
      e.floor>0?"F"+e.floor:"",e.room>0?"Room "+e.room:"",e.combat?.round?"Round "+e.combat.round:""].filter(Boolean).join(" · ");
    moments.push({at:i+1,group:tag[0],label:tag[1],location,text:e.text});
  });
  return moments;
}

export function TurnNote({event}:{event:ExpeditionEvent}){
  const turn=event.turn;
  return <div className="turn-note">
    <strong>{turn?turns[turn.cause]:"Turn for home"}</strong>
    <div>{event.text}</div>
    {turn?.detail&&<div>{turn.detail}</div>}
    {turn?.order&&<small>Standing order · {turn.order}</small>}
  </div>;
}

type Props={
  log:readonly ExpeditionEvent[];shown:number;departure:number;witness?:string;
  seek:(position:number)=>void;pause:()=>void;
};
export function ReplayTimeline({log,shown,departure,witness,seek,pause}:Props){
  const [filter,setFilter]=useState<Group>("All");
  const details=useRef<HTMLDetailsElement>(null);
  const slider=useRef<HTMLInputElement>(null);
  const moments=useMemo(()=>replayMoments(log,departure),[log,departure]);
  const visible=moments.filter(m=>filter==="All"||m.group===filter);
  const event=log[shown-1];
  const [returnAt,remember]=useState<number>();
  const orders=log.findIndex(e=>e.kind==="depart");
  const combat=event?.kind==="retreat"?moments.filter(m=>m.at<shown&&log[m.at-1]?.kind==="fight").at(-1):undefined;
  if(!log.length)return null;
  function jump(position:number,back?:number){
    remember(back);
    if(details.current)details.current.open=false;
    seek(position);
    slider.current?.focus({preventScroll:true});
    slider.current?.scrollIntoView({block:"start"});
  }
  return <section className="replay-line" aria-label="Replay timeline">
    {witness&&<p>{witness}’s account · {shown===log.length?"End of account":"Only events witnessed before leaving"}</p>}
    <div className="playhead">
      <button type="button" disabled={!shown} aria-label="Back one log entry" onClick={()=>seek(shown-1)}>‹</button>
      <input type="range" aria-label="Replay position" min={0} max={log.length} value={shown}
        aria-valuetext={`Event ${shown} of ${log.length}`} onPointerDown={pause} ref={slider}
        onChange={e=>seek(Number(e.target.value))}/>
      <span>{shown} / {log.length}</span>
      <button type="button" disabled={shown===log.length} aria-label="Forward one log entry" onClick={()=>seek(shown+1)}>›</button>
    </div>
    <details ref={details} onToggle={e=>{if(e.currentTarget.open)pause()}}>
      <summary>Key moments · {moments.length}</summary>
      <div className="moment-tabs">
        {groups.map(g=><button type="button" key={g} aria-pressed={g===filter}
          onClick={()=>setFilter(g)}>{g}</button>)}
      </div>
      <div className="moment-list" key={filter}>
        {!visible.length&&<p>No matching moments in this account.</p>}
        {visible.map(m=><button type="button" key={m.at} aria-current={shown===m.at?"step":undefined} onClick={()=>jump(m.at)}>
          <strong>{m.label}</strong> <small>{m.location}</small>
          <span>{m.text}</span>
        </button>)}
      </div>
    </details>
    {event?.kind==="retreat"?<>
      <TurnNote event={event}/>
      {event.turn?.cause!=="return"&&<div className="moment-tabs">
        {orders>=0&&orders+1<shown&&<button type="button" onClick={()=>jump(orders+1,shown)}>Review orders</button>}
        {combat&&<button type="button" onClick={()=>jump(combat.at,shown)}>Last fight</button>}
      </div>}
    </>:event&&!event.combat&&<div className="current-line">{event.text}</div>}
    {returnAt!==undefined&&shown<returnAt&&returnAt<=log.length&&
      <button type="button" onClick={()=>jump(returnAt)}>Back to decision →</button>}
  </section>;
}
