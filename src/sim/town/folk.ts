import {hasCivic} from "./civic";
import {foodCapacity,operating,project} from "./districts";
import {economyDay} from "./economy";
import {conditions} from "./weather";
import {dutyFor,duties,stationRoute} from "./stationDuties";
import {qualified} from "./professions";
import { residentDay, settleResidents, removeResident } from "./residents";
/**
 * Townsfolk (M7.15, DESIGN.md §18.1b and §18.2b). Settlers come to a town
 * that is safe (no raid has got through for `safeDays`), has housing to
 * spare (Cottages) and grows enough food for one more (the Farm). They:
 *
 * - eat: `eats` food a day each, from what the Farm grows and the store; a
 *   town that runs out loses a settler a day until it can feed them;
 * - pay: `tax` gold a day each, and more on market days with a Market;
 * - work: the player puts them on posts that take settlers (salvage,
 *   lookout; never the barricade, and they add no defence), in gardens or at workshop
 *   benches, sharing the slots with heroes, who come first;
 * - scare: a raid that gets through sends a share of them packing.
 *
 * Named residents share job counts with production. Rules: content/townsfolk.ts.
 */
import type { Index } from "../library";
import type { RaidReport } from "../raid";
import { type TownState, TownError } from "./state";
import { standing, openPosts, total } from "./read";
import { book, edit, news, roll } from "./internal";
import { benches } from "./workshops";

import {garden,gardenBeds,productiveSlots,folkRoom} from "./settlerJobs";
export {garden,activeHands,productiveSlots,folkRoom} from "./settlerJobs";

export function supplies(ix:Index,t:TownState){
  const {food,count}=t.folk;
  const rules=ix.lib.townsfolk;
  const beds=housing(ix,t);
  const displaced=Math.max(0,count-beds);
  const grown=foodGrown(ix,t),eaten=count*rules.eats,net=grown-eaten;
  const shortage=net<0?t.day+Math.floor(food/-net):undefined;
  const leave=displaced?(t.folk.displacedSince??t.day)+rules.shelterNights:undefined;
  const extra=standing(t,"market")&&rules.marketEvery&&t.day%rules.marketEvery===0?rules.marketDay+(operating(t,"district:market")?1:0):0;
  const sustainable=Math.min(beds,Math.floor(grown/rules.eats));
  return {beds,displaced,leave,grown,eaten,net,shortage,sustainable,tax:rules.tax+extra,
    week:Math.max(0,Math.min(foodCapacity(ix,t),food+7*net))};
}

export function foodOrder(ix:Index,t:TownState){
  const rules=ix.lib.townsfolk;
  const amount=Math.min(t.folk.count*rules.eats*3,Math.max(0,foodCapacity(ix,t)-t.folk.food));
  const {foodPercent,foodNote}=conditions(t.day);
  const base=amount*rules.provisionPrice;
  const price=Math.round(base*(100+foodPercent)/100);
  const block=t.camp||t.closed?"Guild unavailable":!standing(t,"market")?"Build or repair the Market":
    !amount?"No food needed":t.gold<price?"Need "+(price-t.gold)+" more gold":undefined;
  return {amount,price,base,foodNote,block};
}

export function buyFood(ix:Index,town:TownState){
  const {amount,price,base,foodNote,block}=foodOrder(ix,town);
  if(block)throw new TownError(block);
  const t=edit(town);
  book(t,"bought",-price,"trade");
  economyDay(t).bought+=amount;
  t.folk.food+=amount;
  news(t,"The Market delivered "+amount+" food to the Cottages for "+price+" gold."+(price!==base?" "+foodNote+".":""),"good");
  return t;
}

/** Room for settlers (Cottages). */
export const housing = (ix: Index, town: TownState) => total(ix, town, "housing");

export const gardenYield=(ix:Index,t:TownState)=>ix.lib.townsfolk.gardenYield+(hasCivic(t,"aqueduct")?1:0);

/** Food grown a day (the Farm). */
export const foodGrown = (ix: Index, town: TownState) =>
  total(ix, town, "food")+(operating(town,"district:grain")?2:0)+Math.min(gardenBeds(town),folkAt(town,garden))*gardenYield(ix,town)+
  (town.folk.residents??[]).filter(r=>r.job===garden).slice(0,Math.min(gardenBeds(town),folkAt(town,garden)))
    .filter(r=>qualified(r,garden)).length;

/** Settlers with a job, and with none. */
export const folkWorking = (town: TownState) =>
  Object.values(town.folk.jobs).reduce((s, n) => s + n, 0) +
  (town.folk.residents?.filter(r=>r.training).length??0);
export const folkIdle = (town: TownState) => town.folk.count - folkWorking(town);

