import {operating} from "./districts";
import {economyDay} from "./economy";
import { active as specialised } from "./specialisations";
import { onTownDuty } from "./loyalty";
/**
 * Workshops (M7.14, DESIGN.md §18.1): buildings that make things over days.
 * The Blacksmith forges, the Apothecary brews, the Sawmill saws. Each has
 * benches (its `workshop` effect) for heroes or porters at home, and a queue
 * of jobs from its recipes (content/recipes/). Materials and gold are paid
 * when a job is queued and given back if it's called off.
 *
 * Every day, each worker at home and on their feet puts in work on the job at
 * the front of the queue: more with the recipe's stat, less for a porter.
 * A finished job's goods go to the store (materials) or the store room. A day
 * at the bench is only half a day's rest (content/workshops.ts), so putting a
 * hero who just came home on the forge is a real choice.
 */
import type { RecipeDef } from "../../content/types";
import { heroSheet, type Hero } from "../hero";
import type { Index } from "../library";
import { type Job, type TownState, type Workshop, TownError } from "./state";
import { awaySet, findHero, materialsShort, materialWords, standing, willDeal } from "./read";
import { addMaterials, book, edit, listWords, news, useMaterials } from "./internal";

/** Benches a building has today (0 if it isn't a workshop, isn't built, or is damaged). */
export function benches(ix: Index, town: TownState, shopId: string): number {
  // The Black Market's door stays shut without an Evil hero on the books (M8.17: its bench too).
  if (!standing(town, shopId) || !willDeal(ix, town, shopId)) return 0;
  const level = town.buildings[shopId] ?? 0;
  const lvl = ix.building(shopId).levels[level - 1];
  return (lvl?.effects ?? []).reduce((n, e) => (e.type === "workshop" ? n + e.benches : n), 0);
}

/** Every building that is a workshop at some level, built or not. */
export const workshopIds = (ix: Index) =>
  ix.lib.buildings
    .filter((b) => b.levels.some((l) => l.effects.some((e) => e.type === "workshop")))
    .map((b) => b.id);

/** The workshops working today. */
export const openWorkshops = (ix: Index, town: TownState) =>
  workshopIds(ix).filter((id) => benches(ix, town, id) > 0);

const shopOf = (town: TownState, id: string): Workshop =>
  town.workshops[id] ?? { workers: [], queue: [] };

/** All of a workshop's recipes, and whether its level allows each today. */
export function recipesAt(
  ix: Index,
  town: TownState,
  shopId: string,
): { recipe: RecipeDef; ready: boolean }[] {
  const level = town.buildings[shopId] ?? 0;
  return ix.lib.recipes
    .filter((r) => r.workshop === shopId)
    .map((recipe) => ({ recipe, ready: level >= (recipe.level ?? 1) }));
}

/** "2 planks", "an iron sword", "chainmail". */
export function recipeWords(ix: Index, r: RecipeDef): string {
  if (r.name) return r.name;
  const n = r.count ?? 1;
  const item = ix.item(r.makes);
  const name = item.name.toLowerCase();
  // Armour is "chainmail", not "a chainmail".
  if (n === 1 && (item.slot === "armor" || item.slot === "material")) return name;
  if (n > 1) return `${n} ${name.endsWith("s") ? name : `${name}s`}`;
  return `${/^[aeiou]/.test(name) ? "an" : "a"} ${name}`;
}

/** Why this job can't be queued right now, or undefined if it can. */
export function cantQueue(
  ix: Index,
  town: TownState,
  shopId: string,
  recipeId: string,
): string | undefined {
  if(town.closed)return "Guild closed.";
  const r = ix.recipe(recipeId);
  const shop = ix.building(shopId);
  if (r.workshop !== shopId) return `That isn't made at the ${shop.name}.`;
  if (!benches(ix, town, shopId)) return `The ${shop.name} isn't working.`;
  if ((town.buildings[shopId] ?? 0) < (r.level ?? 1))
    return `The ${shop.name} needs level ${r.level} for that.`;
  if (shopOf(town, shopId).queue.length >= ix.lib.workshops.queue)
    return `The ${shop.name}'s queue is full.`;
  if(stoneOrderFor(ix,town,r)) return "Parts already reserved for this floor.";
  const short = materialsShort(ix, town, r.materials);
  if (short) return `Short of ${short}.`;
  if (town.gold < (r.gold ?? 0)) return "Not enough gold.";
  return undefined;
}

