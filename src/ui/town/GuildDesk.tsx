import {acknowledge} from "./Morning";
import { answerRaise, awaySet, openPosts, postFolk, owedTotal, postWorkers, raiseWords, retainerBill, type TownState } from "../../sim/town";
import { showFold } from "../Fold";
import { ix } from "../game";
import type { Act } from "./shared";

export function GuildDesk({ town, act, reportsOnly, adminOnly }: { adminOnly?:boolean; reportsOnly?:boolean; town: TownState; act: Act }) {
  const reports=town.lossReports??[];
  const notices=adminOnly?null:<>
    {reports.filter(r=>!r.read).map(r=><details key={r.id} className="guild-plan">
      <summary>{r.party} · {r.people.map(h=>h.name+" ("+(h.resolved??h.state)+")").join(", ")}</summary>
      <p>{r.account}</p>
      <button className="btn" onClick={()=>act(t=>acknowledge(t,r.id))}>Acknowledge</button>
    </details>)}
  </>;
  if(reportsOnly)return notices;
  const away=awaySet(town);
  const home=town.roster.filter(h=>!away.has(h.id));
  const raises=home.filter(h=>h.raiseAsk);
  const levels=home.filter(h=>h.levelUps.length);
  const bill=retainerBill(ix,town);
  const posts=openPosts(ix,town).filter(p=>town.posts[p.id]?.length||postFolk(ix,town,p.id,away));
  return <>
    {notices}
    <div className="guild-plan small guild-admin">
      <button className="link" onClick={()=>showFold("posts","posts-heading")}>Posts · {posts.length?posts.map(p=>
        p.name+" "+(postWorkers(ix,town,p.id,away).length+postFolk(ix,town,p.id,away))+"/"+((town.posts[p.id]?.length??0)+postFolk(ix,town,p.id,away))).join(" · "):"unassigned"}</button>
      {!!levels.length&&<><button className="link" onClick={()=>showFold("roster","review-upgrades")}>Review all level-ups ({levels.length})</button>{" "}<details><summary>By hero</summary>{levels.map(h=><button className="link" key={h.id}
        onClick={()=>showFold("roster","level-up-"+h.id)}>{h.name} (L{h.level})</button>)}</details></>}
      <details id="payroll" open={raises.length>0||undefined}>
        <summary>Payroll · {bill} gold/day · {owedTotal(town)} owed · {raises.length} raise request{raises.length===1?"":"s"}</summary>
        <button className="link" onClick={()=>showFold("accounts","accounts-heading")}>Check payroll cover and cash flow →</button>
        {raises.map(h=><div key={h.id}>{h.name} wants {raiseWords(h.raiseAsk!)}. {h.raiseAsk?.deferred&&"Inbox queued · deadline paused. "}{" "}
          <button onClick={()=>act(t=>answerRaise(ix,t,h.id,true))}>Grant</button>
          <button onClick={()=>act(t=>answerRaise(ix,t,h.id,false))}>Refuse</button></div>)}
        <label>Protect from automatic kit and supply purchases{" "}
          <select value={town.reserveDays??0} onChange={e=>act(t=>({...t,reserveDays:Number(e.target.value)}))}>
            <option value={0}>No reserve</option>
            {[1,2,3].map(n=><option key={n} value={n}>{n} days + debt · {bill*n+owedTotal(town)} gold</option>)}
          </select>
        </label>
      </details>
      {!!reports.length&&<details><summary>Casualty records</summary>{reports.map(r=><p key={r.id}>
        Day {r.day} · {r.party} · {r.people.map(h=>h.name+" ("+h.state+")").join(", ")} · {r.account}</p>)}</details>}
    </div>
  </>;
}
