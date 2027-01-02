import { fieldJob, objectives } from "../expedition/objectives";
import { terrainRoute } from "./terrain";
import { crewTactics, familiarLinks } from "../crewTactics";
import { commandWarnings, groupRisk, successor, successionLine } from "../leadership";
import { prepareDeparture } from "./launch";
import { describeParty, partyAlignment } from "../alignment";
import { benchWarnings, benchDelays } from "./workshops";
import { researchDesks } from "./research";

import {assess,warning} from "./safety";
import {pendingLeave} from "./leave";
import {projectedBand} from "../pressure";
import {consequence,opinion as standing} from "./loyalty";
import {dangerous,orderWarning} from "./care";
import { meetsGoal, pending, waitingFor } from "./companions";
import { DEFAULT_ORDERS } from "../expedition";
import { fatigueTier, inCampClass } from "../hero";
import type { Index } from "../library";
import { isLow } from "../morale";
import { gearCheck } from "../report";
import { edit, news } from "./internal";
import {journeyPlan,shaftRisk,transferFare} from "./cage";
import {startFloor,tripDays} from "../expedition/clock";
import {forwardCamp} from "./digging";
import { openPosts, postWorkers, postFolk, routeDays, usualDays, usualHours, awaySet, defence, fitForPost, forecast, forecastWords, haggler, maxHp, nextCommand, rosterSize, sellPrice } from "./read";
import { makeHero } from "./start";
import { hirePrice } from "./roster";
import { newRecord, TownError, type TownState } from "./state";

function dutyNotices(ix:Index,t:TownState){
  const away=awaySet(t);
  const after=new Set([...away,...t.party,...t.porters]);
  const posts=openPosts(ix,t).filter(p=>postWorkers(ix,t,p.id,away).length &&
    !postWorkers(ix,t,p.id,after).length && !postFolk(ix,t,p.id,after));
  const readers=t.research.desks.slice(0,researchDesks(ix,t)).filter(d=>{
    const h=t.roster.find(x=>x.id===d.hero);
    return h&&!away.has(h.id)&&after.has(h.id);
  });
  const risks=[...benchWarnings(ix,t).map(w=>w.warning),...benchDelays(ix,t),
    ...readers.map(d=>t.roster.find(h=>h.id===d.hero)!.name+" leaves a Library desk.")];
  const routine:string[]=[];
  for(const post of posts) (post.id==="salvage"?routine:risks).push(post.name+" left unstaffed.");
  return {risks,routine};
}

export function dutyChanges(ix:Index,t:TownState){
  const {risks,routine}=dutyNotices(ix,t);
  return [...risks,...routine];
}

/** A decision for the player, never an automatic end. A party that may
 * return, even after being written off, is still a reason to wait. */
export function insolvency(ix: Index, t: TownState) {
  if (t.closed || t.overland?.active.length || t.outings.length || t.freeHires || t.haul.length ||
      t.roster.some(h => !h.porter) || t.gold >= ix.lib.town.hireCost) return;
  const bonus = haggler(ix, t).bonus;
  const stores = t.stash.reduce((sum, id) => sum + sellPrice(ix, ix.item(id), bonus,t), 0);
  const fee = Math.min(ix.lib.town.hireCost, ...t.recruits.map(h => hirePrice(ix,t,h)));
  const short = fee - stores - t.gold;
  if (short <= 0) return;
  return { stores, short, available: t.volunteersDay === undefined && rosterSize(ix,t) - t.roster.length >= 2 };
}

export function acceptVolunteers(ix: Index, town: TownState, names: readonly string[]) {
  if (!insolvency(ix, town)?.available) throw new TownError("Emergency volunteers are unavailable.");
  const t = edit(town);
  const classes = t.camp ? [ix.lib.opening.campClass, ix.lib.opening.campClass] : ["fighter", "cleric"];
  const joined: string[] = [];
  t.volunteersDay = t.day;
  t.party = [];
  t.porters = [];
  delete t.leader;
  delete t.deputy;
  t.orders = { ...DEFAULT_ORDERS };
  for (const cls of classes) {
    const h = makeHero(ix, t, names, cls);
    t.roster.push(h);
    t.records[h.id] = newRecord(t.day);
    if (!t.camp) t.party.push(h.id);
    joined.push(h.name);
  }
  news(t, joined.join(" and ") + " answered the guild’s last call. They brought their own kit.", "good");
  return t;
}

export function closeGuild(ix: Index, t: TownState): TownState {
  if (t.closed || t.overland?.active.length || t.outings.length) throw new TownError("Resolve outstanding expeditions before closing.");
  return { ...t, closed: insolvency(ix,t) ? "defeat" : "retired" };
}

