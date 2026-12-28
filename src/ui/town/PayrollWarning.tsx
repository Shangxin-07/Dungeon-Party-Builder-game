import type {Hero} from "../../sim/hero";
import type {TownState} from "../../sim/town";
import {payrollReserve} from "../../sim/town/services";
import {ix} from "../game";

export function PayrollWarning({town,cost,joining,kit=0}:{town:TownState;cost:number;joining?:Hero;kit?:number}){
  if(town.camp||town.gold<cost)return null;
  const reserve=payrollReserve(ix,joining?{...town,roster:[...town.roster,joining]}:town);
  const gap=reserve+cost-town.gold;
  if(gap<=0&&(kit+gap<=0||cost+kit>town.gold))return null;
  return <p className="small warn">{gap>0?"After this purchase":"With the separate kit"} · {gap>0?gap:gap+kit} gold short of seven nights’ pay with everyone home, including arrears.</p>;
}
