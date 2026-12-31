import {LegacyNotice} from "../town/AfterStone";
import { StoryLedger } from "./StoryLedger";
import {openInbox} from "./Inbox";
import {Investigations} from "./Investigations";
import type {Act} from "../town/shared";
import {culture} from "../../sim/town/leave";
import {chapterText} from "../../sim/town/stories";
import {goalText} from "../../sim/town/legacy";
import {tales,words,needWords} from "../../sim/town/stories";
import { useState } from "react";
import type { TownState } from "../../sim/town";
import { waitingFor,quote } from "../../sim/town/companions";
import type { ExitCard } from "../../sim/town/loyalty";
import { ix } from "../game";
import { Memories } from "../town/Companions";
import { ledgerFor, noticeGroup } from "./conversations";
import { Portrait } from "../art/Portrait";
import { showFold } from "../Fold";

export function Farewell({card}:{card:ExitCard}) {
  return <div className="farewell">
    <strong>{card.reason}</strong>
    <div>{ix.cls(card.hero.classId).name} · Level {card.hero.level} · {card.trips} expeditions</div>
    {card.joined!=null && <div>Served from day {card.joined} to day {card.day}</div>}
    <div>Took {card.gear.map(id=>ix.item(id).name).join(", ")||"no equipment"}</div>
    {card.banner&&<div>
      Day {card.banner.joined} · Signed with {card.banner.name} under {card.banner.leader}.
      {card.banner.report?<div>Day {card.banner.back} · {card.banner.report}</div>:
        <div>First assignment · day {card.banner.left} to {card.banner.back}</div>}
      {card.letter==="rejoined"?"Rejoined our guild.":card.letter==="closed"?"Stayed with the other guild.":
        card.letter==="return"?"Return invitation in Decisions.":null}
    </div>}
    {card.closest && <div>Closest companion · {card.closest}</div>}
    {!!card.affected.length && <div className="warn">−1 trust in you · {card.affected.join(", ")}</div>}
  </div>;
}

const tabs=["Outstanding","Investigations","Story so far","Personal goals","Relationships","Reputation","Decisions","Town life","Companions","All"] as const;
export function GuildBook({town,requests,close,act}:{town:TownState;act:Act;requests:boolean;close:()=>void}) {
  const [tab,select]=useState<typeof tabs[number]>(requests?"Outstanding":"All");
  const list=town.companions.requests.filter(q=>!q.answered).sort((a,b)=>(a.deadline??Infinity)-(b.deadline??Infinity));
  const entries=ledgerFor(town).journal;
  const journal=entries.filter(l=>tab==="All"?!!l.reply||!noticeGroup(l):l.id.startsWith("crew-"));
  const notices=entries.filter(l=>!l.reply&&noticeGroup(l));

  const decisions=town.companions.decisions??[];
  return <>
    <strong>Conversation journal</strong> <button onClick={()=>openInbox("Archive")}>Search archive</button>
    <div className="speaker-nav">{tabs.map(x=><button key={x} aria-pressed={tab===x} onClick={()=>select(x)}>{x==="Decisions"?"Past decisions":x}</button>)}</div>
    <div key={tab} className="guild-book">
      <LegacyNotice town={town} close={close}/>
    {tab==="Story so far"?<StoryLedger town={town} close={close}/>:tab==="Investigations"?<Investigations town={town} act={act}/>:tab==="Reputation"?<>
      <p>Guild culture · <strong>{culture(town)}</strong></p>
      <p>Time for people and your reputation shape whether former members want to return.</p>
      <strong>Guild master reputation · {town.leadership?.score??0} / 10</strong>
      <p>At +2 or higher, adventurers start with +1 trust and take one gold off ordinary signing fees per reputation point.
        At −2 or lower, they start with −1 trust and trained applicants ask for one extra gold per point below zero.</p>
      <p>Former members may take another banner at reputation −2 or lower, trust −3 or lower, or under Orders above all.
        After a first job they can rejoin at reputation 0 or higher. Keep promises or complete community projects to rebuild your reputation.</p>
      <p>Community projects · {town.leadership?.projects?.length??0} · +{Math.min(4,town.leadership?.projects?.length??0)} starting morale</p>
      {town.leadership?.history.map((x,i)=><section key={i}>Day {x.day} · {x.text} ({x.delta>0?"+":""}{x.delta})</section>)}
    </>:tab==="Personal goals" ? <>
      {town.personal?.events.map((e,i)=><section key={i}><strong>Day {e.day} · {town.roster.find(h=>h.id===e.id)?.name??town.companions.exits?.find(c=>c.hero.id===e.id)?.hero.name} · {e.title}</strong><p>{e.words}</p></section>)}
      {town.stories?.tributes?.map(v=><section key={v.id}><strong>Remembering {v.name}</strong>
        <p>{v.words}</p>{v.path&&goalText(town,v)}</section>)}
      {town.stories?.memories?.map((m,i)=><section key={i}><strong>Day {m.day} · {m.name} · {m.title}</strong><p>{m.text}</p></section>)}
      {!town.stories?.tributes?.length&&!town.stories?.threads.length&&!town.stories?.need&&<p>Bring a crew home from a delve to hear their stories.</p>}
      {town.stories?.threads.map(q=>{
        const a=tales[q.key],h=town.roster.find(x=>x.id===(q.heir??q.who));
        return <section key={q.who}><strong>{q.name}{q.heirName&&" → "+q.heirName} · {a.title}</strong>
          <p>{a.clue}</p>
          {q.ending?<p>{q.stage==="done"&&!town.stories?.tributes?.some(v=>v.ending===q.ending)&&a.find} {q.ending} {q.reply?.text} {q.chapter&&chapterText(q)}</p>:!h?"Absent from the guild":q.stage==="offer"?"Awaiting your decision":words(h,q)}
        </section>;
      })}
      {town.stories?.need&&<p>{town.roster.find(h=>h.id===town.stories?.need?.who)?.name} wants {needWords(town.stories.need)}.</p>}
      {!!town.stories&&<button className="link" onClick={()=>{close();showFold("party","personal-goals");}}>Review party</button>}
    </> : tab==="Outstanding" ? list.length ? list.map(q=>{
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
    {[...(town.companions.exits??[])].reverse().map(c=><details key={c.hero.id+"-"+c.day}>
      <summary>Day {c.day} · {c.hero.name} resigned</summary>
      <Portrait hero={c.hero} size={96}/><p>{c.words}</p><Farewell card={c}/>
    </details>)}
    {tab==="All"&&!!notices.length&&<details>
      <summary>Routine reminders · {notices.length}</summary>
      {(["Training","Offers","Operations","Deadlines"] as const).map(group=>{
        const rows=notices.filter(l=>noticeGroup(l)===group);
        return rows.length?<details key={group}><summary>{group} · {rows.length}</summary>
          {rows.slice().reverse().map((l,i)=><p key={i}>Day {l.day} · {l.text}</p>)}
        </details>:null;
      })}
    </details>}
    {!notices.length&&!journal.length && !town.companions.exits?.length && <p>No conversations yet.</p>}
    {journal.filter((l,i)=>!l.id.startsWith("crew-")||(!l.id.startsWith("crew-exit-") && journal.findIndex(x=>x.id===l.id&&x.text===l.text)===i))
      .reverse().map((l,i)=><details key={i}><summary>Day {l.day} · {l.name} · {l.title}</summary><p>{l.text}</p></details>)}
    </>}
    </div>
  </>;
}
