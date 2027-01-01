import {useMemo,useState} from "react";
import type {TownState} from "../../sim/town";
import {foodCapacity} from "../../sim/town/districts";
import {jobs} from "../../sim/town/localWork";
import {regionV1} from "../../sim/town/region";
import {answerDay,answerTrade,shortage,signTrade,splitCost,tradeBlock,type Agreement} from "../../sim/town/trade";
import {coverCost,freightCost,tradeQuote,type TradeQuote} from "../../sim/town/tradeRoute";
import {livelihoods,villages} from "../../sim/town/villages";
import {askConfirm} from "../Confirm";
import {ix} from "../game";
import type {Act} from "./shared";
import "./caravans.css";

type Props={town:TownState;act:Act};
const signed=(n:number)=>n>0?"+"+n:String(n);
const goods=(id:TradeQuote["goods"])=>id==="food"?"food":ix.item(id).name.toLowerCase();
const shifts=(sector:TradeQuote["sector"])=>jobs.filter(j=>j.demand===sector).map(j=>j.name).join(" and ");

function foodSpace(town:TownState,q:TradeQuote,delivered=0){
  if(q.goods!=="food"||delivered===q.wagons.length)return;
  const amount=q.wagons.slice(delivered).reduce((n,w)=>n+w.amount,0);
  const space=Math.max(0,foodCapacity(ix,town)-town.folk.food);
  const warning=space<amount;
  return {warning,text:"Room for "+space+" food now."+(warning?" Excess on arrival is lost.":"")};
}

function Charges({quote:q}:{quote:TradeQuote}){
  const freight=freightCost(q.influence),cover=q.covered?coverCost:0;
  return <div className="small">Cargo {q.cost-freight-cover} gold · Freight {freight} gold (local influence {signed(q.influence)}){cover>0&&" · Cover "+cover+" gold"}</div>;
}

function Loads({quote,record,day}:{quote:TradeQuote;record?:Agreement;day:number}){
  const d=record?.dispute;
  return <>{quote.wagons.map((w,i)=>{
    const receipt=record?.deliveries[i];
    const held=d?.due===w.due;
    return <div className="trade-wagon" key={w.left}>
      <strong>Caravan {i+1} · {w.amount} {goods(quote.goods)}</strong>
      <div>{!record||day<w.left?"Leaves":"Left"} day {w.left} · Due day {w.due}</div>
      <div className="small">{w.route}</div>
      {w.issue&&!held&&<div className={quote.covered?"small":"warn"}>{quote.covered?"Covered":"At risk"} · {w.issue}</div>}
      {receipt&&<div>Day {receipt.day} · Stored {receipt.stored}{receipt.overflow>0&&<span className="warn"> · {receipt.overflow} overflow</span>} · {quote.sector} prices {signed(receipt.change*5)} percentage points</div>}
    </div>;
  })}</>;
}

function Offer({town,act}:Props){
  const places=useMemo(()=>villages(regionV1(town.regionSeed)),[town.regionSeed]);
  const [id,select]=useState(places[0]!.site.id);
  const [coveredDay,cover]=useState<number>();
  const q=tradeQuote(ix,town,id,coveredDay===town.day);
  const risk=q.wagons.find(w=>w.issue);
  const food=foodSpace(town,q);
  const block=tradeBlock(town,q);
  const warning=risk&&!q.covered?"Without cover, a dispute on day "+risk.due+" delays this load for up to three days. "+q.sector+" prices can rise up to 20 percentage points. "+shifts(q.sector)+" shifts pause until delivery.":"";
  async function review(){
    const notes=q.wagons.map((w,i)=>"Caravan "+(i+1)+" · "+w.amount+" "+goods(q.goods)+" due day "+w.due);
    if(await askConfirm({
      message:"Prepay "+q.cost+" gold for two caravans from "+q.village+"? "+(town.gold-q.cost)+" gold will remain.",
      notes:[...notes,q.covered?"Cover included.":warning,food?.warning?food.text:""].filter(Boolean),ok:"Sign agreement"
    }))act(t=>t===town?signTrade(ix,t,q):t);
  }
  return <>
    <label>Village
      <select className="btn" value={id} onChange={e=>{select(e.target.value);cover(undefined);}}>
        {places.map(v=><option key={v.site.id} value={v.site.id}>{v.site.name} · {goods(livelihoods[v.kind].goods)}</option>)}
      </select>
    </label>
    <div aria-live="polite">
      <strong>{q.contact} · {q.village} · {q.cost} gold upfront</strong>
      <Charges quote={q}/>
      <Loads quote={q} day={town.day}/>
      {food&&<p className={food.warning?"warn":"small"}>{food.text}</p>}
    </div>
    {risk&&<label className="cover-option">
      <input type="checkbox" checked={q.covered} onChange={e=>cover(e.target.checked?town.day:undefined)}/>
      Add cover · {coverCost} gold
    </label>}
    {risk&&<p>{warning||"Cover is in the price. The carrier guarantees the due dates."}</p>}
    <p className="small">The village sends its own drivers. Only one agreement can run at a time. Deliveries ease demand for {q.sector}.</p>
    {block&&<p className="warn">{block}</p>}
    <button type="button" className="btn" disabled={!!block} onClick={review}>Review agreement</button>
  </>;
}

