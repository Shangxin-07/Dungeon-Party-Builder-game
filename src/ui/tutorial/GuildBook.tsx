import { useState } from "react";
import type { TownState } from "../../sim/town";
import { waitingFor,quote } from "../../sim/town/companions";
import type { ExitCard } from "../../sim/town/loyalty";
import { ix } from "../game";
import { Memories } from "../town/Companions";
import { ledgerFor } from "./conversations";
import { Portrait } from "../art/Portrait";
import { showFold } from "../Fold";

export function Farewell({card}:{card:ExitCard}) {
  return <div className="farewell">
    <strong>{card.reason}</strong>
    <div>{ix.cls(card.hero.classId).name} · Level {card.hero.level} · {card.trips} expeditions</div>
    {card.joined!=null && <div>Served from day {card.joined} to day {card.day}</div>}
    <div>Took {card.gear.map(id=>ix.item(id).name).join(", ")||"no equipment"}</div>
    {card.closest && <div>Closest companion · {card.closest}</div>}
    {!!card.affected.length && <div className="warn">−1 trust in you · {card.affected.join(", ")}</div>}
  </div>;
}

const tabs=["Outstanding","Relationships","Decisions","Town life","Companions","All"] as const;
export function GuildBook({town,requests,close}:{town:TownState;requests:boolean;close:()=>void}) {
  const [tab,select]=useState<typeof tabs[number]>(requests?"Outstanding":"All");
  const list=town.companions.requests.filter(q=>!q.answered).sort((a,b)=>(a.deadline??Infinity)-(b.deadline??Infinity));
  const journal=ledgerFor(town).journal.filter(l=>tab==="All"||l.id.startsWith("crew-"));
  const decisions=town.companions.decisions??[];
  return <>
    <strong>Conversation journal</strong>
    <div className="speaker-nav">{tabs.map(x=><button key={x} aria-pressed={tab===x} onClick={()=>select(x)}>{x}</button>)}</div>
    <div key={tab} className="guild-book">
    {tab==="Outstanding" ? list.length ? list.map(q=>{
      const pause=waitingFor(town,q);
      const name=town.roster.find(h=>h.id===q.who)?.name??town.memorial.find(h=>h.heroId===q.who)?.name;
      return <section key={q.id}>
        <strong>{name} + {q.name}{q.target?" · floor "+q.target+"+":""}</strong>
        <div>{q.outing?"Expedition underway":pause?"On hold · "+pause:q.deadline?
          (q.repair?"Apology made":"Apology needed")+" · by day "+q.deadline:
          q.state==="accepted"?"Promised · next trip":q.state==="later"?"Deferred":"Awaiting reply"}</div>
        {q.deadline && !q.outing && <div className="warn">{q.mayLeave?"Will quit":"−1 more trust"} if ignored{quote(q)?" · "+quote(q)+" gold to settle":" · refuses gold"}</div>}
        {!q.outing && <button className="link" onClick={()=>{close();showFold("party","crew-requests");}}>Review party</button>}
      </section>;
    }):<p>No outstanding requests.</p> : tab==="Relationships" ?
    town.roster.map(h=><section key={h.id}><strong>{h.name}</strong><Memories town={town} h={h}/></section>):
    tab==="Town life" ? town.evenings?.log.length ? town.evenings.log.map((l,i)=>
      <section key={i}><strong>Day {l.day} · {l.title}</strong><div>{l.text}</div></section>):<p>No evenings recorded yet.</p>:
    tab==="Decisions" ? decisions.length ? [...decisions].reverse().map((d,i)=>
      <section key={i}><strong>Day {d.day} · {d.name}</strong><div>{d.text}</div></section>):<p>No decisions yet.</p>:
    <>
    {[...(town.companions.exits??[])].reverse().map(c=><details key={c.hero.id}>
      <summary>Day {c.day} · {c.hero.name} resigned</summary>
      <Portrait hero={c.hero} size={96}/><p>{c.words}</p><Farewell card={c}/>
    </details>)}
    {!journal.length && !town.companions.exits?.length && <p>No conversations yet.</p>}
    {journal.filter((l,i)=>!l.id.startsWith("crew-")||(!l.id.startsWith("crew-exit-") && journal.findIndex(x=>x.id===l.id&&x.text===l.text)===i))
      .reverse().map((l,i)=><details key={i}><summary>Day {l.day} · {l.name} · {l.title}</summary><p>{l.text}</p></details>)}
    </>}
    </div>
  </>;
}