/** Queue a job at a workshop: its materials and gold are paid now. */
export function queueJob(ix: Index, town: TownState, shopId: string, recipeId: string): TownState {
  const why = cantQueue(ix, town, shopId, recipeId);
  if (why) throw new TownError(why);
  const t = edit(town);
  startJob(t,ix.recipe(recipeId));
  return t;
}

/** Apply a checked quote to the working copy. */
export function startJob(t:TownState,r:RecipeDef,automatic=false){
  const shopId=r.workshop;
  useMaterials(t, r.materials);
  book(t, "crafting", -(r.gold ?? 0));
  const shop = shopOf(t, shopId);
  shop.queue.push({ id: `j${t.nextThingId++}`, recipe: r.id, done: 0, ...(automatic?{standingOrder:true}:{}) });
  t.workshops[shopId] = shop;
}

/** Preserve progress and the relative order of linked manual jobs. */
export function manualFirst(town:TownState,id:string){
  const t=edit(town);
  const queue=t.workshops[id]?.queue;
  if(t.closed||!queue?.[0]?.standingOrder||queue.length<2)throw new TownError("No standing job to move.");
  queue.push(queue.shift()!);
  return t;
}

/** Price each repeat at the posted rate. A failed batch leaves the original queue intact. */
export function batchLimit(ix:Index,t:TownState,id:string,recipe:string){
  if(cantQueue(ix,t,id,recipe))return 0;
  const r=ix.recipe(recipe);
  return Math.min(ix.lib.workshops.queue-shopOf(t,id).queue.length,
    r.gold?Math.floor(t.gold/r.gold):Infinity,
    ...Object.entries(r.materials).map(([key,n])=>Math.floor((t.materials[key]??0)/n)));
}
export function queueBatch(ix:Index,t:TownState,id:string,recipe:string,count:number){
  if(!Number.isSafeInteger(count)||count<1||count>batchLimit(ix,t,id,recipe))throw new TownError("Cannot queue that batch.");
  for(let i=0;i<count;i++)t=queueJob(ix,t,id,recipe);
  return t;
}

export const toolCost={gold:600,materials:{"iron-bands":4,planks:6,"silk-cord":2}};
export function toolBlock(ix:Index,t:TownState,id:string){
  if(t.closed||t.camp||!benches(ix,t,id)||(t.buildings[id]??0)<2)return "Requires a working level 2 workshop";
  if(t.improvedShops?.includes(id))return "Installed";
  if(t.gold<toolCost.gold)return "Short of gold";
  return materialsShort(ix,t,toolCost.materials);
}
export function installTools(ix:Index,town:TownState,id:string){
  const why=toolBlock(ix,town,id);
  if(why)throw new TownError(why);
  const t=edit(town);
  useMaterials(t,toolCost.materials);
  book(t,"built",-toolCost.gold);
  (t.improvedShops??=[]).push(id);
  news(t,ix.building(id).name+" · precision tools installed. All workers produce 50% more each day.","good");
  return t;
}
export const toolRate=(t:TownState,id:string)=>
  (t.improvedShops?.includes(id)?1.5:1) * (id==="blacksmith" && specialised(t,"foundry") ? 1.5 : 1);

/** Call a job off: everything it cost comes back, whatever work went in. */
export function cancelJob(ix: Index, town: TownState, shopId: string, jobId: string): TownState {
  const t = edit(town);
  const shop = t.workshops[shopId];
  const job = shop?.queue.find((j) => j.id === jobId);
  if (!shop || !job) throw new TownError("That job isn't in the queue.");
  if(job.standingOrder&&t.delegation?.production?.[shopId]?.recipe===job.recipe){
    const orders=t.delegation;
    delete t.delegation.production[shopId];
    if(!orders.coverQueues&&!orders.wear&&!Object.values(orders.targets).some(Boolean)&&!Object.keys(orders.production??{}).length)
      delete t.delegation;
  }
  const final=job.forJob??job.id;
  for(const w of Object.values(t.workshops)){
    w.queue=w.queue.filter(j=>{
      if(j.id!==final&&j.forJob!==final)return true;
      const recipe=ix.recipe(j.recipe);
      addMaterials(t,j.held??recipe.materials);
      book(t,"crafting",recipe.gold??0);
      return false;
    });
  }
  releaseQueueCover(ix,t);
  return t;
}

