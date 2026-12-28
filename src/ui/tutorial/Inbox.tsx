import {Moment} from "../art/Moment";
import {CaseFile,Investigations} from "./Investigations";
import {caseRow} from "./caseReview";
import { useLayoutEffect, useRef, useState } from "react";
import type { TownState } from "../../sim/town";
import { readStored } from "../stored";
import { Modal } from "../Controls";
import { Portrait } from "../art/Portrait";
import { ix } from "../game";
import { Badge } from "../town/Alignment";
import { deadline, ledgerFor, noticeGroup } from "./conversations";
import { deadlineRisk, history, mailbox, personalLetter, speakerName } from "./mail";
import { ArchivedLetter, PersonalLetter } from "./PersonalLetter";
import type { Act } from "../town/shared";
import "./inbox.css";

export { category, seen, unreadMail } from "./mail";
export type Shelf="Decisions"|"Stories"|"Cases"|"Paused"|"Advice"|"Archive";
export function openInbox(shelf:Shelf="Decisions") {
  window.dispatchEvent(new CustomEvent("dpb-inbox",{detail:shelf}));
}

export function Inbox({town,initial,letter,floor,act,read,close}:{
  letter?:string;floor?:number;act:Act;
  town:TownState;initial:Shelf;read:(id:string)=>void;close:()=>void;
}) {
  const [opened,open]=useState(letter);
  const [selected,select]=useState(floor);
  const file=town.investigations?.find(q=>q.floor===selected);
  const detail=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    if(!detail.current)return;
    detail.current.scrollTop=0;
    detail.current.focus({preventScroll:true});
  },[selected,file?.accepted,file?.outcome,file?.owner]);
  const list=useRef<HTMLDivElement>(null);
  const position=useRef(0);
  const [shelf,setShelf]=useState(initial);
  const [search,find]=useState("");
  const [routine,showRoutine]=useState(false);
  const [payOnly,filterPay]=useState(false);
  const [onlyNew,toggle]=useState(false);
  const {tasks,paused,stories,unread,advice}=mailbox(ix,town);
  const chatter=readStored("dpb-ui-chatter")!=="off";
  const rows=shelf==="Cases"?[...town.investigations??[]]
    .sort((a,b)=>Number(!!a.outcome)-Number(!!b.outcome)||a.floor-b.floor).map(q=>caseRow(town,q)):
    shelf==="Advice"?advice.filter(m=>chatter||m.priority!=="chatter").map(m=>({m,label:m.action?.label??"Advice"})):
    shelf==="Stories" ? (onlyNew?unread:[...unread,...stories.filter(m=>!unread.includes(m))]).map(m=>({m,label:unread.includes(m)?"New":"Read"})) :
    (shelf==="Paused"?paused:tasks).map(d=>({m:d.m,label:deadline(town.day,d)}));
  // Reading a story removes it from New only, but must leave the page open.
  const story=shelf==="Stories"&&stories.find(m=>m.id===opened);
  const current=opened && (story?{m:story,label:"Personal story"}:rows.find(({m})=>m.id===opened));
  const back=()=>{
    select(undefined);
    open(undefined);
    requestAnimationFrame(()=>{
      const box=list.current;
      if(!box)return;
      box.scrollTop=position.current;
      const row=Array.from(box.querySelectorAll<HTMLButtonElement>(".mail-row")).find(b=>b.dataset.id===opened);
      (row??box.querySelector("input"))?.focus({preventScroll:true});
    });
  };
  const matches=(...fields:string[])=>fields.join(" ").toLowerCase().includes(search.trim().toLowerCase());
  const letters=rows.filter(({m})=>matches(m.investigation?.name??speakerName(town,m),m.title,m.text));
  const payroll=shelf==="Decisions"?letters.filter(l=>l.m.payroll):[];
  const grouped=payroll.length>1;
  const visible=grouped&&payOnly?payroll:letters;
  const past=shelf==="Archive"?history(ledgerFor(town)).filter(l=>matches(l.name,l.title,l.text,l.reply??"")):[];
  const tabs:Record<Shelf,string>={
    Decisions:"Decisions ("+tasks.length+")", Stories:"Stories ("+unread.length+" new)",
    Cases:"Cases ("+(town.investigations?.length??0)+")", Paused:"Paused ("+paused.length+")", Advice:"Advice", Archive:"Archive"
  };
  return <Modal name="Guild inbox" kind="inbox" close={opened||file?back:close}>
    <section className="mailbox">
      <header>{opened||file?<button className="btn" onClick={back}>← {shelf}</button>:<h2>Guild inbox · Day {town.day}</h2>}<button className="btn" onClick={close}>Close</button></header>
      {file?<div className="mail-list" ref={detail} tabIndex={-1} aria-label="Investigation">
        <CaseFile town={town} act={act} q={file} close={close}/>
      </div>:opened ? current ?
        current.m.trailId?<article className="mail-list letter-actions">
          <h2>{shelf==="Decisions"&&<Moment kind="decision"/>}{current.m.title}</h2>
          <p>{current.m.text} The new owner can continue on a later expedition.</p>
          <Investigations town={town} act={act} trailId={current.m.trailId}/>
        </article>:<PersonalLetter town={town} act={act} message={current.m} status={current.label} close={close}/> :
        <div className="mail-list">
          <p className="letter-receipt" tabIndex={-1} ref={el=>{el?.focus();}} role="status">{history(ledgerFor(town)).find(l=>l.id===opened)?.reply??"Letter filed in the archive."}</p>
          <button className="btn btn-main" onClick={back}>Back to {shelf}</button>
        </div> : <>
      <nav aria-label="Inbox sections">
        {(Object.keys(tabs) as Shelf[]).map(s=><button key={s} aria-pressed={shelf===s}
          onClick={()=>{setShelf(s);find("");toggle(false);filterPay(false);}}>{tabs[s]}</button>)}
      </nav>
      <div className="mail-list" ref={list} key={shelf}>
        <label>Search <input type="search" value={search} placeholder="Name or words" onChange={e=>find(e.target.value)}/></label>
        {shelf==="Stories"&&<label><input type="checkbox" checked={onlyNew} onChange={e=>toggle(e.target.checked)}/> New only</label>}
        {shelf==="Cases"&&<p className="small">Investigations · Open cases first. Search by floor, investigator or field note.</p>}
        {grouped&&<div className="small">
          <button className="btn" aria-pressed={payOnly} onClick={()=>filterPay(!payOnly)}>
            {payOnly?"Show all decisions":"Pay reviews · "+payroll.length+" waiting"}
          </button>{" "}
          {payroll.map(l=>l.m.hero?.name).join(", ")} · {payroll[0]!.label}
        </div>}
        {shelf==="Archive"?<>
          <p className="muted small">Recent correspondence and conversations · read only</p>
          {past.some(noticeGroup)&&<label><input type="checkbox" checked={routine} onChange={e=>showRoutine(e.target.checked)}/> Include routine offers and training reminders ({past.filter(noticeGroup).length})</label>}
          {past.filter(l=>routine||search.trim()||!!l.reply||!noticeGroup(l)).map((l,i)=><ArchivedLetter key={l.id+l.day+i} line={l}/>)}
        </>:visible.map(({m,label})=>
          <button className="mail-row" key={m.id} data-id={m.id} onClick={()=>{
            if(!m.investigation&&!m.trailId&&!personalLetter(m)){read(m.id);return;}
            position.current=list.current?.scrollTop??0;
            select(m.investigation?.floor);
            open(m.id);
          }}>
            {m.hero&&<Portrait hero={m.hero} size={52}/>}
            <span><strong>{m.investigation?.name??speakerName(town,m)}</strong> {m.hero&&<Badge hero={m.hero}/>}
              <span className="mail-title">{shelf==="Decisions"&&<Moment kind="decision"/>}{m.title}</span>
              {m.leave?.kind==="family"&&<strong className="warn">Family emergency · </strong>}
              {m.leave&&m.id.endsWith("-last")?<span className="warn">Reminder · decide today</span>:personalLetter(m)&&<span className="letter-preview small">{m.text}</span>}
              <span className={label==="Due today"?"small warn":"small"}>{label}</span>
              {shelf==="Decisions"&&deadlineRisk(town,m)&&<span className="mail-title small">{deadlineRisk(town,m)}</span>}
            </span>
          </button>)}
        {!(shelf==="Archive"?past:letters).length&&<p>{search.trim()?"No matches in this section.":
          shelf==="Cases"?"Bring a crew home from a new floor to hear what they found.":shelf==="Decisions"?"No decisions waiting.":shelf==="Paused"?"No choices on hold.":"No messages here."}</p>}
      </div>
      </>}
    </section>
  </Modal>;
}
