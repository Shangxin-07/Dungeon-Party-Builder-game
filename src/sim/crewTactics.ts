import type { PassiveEffect } from "../content/types";
import type { Hero } from "./hero";
import type { StandingOrders } from "./expedition/orders";
import type { TownState } from "./town/state";

export const formations = {
  line: "Hold the line",
  loose: "Loose ranks",
};
export const signals = {
  mark: "Call targets",
  quick: "Move on signal",
};
export const familiarReturns = 3;
type Crew = readonly Hero[];
export type Familiarity = Record<string,string[]>;

/** Freeze the departing crew's links. Losing a hero cannot lower the threshold. */
export function familiarLinks(t:TownState, ids:readonly string[], additional=0):Familiarity {
  return Object.fromEntries(ids.map(id=>{
    const bonds=t.companions.bonds[id]??[];
    return [id,ids.filter(other=>other!==id &&
      (bonds.find(b=>b.id===other)?.returns??0)+additional>=familiarReturns)];
  }));
}

export function crewTactics(crew:Crew, orders:StandingOrders, links:Familiarity) {
  const up=crew.filter(h=>!h.porter && h.condition==="ok" && h.hp>0);
  const required=Math.max(2,Math.floor(Object.keys(links).length/2)+1);
  const regulars=up.filter(h=>up.filter(other=>links[h.id]?.includes(other.id)
    && links[other.id]?.includes(h.id)).length>=required-1);
  const ready=regulars.length>=required;
  const front=up.filter(h=>h.row==="front");
  const back=up.filter(h=>h.row==="back");
  const effects:Record<string,PassiveEffect[]>={};
  const notes:string[]=[], blocked:string[]=[];
  function apply(group:Crew, stat:"armor"|"evasion"|"accuracy"|"initiative") {
    for (const h of group) (effects[h.id]??=[]).push({type:"modifyStat",stat,amount:1});
  }
  const active: Pick<StandingOrders,"formation"|"signal"> = {};
  if(orders.formation==="line") {
    if(front.length>=2) {
      active.formation=orders.formation;
      apply(front,"armor");
      notes.push(formations.line+" · +1 front armour");
    } else blocked.push(formations.line+" needs two standing in front.");
  }
  if(orders.formation==="loose") {
    if(front.length && back.length) {
      active.formation=orders.formation;
      apply(back,"evasion");
      notes.push(formations.loose+" · +1 back evasion");
    } else blocked.push(formations.loose+" needs someone standing in each row.");
  }
  if(orders.signal && signals[orders.signal]) {
    const name=signals[orders.signal];
    if(ready) {
      active.signal=orders.signal;
      const stat=orders.signal==="quick"?"initiative":"accuracy";
      apply(up,stat);
      notes.push(name+" · +1 "+stat+" for everyone");
    } else blocked.push(name+" needs "+required+" regulars standing ("+regulars.length+" ready).");
  }
  return {required,regulars,ready,effects,notes,blocked,active};
}