/** Temporary workers return to the free pool once the queue empties or stalls on parts. */
export function releaseQueueCover(ix:Index,t:TownState){
  for(const r of t.folk.residents??[]){
    if(!r.queueCover || !r.job)continue;
    const first=t.workshops[r.job.slice(9)]?.queue[0];
    if(first&&!waitingOnParts(ix,first))continue;
    const n=t.folk.jobs[r.job]??0;
    if(n>1)t.folk.jobs[r.job]=n-1;
    else delete t.folk.jobs[r.job];
    delete r.job;
    delete r.queueCover;
  }
}

/** Which workshop a hero works at, if any. */
export const benchOf = (town: TownState, heroId: string): string | undefined =>
  Object.entries(town.workshops).find(([, w]) => w.workers.includes(heroId))?.[0];

/** Take a hero off any bench (in place). */
export function leaveBench(t: TownState, heroId: string): void {
  for (const w of Object.values(t.workshops)) w.workers = w.workers.filter((x) => x !== heroId);
}

/**
 * Put a hero (or porter) at a workshop's bench, or take them off (`shopId`
 * undefined). One job at a time: it takes them off any post or desk.
 */
export function assignBench(
  ix: Index,
  town: TownState,
  heroId: string,
  shopId: string | undefined,
): TownState {
  if (!findHero(town, heroId)) throw new TownError("They aren't in the guild.");
  const t = edit(town);
  leaveBench(t, heroId);
  if (!shopId) return t;
  const worker = findHero(t, heroId)!;
  if (!canWork(worker, awaySet(t))) throw new TownError("Choose a fit worker at home (hero or porter).");
  const shop = ix.building(shopId);
  const open = benches(ix, t, shopId);
  if (!open) throw new TownError(`The ${shop.name} isn't working.`);
  const w = shopOf(t, shopId);
  if (w.workers.length >= open) throw new TownError(`Every bench at the ${shop.name} is taken.`);
  for (const id of Object.keys(t.posts)) {
    t.posts[id] = t.posts[id]!.filter((x) => x !== heroId);
    if (!t.posts[id]!.length) delete t.posts[id];
  }
  if (t.research) t.research.desks = t.research.desks.filter((d) => d.hero !== heroId);
  w.workers.push(heroId);
  t.workshops[shopId] = w;
  const job = "workshop:" + shopId;
  if (t.folk.jobs[job]) t.folk.jobs[job] = benchFolk(ix, t, shopId);
  return t;
}

/** Work a hero puts in on this recipe in a day. */
export function workRate(ix: Index, h: Hero, r: RecipeDef): number {
  const rules = ix.lib.workshops;
  const stat = heroSheet(ix, h).stats[r.stat];
  const rate = Math.max(rules.minDay, rules.perDay + (stat - 10) * rules.perStat);
  return Math.round(rate * (h.porter ? rules.porter : 1) * 100) / 100;
}

/** Can this hero work a bench today? At home, on their feet, and not nursing an injury. */
export const canWork = (h: Hero, away: ReadonlySet<string>) =>
  (!h.untrained || !!h.porter) && !away.has(h.id) && h.condition === "ok" && h.hp > 0 && !h.injuries.length;

/** Townsfolk at a workshop's benches today (M7.15): in the seats the heroes leave. */
export function availableBenches(ix: Index, town: TownState, shopId: string, away:ReadonlySet<string>=awaySet(town)) {
  const busy = shopOf(town, shopId).workers.filter(id => {
    const h = findHero(town, id);
    return h && canWork(h, away);
  });
  return Math.max(0, benches(ix, town, shopId) - busy.length);
}

export function benchFolk(ix: Index, town: TownState, shopId: string, away:ReadonlySet<string>=awaySet(town)): number {
  const seats = availableBenches(ix, town, shopId, away);
  return Math.min(town.folk.jobs[`workshop:${shopId}`] ?? 0, Math.max(0, seats));
}

