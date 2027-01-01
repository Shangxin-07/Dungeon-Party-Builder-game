import {workHold} from "../../sim/town/trade";
import {CivicPlots} from "./CivicPlots";
import {WorkSites} from "./WorkSites";
import {Neighbourhoods} from "./Neighbourhoods";
import type {TownState} from "../../sim/town";
import {census,grantLand,landPlan} from "../../sim/town/expansion";
import {businesses,jobs,workerIndex} from "../../sim/town/localWork";
import {accounts} from "../../sim/town/accounts";
import {ix} from "../game";
import type {Act} from "./shared";

export function SettlementRank({town,act}:{town:TownState;act:Act}){
  const {rank,next,total,named,settlers,outer}=census(town);
  const {capacity,offer,needs,change,trouble}=landPlan(ix,town);
  const {ready,eligible}=workerIndex(town);
  const staffed=businesses(town,true).filter(({shop,active})=>{
    const h=shop.order&&ready.get(shop.order.hero);
    return active&&shop.order&&h&&!workHold(town,jobs[shop.order.job]!.demand)&&eligible(h,shop.home,shop.order.job);
  }).length;
  const {nights,full,owed}=accounts(ix,town,7);
  return <details className="guild-plan">
    <summary>Settlement · {rank.name} · {total} residents</summary>
    <p>{next?<strong>{next.name} at {next.min} · {next.min-total} more residents needed</strong>:<strong>City · highest rank</strong>}</p>
    <p>{settlers} Cottage settlers · {named} local relatives and friends · {outer} outer residents</p>
    <p>Guild members are counted separately. Rank follows population in both directions. A lower rank keeps all purchased land.</p>
    <p>{staffed} staffed households · {town.roster.length} guild members · {nights===undefined?"No payroll":nights+" nights of full pay after arrears"}</p>
    {town.land?<Neighbourhoods town={town} act={act} reserve={7*full+owed}/>:<p>Open Mill Lane to manage neighbourhoods and move named households.</p>}
    {town.land&&<WorkSites town={town} act={act} reserve={7*full+owed}/>}
    {town.land&&<CivicPlots town={town} act={act} reserve={7*full+owed}/>}
    <h3 id="district-land">Outer land · {outer}/{capacity} places filled</h3>
    <p>These families house and feed themselves. They pay no guild taxes and take no settler jobs. Each grant brings at least one resident a safe night until full. During shortages, damage to the Farm or Cottages, or the quiet period after a breach, one per grant leaves each night.</p>
    {capacity>0&&<p>{trouble&&trouble+" · "}{change>0?"+"+change:change} outer residents tonight if conditions hold.</p>}
    {offer?<>
      <strong>{offer.name} · {offer.cost} gold · {offer.capacity-capacity} new places</strong>
      <p>Requires working Cottages and Farm at level {offer.level} or higher, 80% of existing outer places filled, food and safety.</p>
      {needs.length>0?<p className="warn">Still needed · {needs.join(" · ")}</p>:<>
        <p>{town.gold-offer.cost} gold left after purchase.</p>
        {town.gold-offer.cost<7*full+owed&&<p className="warn">Less than a week of full pay would remain.</p>}
      </>}
      <button className="btn" disabled={needs.length>0} onClick={()=>act(t=>grantLand(ix,t,offer.name))}>
        Open {offer.name} · {offer.cost} gold
      </button>
    </>:<p>All five land grants are open.</p>}
  </details>;
}
