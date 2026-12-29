import type { Index } from "../library";
import { heartState } from "../dungeon";
import { floorHeld, floorQuiet, quietBelow } from "./digging";
import type {TownState} from "./state";
import type {Facility} from "./stationServices";
import {qualified} from "./professions";

export const footholdRules = {
  floor: 5, gold: 1200, materials: { planks: 12, "iron-bands": 3 }, relief: 8, lampBonus: 4,
};

export function stationRoute(ix: Index, t: TownState) {
  const { floor } = footholdRules;
  const visible = !!heartState(t.dungeon, "hearthstone").shut;
  const camp = t.digs[floor]?.["forward-camp"];
  const gate = t.dungeon.stones[floor];
  const limit = quietBelow(ix, floor);
  const population = t.dungeon.floors[floor - 1]?.population;
  const obstruction = t.closed || t.camp ? "Needs an active surface guild." :
    !visible ? "Shut off the Hearthstone first." :
    !gate ? "Seal the stairs below floor 5 first." :
    !floorHeld(t, floor) ? "Mend the gateway below floor 5." :
    gate.setting === "open" ? "Set gateway 5 to Shut or Trickle." :
    !floorQuiet(ix, t, floor) ? `Hunt floor 5 down to ${limit} monsters.` :
    !camp?.level ? camp?.work ? `Forward camp under construction · ${camp.work.daysLeft} days left.`
      : "Build a forward camp on floor 5." : undefined;
  const block=t.foothold?.cut?"Supply line cut. Review the landing.":t.foothold?.evacuated?"Station evacuated.":obstruction;
  return {visible,camp,gate,limit,population,routeBlock:obstruction,obstruction:block,active:!!t.foothold&&!t.foothold.paused&&!block};
}

export const duties = {
  watch: {name:"Stair watch",trade:"post:lookout"},
  barracks: {name:"Barracks",trade:"workshop:sawmill"},
  infirmary: {name:"Infirmary",trade:"workshop:temple"},
  workshop: {name:"Workshop",trade:"workshop:blacksmith"},
} satisfies Record<Facility|"watch",{name:string;trade:string}>;
export type Duty=keyof typeof duties;
export const dutyIds=Object.keys(duties) as Duty[];

export function dutyFor(job:string){
  return dutyIds.find(id=>job==="station:"+id);
}
export function dutyBuilt(t:TownState,id:Duty){
  return !!t.foothold && (id==="watch" || !!t.foothold.facilities?.[id]);
}
export const dutyMorale=35;
export function shift(t:TownState,id:Duty,day=t.day){
  const worker=t.foothold?.homes?.[id]?.resident??t.folk.residents?.find(r=>r.job==="station:"+id);
  const home=t.foothold?.homes?.[id];
  const off=t.foothold?.evacuated?"Evacuated":t.foothold?.cut?"Line cut":home?.life?.visitDay===day?"Visiting town":home&&home.resident.hero.morale<dutyMorale?"Resting":undefined;
  return {worker,off,onDuty:!!worker&&!off,expert:!!worker&&qualified(worker,duties[id].trade)};
}

// Protect the last unit from automatic uses only. Manual freight and building still work.
export function availableSupply(t:TownState,item:string){
  const p=t.supplyPolicy;
  const held=p?.mode==="free"?0:p?.mode==="custom"?p.below[item]??0:t.foothold?.projectReserve?.[item]??0;
  return Math.max(0,(t.foothold?.stock?.[item]??0)-Math.max(held,t.foothold?.keepLast?1:0));
}

export function stairWatch(ix:Index,t:TownState,night=t.dungeon.days){
  if(!t.foothold || !availableSupply(t,"planks") || !stationRoute(ix,t).active)return 0;
  const {onDuty,expert}=shift(t,"watch",t.day+night-t.dungeon.days);
  return onDuty ? expert?3:2 : 0;
}

// Called once at nightfall, before the dungeon advances, using the same snapshot as the walls.
export function holdStairs(t:TownState,attack:number,walls:number,bonus:number){
  if(!bonus||attack<=walls-bonus)return;
  const f=t.foothold!;
  const name=shift(t,"watch").worker!.hero.name;
  f.stock!.planks! -= 1;
  f.watches=(f.watches??0)+1;
  f.lastWatch={day:t.day,name,bonus};
  return name+" braced the floor 5 stairs with one plank · +"+bonus+" defence.";
}
