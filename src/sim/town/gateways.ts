import { planMaterials, queueJob } from "./workshops";
import { floorWay } from "./renown";
import { guildNight } from "../pressure";
import type { DungeonState } from "../dungeon";
/**
 * Gateways (M8.18, DESIGN.md §20): a set Seal Stone holds the stairs below
 * its floor, and the town chooses how much it lets up.
 *
 * - **Shut:** nothing comes up. While the floor below is over its capacity
 *   it strains the gateway; hunting it back under eases the strain.
 * - **Trickle:** a few weak monsters come up each day (a training floor
 *   above), and the rest strain it at half the rate.
 * - **Open:** everything comes up as before, and the strain eases.
 *
 * Past its level's limit a gateway breaches: everything held back comes up
 * that night, and it stands open until the town mends it. It's never lost.
 * Raising its level (gold and materials, done at once) raises the limit.
 * The dungeon side is in src/sim/dungeon.ts.
 */
import type { GatewaySetting } from "../../content/types";
import { gatewayLimit, type StoneSeal } from "../dungeon";
import type { Index } from "../library";
import { type TownState, TownError } from "./state";
import { book, edit, news, useMaterials } from "./internal";
import { materialsShort, materialWords } from "./read";
import { gainRenown } from "./renown";

function gateway(town: TownState, floor: number): StoneSeal {
  const s = town.dungeon.stones[floor];
  if (!s) throw new TownError(`The stairs below floor ${floor} have no Seal Stone.`);
  return s;
}

/** Change one gateway (copies the dungeon so the old town is left alone). */
function change(
  town: TownState,
  floor: number,
  f: (s: StoneSeal, t: TownState) => void,
): TownState {
  const t = edit(town);
  const s = { ...gateway(t, floor) };
  f(s, t);
  t.dungeon = { ...t.dungeon, stones: { ...t.dungeon.stones, [floor]: s } };
  return t;
}

/** Set how much the gateway below this floor lets up. */
export function setGateway(
  ix: Index,
  town: TownState,
  floor: number,
  setting: GatewaySetting,
): TownState {
  if (!ix.lib.sealing.gateway.settings[setting]) throw new TownError("No such setting.");
  return change(town, floor, (s) => (s.setting = setting));
}

/** Why the gateway below this floor can't be raised a level now, or undefined if it can. */
export function cantRaiseGateway(ix: Index, town: TownState, floor: number): string | undefined {
  const s = town.dungeon.stones[floor];
  if (!s) return "There's no gateway there.";
  const next = ix.lib.sealing.gateway.levels[s.level];
  if (!next) return "It's as strong as it gets.";
  if (s.damaged) return "Mend it first.";
  if (town.gold < (next.gold ?? 0)) return "Not enough gold.";
  const short = materialsShort(ix, town, next.materials);
  return short ? `Short of ${short}.` : undefined;
}

/** Raise the gateway below this floor a level: a higher strain limit. */
export function raiseGateway(ix: Index, town: TownState, floor: number): TownState {
  const why = cantRaiseGateway(ix, town, floor);
  if (why) throw new TownError(why);
  return change(town, floor, (s, t) => {
    const next = ix.lib.sealing.gateway.levels[s.level]!;
    useMaterials(t, next.materials);
    if (next.gold) book(t, "built", -next.gold);
    s.raised = [...(s.raised ?? []), t.day];
    s.level += 1;
  });
}

/** Why the gateway below this floor can't be mended now, or undefined if it can. */
export function cantMendGateway(ix: Index, town: TownState, floor: number): string | undefined {
  const s = town.dungeon.stones[floor];
  if (!s) return "There's no gateway there.";
  if (!s.damaged) return "It isn't breached.";
  const cost = mendCost(ix, s);
  if (town.gold < cost.gold) return "Not enough gold.";
  const short = materialsShort(ix, town, cost.materials);
  return short ? `Short of ${short}.` : undefined;
}

/** What mending a breached gateway costs at its level. */
export const mendCost = (ix: Index, s: StoneSeal) =>
  ix.lib.sealing.gateway.levels[s.level - 1]!.repair;

