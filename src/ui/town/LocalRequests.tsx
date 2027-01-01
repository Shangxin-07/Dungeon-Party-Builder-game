import {influence,type LocalChoice,type LocalPlan} from "../../sim/town/localTies";
import type {previewOverland} from "../../sim/town/overland";
import {villageStory,villageVoices} from "../../sim/town/villageStories";
import {livelihoods} from "../../sim/town/villages";

type Local=ReturnType<typeof previewOverland>["local"];
const signed=(n:number)=>n>0?"+"+n:String(n);

export function extraLabel({village}:Local,plan?:LocalPlan){
  const {keeper,neighbour}=villageVoices(village);
  if(!plan)return "No extra days";
  if(plan.choice==="both")return "2 extra days for "+keeper+" and "+neighbour;
  return "1 extra day for "+(plan.choice==="keeper"?keeper:neighbour);
}

export function localForecast({village,prior,after}:Local){
  return village.contact+"’s trust "+signed(prior.trust)+" → "+signed(after.trust)+
    " · "+village.site.name+" reputation "+signed(prior.reputation)+" → "+signed(after.reputation)+
    " · Bid influence "+signed(influence(prior))+" → "+signed(influence(after));
}

export function LocalRequests({local,plan,choose}:{
  local:Local;plan?:LocalPlan;choose:(choice?:LocalChoice)=>void;
}){
  const {village:v,before}=local;
  const {keeper,neighbour,role}=villageVoices(v);
  const story=villageStory(v,before.count);
  return <details className="local-requests">
    <summary>Extra work in {v.site.name} · {extraLabel(local,plan)}</summary>
    <p><b>{keeper} · {livelihoods[v.kind].keeper}</b><br/>“{story.keeper}”</p>
    <p><b>{neighbour} · {role}</b><br/>“{story.neighbour}”</p>
    <p>Staying puts one request ahead of the other unless you give each a day. You pay provisions for the longer trip. The fee stays the same.</p>
    <div className="commission-actions" role="group" aria-label="Extra work">
      <button className="btn" aria-pressed={!plan} onClick={()=>choose()}>Head straight home</button>
      <button className="btn" aria-pressed={plan?.choice==="keeper"} onClick={()=>choose("keeper")}>{keeper} · 1 day</button>
      <button className="btn" aria-pressed={plan?.choice==="neighbour"} onClick={()=>choose("neighbour")}>{neighbour} · 1 day</button>
      <button className="btn" aria-pressed={plan?.choice==="both"} onClick={()=>choose("both")}>Help both · 2 days</button>
    </div>
    <small>{keeper}’s work gives +2 trust and −1 reputation. {neighbour}’s gives −1 trust and +2 reputation. Helping both gives +1 each. These replace the usual gain.</small>
  </details>;
}

export function BidReference({local:{village:v,before}}:{local:Local}){
  const remembered=before.lastChoice??before.history[0];
  return <div className="bid-reference">
    <b>{v.site.name} · Local influence {signed(influence(before))}</b>
    <div>{v.contact}’s trust {signed(before.trust)} · Village reputation {signed(before.reputation)}. The lower score counts three times, up to ±6 points.</div>
    {remembered&&<p>Day {remembered.day} · {remembered.text}</p>}
  </div>;
}
