import {storyParts,townReserve,type Policy} from "../../sim/town/reserves";
import {freightGoods} from "../../sim/town/freight";
import type {TownState} from "../../sim/town";
import {ix} from "../game";
import type {Act} from "./shared";

export function Reserves({town,act}:{town:TownState;act:Act}){
  const p:Policy=town.supplyPolicy??{mode:"story",town:{},below:{}};
  const held=townReserve(ix,town);
  const story=storyParts(ix,town);
  const update=(value:Policy)=>act(t=>({...t,supplyPolicy:value}));
  return <details className="parts-policy"><summary>Supply reserves · {p.mode==="free"?"Unrestricted":p.mode==="story"?"Protect progression":"Custom minimums"}</summary>
    <select aria-label="Reservation policy" value={p.mode} onChange={e=>update({...p,mode:e.target.value as Policy["mode"]})}>
      <option value="story">Protect progression</option><option value="custom">Custom minimums</option><option value="free">Unrestricted</option>
    </select>
    <p>Protect town supplies from standing workshop orders and automatic freight. Progression covers outstanding seals and ending choices on unlocked floors. Below, scheduled projects take priority over services. Manual orders can spend reserves.</p>
    {[...new Set([...freightGoods,...Object.keys(story),...Object.keys(p.town),...Object.keys(town.materials)])].filter(id=>p.mode==="custom"||held[id]||freightGoods.some(g=>g===id)).map(id=>{
      const stock=town.materials[id]??0, keep=held[id]??0;
      return <div key={id}><strong>{ix.item(id).name}</strong> · {stock} in town · keep {keep} · {Math.max(0,stock-keep)} free
        {p.mode==="custom"&&(["town","below"] as const).map(place=>place==="below"&&!freightGoods.some(g=>g===id)?null:
          <label key={place}>Keep {place==="town"?"in town":"below"} <input type="number" min={0} max={9999} value={p[place][id]||""} placeholder="0"
            onChange={e=>update({...p,[place]:{...p[place],[id]:Math.min(9999,Math.max(0,Math.floor(+e.target.value)||0))}})}/></label>)}</div>
    })}
  </details>;
}