/** Keep the binding cost separate from the reserve for one repair. */
export function ninthGateReserve(ix:Index,t:TownState,choice?:{gold:number;materials?:Record<string,number>}){
  const gate=t.dungeon.stones[9];
  if(!gate)return "Gate 9 has no Seal Stone.";
  const repair=mendCost(ix,gate);
  const gold=Math.max(0,repair.gold+(choice?.gold??0)-t.gold);
  const missing:Record<string,number>={};
  for(const [id,n] of Object.entries(repair.materials??{})){
    const gap=n+(choice?.materials?.[id]??0)-(t.materials[id]??0);
    if(gap>0)missing[id]=gap;
  }
  const short=[gold?gold+" gold":"",Object.keys(missing).length?materialWords(ix,missing):""].filter(Boolean);
  return (gate.damaged?"Gate 9 is breached. ":"Gate 9 repair reserve. ")+
    (short.length?"Short of "+short.join(" and ")+(choice?" after binding":"")+". Stock up before the watch.":
      "Enough for one repair"+(choice?" after binding":"")+".");
}

export function gatewayParts(ix:Index,t:TownState,floor:number) {
  const s=t.dungeon.stones[floor];
  const cost=s && (s.damaged ? mendCost(ix,s) : nextGatewayLevel(ix,t,floor));
  return cost && planMaterials(ix,t,{...cost,materials:cost.materials??{}});
}

export function queueGatewayParts(ix:Index,t:TownState,floor:number) {
  const plan=gatewayParts(ix,t,floor);
  if(!plan || plan.blocked) throw new TownError(plan?.blocked??"No gateway work available.");
  return plan.jobs.reduce((state,r)=>queueJob(ix,state,r.workshop,r.id),t);
}

/** Mend a breached gateway: it holds again, as it was set. */
export function mendGateway(ix: Index, town: TownState, floor: number): TownState {
  const why = cantMendGateway(ix, town, floor);
  if (why) throw new TownError(why);
  return change(town, floor, (s, t) => {
    const cost = mendCost(ix, s);
    useMaterials(t, cost.materials);
    book(t, "repairs", -cost.gold);
    s.mended = [...(s.mended ?? []), t.day];
    news(t, "The gateway below floor " + floor + " holds again. Its blessing has returned.", "good");
    s.damaged = false;
    s.strain = 0;
  });
}

/** What the next level of the gateway below this floor costs and gives, if there is one. */
export function nextGatewayLevel(ix: Index, town: TownState, floor: number) {
  const s = town.dungeon.stones[floor];
  return s ? ix.lib.sealing.gateway.levels[s.level] : undefined;
}

/** "150 gold, 6 planks and 4 iron bands". */
export function gatewayCostWords(
  ix: Index,
  cost: { gold?: number; materials?: Record<string, number> },
): string {
  const mats = materialWords(ix, cost.materials);
  const gold = cost.gold ? `${cost.gold} gold` : "";
  return gold && mats ? `${gold}, ${mats}` : gold || mats || "nothing";
}

// Project all stairs together. A deeper breach can change the flow upstairs.
// Share a single projection across the header, advisor and individual panels.
export const forecastHorizon = 90;
const forecasts = new WeakMap<DungeonState, {ix:Index; key:string; days:Map<number,number>}>();
function projection(ix:Index, dungeon:DungeonState) {
  if(!Object.keys(dungeon.stones).length)return new Map<number,number>();
  const key=JSON.stringify(dungeon);
  const old=forecasts.get(dungeon);
  if(old?.ix===ix && old.key===key) return old.days;
  const days=new Map<number,number>();
  const pending=Object.entries(dungeon.stones).filter(([,s])=>!s.damaged && s.setting!=="open");
  let model=dungeon;
  for(let night=1;night<=forecastHorizon && days.size<pending.length;night++){
    model=guildNight(ix,model,true).dungeon;
    for(const [floor] of pending){
      const f=Number(floor);
      if(!days.has(f) && model.stones[f]?.damaged) days.set(f,night);
    }
  }
  forecasts.set(dungeon,{ix,key,days});
  return days;
}

export function gatewayAlert(percent:number, damaged:boolean, open:boolean, days:number) {
  if(damaged) return "Breached";
  if(open) return "Open";
  if(days<=2) return "Urgent";
  if(days<=5) return "At risk";
  if((days<=10 && percent>=15) || (percent>=80 && days<=20)) return "Watch";
  return "Holding";
}

