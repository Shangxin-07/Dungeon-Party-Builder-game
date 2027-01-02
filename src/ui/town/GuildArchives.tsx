import {useMemo,useRef,useState,type ReactNode} from "react";
import {adventures,collectionTitle,finalFind} from "../../sim/town/adventures";
import {Exhibit} from "./Exhibit";
import {ItemIcon} from "../art/Icon";
import {treatments} from "../../sim/town/archaeology";
import type {TownState} from "../../sim/town/state";
import {calendarDate,datedDay} from "../../sim/town/year";
import {ChildHistory} from "./ChildHistory";
import {FamilyTree} from "./FamilyTree";
import {ItemRecord} from "./ItemHistory";
import {RelationshipHistory} from "./RelationshipHistory";
import {chronicle,collection,register,sources} from "./archives";
import "./guildArchives.css";

const pageSize=12;
function Chronicle({town}:{town:TownState}){
  const [year,setYear]=useState("");
  const [source,setSource]=useState("");
  const [text,find]=useState("");
  const [page,turn]=useState(0);
  const start=useRef<HTMLDivElement>(null);
  const rows=useMemo(()=>chronicle(town).map(r=>({...r,year:calendarDate(r.day).year})),[town]);
  const years=[...new Set(rows.map(r=>r.year))];
  const query=text.trim().toLowerCase();
  const entries=rows.filter(r=>(!source||source===r.source)&&(!year||+year===r.year)&&r.text.toLowerCase().includes(query));
  const pages=Math.ceil(entries.length/pageSize);
  const current=Math.max(0,Math.min(page,pages-1));
  const first=current*pageSize;
  function jump(index:number){
    turn(index);
    start.current?.focus({preventScroll:true});
    start.current?.scrollIntoView({block:"start"});
  }
  return <>
    <label>Find a name or deed <input type="search" value={text} onChange={e=>{find(e.target.value);turn(0);}}/></label>
    <label>Year <select value={year} onChange={e=>{setYear(e.target.value);turn(0);}}>
      <option value="">All years</option>
      {years.map(y=><option value={y} key={y}>Year {y}</option>)}
    </select></label>
    <label>Source <select value={source} onChange={e=>{setSource(e.target.value);turn(0);}}>
      <option value="">All records</option>
      {sources.map(s=><option key={s}>{s}</option>)}
    </select></label>
    {(year||source||text)&&<button className="btn" onClick={()=>{find("");setYear("");setSource("");turn(0);}}>Clear filters</button>}
    <div ref={start} tabIndex={-1} className="archive-page" role="status">
      {entries.length?"Entries "+(first+1)+"–"+Math.min(first+pageSize,entries.length)+" of "+entries.length:"No matching entries."}
    </div>
    {pages>1&&<label>Jump to page
      <select value={current} onChange={e=>turn(Number(e.target.value))}>
        {Array.from({length:pages},(_,i)=><option key={i} value={i}>
          {i+1} · Days {entries[i*pageSize]!.day}–{entries[Math.min(entries.length,(i+1)*pageSize)-1]!.day}
        </option>)}
      </select>
    </label>}
    {entries.slice(first,first+pageSize).map((r,i)=><p key={first+i}><strong>{datedDay(r.day)}</strong> · {r.source}<br/>{r.text}</p>)}
    {pages>1&&<div className="archive-links">
      <button className="btn" disabled={!current} onClick={()=>jump(current-1)}>Newer records</button>
      <button className="btn" disabled={current+1>=pages} onClick={()=>jump(current+1)}>Earlier records</button>
    </div>}
  </>;
}