export function readyHeroes(ix: Index, town: TownState) {
  const away = awaySet(town);
  return town.roster.filter(h => !h.porter && !inCampClass(ix,h) && fitForPost(h,away));
}

/** Vary room count without inspecting the hidden expedition roll. Keep the
 * search deadline on the same typical route as launch, even after a retreat. */
export function returnWindow(ix:Index,t:TownState,walk=false){
  const ride=journeyPlan(ix,t,t.orders.targetFloor,walk);
  const camp=forwardCamp(ix,t);
  // Normal encounters can already meet a thinning target. In that case no
  // side tunnels are needed. Keep fixed challenges in both estimates.
  const quick={...t.orders,clearPercent:undefined};
  const hours=(rooms:"few"|"many")=>usualHours(ix,rooms==="few"?quick:t.orders,ride.lift,camp,ride.emergency,rooms);
  const day=(h:number)=>t.day+tripDays(ix.lib.time.startHour,h);
  const earliest=day(hours("few")),late=day(hours("many"));
  const due=t.day+(walk ? usualDays(ix,t.orders,0,camp) : routeDays(ix,t,t.orders,ride.lift,camp,ride.emergency));
  const early=Math.min(earliest,due);
  const skipped=startFloor(t.orders.targetFloor,ride.lift,camp).cage;
  return {early,late,due,text:(early===late?"Around day "+early:"Days "+early+"–"+late)+
    " for a full route. Rooms and rest stops vary. "+
    (t.orders.clearPercent&&!t.orders.rescue&&!t.orders.mission?"Kills along the way count towards the hunt, so side tunnels may be unnecessary. ":"")+
    (skipped?"Cage skips "+skipped+(skipped===1?" floor":" floors")+" each way. ":"")+
    "A retreat or fewer fights can bring the crew home earlier."};
}

/** Only use knowledge available before departure. This also handles saved parties. */
function returnAdvice(ix:Index,t:TownState) {
  const crew=t.roster.filter(h=>t.party.includes(h.id));
  const floor=t.orders.targetFloor;
  if(!crew.length||floor<3||t.dungeon.hearts.emberstone?.way?.id==="mended")return;
  const low=Math.min(...crew.map(h=>h.level));
  const worn=crew.filter(h=>h.fatigue>=30||h.injuries.length);
  if(low>=floor&&!worn.length&&floor<5)return;
  const lift=journeyPlan(ix,t).lift,camp=forwardCamp(ix,t);
  const {first}=startFloor(floor,lift,camp);
  const climb=first<floor?"the climb through floor "+(floor-1):"the trip home";
  const text="Return risk · "+(low<floor?"Lowest level "+low+" against floor "+floor+". ":"")+
    (worn.length?worn.map(h=>h.name).join(", ")+" may tire early. ":"")+
    "Scouting doesn’t clear the route. Save healing for "+climb+" or turn back earlier.";
  return {text,atRisk:low<floor||worn.length>0};
}

export function endurance(ix:Index,t:TownState){
  return returnAdvice(ix,t)?.text;
}

/** Use the same cage risk and projected wall strength on the rotation and send screens. */
export function departureWatch(ix:Index,t:TownState,walk=false){
  const floor=t.orders.targetFloor;
  const walls = defence(ix,t,new Set([...awaySet(t), ...t.party, ...t.porters]));
  const ride=journeyPlan(ix,t,floor,walk);
  let raid:{day:number;wall:number;threat:number;text:string}|undefined;
  const m=t.dungeon.pressure?.pending;
  if(m){
    const when=m.due-t.dungeon.days;
    const wall=defence(ix,t,new Set([...awaySet(t), ...t.party,...t.porters]),m.due);
    const power=projectedBand(ix,t.dungeon,m);
    const threat=power?power+Math.max(shaftRisk(t),ride.lift&&ride.mode==="operational"?1:0):0;
    raid={day:t.day+when,wall,threat,text:(m.siege?"Siege":m.allies?"Joint raid":"Raid")+" on day "+(t.day+when)+" · "+ix.floor(m.floor).name+(m.allies?" with "+ix.floor(m.allies).name:"")+
      " currently "+threat+" before further patrols against "+wall+" defence if this crew is away."};
  }
  const tonight = forecast(ix,t)[0];
  if(tonight&&ride.lift&&ride.mode==="operational"&&!shaftRisk(t)){
    if(tonight.strength)tonight.strength++;
    if(tonight.estimate)tonight.estimate++;
  }
  const risk=t.camp?undefined:warning(ix,t,walls,tonight,!tonight&&ride.lift&&ride.mode==="operational"&&!shaftRisk(t)?1:0);
  return {walls,ride,tonight,raid,risk};
}