/** Everyone working a workshop today: heroes at home and fit, then townsfolk. */
export function hands(
  ix: Index,
  town: TownState,
  shopId: string,
  away: ReadonlySet<string>,
): { hero?: Hero; rate: (r: RecipeDef) => number }[] {
  const w = shopOf(town, shopId);
  const heroes = w.workers
    .slice(0, benches(ix, town, shopId))
    .map((id) => findHero(town, id))
    .filter((h): h is Hero => !!h && canWork(h, away))
    .map((h) => ({ hero: h, rate: (r: RecipeDef) => workRate(ix, h, r) }));
  const folk = Array.from({ length: benchFolk(ix, town, shopId, away) }, () => ({
    rate: () => ix.lib.workshops.settler,
  }));
  const multiplier=toolRate(town,shopId)*(operating(town,"district:industry")?1.25:1);
  return [...heroes, ...folk].map(h=>({...h,rate:(r:RecipeDef)=>multiplier*h.rate(r)}));
}

/** A staffed bench only counts if the first order can actually progress. */
export function workingHands(ix:Index,t:TownState,id:string,away:ReadonlySet<string>){
  const job=t.workshops[id]?.queue[0];
  return !job || waitingOnParts(ix,job) ? [] : hands(ix,t,id,away);
}

/** Days left on the queue at today's pace (Infinity with nobody working). */
export function queueDays(ix: Index, town: TownState, shopId: string, away: ReadonlySet<string>) {
  const w = shopOf(town, shopId);
  const workers = hands(ix, town, shopId, away);
  return w.queue.map((job) => {
    const r = ix.recipe(job.recipe);
    const pace = workers.reduce((s, h) => s + h.rate(r), 0);
    return pace ? (r.work - job.done) / pace : Infinity;
  });
}

/**
 * A day at the workshops (end of each day). Returns the ids of heroes who
 * worked, so they only get part of a day's rest.
 */
export function workshopDay(ix: Index, t: TownState, away: ReadonlySet<string>): Set<string> {
  const worked = new Set<string>();
  for (const [shopId, w] of Object.entries(t.workshops)) {
    const workers = workingHands(ix, t, shopId, away);
    if (!workers.length) continue;
    const made: RecipeDef[] = [];
    for (const h of workers) {
      if (h.hero) worked.add(h.hero.id);
      // Each worker's day goes on the front job; what's left over starts the next.
      let left = 1;
      while (left > 0 && w.queue.length) {
        const job: Job = w.queue[0]!;
        if(waitingOnParts(ix,job))break;
        const r = ix.recipe(job.recipe);
        const rate = h.rate(r);
        const need = r.work - job.done;
        if (rate * left < need - 1e-9) {
          job.done = Math.round((job.done + rate * left) * 100) / 100;
          left = 0;
        } else {
          left -= need / rate;
          w.queue.shift();
          const parent=job.forJob&&Object.values(t.workshops).flatMap(s=>s.queue).find(j=>j.id===job.forJob);
          if(parent&&parent.held){
            const need=ix.recipe(parent.recipe).materials[r.makes]??0;
            const reserved=parent.held[r.makes]??0;
            const amount=Math.min(need-reserved,r.count??1);
            parent.held[r.makes]=reserved+amount;
            if(amount<(r.count??1))addMaterials(t,{[r.makes]:(r.count??1)-amount});
          }else finish(ix,t,r);
          const row=economyDay(t);
          row.made+=r.count??1;
          row.used+=Object.values(r.materials).reduce((a,b)=>a+b,0);
          made.push(r);
        }
      }
    }
    if (made.length) {
      const counts = new Map<string, number>();
      for (const r of made) counts.set(r.id, (counts.get(r.id) ?? 0) + 1);
      const what = [...counts].map(([id, n]) => {
        const r = ix.recipe(id);
        if (r.name) return n > 1 ? `${r.name} (${n} times)` : r.name;
        return recipeWords(ix, { ...r, count: (r.count ?? 1) * n });
      });
      news(t, `The ${ix.building(shopId).name} finished ${listWords(what)}.`, "good");
    }
  }
  return worked;
}

