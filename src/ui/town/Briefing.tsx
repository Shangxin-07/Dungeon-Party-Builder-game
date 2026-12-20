import type { TownState } from "../../sim/town";
import { pending } from "../../sim/town/companions";
import { showFold } from "../Fold";
import { tripKey } from "./shared";
import { casualties } from "./casualties";
import type { Need } from "./needs";

export function Briefing({town,needs,risk}:{town:TownState;needs:Need[];risk?:string}) {
  const trips=town.trips.filter(t=>t.back===town.day);
  const promises=town.companions.requests.filter(q=>pending(q) && (q.state==="apart"||q.state==="accepted"));
  const important=needs.filter(n=>n.key.startsWith("outing:")||["lost","bodies","offers","damaged","idle"].includes(n.key));
  if (!trips.length && !promises.length && !risk && !important.length) return null;
  return <details className="briefing small" key={town.day}>
    <summary>Morning briefing · day {town.day} {trips.length?" · "+trips.length+" trip report"+(trips.length===1?"":"s"):""}
      {promises.length?" · "+promises.length+" promise"+(promises.length===1?"":"s"):""}</summary>
    {risk && <button className="link" onClick={()=>showFold("pit","wall-plan")}>{risk}</button>}
    {trips.map(t=><button key={t.seed+":"+(t.account?.by??"")} className="link" onClick={()=>showFold("back","trip-"+tripKey(t))}>
      {t.name??"Party"} · {casualties(t)|| (t.account?"partial account":"floor "+t.result.deepestFloor+" · "+t.result.outcome)}</button>)}
    {promises.map(q=><button className="link" key={q.id} onClick={()=>showFold("party","crew-requests")}>
      {town.roster.find(h=>h.id===q.who)?.name??"Companion"} + {q.name} · {q.state==="apart"?"repair by day "+q.deadline:"next trip"}{q.target?" · floor "+q.target+"+":""}</button>)}
    {important.map(n=><button className="link" key={n.key} onClick={()=>showFold(n.fold,n.target)}>{n.text}</button>)}
  </details>;
}