// Classify at the source so changing a line of text never hides a warning.
// Travel quotes stay visible, while stable crew conditions can be expanded.
export function departureBriefing(ix: Index, t: TownState, walk=false) {
  const heroes = t.party.flatMap(id => t.roster.find(h=>h.id===id) ?? []);
  const floor = t.orders.targetFloor;
  const reasons: string[] = [], travel:string[]=[];
  const conditions:{label:string;text:string}[]=[];
  const briefing={risks:reasons, travel, conditions};
  if (!heroes.length) return briefing;
  for(const h of heroes)if(h.revival&&(!h.equipment.weapon||!h.equipment.armor))
    reasons.push(h.name+" has returned from the Temple without a full kit. Review weapons and armour before leaving.");
  const kitCount=reasons.length;
  for (const q of t.companions.requests) {
    const speaker=heroes.find(h=>h.id===q.who);
    if(!speaker && heroes.some(h=>h.id===q.friend) && pending(q) && q.state==="apart" && !waitingFor(t,q))
      reasons.push("Sending "+q.name+" without "+t.roster.find(h=>h.id===q.who)?.name+" costs a day of the repair window.");
    if(speaker && pending(q) && q.state==="apart" && !q.repair && !waitingFor(t,q)) {
      reasons.push("Apologise to "+speaker.name+" before departure or this trip won’t repair the promise.");
      continue;
    }
    if (speaker && pending(q) && (q.state==="accepted" || q.state==="apart") && !meetsGoal(q,t.party,floor) && !waitingFor(t,q))
      reasons.push("You promised "+speaker.name+" a trip with "+q.name+(q.target?" targeting floor "+q.target+" or deeper":"")+(q.state==="apart"?". This trip won’t repair it.":". Sending now breaks that promise. Trust drops to "+consequence(standing(t,q.who),"promise",5)+"."));
  }
  const reserve = readyHeroes(ix,t).filter(h => !t.party.includes(h.id)&&!t.porters.includes(h.id));
  if (reasons.length-kitCount > 1) reasons.push("Promises · " + reasons.splice(kitCount).join(" "));
  for (const h of t.roster) {
    const r = h.revival;
    if (r && r.count > 1 && r.day === t.day && !r.rushed && (t.party.includes(h.id) || t.porters.includes(h.id)))
      reasons.push(h.name + " asked for a night above ground after resurrection. Sending today drops trust to "+consequence(standing(t,h.id),"resurrection",5)+" and costs 1 reputation.");
  }
  for(const leave of pendingLeave(t)){
    const applicant=heroes.find(h=>h.id===leave.id);
    if(applicant)reasons.push(applicant.name+" needs leave by day "+leave.due+
      (leave.kind==="family"?". Sending them away risks missing their last goodbye.":". This trip could cost them their chance."));
  }
  const duties=dutyNotices(ix,t);
  reasons.push(...duties.risks);
  for(const text of duties.routine) conditions.push({label:"Salvage unstaffed",text});
  const risk=returnAdvice(ix,t);
  if(risk?.atRisk)reasons.push(risk.text);
  else if(risk)conditions.push({label:"Long climb",text:risk.text});
  const levels = heroes.filter(h => h.levelUps.length);
  if (levels.length) reasons.push("Unspent level-ups · " + levels.map(h => h.name).join(", ") + ". Choose upgrades in Roster.");
  if (heroes.length === 1) reasons.push(reserve.length
    ? "Solo trip. Nobody can help if " + heroes[0]!.name + " falls."
    : "This sends your last fit adventurer alone. Nobody will be able to mount a rescue.");
  else if (!reserve.length) reasons.push("No fit adventurer will remain for a rescue.");
  if (t.orders.retreat.kind === "never") reasons.push("Orders forbid retreat even at low health.");
  if(dangerous(t)) reasons.push("Trust · "+heroes.map(h=>orderWarning(t,h)).join(", ")+". No more last stands until a safe return (two for Cautious). Reputation −1.");
  const mix = partyAlignment(ix,heroes);
  if (mix.divided || mix.friction) {
    const text=describeParty(ix,heroes);
    if(heroes.some(h=>isLow(ix,h)))reasons.push(text);
    else conditions.push({label:mix.divided?"Divided crew":"Alignment clash",text});
  }
  const noFront = !heroes.some(h => h.row === "front");
  const noHealing = !heroes.some(h => h.pack.some(id => ix.item(id).tags.includes("heal")));
  reasons.push(...terrainRoute(ix,t,walk).wards);
  if(t.dungeon.hearts.emberstone?.way?.id!=="mended")reasons.push(...equipmentAdvice(ix, floor, heroes));
  if (noFront) reasons.push("The back row is exposed.");
  if (noHealing) reasons.push("Nobody carries healing supplies.");
  const command = nextCommand(ix,t);
  if (t.orders.formation || t.orders.signal) reasons.push(...crewTactics(heroes,t.orders,familiarLinks(t,t.party)).blocked);
  const fallback = command.leader && successor(ix,heroes,command.leader.id,t.deputy);
  if (fallback && (fallback.over || t.deputy)) {
    (fallback.over?reasons:travel).push("If " + command.leader!.name + " falls · " + successionLine(fallback) +
      (fallback.over && heroes.length>2 ? ". Followers may ignore orders. " + groupRisk(fallback) : "."));
  }
  if (command.over && heroes.length > 1 && heroes.length === t.party.length) {
    const {t: ready} = prepareDeparture(ix,t);
    reasons.unshift(...commandWarnings(ix, ready.party.map(id => ready.roster.find(h => h.id === id)!), ready.leader));
  }
  const worn = heroes.filter(h => h.hp <= maxHp(ix,h) / 2 || fatigueTier(ix,h));
  if (worn.length) reasons.push("Consider resting " + worn.map(h => h.name).join(", ") + ".");
  const {walls,ride,tonight,raid,risk:w}=departureWatch(ix,t,walk);
  const job=fieldJob(t.orders);
  if(job) travel.push(objectives[job].name+" · "+objectives[job].hours+" extra hours. "+objectives[job].detail);
  if(job || t.orders.mission==="scout" || floor>=3 || t.orders.clearPercent || t.orders.bearer || t.orders.rescue || t.orders.stone){
    const camp=forwardCamp(ix,t);
    const window=returnWindow(ix,t,walk);
    const walkDays=usualDays(ix,t.orders,0,camp,false);
    const ordinary=usualDays(ix,{...t.orders,clearPercent:undefined,bearer:undefined},ride.lift,camp,ride.emergency);
    travel.push(window.text+" Expected home day "+window.due+" for search planning"+(ride.lift?" · walking instead, day "+(t.day+walkDays):"")+
      (t.orders.clearPercent||t.orders.bearer?" · without the hunt, day "+(t.day+ordinary):"")+
      ". Search from day "+(window.due+1)+" if overdue."+
      (reserve.length?" Fit reserve now · "+reserve.map(h=>h.name).join(", ")+".":""));
  }
  if(ride.lift&&ride.cageNote)travel.push(ride.cageNote+" · included below.");
  if(ride.transfer)travel.push("Change at floor 5 · second cage past floor "+ride.lift+" · "+transferFare+" gold included.");
  if(ride.reason)reasons.push("No transfer · "+ride.reason);
  if(walk&&floor===1&&ride.depth)travel.push("Walking · no fare or winch wear.");
  else if(ride.depth&&ride.blocked) {
    const text=ride.blocked+". The crew will walk.";
    if(t.orders.rescue||ride.cost>t.gold)reasons.push(text);
    else conditions.push({label:"Walking · "+ride.blocked,text});
  }else if(ride.depth)travel.push("Mine Cage · "+ride.mode+" · "+ride.cost+" gold return. "+(t.gold-ride.cost)+" gold left.");
  if(raid)reasons.push(raid.text);
  if (tonight && tonight.strength > walls)
    reasons.push("Tonight’s forecast is " + forecastWords(tonight) + " against " + walls + " defence after departure.");
  if(w){
    if(w.blind&&w.gap>0)reasons.push("The miners hear trouble at the pit. Check Civilian safety before leaving.");
    if(!w.blind&&w.gap>=6){
      const atRisk=assess(t,w.gap).reached.filter(g=>!g.route).flatMap(g=>g.people.map(p=>p.name));
      if(atRisk.length)reasons.push("Exposed after departure · "+atRisk.join(", ")+". Review Civilian safety before leaving.");
    }
  }
  return briefing;
}

export function departureRisks(ix: Index, t: TownState, walk=false): string[] {
  const {risks,travel,conditions}=departureBriefing(ix,t,walk);
  return [...risks,...travel,...conditions.map(c=>c.text)];
}

export function equipmentAdvice(ix: Index, floor: number, heroes: TownState["roster"]) {
  const lines = gearCheck(ix, floor, heroes, true).map(g => g.text);
  for (const h of heroes) {
    const weapon = h.equipment.weapon;
    if (!weapon || ix.item(weapon).tags.includes("makeshift"))
      lines.push(h.name + " · " + (weapon ? ix.item(weapon).name : "empty weapon slot") + " — equip a class weapon.");
  }
  if (lines.length) lines.push("Kit out uses the best gear in store. Buy better at the Market"+(floor>1?", or try a shallower floor.":"."));
  return lines;
}
