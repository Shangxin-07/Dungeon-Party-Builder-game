import {Moment} from "../art/Moment";
import { useEffect, useRef } from "react";
import { Reflection } from "../town/Outlook";
import { StoryChoices, TributeChoices } from "../town/StoryChoices";
import { EveningChoices } from "./EveningChoices";
import { retainer, shareUnits } from "../../sim/town/read";
import { answerRaise, type TownState } from "../../sim/town";
import { trips } from "../../sim/town/leave";
import { showFold } from "../Fold";
import { Portrait } from "../art/Portrait";
import { ix } from "../game";
import { Badge } from "../town/Alignment";
import { Reply } from "../town/Companions";
import { LeaveChoice, LetterChoice } from "../town/TimeOff";
import type { Act } from "../town/shared";
import { ledgerFor, note, type Line, type Speech } from "./conversations";
import { deadlineRisk, history, mailLine, seen } from "./mail";

export function ArchivedLetter({line}:{line:Line}){
  return <details>
    <summary>{line.id.startsWith("leave-")&&line.id.endsWith("-last")?"Reminder · ":""}Day {line.day} · {line.name} · {line.title}</summary>
    <p className="ledger-page">{line.text}</p>
    {line.reply&&<p className="letter-receipt">Your reply · {line.reply}</p>}
  </details>;
}

export function PersonalLetter({town,act,message,status,close}:{
  town:TownState;act:Act;message:Speech;status:string;close:()=>void;
}){
  const title=useRef<HTMLHeadingElement>(null);
  const actions=useRef<HTMLDivElement>(null);
  const m=message;
  const hero=m.hero!;
  const actionable=(m.leave||m.request||m.letter||m.tribute||m.thread||m.payroll||m.reflection||m.evening)&&!status.startsWith("Paused");
  const book=ledgerFor(town);
  const risk=deadlineRisk(town,m);
  const share=hero.raiseAsk?.kind==="share";
  const rate=share?shareUnits(ix,hero):retainer(ix,hero);
  const earlier=history(book).filter(l=>l.senderId===hero.id && (l.id!==m.id||l.text!==m.text));
  const crews=m.leave?town.parties.filter(p=>p.heroes.includes(hero.id)):[];
  const visit=(fold:string,target:string)=>{close();showFold(fold,target);};
  useEffect(()=>{
    title.current?.focus({preventScroll:true});
    if(!seen(book,m))act(t=>({...t,advisor:note(ledgerFor(t),mailLine(t,m))}));
  },[m.id,m.text]);
  return <article className="mail-list personal-letter" aria-labelledby="letter-title">
    <div className="letter-sender">
      <Portrait hero={hero} size={64}/>
      <div><strong>{hero.name} {hero.surname}</strong> <Badge hero={hero}/>
        <div className="small">{ix.cls(hero.classId).name} · {m.letter?"Former member":"Level "+hero.level}</div>
      </div>
    </div>
    <h2 id="letter-title" tabIndex={-1}>{m.title}</h2>
    <div className={"letter-status small"+(actionable?" decision-status":"")+(m.priority==="urgent"?" warn":"")}>
      <span>{actionable&&<Moment kind="decision"/>}{m.leave&&trips[m.leave.kind].name+" · "}{status}</span>
      {actionable&&
        <button className="link reply-jump" onClick={()=>{
          actions.current?.focus({preventScroll:true});
          actions.current?.scrollIntoView({block:"nearest"});
        }}>Reply ↓</button>}
    </div>
    <p className="ledger-page">{m.text}</p>
    {crews.length>0&&<p className="small">Needs cover · {crews.map(p=>p.name).join(", ")}. Saved crews stay on file.</p>}
    <div ref={actions} tabIndex={-1} className="letter-actions">
      {risk&&!status.startsWith("Paused")&&<p className="warn">{risk}</p>}
      {m.tribute?<TributeChoices town={town} act={act} v={m.tribute}/>:
       m.thread?<StoryChoices town={town} hero={hero} thread={m.thread} act={act}/>:
       m.evening?<EveningChoices town={town} act={act}/>:
       m.reflection?<Reflection town={town} h={hero} act={act} sheet expanded/>:
       m.payroll&&hero.raiseAsk?<div className="story-choices">
         <p>{share?"Haul shares":"Daily retainer at home"} · {rate} → {rate+hero.raiseAsk.amount}{!share&&" gold"}</p>
         <button className="btn" onClick={()=>act(t=>answerRaise(ix,t,hero.id,true))}>
           <strong>Grant raise</strong>Morale improves. The new rate applies going forward.
         </button>
         <button className="btn" onClick={()=>act(t=>answerRaise(ix,t,hero.id,false))}>
           <strong>Refuse raise</strong>Keep the current rate. Morale falls.
         </button>
       </div>:
       m.leave?<LeaveChoice town={town} h={hero} act={act} q={m.leave}/>:
       m.letter?<LetterChoice town={town} act={act} card={m.letter}/>:
       m.request?<Reply q={m.request} act={act} gold={town.gold} portrait onPlan={()=>visit("party","crew-requests")}/>:
       m.action?<button className="btn" onClick={()=>visit(m.action!.fold,m.action!.target)}>{m.action.label}</button>:null}
    </div>
    {earlier.length>0&&<details className="letter-history">
      <summary>More from {hero.name} · {earlier.length}</summary>
      {earlier.map(l=><ArchivedLetter key={JSON.stringify([l.id,l.text])} line={l}/>)}
    </details>}
  </article>;
}