/** Settlers on a job ("post:<id>" or "workshop:<building id>"). */
export const folkAt = (town: TownState, job: string) => town.folk.jobs[job] ?? 0;

export function canStaffWithSettler(ix:Index,t:TownState,id:string){
  const job="workshop:"+id;
  return folkIdle(t)>0 && folkAt(t,job)<folkRoom(ix,t,job);
}

/** Every job settlers could take today, for the panel. */
export function folkJobs(ix: Index, town: TownState): string[] {
  const posts = openPosts(ix, town)
    .filter((p) => p.settlers)
    .map((p) => `post:${p.id}`);
  const shops = ix.lib.buildings
    .filter((b) => benches(ix, town, b.id) > 0)
    .map((b) => `workshop:${b.id}`);
  return [...posts, ...shops, ...town.land?.sites??[], ...(gardenBeds(town)?[garden]:[])];
}

/** Count vacant posts and only benches with a queue for the idle hands notice. */
export const folkOpenings = (ix: Index, town: TownState): number =>
  folkJobs(ix, town).reduce((n,job)=>{
    if(job===garden&&foodGrown(ix,town)>=Math.min(housing(ix,town),town.folk.count+1)*ix.lib.townsfolk.eats)return n;
    return n+Math.max(0,productiveSlots(ix,town,job)-folkAt(town,job));
  },0);

/** A job's name for people: "Salvage crew", "Sawmill". */
export function jobName(ix: Index, job: string): string {
  const [kind, id] = job.split(":") as [string, string];
  if(job===garden)return "Kitchen garden";
  const site=project(job);
  if(site)return site.name;
  const duty=dutyFor(job);
  if(duty)return "Floor 5 · "+duties[duty].name;
  return kind === "post" ? ix.post(id).name : ix.building(id).name;
}

/** Put `n` settlers on a job (0 takes them all off). */
export function setFolkJob(ix: Index, town: TownState, job: string, n: number): TownState {
  if (!Number.isInteger(n) || n < 0) throw new TownError("That isn't a number of people.");
  const t = edit(town);
  const folk = t.folk;
  const now = folk.jobs[job] ?? 0;
  if (n > now) {
    if (!folkJobs(ix, t).includes(job)) throw new TownError("Townsfolk can't do that.");
    if (n - now > folk.count - folkWorking(t)) throw new TownError("Nobody free to send.");
    if (n > folkRoom(ix, t, job)) throw new TownError(`No more room at the ${jobName(ix, job)}.`);
  }
  if (n) folk.jobs[job] = n;
  else delete folk.jobs[job];
  settleResidents(ix,t);
  return t;
}

/** Choose the individual, including when the usual automatic pick would differ. */
export function placeResident(ix:Index,town:TownState,id:string,job?:string){
  const t=edit(town);
  settleResidents(ix,t);
  const r=t.folk.residents?.find(x=>x.hero.id===id);
  if(!r || r.training || t.closed || t.camp)throw new TownError("This settler is unavailable.");
  if(job){
    const duty=dutyFor(job);
    const eligible=duty
      ? stationRoute(ix,t).active && !t.folk.residents?.some(p=>p.training?.mentor===id)
      : folkJobs(ix,t).includes(job);
    if(r.job || !eligible ||
      folkAt(t,job)>=folkRoom(ix,t,job))throw new TownError("No suitable place available.");
    r.job=job;
    t.folk.jobs[job]=folkAt(t,job)+1;
  }else if(r.job){
    const n=folkAt(t,r.job)-1;
    if(n)t.folk.jobs[r.job]=n;
    else delete t.folk.jobs[r.job];
    delete r.job;
    delete r.queueCover;
  }
  return t;
}

// Keep established workers where possible. A departure frees that person's actual job.
function departSettler(ix:Index,t:TownState){
  settleResidents(ix,t);
  const list=t.folk.residents!;
  const r=list.slice().reverse().find(x=>!x.job&&!x.training)??list.at(-1)!;
  removeResident(t,r);
  return r.hero.name;
}

/** The day the last raid got through, if any. */
export const lastBreach = (t: TownState) =>
  [...t.raids].reverse().find((r) => r.outcome === "overrun" || r.outcome === "unopposed")?.day;

/** Why no settlers are coming, or undefined if they may. */
export function whyNoSettlers(ix: Index, town: TownState): string | undefined {
  if (town.camp) return "Nobody settles at a mining camp.";
  const folk = town.folk;
  const rules = ix.lib.townsfolk;
  if (town.damaged.includes("cottages"))return "Repair the Cottages to restore housing.";
  const beds=housing(ix,town);
  if (folk.count >= beds)
    return beds
      ? "The Cottages are full."
      : "There's nowhere to live: build Cottages.";
  if (foodGrown(ix, town) < (folk.count + 1) * rules.eats)
    return town.damaged.includes("farm")?"Repair the Farm to grow food.":
      !gardenBeds(town)?"Build a Farm to grow food.":
      folkAt(town,garden)<gardenBeds(town)?"The town needs more food. Staff the kitchen garden or expand the Farm.":
      "Expand the Farm to grow more food.";
  const breach = lastBreach(town);
  if (breach !== undefined && town.day - breach < rules.safeDays)
    return `A raid got through on day ${breach}: they'll wait until it's been quiet for ${rules.safeDays} days.`;
  return undefined;
}