/** A finished job: the goods go to the store or the store room. */
function finish(ix: Index, t: TownState, r: RecipeDef): void {
  const n = r.count ?? 1;
  if (ix.item(r.makes).slot === "material") addMaterials(t, { [r.makes]: n });
  else for (let i = 0; i < n; i++) t.stash.push(r.makes);
}

/** What a job costs, in words: "3 iron ore" or "2 planks and 10 gold". */
export function costWords(ix: Index, r: RecipeDef): string {
  const parts = [materialWords(ix, r.materials), r.gold ? `${r.gold} gold` : ""].filter(Boolean);
  return parts.join(" and ");
}

/** Take anyone who has left the guild off the benches. */
export function tidyBenches(t: TownState): void {
  for (const w of Object.values(t.workshops)) w.workers = w.workers.filter((x) => findHero(t, x));
}

/** Direct components only. Credit unfinished batches without spending them
 * before they reach the store. The final job is always a separate choice. */
export function componentPlan(ix:Index,t:TownState,recipe:string){
  const r=ix.recipe(recipe);
  const plan=planMaterials(ix,t,r);
  if(stoneOrderFor(ix,t,r))plan.blocked="Parts already reserved for this floor.";
  return plan;
}

export function planMaterials(ix:Index,t:TownState,target:{materials:Readonly<Record<string,number>>;gold?:number}){
  const rows=Object.entries(target.materials).map(([id,need])=>{
    const have=t.materials[id]??0;
    const source=ix.lib.recipes.find(r=>r.makes===id);
    const queued=Object.values(t.workshops).flatMap(s=>s.queue).reduce((sum,job)=>{
      const r=ix.recipe(job.recipe);
      return sum+(!job.forJob&&r.makes===id?r.count??1:0);
    },0);
    const batches=source?Math.ceil(Math.max(0,need-have-queued)/(source.count??1)):0;
    return {id,need,have,queued,source,batches};
  });
  const jobs:RecipeDef[]=[];
  const inputs:Record<string,number>={};
  let cost=0;
  for(const {source,batches} of rows){
    if(!source)continue;
    for(let i=0;i<batches;i++){
      jobs.push(source);
      cost+=source.gold??0;
      for(const [id,n] of Object.entries(source.materials))inputs[id]=(inputs[id]??0)+n;
    }
  }
  let blocked:string|undefined;
  // Check all jobs against a shared balance, including queue space per shop.
  const slots:Record<string,number>={};
  for(const job of jobs){
    const id=job.workshop;
    slots[id]=(slots[id]??shopOf(t,id).queue.length)+1;
    blocked??=cantQueue(ix,t,id,job.id);
    if(slots[id]>ix.lib.workshops.queue)blocked??=ix.building(id).name+" queue is full.";
  }
  const short=materialsShort(ix,t,inputs);
  if(short)blocked??="Short of "+short+".";
  if(cost>t.gold)blocked??="Short of gold.";
  if(!jobs.length)blocked??="No components to queue.";
  return {rows,jobs,inputs,cost,total:cost+(target.gold??0),blocked};
}

export function waitingOnParts(ix:Index,job:Job){
  return !!job.held&&Object.entries(ix.recipe(job.recipe).materials).some(([id,n])=>(job.held![id]??0)<n);
}

// Only link new jobs. Existing orders can still be cancelled independently.
export function chainQuote(ix:Index,t:TownState,recipe:string){
  const plan=componentPlan(ix,t,recipe),r=ix.recipe(recipe);
  const held:Record<string,number>={},inputs={...plan.inputs};
  let blocked=plan.blocked;
  for(const row of plan.rows){
    if(row.have<row.need&&row.queued)blocked??="Wait for the existing component order.";
    const n=row.source?Math.min(row.have,row.need):row.need;
    held[row.id]=n;
    inputs[row.id]=(inputs[row.id]??0)+n;
  }
  const missing=materialsShort(ix,t,inputs);
  if(missing)blocked??="Short of "+missing+".";
  if(plan.total>t.gold)blocked??="Short of gold for the final job.";
  if(!benches(ix,t,r.workshop)||(t.buildings[r.workshop]??0)<(r.level??1))blocked??="Final workshop unavailable.";
  if(shopOf(t,r.workshop).queue.length+plan.jobs.filter(j=>j.workshop===r.workshop).length>=ix.lib.workshops.queue)
    blocked??="Leave space for the final job.";
  return {blocked,inputs,held,total:plan.total,jobs:plan.jobs};
}
export function queueChain(ix:Index,town:TownState,recipe:string){
  const q=chainQuote(ix,town,recipe);
  if(q.blocked)throw new TownError(q.blocked);
  const r=ix.recipe(recipe);
  const t=edit(town);
  const final:Job={id:"j"+t.nextThingId++,recipe,held:q.held,done:0};
  useMaterials(t,q.inputs);
  book(t,"crafting",-q.total);
  for(const j of q.jobs){
    const w=t.workshops[j.workshop]??=shopOf(t,j.workshop);
    w.queue.push({id:"j"+t.nextThingId++,recipe:j.id,done:0,forJob:final.id});
  }
  (t.workshops[r.workshop]??=shopOf(t,r.workshop)).queue.push(final);
  return t;
}

