import {currentTerm,rates,titles} from "../../sim/town/bylaws";
import {workHold} from "../../sim/town/trade";
import {useState} from "react";
import type {TownState} from "../../sim/town";
import {workerIndex,businesses,fee,jobs,localOrder} from "../../sim/town/localWork";
import type {Act} from "./shared";

type Props={town:TownState;act:Act};
function Shop({town,act,row,eligibleFor,pay}:Props&{pay:ReturnType<typeof rates>;eligibleFor:ReturnType<typeof workerIndex>["eligible"];row:ReturnType<typeof businesses>[number]}){
  const {shop,owner,active}=row;
  const {home,order,last}=shop;
  const [job,setJob]=useState(order?.job??0);
  const worker=town.roster.find(h=>h.id===order?.hero);
  const delay=order&&workHold(town,jobs[order.job]!.demand);
  const selected=workHold(town,jobs[job]!.demand);
  const ready=order&&active&&worker&&eligibleFor(worker,home,order.job);
  const title=owner?owner.name+" · "+owner.life.trade:"Closed business";
  const eligible=town.roster.filter(h=>eligibleFor(h,home,job));
  return <details>
    <summary>{title} · {order?(delay?"Waiting for "+delay.agreement.quote.village:ready?worker.name+" +"+(fee(worker,order.job)-pay.cut)+" gold":"Paused"):active?"Open":"Closed"}</summary>
    <p>{town.homes?.[home]?.address} · Till {shop.till} · Household savings {shop.savings} · {shop.shifts} shifts</p>
    {last&&<p>Day {last.day} · {last.worker} · {jobs[last.job]!.name} · {last.fee} gold to guild</p>}
    {order&&<p>{jobs[order.job]!.name} · {worker?.name??"Former hero"} {delay&&<span className="warn">· Waiting for {delay.agreement.quote.sector} from {delay.agreement.quote.village}. No pay until day {delay.dispute.release}. The assignment stays in place.</span>}
      {!ready&&"· No pay until both parties are available."}{" "}
      <button className="btn" onClick={()=>act(t=>localOrder(t,home))}>End assignment</button></p>}
    {active&&<>
      <label>Work <select className="btn" value={job} onChange={e=>{
        const next=Number(e.target.value);
        setJob(next);
        if(worker&&eligibleFor(worker,home,next))act(t=>localOrder(t,home,worker.id,next));
      }}>
        {jobs.map((j,i)=><option key={j.name} value={i}>{j.name} · {j.stat} 10+</option>)}
      </select></label>
      <p>{jobs[job]!.client} · {jobs[job]!.task} · +{pay.demand} {jobs[job]!.demand} demand tomorrow per shift</p>
      {selected&&selected.dispute!==delay?.dispute&&<p className="warn">{jobs[job]!.name} shifts wait for {selected.agreement.quote.village} until day {selected.dispute.release}.</p>}
      {order&&job!==order.job&&<p className="warn">Choose a qualified replacement to switch work. The existing order is still active.</p>}
      <label>Daily worker <select style={{maxWidth:"100%"}} className="btn" value={order?.job===job&&ready?worker.id:""}
        onChange={e=>act(t=>localOrder(t,home,e.target.value,job))}>
        <option value="" disabled>{eligible.length?"Choose a hero":"Nobody available"}</option>
        {eligible.map(h=><option key={h.id} value={h.id}>{h.name} · +{fee(h,job)-pay.cut} gold</option>)}
      </select></label>
    </>}
  </details>;
}

export function LocalWork({town,act}:Props){
  const rows=businesses(town);
  if(!town.afterStone?.finish)return null;
  const {eligible}=workerIndex(town);
  const term=currentTerm(town);
  const pay=rates(term?.choice);
  return <details className="guild-plan">
    <summary id="household-businesses">Household businesses · {rows.filter(r=>r.shop.order).length} assigned</summary>
    {term&&term.choice!=="decline"&&<p><strong>{titles[term.choice]}</strong> · Through night {term.until-1}. The guild fees shown include the law’s effects.</p>}
    <p>Choose one hero per household. On each completed shift the customer pays the guild fee shown below, plus {4+pay.cut} gold. The hero gets {pay.tip}, the family saves {pay.savings} and the till keeps 1.{pay.supplies>0&&" The remaining "+pay.supplies+" gold buys shared supplies."}</p>
    <p>Choosing a worker starts or replaces a daily assignment. Expeditions, leave, injuries and other town duties take priority. Missed shifts earn nothing.</p>
    {!rows.length&&<p>No local adult households available.</p>}
    {rows.map(row=><Shop pay={pay} eligibleFor={eligible} key={row.shop.home} row={row} town={town} act={act}/>)}
  </details>;
}
