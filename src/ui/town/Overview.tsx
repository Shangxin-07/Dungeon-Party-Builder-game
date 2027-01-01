import {chapterBudget} from "../../sim/town/chapterBudget";
import {businesses} from "../../sim/town/localWork";
import {RoadLog} from "./Overland";
import {StationNotices} from "./Foothold";
import {promptToday} from "../tutorial/mail";
import {Moment} from "../art/Moment";
import {serviceNotice} from "../../sim/town/settlement";
import { awaySet } from "../../sim/town";
import { captive } from "../../sim/town/breach";
import { OpeningDay } from "./map/Opening";
import { TownMap } from "./TownMap";
import type { TownState } from "../../sim/town";
import { Portrait } from "../art/Portrait";
import { showFold } from "../Fold";
import { ix } from "../game";
import { deadline } from "../tutorial/conversations";
import { mailbox, speakerName } from "../tutorial/mail";
import { openInbox } from "../tutorial/Inbox";
import { Badge, Mix } from "./Alignment";
import { awayLine } from "./Away";
import { crewReadiness, formationRisk, rescueTiming, staffing } from "./overviewStatus";
import { shardHonours, casualties, reportLine, type SaleChoices } from "./casualties";
import { filedReadiness } from "./advice";
import type { Need } from "./needs";
import {delegationStatus} from "./Delegation";
import { ServicesLink } from "./Recovery";
import { tripKey } from "./shared";
import "./overview.css";
import { LAYOUT_KEYS, useStoredChoice } from "../stored";

const destinations = [
  ["Guild Hall","party","hall"],["Mine","pit","mine"],
  ["Defences","pit","wall","wall-plan"],["Blacksmith","buildings","smith","building-blacksmith"],
] as const;

export function Crews({town,onCrews}:{town:TownState;onCrews?:()=>void}) {
  return <section className="filed-crews" aria-label="Crews">
    {town.parties.map((p,slot)=>{
      const {heroes,out,why,issues}=filedReadiness(ix,town,slot);
      const risk=out?"":formationRisk(heroes,town.orders.mission==="rescue");
      const trip=out&&awayLine(town,out);
      const gap=!heroes.length||heroes.length<p.heroes.length||p.former?.some(f=>!f.replacement);
      const warning=why||risk||issues[0]||(gap?"Vacancy · review crew":"");
      const mission=town.orders.rescue?(town.orders.mission==="rescue"?"Rescue":"Recovery")+" orders · ":"";
      const status=trip?.text||mission+(warning||(mission?"Review search":"Ready · floor "+p.orders.targetFloor));
      return <button key={slot} data-crew={slot} onClick={()=>out?showFold("away","outing-"+out.id):
        showFold("parties-on-file","filed-"+slot)}>
        <span className="crew-heading">
          <strong>{p.name}</strong>
          <span className="crew-link">{out?"Follow trip":"Review crew"} →</span>
        </span>
        <span className={"crew-status "+(trip?trip.tone??"away":warning?"warn":"good")}>
          <span aria-hidden="true">{trip?trip.tone?"!":"↓":warning?"!":"✓"}</span> {status}
        </span>
        {!out&&<>{" "}<span className="crew-check">{crewReadiness(ix,town,slot,heroes)}</span></>}
        {why&&risk&&<span className="warn">{risk}</span>}
        <span className="portraits">{heroes.map(h=><span key={h.id}>
          <Portrait hero={h} size={42}/>{h.name}<Badge hero={h} mini/>
        </span>)}</span>
        <Mix heroes={heroes}/>
      </button>;
    })}
    {!town.parties.length&&<button onClick={()=>town.roster.length?onCrews?onCrews():showFold("party","party-heading"):showFold("recruits","recruits-heading")}>
      {town.roster.length?"Build your first crew":"Hire your first adventurers"} →</button>}
  </section>;
}

