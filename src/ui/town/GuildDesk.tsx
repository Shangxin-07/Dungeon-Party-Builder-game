import { Badge } from "./Alignment";
import { answerRaise, awaySet, openPosts, postFolk, owedTotal, postWorkers, raiseWords, retainerBill, type TownState } from "../../sim/town";
import { Portrait } from "../art/Portrait";
import { showFold } from "../Fold";
import { ix } from "../game";
import type { Act } from "./shared";

export function GuildDesk({ town, act, reportsOnly }: { reportsOnly?:boolean; town: TownState; act: Act }) {
  const away=awaySet(town);
  const home=town.roster.filter(h=>!away.has(h.id));
  const raises=home.filter(h=>h.raiseAsk);
  const levels=home.filter(h=>h.levelUps.length);
  const reports=town.lossReports??[];
  const bill=retainerBill(ix,town);
  const posts=openPosts(ix,town).filter(p=>town.posts[p.id]?.length||postFolk(ix,town,p.id,away));
  return <>
    {reports.filter(r=>!r.read).map(r=><section className="guild-plan" key={r.id} aria-label="Casualty report">
      <strong className="warn">Day {r.day} · {r.party} · Casualty report</strong>
      <div style={{display:"flex",flexWrap:"wrap",gap:12}}>
        {r.people.map(h=><div key={h.id}><Portrait hero={h} size={44}/> {h.name} <Badge hero={h}/> · {h.resolved??h.state}</div>)}
      </div>
      <p>{r.account}</p>
      {r.people.some(p=>!p.resolved&&p.state!=="dead")&&town.sites.some(s=>!s.outing)&&<button onClick={()=>showFold("lost","lost-heading")}>Plan a search</button>}
      {town.bodies.some(b=>r.people.some(p=>!p.resolved&&p.id===b.hero.id))&&<button onClick={()=>showFold("fallen","fallen-heading")}>Raise or bury</button>}
      <button onClick={()=>act(t=>({...t,lossReports:t.lossReports?.map(x=>x.id===r.id?{...x,read:true}:x)}))}>Acknowledge</button>
    </section>)}
    {!reportsOnly&&<div className="guild-plan small">
      <button className="link" onClick={()=>showFold("posts","posts-heading")}>Posts · {posts.length?posts.map(p=>
        p.name+" "+(postWorkers(ix,town,p.id,away).length+postFolk(ix,town,p.id,away))+"/"+((town.posts[p.id]?.length??0)+postFolk(ix,town,p.id,away))).join(" · "):"unassigned"}</button>
      {!!levels.length&&<> · <button className="link" onClick={()=>showFold("roster","review-upgrades")}>Review all level-ups ({levels.length})</button>{" "}{levels.map(h=><button className="link" key={h.id}
        onClick={()=>showFold("roster","level-up-"+h.id)}>{h.name} (L{h.level})</button>)}</>}
      <details id="payroll" open={raises.length>0||undefined}>
        <summary>Payroll · {bill} gold/day · {owedTotal(town)} owed · {raises.length} raise request{raises.length===1?"":"s"}</summary>
        {raises.map(h=><div key={h.id}>{h.name} wants {raiseWords(h.raiseAsk!)}.{" "}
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
    </div>}
  </>;
}