/**
 * The townsfolk's day (end of each day): they eat, pay their taxes, leave if
 * hungry, and new ones may arrive.
 */
export function folkDay(ix: Index, t: TownState): void {
  if (t.camp) return;
  const rules = ix.lib.townsfolk;
  const folk = t.folk;
  const {grown,eaten,beds,displaced,leave,tax,sustainable}=supplies(ix,t);
  if(!displaced)delete folk.displacedSince;
  if (!folk.count && !grown && !beds) return;
  if(displaced&&folk.displacedSince===undefined){
    folk.displacedSince=t.day;
    news(t,"Emergency shelter opened. Restore the Cottages before the end of day "+leave+" to keep everyone.","bad");
  }
  const food=folk.food+grown-eaten;
  const row=economyDay(t);
  row.grown+=grown;
  row.short+=Math.max(0,-food);
  row.eaten+=Math.min(eaten,folk.food+grown);
  row.overflow+=Math.max(0,food-foodCapacity(ix,t));
  folk.food=Math.min(foodCapacity(ix,t),Math.max(0,food));
  // Hunger and failed housing together cost at most one departure per night.
  if(folk.count&&(food<0||(leave!==undefined&&t.day>=leave))){
    const name=departSettler(ix,t);
    news(t,(food<0?"There isn't enough food. ":"Emergency shelter ran out. ")+name+" packed up and left.","bad");
    if(folk.count<=beds)delete folk.displacedSince;
  }
  residentDay(ix,t);
  book(t,"taxes",folk.count*tax);
  // Newcomers.
  if (whyNoSettlers(ix, t)) return;
  const come = roll(t, (rng) =>
    rng.next() < rules.arrivalChance + total(ix, t, "settlerChance") / 100
      ? rng.int(1, rules.arrivalMax)
      : 0,
  );
  const room = sustainable - folk.count;
  const n = Math.max(0, Math.min(come, room));
  if (!n) return;
  folk.count += n;
  settleResidents(ix,t);
  news(
    t,
    n === 1 ? "A settler moved into the Cottages." : `${n} settlers moved into the Cottages.`,
    "good",
  );
}

/** A raid got through: some of the townsfolk have had enough. */
export function folkScared(ix: Index, t: TownState, raid: RaidReport): void {
  if (raid.outcome !== "overrun" && raid.outcome !== "unopposed") return;
  const folk = t.folk;
  if (!folk.count) return;
  const gone = Math.min(folk.count, Math.ceil(folk.count * ix.lib.townsfolk.fleeOnRaid));
  const names=Array.from({length:gone},()=>departSettler(ix,t));
  if(!gone)return;
  news(
    t,
    `After the raid, ${names.join(", ")} packed up and left.`,
    "bad",
  );
}

export function releaseCover(ix: Index, town: TownState) {
  if(town.folk.displacedSince!==undefined&&town.folk.count<=housing(ix,town))delete town.folk.displacedSince;
  // Permanent staff keep first refusal on their old bench. Temporary
  // cover is released normally. Never displace a new hire or an apprentice.
  for(const r of town.folk.residents??[]){
    const shop=r.job?.startsWith("workshop:")?r.job.slice(9):undefined;
    if(shop&&town.damaged.includes(shop)&&!r.queueCover)r.resumeShop=shop;
    else if(r.job||r.training)delete r.resumeShop;
  }
  for (const [job, n] of Object.entries(town.folk.jobs)) {
    const room = folkRoom(ix, town, job);
    if (!room) delete town.folk.jobs[job];
    else if (n > room) town.folk.jobs[job] = room;
  }
  settleResidents(ix,town);
  const locals=town.folk.residents??[];
  for(const r of locals){
    const id=r.resumeShop;
    if(!id||town.damaged.includes(id))continue;
    delete r.resumeShop;
    const job="workshop:"+id;
    if(r.job||r.training||locals.some(p=>p.training?.mentor===r.hero.id)||!Object.hasOwn(town.workshops,id))continue;
    const filled=town.folk.jobs[job]??0;
    if(filled>=folkRoom(ix,town,job))continue;
    r.job=job;
    town.folk.jobs[job]=filled+1;
    news(town,r.hero.name+" is back at the "+ix.building(id).name+" after repairs.","good");
  }
}