export function Overview({picked,town,needs,read,onCrews}:{picked?:SaleChoices;town:TownState;onCrews?:()=>void;needs:Need[];read:(id?:string)=>void}) {
  const [picture,setPicture]=useStoredChoice<"show"|"hide">(LAYOUT_KEYS.valley,s=>s==="show"||s==="hide","show");
  const {tasks,paused,unread}=mailbox(ix,town);
  const visible=tasks.filter(d=>promptToday(town,d.m));
  const letter=visible.find(d=>d.m.leave?.kind==="family")??
    visible.find(d=>!d.m.id.startsWith("offers-")||d.m.id.startsWith("offers-soon-"))??visible[0];
  const away=awaySet(town);
  const absent=town.roster.filter(h=>away.has(h.id)).length;
  function jump(selector:string) {
    const target=document.querySelector<HTMLElement>(".living-town "+selector);
    if(!target)return;
    if(target.parentElement instanceof HTMLDetailsElement)target.parentElement.open=true;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:"start"});
  }
  const {shops,posts}=staffing(ix,town);
  const smith=shops.find(s=>s.id==="blacksmith"&&s.paused);
  const rescue=town.sites.flatMap(site=>{
    const timing=!site.visitor&&rescueTiming(town,site);
    return timing?[{...timing,site}]:[];
  }).sort((a,b)=>a.first-b.first);
  const budget=town.afterStone?.finish?chapterBudget(ix,town,0,7):undefined;
  const recent=town.economy?.filter(r=>r.day>=town.day-7&&r.day<town.day)??[];
  const earned=recent.reduce((n,r)=>n+r.orders,0);
  const idle=budget&&budget.taxes+earned<budget.wages+budget.upkeep&&businesses(town).filter(b=>b.active&&!b.shop.order).length;
  const missing=captive(town);
  const volunteers=town.roster.filter(h=>missing?.person.connections.includes(h.id)&&!away.has(h.id)&&!h.porter&&h.condition==="ok"&&!h.injuries.length);
  const veteran=serviceNotice(town);
  const reports=town.trips.filter(t=>t.back===town.day).sort((a,b)=>Number(!!casualties(b))-Number(!!casualties(a)));
  const orders=needs.filter(n=>(n.key!=="losses"||!reports.length)&&(n.key!=="lost"||!rescue.length))
    .sort((a,b)=>Number(b.tone==="warn")-Number(a.tone==="warn"));
  return <div className="living-town">
    <div className={"town-scene "+picture}>
      <button className="scene-toggle" aria-expanded={picture==="show"} aria-controls="town-drawing"
        onClick={()=>setPicture(picture==="show"?"hide":"show")}>
        {picture==="show"?"Hide map":"Show map"}
      </button>
      <TownMap town={town} inline hideDrawing={picture==="hide"}/>
      <div className="valley" id="valley">
      {destinations.filter(([, ,style])=>style!=="wall"||town.dungeon.hearts.emberstone?.way?.id!=="mended").map(([label,fold,style,target])=>
        <button key={style} className={style} onClick={()=>style==="hall"&&onCrews?onCrews():style==="smith"&&smith?showFold("workshops","bench-blacksmith"):showFold(fold,target??fold+"-heading")}>{label}
          {style==="smith"&&smith&&<strong className="warn crew-check">Paused</strong>}</button>)}
    </div></div>
    <section className="orders-desk">
      <h2>Morning orders</h2>
      <StationNotices town={town}/>
      {!!idle&&budget&&<button onClick={()=>showFold("accounts","household-businesses")}>
        <strong>Put idle heroes to work · {idle} open {idle===1?"business":"businesses"}</strong>
        <span>Seven nights at home cost {budget.wages+budget.upkeep} gold in wages and upkeep. Taxes cover {budget.taxes}. Assign daily workers in Accounts →</span>
      </button>}
      <nav className="town-jumps" aria-label="Jump within Town">
        <button onClick={()=>jump(".filed-crews button")}>Crews <span>{town.roster.length-absent} home · {absent} away</span></button>
        <button onClick={()=>jump(".map-directory summary")}>Directory</button>
        <button onClick={()=>jump(".town-links summary")}>Staffing</button>
        <button onClick={()=>jump(".town-links > button")}>Shortcuts</button>
      </nav>
      <OpeningDay town={town}/>
      {missing&&<button onClick={()=>showFold("party","party-heading")}>
        <strong className="warn">Rescue {missing.person.name} · {town.day-missing.day} nights missing</strong>
        <span>Floor 1 · defeat a monster and return safely. {volunteers.length>0&&"Volunteering · "+volunteers.map(h=>h.name).join(", ")} Prepare →</span>
      </button>}
      {town.damaged.map(id=><button key={id} onClick={()=>showFold("buildings","building-"+id)}>
        <strong className="warn">{ix.building(id).name} offline</strong> · Review repairs →
      </button>)}
      {rescue.map(r=><button key={r.site.id} onClick={()=>showFold("lost","site-"+r.site.id)}>
        <strong className="warn">Rescue · floor {r.site.floor}</strong> · {r.text} →</button>)}
      {letter&&<button className="letter" onClick={()=>read(letter.m.id)}>
        <span className="letter-head">
          {letter.m.hero&&<Portrait hero={letter.m.hero} size={44}/>}
          <strong>{speakerName(town,letter.m)}</strong>
          {letter.m.hero&&<Badge hero={letter.m.hero}/>}
          <span className="letter-date" data-immediate={letter.due!==undefined?letter.due<=town.day:letter.m.priority==="urgent"}>
            {deadline(town.day,letter)}
          </span>
        </span>
        <span className="letter-subject">{letter.m.title} <span aria-hidden="true">→</span></span>
      </button>}
      <div className="desk-actions">
        <button onClick={()=>openInbox()}>Decisions ({tasks.length}){paused.length>0&&" · "+paused.length+" paused"}</button>
        <button onClick={()=>openInbox("Stories")}>Stories ({unread.length} new)</button>
      </div>
      {shops.filter(s=>s.paused).map(s=><button key={s.id} onClick={()=>showFold("workshops","bench-"+s.id)}>
        <strong className="warn">{s.name} · Paused</strong> · {s.job&&s.job+" · "}{s.status} →</button>)}
      {reports.length>1&&<strong>{reports.length} expedition reports today · shared haul</strong>}
      {reports.map(t=><button key={tripKey(t)} onClick={()=>showFold("back","trip-"+tripKey(t))}>
        <strong className={casualties(t)?"warn":""}>{t.name || "Expedition"}</strong> · {reportLine(t,town,picked)} · Read report →
        {shardHonours(t).map(s=><span className="shard-honour" key={s.id}><strong><Moment kind="honour"/>{s.title}</strong><small>{s.detail}</small></span>)}
        {reports.length>1&&<small className="report-names">{t.party.map(h=>h.name).join(", ")}</small>}</button>)}
      {veteran&&<button onClick={()=>showFold("roster","retirement")}>
        <strong>{veteran.h.name} · {veteran.role} ambition</strong> · {veteran.left>0?veteran.left+(veteran.left===1?" trip":" trips")+" to retirement target":"Retirement target reached"} · Review service →
      </button>}
      {orders.slice(0,3).map(n=><button key={n.key} onClick={()=>showFold(n.fold,n.target)}>
        <strong className={n.tone}>{n.short}</strong> · {n.go} →</button>)}
      {orders.length>3&&<button onClick={()=>showFold("needs","needs-heading")}>All notices ({needs.length}) →</button>}
      <RoadLog town={town} morning/>
      <button className="advisor-visit" onClick={()=>read()}>Visit the advisor →</button>
    </section>
    <Crews town={town} onCrews={onCrews}/>
    <nav className="town-links" aria-label="Town shortcuts">
      <details className="duty-list">
        <summary>Staffing · {posts.reduce((n,p)=>n+p.working,0)} on posts · Workshops running · {shops.filter(s=>s.job&&!s.paused).length}</summary>
        <div>{posts.map(p=><button key={p.id} onClick={()=>showFold("posts","post-"+p.id)}>
          {p.name} · {p.working}/{p.slots}{p.names&&" · "+p.names} →</button>)}
        {shops.map(s=><button key={s.id} onClick={()=>showFold("workshops","bench-"+s.id)}>
          {s.name} · {s.paused&&<strong className="warn">Paused · </strong>}{s.job&&s.job+" · "}{s.status} →</button>)}</div>
      </details>
      {onCrews&&town.parties.length>1&&<button onClick={onCrews}>Review rotation →</button>}
      <ServicesLink town={town}/>
      <button onClick={()=>showFold("delegation","delegation-heading")}>Delegation · {delegationStatus(town)}</button>
      {[["Town map","townmap"],["Buildings","buildings"],["Posts","posts"],["Workshops","workshops"],
        ["Market","market"],["Research","research"],["Townsfolk","folk"],["Recruits","recruits"],...(town.trips.length||town.haul.length?[["Reports","back"]]:[]),
        ["Accounts","accounts"],["Memorial","memorial"]].map(([label,id])=>
          <button key={id} onClick={()=>showFold(id!,id==="back"?"debrief-heading":id+"-heading")}>{label}</button>)}
    </nav>
  </div>;
}