export function queueComponents(ix:Index,t:TownState,recipe:string){
  const plan=componentPlan(ix,t,recipe);
  if(plan.blocked)throw new TownError(plan.blocked);
  return plan.jobs.reduce((state,r)=>queueJob(ix,state,r.workshop,r.id),t);
}

export function stalledWorkshops(ix:Index,t:TownState){
  const away=awaySet(t);
  // Staffing notices should only offer help when a worker could start now.
  return openWorkshops(ix,t).filter(id=>{
    const job=t.workshops[id]?.queue[0];
    return job && !waitingOnParts(ix,job) && !hands(ix,t,id,away).length;
  });
}


/** A staffed bench can still miss its deadline if the faster hands leave. */
export function benchDelays(ix:Index,t:TownState){
  const away=awaySet(t);
  const after=new Set([...away,...t.party,...t.porters]);
  return openWorkshops(ix,t).flatMap(id=>{
    const job=shopOf(t,id).queue[0];
    if(!job || waitingOnParts(ix,job))return [];
    const lost=hands(ix,t,id,away).flatMap(h=>h.hero&&after.has(h.hero.id)?[h.hero.name]:[]);
    if(!lost.length)return [];
    const before=queueDays(ix,t,id,away)[0]!;
    const next=queueDays(ix,t,id,after)[0]!;
    if(!Number.isFinite(next)||next<=before)return [];
    const recipe=ix.recipe(job.recipe);
    return [ix.building(id).name+" · "+recipeWords(ix,recipe)+" ("+Math.floor(100*job.done/recipe.work)+
      "%) · Work slows without "+lost.join(", ")+". Estimated finish at reduced pace · day "+
      (t.day+Math.ceil(before))+" → "+(t.day+Math.ceil(next))+"."];
  });
}

/** Preview the actual selected crew, including porters and any civilian cover. */
export function benchWarnings(ix:Index,t:TownState) {
  const away=awaySet(t);
  const leaving=new Set([...t.party,...t.porters]);
  const remaining=new Set([...away,...leaving]);
  const spare=availableCover(t,remaining);
  return openWorkshops(ix,t).flatMap(id=>{
    const w=shopOf(t,id), job=w.queue[0];
    if(!job || hands(ix,t,id,remaining).length)return [];
    const workers=hands(ix,t,id,away).flatMap(y=>y.hero&&leaving.has(y.hero.id)?[y.hero]:[]);
    const worker=workers[0]?.id;
    if(!worker)return [];
    const recipe=ix.recipe(job.recipe);
    const replacement=spare.sort(bySuitability(ix,t,recipe)).shift();
    const due=t.day+Math.ceil(queueDays(ix,t,id,away)[0]!);
    const forecast=waitingOnParts(ix,job)?" Waiting for parts.":" Current finish · day "+due+". Without cover there is no finish date until someone returns.";
    return [{id,worker,replacement,job:job.id,warning:ix.building(id).name+" · "+
      recipeWords(ix,recipe)+" pauses when "+workers.map(x=>x.name).join(", ")+
      (workers.length===1?" leaves.":" leave.")+" Nobody will be working the bench. Progress · "+Math.floor(100*job.done/recipe.work)+"%."+forecast}];
  });
}

