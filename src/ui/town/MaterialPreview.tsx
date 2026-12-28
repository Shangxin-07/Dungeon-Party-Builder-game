import {fittings} from "../../sim/fittings";
import type {TownState} from "../../sim/town";
import {mendCost,nextGatewayLevel} from "../../sim/town/gateways";
import {ix} from "../game";

// Only flag thresholds this purchase would cross. A gate is an alternative
// use of stock, never a hidden reservation or a veto on the player's choice.
export function MaterialPreview({town,cost,replaces,result}:{town:TownState;cost:Record<string,number>;replaces?:string;result?:string}){
  const material=result && ix.item(result).gear?.material;
  const fitting=fittings.find(f=>f.id===material);
  return <>
    {fitting?.slot==="weapon"&&<p className="small">Fitted weapons require the main hand.</p>}
    {material==="assayer"&&<p className="small">The best conscious appraiser values each find. When packs fill, the crew drops the lowest estimate per slot. Appraisal caps at 100.</p>}
    {Object.entries(cost).map(([id,n])=>{
      const held=town.materials[id]??0;
      const left=held-n;
      const warnings:string[]=[];
      for(const [floor,stone] of Object.entries(town.dungeon.stones)){
        const repair=mendCost(ix,stone).materials?.[id]??0;
        const raise=nextGatewayLevel(ix,town,Number(floor))?.materials?.[id]??0;
        if(left>=0 && held>=repair && left<repair)
          warnings.push("Gate "+floor+" needs "+repair+" for "+(stone.damaged?"repairs now":"a future repair"));
        else if(left>=0 && !stone.damaged && held>=raise && left<raise)
          warnings.push("Gate "+floor+" needs "+raise+" to reach level "+(stone.level+1));
      }
      return <p key={id} className="small"><strong>{ix.item(id).name}</strong> · {held} held · {n} needed · {left<0?"short "+(-left):left+" left"}
        {warnings.length>0&&<span className="warn"> · {warnings.join(". ")}.</span>}
        {ix.item(id).blurb&&<small style={{display:"block"}}>{ix.item(id).blurb}</small>}
      </p>;
    })}
    {replaces&&<p className="warn">Permanently replaces {replaces}. No refund.</p>}
  </>;
}
