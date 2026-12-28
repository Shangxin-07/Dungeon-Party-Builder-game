import {Inscription} from "./ItemHistory";
import {MaterialPreview} from "./MaterialPreview";
import {showFold} from "../Fold";
import {ordersFor} from "../../sim/town/delegation";
import { useState } from "react";
import { stateFor, qualities } from "../../sim/equipment";
import type { TownState } from "../../sim/town";
import { atForge, forge, offers, repairPlan, repairBatch, type RepairScope } from "../../sim/town/forge";
import { retainerBill, owedTotal } from "../../sim/town/read";
import { ix } from "../game";
import { ItemIcon } from "../art/Icon";
import { describeItem, SLOT_NAMES, type Act } from "./shared";

type Props = { town:TownState; act:Act };
function Details({id}:{id:string}) {
  const item = ix.item(id);
  return <div className="small"><ItemIcon id={id}/> <strong>{item.name}</strong> · {describeItem(item)}
    {item.abilities?.map(a=>" · "+ix.ability(a).name)}</div>;
}

function Maintenance({town,act}:Props) {
  const [scope,setScope]=useState<RepairScope>("worn");
  const orders=ordersFor(town);
  const {pieces,cost}=repairPlan(ix,town,scope);
  const left=town.gold-cost;
  const floor=retainerBill(ix,town)+owedTotal(town);
  return <details open={pieces.length>0}>
    <summary>Maintenance · {pieces.length} selected · {cost} gold</summary>
    <label>Equipment at home{" "}
      <select value={scope} onChange={e=>{
        const s=e.target.value;
        setScope(s==="worn" || s==="all" ? s : Number(s));
      }}>
        <option value="worn">All worn or battered</option>
        <option value="all">All equipped with wear</option>
        {town.parties.map((crew,i)=><option key={i} value={i}>{crew.name} · worn or battered</option>)}
      </select>
    </label>
    {pieces.map(p=><div key={p.owner+p.slot} className="small">
      {town.roster.find(h=>h.id===p.owner)?.name} · {ix.item(p.item).name} · {p.wear}/12 · {p.price} gold
    </div>)}
    {cost>0 ? <>
      <p className={left<floor?"warn":"small"}>{left<0?"Short "+(-left):left+" left"} · {floor} for wages and arrears</p>
      <button disabled={left<0} onClick={()=>act(t=>repairBatch(ix,t,scope,cost))}>Repair selected · {cost} gold</button>
    </> : <p>No matching equipment at home.</p>}
    <button className="btn" onClick={()=>showFold("delegation","delegation-heading")}>
      Daily repairs · {orders?.wear?orders.paused?"Paused":"at "+orders.wear+"/12 wear":"Off"} · Manage delegation →
    </button>
  </details>;
}

export function Forge({town,act}:Props) {
  const [key,select] = useState("");
  const [action,choose] = useState("");
  const refs = atForge(ix,town);
  const ref = refs.find(x=>JSON.stringify(x)===key);
  const bearer=ref?.slot&&town.roster.find(h=>h.id===ref.heroId);
  const gear = ref && stateFor(ix.item(ref.item));
  const options = ref ? offers(ix,town,ref) : [];
  const deal = options.find(x=>x.action===action);
  const left = town.gold-(deal?.gold??0);
  return <section id="reforge">
    <h4>Reforge & repair</h4>
    <Maintenance town={town} act={act}/>
    <p className="small">Weapons and armour hold one finish and one rune. Fittings replace the finish. Accessories take one fitting and never wear out. A trip with combat adds 1 wear.
      At 6 and 12 wear you lose 1 attack or armour each time. Repairs, reforging and tempering clear wear. Inscribing a rune keeps wear.</p>
    {(town.buildings.blacksmith??0)>=2&&<p className="small">Blacksmith 3 can temper exceptional and masterwork gear with fang steel, ash salt and votive silver for an Oathbound finish.</p>}
    <div className="controls rune-options">
      <select aria-label="Forge item" value={ref?key:""} onChange={e=>{select(e.target.value);choose("");}}>
        <option value="">Choose a weapon, armour or accessory</option>
        {refs.map(r=><option key={JSON.stringify(r)} value={JSON.stringify(r)}>
          {r.slot ? town.roster.find(h=>h.id===r.heroId)?.name+" · "+SLOT_NAMES[r.slot] : "Store room"} · {ix.item(r.item).name}{ix.item(r.item).slot!=="accessory"&&" · "+stateFor(ix.item(r.item)).wear+"/12 wear"}
        </option>)}
      </select>
      {ref && <select aria-label="Forge work" value={deal?action:""} onChange={e=>choose(e.target.value)}>
        <option value="">Choose work</option>
        {options.map(d=><option key={d.action} value={d.action}>{d.action} · {d.gold} gold {d.blocked?" · "+d.blocked:""}</option>)}
      </select>}
    </div>
    {ref && gear && <>
      {ix.item(ref.item).slot!=="accessory"&&<p className="small">Current quality · {qualities[gear.quality]}</p>}
      <Details id={ref.item}/>
      {bearer&&ref.slot&&<Inscription key={key} town={town} h={bearer} slot={ref.slot} id={ref.item} act={act}/>}
      {ref.slot==="offhand" && <p className="small">Second weapons contribute attack and on-hit effects only.</p>}
      {deal && <>
        <p className="small">After work{ix.item(ref.item).slot!=="accessory"&&" · "+stateFor(ix.item(deal.result)).wear+"/12 wear"}</p><Details id={deal.result}/>
        <MaterialPreview town={town} cost={deal.cost} replaces={deal.replaces} result={deal.result}/>
        {deal.blocked ? <p className="warn">{deal.blocked}</p> :
          <p className={left<retainerBill(ix,town)+owedTotal(town)?"warn":"small"}>{left} gold left · {retainerBill(ix,town)+owedTotal(town)} needed for retainers and arrears</p>}
        <button disabled={!!deal.blocked} onClick={()=>{
          act(t=>forge(ix,t,ref,deal.action));
          select(JSON.stringify({...ref,item:deal.result})); choose("");
        }}>{deal.action} · {deal.gold} gold</button>
      </>}
    </>}
  </section>;
}

export {Loadout as Compare} from "./Loadout";