export function coverBench(ix:Index,t:TownState,plan:ReturnType<typeof benchWarnings>[number]){
  const next=plan.replacement;
  if(!next||onTownDuty(t,next)||t.party.includes(next.id)||t.porters.includes(next.id)||
    !benchWarnings(ix,t).some(x=>x.id===plan.id&&x.job===plan.job&&x.worker===plan.worker))return t;
  return assignBench(ix,assignBench(ix,t,plan.worker,undefined),next.id,plan.id);
}

// Choose only idle hands for the shortcut. Moving a worker off another duty
// remains a deliberate choice in the full staffing controls.
function availableCover(t:TownState,away:ReadonlySet<string>){
  return t.roster.filter(h=>!onTownDuty(t,h)&&canWork(h,away));
}

function bySuitability(ix:Index,t:TownState,recipe:RecipeDef){
  const filed=new Set(t.parties.flatMap(p=>[...p.heroes,...p.porters]));
  const rank=(h:Hero)=>filed.has(h.id)?3:t.party.includes(h.id)?2:h.porter?0:1;
  return (a:Hero,b:Hero)=>rank(a)-rank(b)||workRate(ix,b,recipe)-workRate(ix,a,recipe);
}

export function reliefWorker(ix:Index,t:TownState,id:string){
  const job=shopOf(t,id).queue[0];
  const away=awaySet(t);
  if(!job || !benches(ix,t,id) || hands(ix,t,id,away).length)return;
  // Suggest each worker once, even if the same hero is best at two benches.
  const pool=availableCover(t,away);
  for(const other of stalledWorkshops(ix,t)){
    if(other===id)break;
    const front=shopOf(t,other).queue[0]!;
    pool.sort(bySuitability(ix,t,ix.recipe(front.recipe))).shift();
  }
  const spare=pool.sort(bySuitability(ix,t,ix.recipe(job.recipe)))[0];
  if(!spare)return;
  const workers=shopOf(t,id).workers;
  const release=workers.length>=benches(ix,t,id)?workers[0]:undefined;
  if(workers.length>benches(ix,t,id))return;
  return {spare,release,job:job.id};
}

export function staffPausedBench(ix:Index,t:TownState,id:string,job:string,hero:string){
  const plan=reliefWorker(ix,t,id);
  if(!plan || plan.job!==job || plan.spare.id!==hero)return t;
  const state=plan.release?assignBench(ix,t,plan.release,undefined):t;
  return assignBench(ix,state,hero,id);
}

// Both forging methods draw from the same unique set of floor shards.
export function queuedStone(ix:Index,t:TownState,floor:number){
  const set=ix.lib.shards.find(s=>s.floor===floor);
  if(!set)return;
  for(const shop of Object.values(t.workshops)){
    const job=shop.queue.find(j=>{
      const r=ix.recipe(j.recipe);
      return r.materials[set.item] && ix.item(r.makes).tags.includes("seal-stone");
    });
    if(job)return job;
  }
}

export function stoneOrderFor(ix:Index,t:TownState,r:RecipeDef){
  if(!ix.item(r.makes).tags.includes("seal-stone"))return;
  const set=ix.lib.shards.find(s=>r.materials[s.item]);
  return set && queuedStone(ix,t,set.floor);
}

// Run the real queue on isolated production data. This preserves same-night
// handoffs, preceding jobs, shared benches and fractional work at today's rates.
export function orderForecast(ix:Index,t:TownState,job:Job){
  const shop=ix.recipe(job.recipe).workshop;
  const preview={...t,economy:undefined,workshops:structuredClone(t.workshops),materials:{...t.materials},stash:[...t.stash]};
  const away=awaySet(t);
  for(let nights=1;nights<=365;nights++){
    workshopDay(ix,preview,away);
    if(!preview.workshops[shop]!.queue.some(j=>j.id===job.id))
      return "Expected day "+(t.day+nights)+" with current staffing";
    if(!Object.keys(preview.workshops).some(id=>workingHands(ix,preview,id,away).length))break;
  }
  const blocked=Object.entries(preview.workshops).filter(([id,w])=>
    (id===shop || w.queue.some(j=>j.forJob===job.id)) && w.queue.length && !hands(ix,preview,id,away).length);
  return blocked.length?"Needs a worker or repair · "+blocked.map(([id])=>ix.building(id).name).join(", "):"Waiting for earlier orders";
}
