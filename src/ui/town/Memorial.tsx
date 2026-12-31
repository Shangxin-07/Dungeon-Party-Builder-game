import {WillLine} from "./Generations";
import {FamilyTree} from "./FamilyTree";
import { Fold, showFold } from "../Fold";
import type { Memorial as Entry, TownState } from "../../sim/town/state";
import { awaySet } from "../../sim/town";
import { ix } from "../game";
import { Departed } from "../Lost";
import { Portrait } from "../art/Portrait";
import { GraveWords } from "./Funeral";
import { Badge } from "./Alignment";
import { knownName, memorialCounts, remembrance, townHistory } from "./remembrance";
import "./memorial.css";

export function NameCard({town:t,m,away,visit,current}:{town:TownState;m:Entry;away:ReadonlySet<string>;visit?:(id:string)=>void;current?:string}){
  const {record,alignment,surname,party,event,status,tributes,close,first,report,body}=remembrance(t,m);
  const legacy=record.bequest;
  const trail=record.unfinishedTrail;
  const reading=m.funeral?.reading;
  const diary=record.diary?.filter(d=>d.words!==reading?.words||d.day!==reading.day).slice(0,3)??[];
  const missing=m.fate==="lost";
  const heirs=m.heroId&&!missing?t.roster.filter(h=>h.id!==current && (
    h.id===record.received?.heir || h.id===record.will?.primary.id || h.id===record.will?.alternate?.id || h.id===legacy?.heir || h.id===trail?.heir || h.roots?.sponsor===m.heroId
  )):[];
  const peers=close.filter(({hero})=>hero.id!==current&&!heirs.some(x=>x.id===hero.id));
  const follow=(id:string)=>visit?visit(id):showFold("roster",away.has(id)?"roster-heading":"hero-card-"+id);

  return <details className="name-card" id={!visit&&m.heroId?"memory-"+m.heroId:undefined}>
    <summary>
      <span className="name-face">
        <Portrait age={m.portraitAge} hero={body?.hero??{id:m.heroId??m.name,identity:m.identity,portraitVariant:m.portraitVariant,name:m.name,classId:m.classId,alignment}}
          size={56} risen={!missing && !!m.risen && !m.buried && !body}/>
        <span>
          <strong>{m.name} {surname}</strong> {alignment && <Badge hero={{alignment}} mini/>}
          <span className="name-line">{ix.cls(m.classId).name} · {status}</span>
          <small>Day {m.day} · {event}{party && " · "+party}</small>
        </span>
      </span>
    </summary>
    <div className="name-story">
      {m.heroId&&<FamilyTree key={m.heroId} town={t} id={m.heroId}/>}
      {body && !visit && <button className="btn" onClick={()=>showFold("fallen","body-"+body.id)}>Review {m.name}’s remains →</button>}
      {missing && <p>The guild has no confirmed account of what happened.</p>}
      <p>{first && "First shift · "}Joined day {record.joined} · {record.trips} {record.trips===1?"trip":"trips"} · {record.kills} kills
        {record.deepest>0 && " · Reached floor "+record.deepest}</p>
      {m.funeral&&m.buried!=null&&!missing&&<section aria-label="Funeral">
        <strong>Farewell · Day {m.buried}</strong>
        <GraveWords farewell={m.funeral}/>
      </section>}
      {tributes.filter(v=>v.words!==m.funeral?.reading?.words||v.ending||v.remembrance).map(v=><blockquote key={v.id}>
        <strong>{v.who && knownName(t,v.who) || "The guild"} · Day {v.day}</strong>
        {v.words!==m.funeral?.reading?.words&&<p>{v.words}</p>}
        {v.ending && <p>{v.done!=null && "Day "+v.done+" · "}{v.ending}</p>}
        {v.remembrance && <p><strong>{v.remembrance.name} · Day {v.anniversary}</strong><br/>{v.remembrance.text}</p>}
      </blockquote>)}
      {!!peers.length && <div className="name-ties">
        <strong>In the guild</strong>
        {peers.map(({hero,tie,returns})=><button className="btn" key={hero.id}
          onClick={()=>follow(hero.id)}>
          <Portrait hero={hero} size={32}/>
          <span>{hero.name}{tie && " · "+tie}{returns>0 && " · "+returns+(returns===1?" return":" returns")+" together"}{away.has(hero.id) && " · Away"} →</span>
        </button>)}
      </div>}
      <WillLine will={record.will}/>
      {record.received&&<p>{record.received.relic.name} · from {record.received.chain.at(-1)?.from.name}
        {record.received.heirName&&" · passed to "+record.received.heirName+" on day "+record.received.day}</p>}
      {legacy && <p>{legacy.relic.name}{legacy.heirName?" passed to "+legacy.heirName:" · Brooch"}{legacy.day!=null && " · Day "+legacy.day}</p>}
      {trail?.heirName && <p>{trail.heirName} took up {m.name}’s unfinished trail.</p>}
      {heirs.map(h=><button className="btn" key={h.id} onClick={()=>follow(h.id)}>
        {h.name} · {h.id===legacy?.heir||h.id===record.received?.heir?"Brooch heir":h.id===trail?.heir?"Trail heir":h.id===record.will?.primary.id?"Named heir":h.id===record.will?.alternate?.id?"Alternate":h.roots?.relation} →
      </button>)}
      {report && <details><summary>Guild report · day {report.day}</summary><p>{report.account}</p></details>}
      {!!diary.length && <details><summary>From {m.name}’s diary</summary>
        {diary.map((e,i)=><p key={i}>Day {e.day} · {e.words}</p>)}</details>}
    </div>
  </details>;
}

export function Memorial({ town }: { town: TownState }) {
  const {summary}=memorialCounts(town);
  const away=awaySet(town);
  const history=townHistory(town);
  const entries=[...town.memorial].reverse().sort((a,b)=>b.day-a.day);
  return <Fold id="memorial" title="Memorial" summary={summary}>
    <div className="remembrance">
      {!entries.length && <p>{summary}</p>}
      {!town.camp && <button className="btn" onClick={()=>showFold("buildings","building-graveyard")}>
        {town.buildings.graveyard?"Graveyard":"Plan a graveyard"} →</button>}
      {!!town.bodies.length && <button className="btn" onClick={()=>showFold("fallen","fallen-heading")}>
        The fallen · {town.bodies.length} brought home →</button>}
      {!!history.length && <details className="town-history" id="town-history">
        <summary>Town history · {history.length} {history.length===1?"entry":"entries"}</summary>
        {history.map((e,i)=><div key={i}>
          <strong>Day {e.day}</strong>{" "}
          {e.heroId?<button className="link" onClick={()=>showFold("memorial","memory-"+e.heroId)}>{e.text} →</button>:e.text}
        </div>)}
      </details>}
      <div className="name-roll">{entries.map((m,i)=><NameCard key={m.heroId??i} town={town} m={m} away={away}/>)}</div>
      <Departed town={town}/>
    </div>
  </Fold>;
}
