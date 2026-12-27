import type { Index } from "../library";
import { fatigueTier } from "../hero";
import type { TownState } from "./state";
import { awaySet, findHero } from "./read";

const same = (a:string[], b:string[]) => a.length === b.length && a.every(id=>b.includes(id));

/** Only refill a known saved crew. A hand-picked subset may be deliberate. */
export function rememberLineup(t:TownState, ids=t.party, leader=ids===t.party?t.leader:undefined, deputy=ids===t.party?t.deputy:undefined) {
  if (t.orders.rescue || !t.parties.some(p=>same(p.heroes,ids))) return;
  t.restoreCrew = { heroes:[...ids], selected:[...t.party], leader, deputy };
}

export function refill(ix:Index,t:TownState) {
  const plan=t.restoreCrew;
  if (!plan) return;
  if (t.orders.rescue || !same(t.party,plan.selected) || !t.parties.some(p=>same(p.heroes,plan.heroes))) {
    delete t.restoreCrew;
    return;
  }
  const away=awaySet(t);
  t.party=plan.heroes.filter(id=>{
    const h=findHero(t,id);
    return t.party.includes(id) || (!!h && !away.has(id) && h.condition==="ok" &&
      h.hp>0 && !h.injuries.length && !fatigueTier(ix,h));
  });
  plan.selected=[...t.party];
  if (!t.leader && plan.leader && t.party.includes(plan.leader)) t.leader=plan.leader;
  if (!t.deputy && plan.deputy && t.party.includes(plan.deputy) && t.leader!==plan.deputy) t.deputy=plan.deputy;
  if (t.party.length===plan.heroes.length) delete t.restoreCrew;
}