function Museum({town}:{town:TownState}){
  const [search,find]=useState("");
  const items=useMemo(()=>collection(town),[town]);
  const query=search.trim().toLowerCase();
  const matches=(...words:string[])=>words.some(w=>w.toLowerCase().includes(query));
  const finds=items.finds.filter(({site,f})=>matches(site.title,f.name,f.crew,"floor "+f.floor));
  const journeys=items.journeys.filter(({story,d})=>matches(story.find,story.title,d.place,...d.names));
  const brooches=items.brooches.filter(b=>matches(b.relic.name,...b.chain.flatMap(e=>[e.from.name,e.to.name])));
  const weapons=items.weapons.filter(([,w])=>matches(w.name,...w.bearers.map(b=>b.name)));
  const count=finds.length+journeys.length+brooches.length+weapons.length;
  const last=finalFind(town.overland?.discoveries);
  return <>
    {last&&<p className="museum-complete"><strong>{collectionTitle}</strong><br/>Day {last.back} · {last.names.join(", ")} brought the last find from {last.place}. The curator threw the doors open to the town.</p>}
    <p>The curator keeps drawings and accounts here. Displaying a record leaves the original with its bearer or where the crew left it.</p>
    <label>Find an exhibit, place or name <input type="search" value={search} onChange={e=>find(e.target.value)}/></label>
    {query&&<div role="status">{count?count+(count===1?" exhibit":" exhibits"):"No matching exhibits."}{" "}
      <button className="btn" onClick={()=>find("")}>Show all exhibits</button></div>}
    {(!query||!!finds.length)&&<>
    <h4>Field notebooks</h4>
    {!finds.length&&<p>Look for discoveries on expeditions below the Hearthstone.</p>}
    {finds.map(({f,site})=><details key={f.floor}>
      <summary><Exhibit id={f.floor}/>{site.title} · {f.decision?.choice==="show"?"On display":"Field notes"}</summary>
      <p>{datedDay(f.day)} · {f.name} · {f.crew} · Floor {f.floor}, room {f.room}</p>
      <p>{site.object}</p>
      <blockquote>{f.name} · “{f.words}”</blockquote>
      {f.decision&&<p>Day {f.decision.day} · {treatments[f.decision.choice]}</p>}
      {f.later&&f.decision&&<p>Day {f.later.day} · {f.later.name} · {f.later.crew} · {site.returns[f.decision.choice]}</p>}
    </details>)}
    </>}
    {(!query||!!journeys.length)&&<>
    <h4>Beyond the valley · {items.journeys.length}/{adventures.length} found</h4>
    {!journeys.length&&<p>Overland crews bring back accounts of their discoveries.</p>}
    {journeys.map(({d,story})=><details key={d.id}>
      <summary><Exhibit id={story.id} legend={story.legendary}/>{story.find} · {d.place}{story.legendary?" · Legendary":""}</summary>
      <p>{datedDay(d.back)} · {d.names.join(", ")} · {story.title}</p>
      <p>{story.story}</p>
    </details>)}
    </>}
    {(!query||!!weapons.length||!!brooches.length)&&<>
    <h4>Named weapons, artefacts and inherited brooches</h4>
    {!brooches.length&&!weapons.length&&<p>Name a weapon at the forge or pass a brooch to an heir to start the collection.</p>}
    {weapons.map(([key,record])=><ItemRecord key={key} record={record} icon={<span className="exhibit" aria-hidden="true"><ItemIcon id={record.base} size={26}/></span>}/>)}
    {brooches.map(r=><details key={r.chain[0]!.from.id}>
      <summary><Exhibit id="brooch"/>{r.relic.name} · Inherited brooch</summary>
      {r.chain.map((e,i)=><p key={i}>{datedDay(e.day)} · {e.from.name} → {e.to.name}</p>)}
    </details>)}
    </>}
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

function jumpTo(id:string){
  const el=document.getElementById(id);
  if(!el)return;
  if(el instanceof HTMLDetailsElement)el.open=true;
  (el.querySelector<HTMLElement>(":scope > summary")??el).focus({preventScroll:true});
  el.scrollIntoView({block:"start"});
}

// Keep the long family index and the chronicle out of the daily render path.
function Book({id,label,children}:{id:string;label:string;children:ReactNode}){
  const [read,open]=useState(false);
  return <details id={id} onToggle={e=>open(e.currentTarget.open)}>
    <summary>{label}</summary>
    {read&&<>{children}<button className="btn" onClick={()=>jumpTo("guild-records")}>Back to records ↑</button></>}
  </details>;
}

export function GuildArchives({town}:{town:TownState}){
  return <section id="guild-records" tabIndex={-1} className="guild-archives" aria-label="Guild records">
    <nav className="archive-links" aria-label="Jump to a record">
      <button className="btn" onClick={()=>jumpTo("guild-chronicle")}>Chronicle</button>
      <button className="btn" onClick={()=>jumpTo("guild-museum")}>Exhibits</button>
      <button className="btn" onClick={()=>jumpTo("guild-families")}>Families</button>
      {(!town.closed||!!town.masters?.length)&&<button className="btn" onClick={()=>jumpTo("guild-master")}>Succession</button>}
    </nav>
    <Book id="guild-chronicle" label="Guild chronicle"><Chronicle town={town}/></Book>
    <Book id="guild-museum" label="Museum"><Museum town={town}/></Book>
    <Book id="guild-families" label="Family records"><Families town={town}/></Book>
  </section>;
}
