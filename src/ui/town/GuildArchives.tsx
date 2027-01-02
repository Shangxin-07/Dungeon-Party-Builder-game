import {useState,type ReactNode} from "react";
import {treatments} from "../../sim/town/archaeology";
import type {TownState} from "../../sim/town/state";
import {calendarDate,datedDay} from "../../sim/town/year";
import {ChildHistory} from "./ChildHistory";
import {FamilyTree} from "./FamilyTree";
import {ItemRecord} from "./ItemHistory";
import {RelationshipHistory} from "./RelationshipHistory";
import {chronicle,collection,register,sources} from "./archives";
import "./guildArchives.css";

function Chronicle({town}:{town:TownState}){
  const [year,setYear]=useState("");
  const [source,setSource]=useState("");
  const [text,find]=useState("");
  const [count,show]=useState(12);
  const rows=chronicle(town);
  const years=[...new Set(rows.map(r=>calendarDate(r.day).year))];
  const query=text.trim().toLowerCase();
  const entries=rows.filter(r=>(!source||source===r.source)&&(!year||+year===calendarDate(r.day).year)&&r.text.toLowerCase().includes(query));
  return <>
    <label>Find a name or deed <input type="search" value={text} onChange={e=>{find(e.target.value);show(12);}}/></label>
    <label>Year <select value={year} onChange={e=>{setYear(e.target.value);show(12);}}>
      <option value="">All years</option>
      {years.map(y=><option value={y} key={y}>Year {y}</option>)}
    </select></label>
    <label>Source <select value={source} onChange={e=>{setSource(e.target.value);show(12);}}>
      <option value="">All records</option>
      {sources.map(s=><option key={s}>{s}</option>)}
    </select></label>
    {!entries.length&&<p>No matching entries.</p>}
    {entries.slice(0,count).map((r,i)=><p key={i}><strong>{datedDay(r.day)}</strong> · {r.source}<br/>{r.text}</p>)}
    {entries.length>count&&<button className="btn" onClick={()=>show(count+12)}>Earlier records · {entries.length-count} left</button>}
  </>;
}

function Museum({town}:{town:TownState}){
  const {finds,journeys,brooches,weapons}=collection(town);
  return <>
    <p>The curator keeps drawings and accounts here. Displaying a record leaves the original with its bearer or where the crew left it.</p>
    <h4>Field notebooks</h4>
    {!finds.length&&<p>Look for discoveries on expeditions below the Hearthstone.</p>}
    {finds.map(({f,site})=><details key={f.floor}>
      <summary>{site.title} · {f.decision?.choice==="show"?"On display":"Field notes"}</summary>
      <p>{datedDay(f.day)} · {f.name} · {f.crew} · Floor {f.floor}, room {f.room}</p>
      <p>{site.object}</p>
      <blockquote>{f.name} · “{f.words}”</blockquote>
      {f.decision&&<p>Day {f.decision.day} · {treatments[f.decision.choice]}</p>}
      {f.later&&f.decision&&<p>Day {f.later.day} · {f.later.name} · {f.later.crew} · {site.returns[f.decision.choice]}</p>}
    </details>)}
    <h4>Beyond the valley</h4>
    {!journeys.length&&<p>Overland crews bring back accounts of their discoveries.</p>}
    {journeys.map(({d,story})=><details key={d.id}>
      <summary>{story.find} · {d.place}{story.legendary?" · Legendary":""}</summary>
      <p>{datedDay(d.back)} · {d.names.join(", ")} · {story.title}</p>
      <p>{story.story}</p>
    </details>)}
    <h4>Named weapons, artefacts and inherited brooches</h4>
    {!brooches.length&&!weapons.length&&<p>Name a weapon at the forge or pass a brooch to an heir to start the collection.</p>}
    {weapons.map(([key,record])=><ItemRecord key={key} record={record}/>)}
    {brooches.map(r=><details key={r.chain[0]!.from.id}>
      <summary>{r.relic.name} · Inherited brooch</summary>
      {r.chain.map((e,i)=><p key={i}>{datedDay(e.day)} · {e.from.name} → {e.to.name}</p>)}
    </details>)}
  </>;
}

function Families({town:t}:{town:TownState}){
  const [pick,select]=useState("");
  const [text,find]=useState("");
  const matches=[...register(t)].filter(([,name])=>name.toLowerCase().includes(text.trim().toLowerCase()))
    .sort((a,b)=>a[1].localeCompare(b[1]));
  const id=matches.find(([id])=>id===pick)?.[0]??matches[0]?.[0];
  const r=id?t.records[id]:undefined;
  const retired=t.settlement?.retired.find(x=>x.hero.id===id);
  return <>
    <label>Search the family register <input type="search" value={text} onChange={e=>find(e.target.value)}/></label>
    {!id?<p>No matching names.</p>:<>
      <label>Person <select value={id} onChange={e=>select(e.target.value)}>
        {matches.map(([key,name])=><option key={key} value={key}>{name} · {t.records[key]?"Joined day "+t.records[key]!.joined:t.people?.[key]?.role}</option>)}
      </select></label>
      {r&&<p>Joined day {r.joined} · {r.trips} trips{retired&&" · Retired day "+retired.day}</p>}
      <FamilyTree key={id} town={t} id={id}/>
      <ChildHistory town={t} p={t.people?.[id]}/>
      <RelationshipHistory town={t} id={id}/>
      {r?.received?.chain.map((e,i)=><p key={i}>{datedDay(e.day)} · {r.received!.relic.name} · {e.from.name} → {e.to.name}</p>)}
    </>}
  </>;
}

// Keep the long family index and the chronicle out of the daily render path.
function Book({id,label,children}:{id:string;label:string;children:ReactNode}){
  const [read,open]=useState(false);
  return <details id={id} onToggle={e=>open(e.currentTarget.open)}>
    <summary>{label}</summary>{read&&children}
  </details>;
}

export function GuildArchives({town}:{town:TownState}){
  return <section id="guild-records" className="guild-archives" aria-label="Guild records">
    <Book id="guild-chronicle" label="Guild chronicle"><Chronicle town={town}/></Book>
    <Book id="guild-museum" label="Museum"><Museum town={town}/></Book>
    <Book id="guild-families" label="Family records"><Families town={town}/></Book>
  </section>;
}
