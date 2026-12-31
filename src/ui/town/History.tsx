import {FindCard} from "./Archaeology";
import {ItemRecord} from "./ItemHistory";
import {useMemo,useState} from "react";
import {bonus,collections,pieces,trail,wearSet} from "../../sim/chronicle";
import {qualifications} from "../../sim/town/episodes";
import {household} from "../../sim/town/origins";
import {awaySet} from "../../sim/town";
import type {TownState,HeroRecord} from "../../sim/town/state";
import type {Hero} from "../../sim/hero";
import {ix} from "../game";
import {Inheritance,WillEditor} from "./Generations";
import {NameCard} from "./Memorial";
import type {Act} from "./shared";

export function relatedMemorials(t:TownState,h:Hero){
  const ids=new Set([h.roots?.sponsor,h.memories?.fallenId,...(household(t,h.id)?.members??[]),
    ...(t.companions.bonds[h.id]??[]).map(b=>b.id)]);
  return t.memorial.filter(m=>{
    const id=m.heroId;
    if(!id||id===h.id)return false;
    const r=t.records[id]??m.record;
    return ids.has(id)||r.received?.heir===h.id||r.will?.primary.id===h.id||r.will?.alternate?.id===h.id||r.bequest?.heir===h.id||r.unfinishedTrail?.heir===h.id||
      t.stories?.tributes?.some(v=>v.who===h.id&&v.fallen===id&&v.day>=m.day);
  }).sort((a,b)=>b.day-a.day);
}

function Diary({record}:{record:HeroRecord}){
  const [only,filter]=useState(false);
  const [query,search]=useState("");
  const [limit,show]=useState(6);
  const term=query.trim().toLowerCase();
  const entries=useMemo(()=>[...record.diary??[],{day:record.joined,words:"I joined the guild.",milestone:true}]
    .filter(e=>(!only||e.milestone)&&("day "+e.day+" "+e.words).toLowerCase().includes(term))
    .sort((a,b)=>b.day-a.day),[record.diary,record.joined,only,term]);
  return <section className="hero-diary">
    <h3>Diary · {entries.length}</h3>
    <input type="search" aria-label="Search diary" placeholder="Search by day or words" value={query}
      onChange={e=>{search(e.target.value);show(6)}}/>
    <label><input type="checkbox" checked={only} onChange={e=>{filter(e.target.checked);show(6)}}/> Milestones only</label>
    {!entries.length&&<p>No matching entries.</p>}
    {entries.slice(0,limit).map((e,i)=><p className="personal-row" key={i}>
      <strong>Day {e.day}{e.milestone&&" · Milestone"}</strong><br/>{e.words}</p>)}
    {entries.length>limit&&<button onClick={()=>show(limit+6)}>Earlier entries · {entries.length-limit} more</button>}
  </section>;
}

export function History({town,hero:h,act,locked,visit}:{town:TownState;hero:Hero;act:Act;locked:boolean;visit:(id:string)=>void}){
  const related=relatedMemorials(town,h);
  const away=awaySet(town);
  const record=town.records[h.id],life=h.legacy,r=h.rival;
  const path=trail(h),stage=life?.stage??0;
  const relic=life?.relic;
  if(!record)return <p>No service record available.</p>;
  const carried=Object.entries(town.itemHistories??{}).filter(([,r])=>r.bearers.some(b=>b.id===h.id));
  const links=town.roster.filter(p=>p.id!==h.id&&
    [record.received?.heir,record.bequest?.heir,record.unfinishedTrail?.heir,h.roots?.sponsor].includes(p.id));
  return <div className="sheet-groups personal-panels">
    <section><h3>Guild service · Joined day {record.joined}</h3>
      <p>{record.trips} {record.trips===1?"trip":"trips"} · {record.kills} {record.kills===1?"kill":"kills"} · {record.deepest?"Deepest floor "+record.deepest:"Yet to descend"}</p>
      {record.returnsFromDeath?.map((e,i)=><p key={i}>Day {e.day} · Returned from the Temple after falling on day {e.died}{e.party&&" with "+e.party}.</p>)}
      {!!record.qualifications?.length&&<div>Qualifications · {record.qualifications.map(i=>qualifications[i]).join(" · ")}</div>}
      {record.paired&&<div><strong>{record.paired.title} · {record.paired.name}</strong> · {record.paired.finished?"Finished on day "+record.paired.finished:record.paired.closed?"Set aside":"Complete a delve together to floor 2 or deeper · +1 trust each"}</div>}
    {r&&<div><strong>{r.name}</strong> · Floor {r.floor} · {r.meetings} encounters · {r.defeated?"Defeated":"+1 attack in a rematch"}</div>}
    </section>
    {!!related.length&&<section className="remembrance"><h3>Remembering</h3>
      {related.map(m=><NameCard key={m.heroId} m={m} town={town} away={away} visit={visit} current={h.id}/>)}
    </section>}
    {!!carried.length&&<section><h3>Weapons and artefacts</h3>
      {carried.map(([key,record])=><ItemRecord key={key} record={record}/>)}
    </section>}
    {!town.camp&&<section><h3>Legacy</h3>
      {!locked&&<WillEditor key={JSON.stringify([h.id,record.will])} town={town} h={h} act={act}/>}
      <fieldset disabled={locked}><Inheritance town={town} h={h} act={act}/></fieldset>
      {links.map(p=><button key={p.id} onClick={()=>visit(p.id)}>{p.name} · History →</button>)}
    </section>}
    {!h.porter&&!h.untrained&&<section>
      <h3>{stage?path.title:"Personal trail"} · {stage}/3</h3>
      {record.bequest?.heir ? <div>{record.bequest.heirName} inherited {record.bequest.relic.name} on day {record.bequest.day}.</div> : record.unfinishedTrail?.heir ? <div>{record.unfinishedTrail.heirName} {record.unfinishedTrail.stage===3?"finished":"is following"} this trail.</div> : relic ? <div>
        <h3>{relic.name}</h3> · Personal brooch · +1 {relic.bonus??"attack"}
        <div>{path.clue} {path.proof} {path.ending}</div>
        <div>Found on day {relic.day} in {ix.floor(path.floor).name} · {relic.trips} trips worn · {relic.kills} kills</div>
      </div> : <div>
        {stage===1?path.clue:stage===2?path.proof:""} Visit a room on floor {stage===0?1:path.floor} ({ix.floor(stage===0?1:path.floor).name}){stage===2?" again":""} and come home.
      </div>}
    {life&&Object.keys(life.sets).length>0&&<details>
      <summary>Personal sets · {life.worn?collections[life.worn-1]?.[0]+" equipped":"none equipped"}</summary>
      <p>Bring home one piece per floor explored each trip. Wear one complete set alongside ordinary gear.</p>
      {Object.entries(life.sets).map(([key,n])=>{
        const floor=Number(key);
        return <p key={floor}><strong>{collections[floor-1]?.[0]} · {n}/3</strong> · Floor {floor}
          <br/>{pieces.slice(0,n).join(", ")} · +1 {bonus(floor)} at 3/3{" "}
          {n===3&&(floor===life.worn?" · Equipped":
            <button type="button" disabled={locked} onClick={()=>act(t=>wearSet(t,h.id,floor))}>Wear</button>)}
        </p>;
      })}
    </details>}
    </section>}
    {Object.values(town.excavations??{}).filter(f=>f.id===h.id||f.later?.id===h.id).map(f=>
      <FindCard key={f.floor} town={town} act={act} find={f}/>)}
    <Diary record={record}/>
  </div>;
}
