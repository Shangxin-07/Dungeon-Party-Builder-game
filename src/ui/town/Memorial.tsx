import { Fold, showFold } from "../Fold";
import type { Memorial as Entry, TownState } from "../../sim/town/state";
import { awaySet } from "../../sim/town";
import { ix } from "../game";
import { Departed } from "../Lost";
import { Portrait } from "../art/Portrait";
import { Badge } from "./Alignment";
import { knownName, memorialCounts, remembrance, townHistory } from "./remembrance";
import "./memorial.css";

function NameCard({town:t,m,away}:{town:TownState;m:Entry;away:ReadonlySet<string>}){
  const {record,alignment,surname,party,event,status,tributes,close,first,report,body}=remembrance(t,m);
  const legacy=record.bequest;
  const trail=record.unfinishedTrail;
  const diary=record.diary?.slice(0,3)??[];
  const missing=m.fate==="lost";

  return <details className="name-card" id={m.heroId?"memory-"+m.heroId:undefined}>
    <summary>
      <span className="name-face">
        <Portrait hero={body?.hero??{id:m.heroId??m.name,name:m.name,classId:m.classId,alignment}}
          size={56} risen={!missing && !!m.risen && !m.buried && !body}/>
        <span>
          <strong>{m.name} {surname}</strong> {alignment && <Badge hero={{alignment}} mini/>}
          <span className="name-line">{ix.cls(m.classId).name} · {status}</span>
          <small>Day {m.day} · {event}{party && " · "+party}</small>
        </span>
      </span>
    </summary>
    <div className="name-story">
      {body && <button className="btn" onClick={()=>showFold("fallen","body-"+body.id)}>Review {m.name}’s remains →</button>}
      {missing && <p>The guild has no confirmed account of what happened.</p>}
      <p>{first && "First shift · "}Joined day {record.joined} · {record.trips} {record.trips===1?"trip":"trips"} · {record.kills} kills
        {record.deepest>0 && " · Reached floor "+record.deepest}</p>
      {tributes.map(v=><blockquote key={v.id}>
        <strong>{v.who && knownName(t,v.who) || "The guild"} · Day {v.day}</strong>
        <p>{v.words}</p>
        {v.ending && <p>{v.done!=null && "Day "+v.done+" · "}{v.ending}</p>}
        {v.remembrance && <p><strong>{v.remembrance.name} · Day {v.anniversary}</strong><br/>{v.remembrance.text}</p>}
      </blockquote>)}
      {!!close.length && <div className="name-ties">
        <strong>In the guild</strong>
        {close.map(({hero,tie,returns})=><button className="btn" key={hero.id}
          onClick={()=>showFold("roster",away.has(hero.id)?"roster-heading":"hero-card-"+hero.id)}>
          <Portrait hero={hero} size={32}/>
          <span>{hero.name}{tie && " · "+tie}{returns>0 && " · "+returns+(returns===1?" return":" returns")+" together"}{away.has(hero.id) && " · Away"} →</span>
        </button>)}
      </div>}
      {legacy && <p>{legacy.relic.name}{legacy.heirName?" passed to "+legacy.heirName:" · Brooch"}{legacy.day!=null && " · Day "+legacy.day}</p>}
      {trail?.heirName && <p>{trail.heirName} took up {m.name}’s unfinished trail.</p>}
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