/** Every gateway, for the town's panels: how it's set, how strained, and how long it may hold. */
export function gatewaysNow(ix: Index, town: TownState) {
  const forecast=projection(ix,town.dungeon);
  return Object.entries(town.dungeon.stones)
    .map(([f, s]) => {
      const floor = Number(f);
      const limit = gatewayLimit(ix, s);
      const percent=Math.floor(100*s.strain/limit);
      const days=forecast.get(floor)??Infinity;
      return {
        floor,
        stone: s.stone,
        way: floorWay(ix,s.stone,floor),
        setting: s.setting,
        level: s.level,
        damaged: s.damaged,
        strain: s.strain,
        limit,
        percent, days, alert:gatewayAlert(percent,s.damaged,s.setting==="open",days),
        day: s.day,
        ...(s.by ? { by: s.by } : {}),
      };
    })
    .sort((a, b) => a.floor - b.floor);
}

/** Tonight's news from the gateways (changes `t`). */
export function gatewayNews(
  ix: Index,
  t: TownState,
  day: { breached?: readonly number[]; strained?: readonly number[] },
): void {
  for (const f of day.strained ?? [])
    news(
      t,
      `The gateway on the stairs below floor ${f} is creaking: the floor below is leaning on it. Hunt it down, let some through, or raise the gateway.`,
      "bad",
    );
  for (const f of day.breached ?? []) {
    gainRenown(ix, t, "breach");
    news(
      t,
      `The gateway on the stairs below floor ${f} has breached. Everything held behind it is coming up, and it stands open until it's mended.`,
      "bad",
    );
  }
}

// A maintenance crew can reset 35% of the load before the stone breaks.
export function maintenance(ix:Index,t:TownState,floor:number) {
  const s=gateway(t,floor), repair=mendCost(ix,s);
  const materials=Object.fromEntries(Object.entries(repair.materials??{}).map(([id,n])=>[id, Math.ceil(n/2)]));
  const gold=Math.ceil(repair.gold/2), limit=gatewayLimit(ix,s);
  const short=materialsShort(ix,t,materials);
  const blocked=s.damaged?"Mend the breach first.":s.strain<limit*.35?"Available from 35% strain.":
    s.serviced===t.day?"Already reinforced today.":t.gold<gold?"Not enough gold.":short?"Short of "+short+".":undefined;
  return {gold, materials, blocked, relief:limit*.35};
}

export function reinforce(ix:Index,t:TownState,floor:number){
  const q=maintenance(ix,t,floor);
  if(q.blocked)throw new TownError(q.blocked);
  return change(t,floor,(s,next)=>{
    book(next,"repairs",-q.gold);
    useMaterials(next,q.materials);
    s.strain=Math.max(0,Math.round((s.strain-q.relief)*100)/100);
    s.serviced=t.day;
    news(next,"Floor "+floor+" gateway reinforced. Strain down 35 percentage points.","good");
  });
}

// Award the relief once, at homecoming. Daily kills already reduce population.
export function huntRelief(ix:Index,t:TownState,floor:number,kills:number) {
  const s=t.dungeon.stones[floor-1];
  if(!s || s.damaged || !s.strain || kills<3)return;
  const limit=gatewayLimit(ix,s);
  const before=Math.floor(100*s.strain/limit);
  s.strain=Math.max(0,s.strain-Math.min(6,kills*.5));
  news(t,"Hunt on floor "+floor+" cleared the stairs. Gate "+(floor-1)+" strain fell from "+before+"% to "+Math.floor(100*s.strain/limit)+"%.","good");
}

// Simulate only on demand. Keep the live town, raid log and forecast cache intact.
export function compareSettings(ix:Index,t:TownState,floor:number){
  const current=gateway(t,floor);
  const levels=[floor,floor-1].filter(n=>t.dungeon.stones[n]);
  return (["shut","trickle","open"] as const).map(setting=>{
    let d={...t.dungeon,stones:{...t.dungeon.stones,[floor]:{...current,setting}}};
    for(let night=0;night<5;night++)d=guildNight(ix,d,true).dungeon;
    return {setting,stairs:levels.map(n=>{
      const s=d.stones[n]!;
      return {floor:n,damaged:s.damaged,percent:Math.floor(100*s.strain/gatewayLimit(ix,s))};
    })};
  });
}
