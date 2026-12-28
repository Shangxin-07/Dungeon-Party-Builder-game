import {decideFind,fieldBlock,sites,treatments,type FieldFind,type Treatment} from "../../sim/town/archaeology";
import type {TownState} from "../../sim/town";
import {ix} from "../game";
import type {Act} from "./shared";

export function FindCard({town,act,find:f}:{town:TownState;act:Act;find:FieldFind}){
  const site=sites[f.floor]!;
  const blocked=fieldBlock(town,f,"show");
  const keep=fieldBlock(town,f,"keep");
  return <section className="guild-plan">
    <h3>{site.title}</h3>
    <p className="small">Day {f.day} · {f.crew} · Floor {f.floor} · {ix.floor(f.floor).name} · Room {f.room}</p>
    <p>{site.object}</p>
    <p><b>{f.name}</b> · “{f.words}”</p>
    {f.decision?<><p>Day {f.decision.day} · {treatments[f.decision.choice]}</p>
      {f.later?<><p className="small">Day {f.later.day} · {f.later.crew} · Room {f.later.room}</p>
        <p><b>{f.later.name}</b> · “{site.returns[f.decision.choice]}”</p></>:
        <p>Send any crew back to explore floor {f.floor}. Complete a non-rescue trip with everyone home to follow the trail.</p>}</>:
      <details><summary>Choose the fate of this find</summary>
        <p className="small">A permanent story choice. This won’t change your gold or gear. Take as long as you like.</p>
        {(Object.keys(treatments) as Treatment[]).map(choice=><div key={choice} style={{marginBlock:8}}>
          <button className="btn" disabled={!!(choice==="keep"?keep:blocked)}
            onClick={()=>act(t=>decideFind(t,f.floor,choice))}>{treatments[choice]}</button>
        </div>)}
        {(blocked||keep)&&<p>{blocked??keep}</p>}
      </details>}
  </section>;
}

export function FieldBook({town,act}:{town:TownState;act:Act}){
  const finds=Object.values(town.excavations??{});
  const pending=finds.filter(f=>!f.decision).length;
  return <details>
    <summary>Archaeology · {finds.length} {finds.length===1?"find":"finds"}{pending>0?" · "+pending+" to decide":""}</summary>
    <p>Target a floor from 5 to 10, explore a room there and bring the whole crew back safely. One find per floor. No foothold required. Rescue missions don’t count.</p>
    {finds.sort((a,b)=>Number(!!a.decision)-Number(!!b.decision)||b.day-a.day).map(f=>
      <FindCard key={f.floor} town={town} act={act} find={f}/>)}
  </details>;
}