function Dispute({town,act,record}:Props&{record:Agreement}){
  const d=record.dispute!;
  const {village,sector}=record.quote;
  const pending=shortage(town)?.agreement===record;
  const split=pending&&answerDay(town,"split"),insist=pending&&answerDay(town,"insist");
  async function answer(choice:"split"|"insist"){
    const cost=choice==="split"?splitCost:0;
    const due=answerDay(town,choice);
    if(!due)return;
    if(await askConfirm({
      message:"Settle with the carrier from "+village+" for "+cost+" gold? The caravan will arrive on day "+due+" instead of day "+d.release+".",
      notes:["This decision is final. Missed shifts earn no back pay."],ok:cost?"Pay "+cost+" gold":"Insist on terms"
    }))act(t=>t===town?answerTrade(t,choice):t);
  }
  return <section className="trade-dispute">
    <strong>{pending?"Delayed until day "+d.release:"Delay resolved on day "+d.release}</strong>
    <div>{record.quote.wagons.find(w=>w.due===d.due)?.issue}</div>
    <div>{d.answer?"Day "+d.answered+" · "+(d.answer==="split"?"Paid "+splitCost+" gold to split the cost":"Insisted on the signed terms at no cost"):
      pending?"Wait at no cost for the carrier to settle.":"Carrier settled at no cost."}</div>
    <div>Day {d.due} · {sector} prices {signed(d.change*5)} percentage points</div>
    <div>{d.missed} missed {d.missed===1?"shift":"shifts"} · {d.lost} gold in lost fees</div>
    {d.shifts.length>0&&<details>
      <summary>Missed household shifts</summary>
      {d.shifts.map((s,i)=><p key={i}>Day {s.day} · {s.worker} · {s.job}{town.homes?.[s.home]?.address&&" at "+town.homes[s.home]!.address} · {s.fee} gold lost</p>)}
    </details>}
    {pending&&<p>{shifts(sector)} shifts pause until arrival. No back pay.</p>}
    {split&&<>
      <button type="button" className="btn" disabled={town.gold<splitCost} onClick={()=>answer("split")}>Split the cost · {splitCost} gold</button>
      <div className="small">Arrives day {split}{town.gold<splitCost&&" · Not enough gold"}</div>
      {insist&&<>
        <button type="button" className="btn" onClick={()=>answer("insist")}>Insist on terms</button>
        <div className="small">Arrives day {insist} · Free</div>
      </>}
    </>}
  </section>;
}

function RecordCard({record,town,act}:Props&{record:Agreement}){
  const q=record.quote;
  const food=foodSpace(town,q,record.deliveries.length);
  return <>
    <strong>{q.contact} · {q.village} · Signed day {q.signed}</strong>
    <div>{q.cost} gold prepaid · {q.sector} market</div>
    <Charges quote={q}/>
    {food&&<p className={food.warning?"warn":"small"}>{food.text}</p>}
    {record.dispute&&<Dispute town={town} act={act} record={record}/>}
    <Loads quote={q} record={record} day={town.day}/>
  </>;
}

export function Caravans({town,act}:Props){
  const {active,history=[]}=town.trade??{};
  const held=shortage(town);
  const next=active?.quote.wagons[active.deliveries.length];
  const summary=held?held.agreement.quote.village+" · "+held.agreement.quote.sector+" delayed until day "+held.dispute.release:
    active&&next?active.quote.village+" · Next caravan due day "+next.due:"Choose a village";
  return <details className="guild-plan trade-agreements">
    <summary>Trade agreements · <span className={held?"warn":undefined}>{summary}</span></summary>
    {active?<RecordCard record={active} town={town} act={act}/>:<Offer town={town} act={act}/>}
    {history.length>0&&<section className="trade-history">
      <strong>Recent agreements</strong>
      {history.map(a=><details key={a.quote.signed}>
        <summary>{a.quote.village} · Signed day {a.quote.signed} · {a.quote.cost} gold</summary>
        <RecordCard record={a} town={town} act={act}/>
      </details>)}
    </section>}
  </details>;
}
