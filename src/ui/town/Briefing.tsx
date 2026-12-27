import {Moment} from "../art/Moment";
import { useMemo } from "react";
import { mailbox } from "../tutorial/mail";
import { openInbox } from "../tutorial/Inbox";
import { deadline } from "../tutorial/conversations";
import { ix } from "../game";
import { stalledWorkshops } from "../../sim/town/workshops";
import type { TownState } from "../../sim/town";
import { pending } from "../../sim/town/companions";
import { showFold } from "../Fold";
import { tripKey } from "./shared";
import { shardHonours, reportLine, type SaleChoices } from "./casualties";
import type { Need } from "./needs";

export function Briefing({picked,town,needs,risk,embedded}:{embedded?:boolean;picked?:SaleChoices;town:TownState;needs:Need[];risk?:string}) {
  const trips=town.trips.filter(t=>t.back===town.day);
  const promises=town.companions.requests.filter(q=>pending(q) && (q.state==="apart"||q.state==="accepted"));
  const deadlines=useMemo(()=>mailbox(ix,town).tasks
    .filter(x=>x.due!==undefined && x.due<=town.day+1),[town]);
  const today=deadlines.filter(x=>(x.due??Infinity)<=town.day).length;
  const stalled=embedded?[]:stalledWorkshops(ix,town);
  const important=needs.filter(n=>n.key.startsWith("outing:")||["lost","bodies","losses","offers","damaged","idle","raises","levelups","restock","haul"].includes(n.key));
  const group=(keys:string[])=>important.filter(n=>keys.includes(n.key)||(keys.includes("outing")&&n.key.startsWith("outing:")));
  const section=(title:string,items:Need[])=>items.length>0 && <div><strong>{title}</strong>
    {items.map(n=><button className="link" key={n.key} onClick={()=>showFold(n.fold,n.target)}>{n.text}</button>)}</div>;
  if (!trips.length && !promises.length && !risk && !important.length && !deadlines.length && !stalled.length) return null;
  return <details className="briefing small" key={town.day}>
    <summary>Morning briefing · day {town.day}{!!stalled.length && <strong className="warn"> · Work paused · {stalled.map(id=>ix.building(id).name).join(", ")}</strong>}{today>0 && <strong className="warn"> · {today} due today</strong>}{deadlines.length>today && " · "+(deadlines.length-today)+" due tomorrow"} {trips.length?" · "+trips.length+" trip report"+(trips.length===1?"":"s"):""}
      {promises.length?" · "+promises.length+" promise"+(promises.length===1?"":"s"):""}</summary>
    {risk && <button className="link" onClick={()=>showFold("pit","wall-plan")}>{risk}</button>}
    {section("Safety",group(["lost","bodies","losses","outing"]))}
    {deadlines.length>0 && <button className="link" onClick={()=>openInbox()}>
      Review decisions · {deadlines.map(d=>deadline(town.day,d)+" — "+d.m.title).join(" · ")}
    </button>}
    {section("Crew and supplies",group(["raises","levelups","restock","haul"]))}
    {trips.map(t=><button key={t.seed+":"+(t.account?.by??"")} className="link" onClick={()=>showFold("back","trip-"+tripKey(t))}>
      {t.name??"Party"} · {reportLine(t,town,picked)}{shardHonours(t).map(s=><strong key={s.id}> · <Moment kind="honour"/>{s.title}</strong>)}</button>)}
    {promises.map(q=><button className="link" key={q.id} onClick={()=>showFold("party","crew-requests")}>
      {town.roster.find(h=>h.id===q.who)?.name??"Companion"} + {q.name} · {q.state==="apart"?"repair by day "+q.deadline:"next trip"}{q.target?" · floor "+q.target+"+":""}</button>)}
    {section("Town",group(["offers","damaged","idle"]))}
    {stalled.map(id=><button key={id} className="link" onClick={()=>showFold("workshops","bench-"+id)}>
      {ix.building(id).name} · production paused · review staffing
    </button>)}
  </details>;
}
