import type { TownState } from "../../sim/town";
import { Portrait } from "../art/Portrait";
import { showFold } from "../Fold";
import { ix } from "../game";
import { deadline } from "../tutorial/conversations";
import { mailbox } from "../tutorial/mail";
import { openInbox } from "../tutorial/Inbox";
import { Badge, Mix } from "./Alignment";
import { filedReadiness } from "./advice";
import type { Need } from "./needs";
import { ServicesLink } from "./Recovery";
import { tripKey } from "./shared";
import "./overview.css";
import { LAYOUT_KEYS, useStoredChoice } from "../stored";

const destinations = [
  ["Guild Hall","party","hall"],["Mine","pit","mine"],
  ["Defences","pit","wall","wall-plan"],["Blacksmith","buildings","smith","building-blacksmith"],
] as const;

function Crews({town}:{town:TownState}) {
  return <section className="filed-crews" aria-label="Crews">
    {town.parties.map((p,slot)=>{
      const {heroes,out,why,issues}=filedReadiness(ix,town,slot);
      const status=why || issues[0] || (!heroes.length || p.former?.some(f=>!f.replacement)
        ? "Vacancy · review crew" : "Ready · floor "+p.orders.targetFloor);
      return <button key={slot} onClick={()=>out?showFold("away","outing-"+out.id):
        showFold("parties-on-file","filed-"+slot)}>
        <span><strong>{p.name}</strong> · {status}</span>
        <span className="portraits">{heroes.map(h=><span key={h.id}>
          <Portrait hero={h} size={42}/><Badge hero={h} mini/>{h.name}
        </span>)}</span>
        <Mix heroes={heroes}/>
      </button>;
    })}
    {!town.parties.length&&<button onClick={()=>town.roster.length?showFold("party","party-heading"):showFold("recruits","recruits-heading")}>
      {town.roster.length?"Build your first crew":"Hire your first adventurers"} →</button>}
  </section>;
}

export function Overview({town,needs,read}:{town:TownState;needs:Need[];read:(id?:string)=>void}) {
  const [picture,setPicture]=useStoredChoice<"show"|"hide">(LAYOUT_KEYS.valley,s=>s==="show"||s==="hide","show");
  const {tasks,paused,unread}=mailbox(ix,town);
  const letter=tasks[0];
  const reports=town.trips.filter(t=>t.back===town.day);
  const orders=needs.filter(n=>n.fold!=="back"||!reports.length)
    .sort((a,b)=>Number(b.tone==="warn")-Number(a.tone==="warn"));
  return <div className="living-town">
    <div className={"town-scene "+picture}>
      <button className="scene-toggle" aria-expanded={picture==="show"} aria-controls="valley"
        onClick={()=>setPicture(picture==="show"?"hide":"show")}>
        {picture==="show"?"Hide illustration":"Show illustration"}
      </button>
      <div className="valley" id="valley">
      {destinations.map(([label,fold,style,target])=>
        <button key={style} className={style} onClick={()=>showFold(fold,target??fold+"-heading")}>{label}</button>)}
    </div></div>
    <section className="orders-desk">
      <h2>Morning orders</h2>
      {reports.map(t=><button key={tripKey(t)} onClick={()=>showFold("back","trip-"+tripKey(t))}>
        {t.name || "Expedition"} · Read return report →</button>)}
      {orders.slice(0,3).map(n=><button key={n.key} onClick={()=>showFold(n.fold,n.target)}>
        <strong className={n.tone}>{n.short}</strong> · {n.go} →</button>)}
      {orders.length>3&&<button onClick={()=>showFold("needs","needs-heading")}>All notices ({needs.length}) →</button>}
      {letter&&<button className="letter" onClick={()=>read(letter.m.id)}>
        {letter.m.hero&&<><Portrait hero={letter.m.hero} size={44}/><strong>{letter.m.hero.name}</strong> <Badge hero={letter.m.hero}/></>}
        <span>{letter.m.title} · {deadline(town.day,letter)} →</span>
      </button>}
      <button onClick={()=>openInbox()}>Decisions ({tasks.length}){paused.length>0&&" · "+paused.length+" paused"} →</button>
      <button onClick={()=>openInbox("Stories")}>Stories ({unread.length} new) →</button>
      <button onClick={()=>read()}>Visit the advisor →</button>
    </section>
    <Crews town={town}/>
    <nav className="town-links" aria-label="Town shortcuts">
      <ServicesLink town={town}/>
      {[["Town map","townmap"],["Buildings","buildings"],["Posts","posts"],["Workshops","workshops"],
        ["Market","market"],["Research","research"],["Townsfolk","folk"],["Recruits","recruits"],...(town.trips.length||town.haul.length?[["Reports","back"]]:[]),
        ["Accounts","accounts"]].map(([label,id])=>
          <button key={id} onClick={()=>showFold(id!,id==="back"?"debrief-heading":id+"-heading")}>{label}</button>)}
    </nav>
  </div>;
}
