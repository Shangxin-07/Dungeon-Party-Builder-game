import {bestClass} from "../../sim/hero";
import {owedTotal,retainerBill} from "../../sim/town/read";
import {levelSteps} from "../levelSteps";
import { healingNights } from "../../sim/town/read";
import { recovery } from "../town/advice";
import { pendingPromotion } from "./checks";
import type { TutorialStep } from "../../content/tutorial";
import { inCampClass } from "../../sim/hero";
import type { Index } from "../../sim/library";
import {
  awaySet, cantLaunch, fitForPost, hirePrice, postWorkers,
  partySlots, rosterSize, underConstruction, type TownState,
} from "../../sim/town";

type Hint = Pick<TutorialStep, "title" | "text" | "todo" | "target" | "fold" | "building" | "moveSalvager">;

// Plan around the whole camp. The roster itself has no party alignment.
function minerAdvice(ix: Index, t: TownState) {
  const counts = new Map<string, number>();
  for (const h of t.roster) counts.set(h.alignment, (counts.get(h.alignment) ?? 0) + 1);
  const count = (id: string) => counts.get(id) ?? 0;
  const order = ["neutral", "good", "evil"]
    .filter(id => id === "neutral" || !count(id === "good" ? "evil" : "good"))
    .sort((a, b) => count(b) - count(a));
  const pick = order.map(id => t.recruits.find(h => h.alignment === id)).find(Boolean);
  const roster = [...counts].sort((a,b) => b[1]-a[1])
    .map(([id,n]) => n + " " + ix.alignment(id).name).join(", ");
  const first = ix.alignment(order[0]!).name;
  const avoid = count("good") && !count("evil") ? "Avoid Evil for now." :
    count("evil") && !count("good") ? "Avoid Good for now." : "Keep Good and Evil apart.";
  const advice = pick ? "I’d hire " + pick.name + " (" + ix.alignment(pick.alignment).name + ")" +
    (pick.alignment === order[0] ? "." : " since no " + first + " miner is here.") :
    "No good fit today. Wait for a " + first + " miner or start the Hall.";
  return {
    pick,
    text: roster + " in camp. " + advice + " " + avoid +
      " Miners keep their personal alignment. For each future crew, 3 of 4 must match to set the party alignment. A divided crew loses morale.",
  };
}

export function campHint(ix: Index, t: TownState): Hint {
  const timber = t.materials.timber ?? 0;
  const ore = t.materials["iron-ore"] ?? 0;
  const wall = !!t.buildings.palisade;
  const id = wall ? "guild-hall" : "palisade";
  const work = underConstruction(t, id);
  const level = ix.building(id).levels[0]!;
  const need = level.materials?.timber ?? 0;
  const wait = (title: string, text: string): Hint => ({
    title, text, target: ".next-day", todo: "Advance with Next day.",
  });
  const job = (post: string, text: string): Hint => ({
    title: "Posts round the pit", text, fold: "posts", target: "#post-" + post,
    todo: free > 0 ? "Choose a free miner in the drop-down." : "Use Stand down to free someone from another post.",
  });
  const count = (post: string) => postWorkers(ix, t, post).length;
  const available = t.roster.filter(h => fitForPost(h, new Set())).length;
  const free = available - ix.lib.posts.reduce((n, p) => n + count(p.id), 0);
  if (!available && t.roster.length)
    return wait("Let the miners recover", "Injured miners cannot gather. Pass a day and check their recovery.");
  if (work) {
    if (!wall && t.day >= 5 && !count("lookout") && work.daysLeft > 1 && available > 1)
      return job("lookout", "While the wall goes up, a lookout gives 1 defence and warns of tomorrow’s climb. You can also keep gathering and pass a day.");
    return wait(ix.building(id).name + " underway",
      work.daysLeft + (work.daysLeft === 1 ? " day" : " days") + " of work left. Helpers can finish sooner. " +
      (wall ? "When the guild opens, the seam closes and daily pay starts." : "Keep gathering. If the wall runs late, move one salvager to Lookout."));
  }
  if (wall && t.buildings["guild-hall"]) return wait("Hold the camp", "Check Buildings for damage and repair the camp.");
  if (wall && free > 0 && count("seam") < 2 && (t.posts.seam?.length ?? 0) < 2)
    return job("seam", "Under Work the seam, open Put someone here… and choose the free miner. They’ll earn gold overnight.");
  if (wall && free > 0 && (t.posts.salvage?.length ?? 0) < 3)
    return job("salvage", "Put your spare miner on salvage for more timber and ore.");
  const recruit = t.recruits[0];
  if (wall && t.roster.length < rosterSize(ix, t) && recruit && !t.buildings["guild-hall"]) {
    const {pick, text} = minerAdvice(ix, t);
    const price = hirePrice(ix, t, pick ?? recruit);
    if (t.gold >= price) return {
      title: "An extra pair of hands", fold: "recruits",
      target: pick ? "#camp-hire-" + pick.id : "#recruits-heading",
      text,
      todo: pick ? "Hire for " + price + " gold and confirm, or start the Hall in Buildings → Guild."
        : "Next day for new faces, or Buildings → Guild.",
    };
    if (!count("seam")) return job("seam", "Work the seam for the next hire or build the Hall under Buildings → Guild.");
    const worker = (t.posts.seam?.length ?? 0) < ix.post("seam").slots
      ? postWorkers(ix,t,"salvage")[0] : undefined;
    const hint = wait("Optional fifth miner",
      "Guild Hall · "+timber+"/"+need+" timber. Fifth miner · "+t.gold+"/"+price+" gold. "+
      (worker ? "Move a salvager to the seam to earn gold faster, or check the Hall now."
        : "Keep the seam working overnight, or check the Hall now."));
    return worker ? { ...hint, moveSalvager: worker.name } : hint;
  }
  if (timber < need && ore >= 2) return {
    title: "Trade for timber", text: "You have " + timber + " of " + need + " timber. The miners trade 2 ore for 1 timber. You can also wait for salvage.",
    fold: "camp", target: "#camp-trade-0", todo: "Trade or pass a day.",
  };
  if (t.gold < level.cost && !count("seam")) return job("seam", "Work the seam for the gold you need to build.");
  if (timber < need && !count("salvage")) return job("salvage", "Salvage brings the timber and ore you need to build.");
  if (timber < need || t.gold < level.cost) {
    if (!wall && t.day >= 5 && !count("lookout") && count("salvage") > 1)
      return job("lookout", "Move a salvager to Lookout for an extra point of defence while you gather. Keep advancing days to collect supplies.");
    return wait("Gather for the " + ix.building(id).name,
      timber + " of " + need + " timber" + (level.cost ? " · " + t.gold + " gold (" + level.cost + " needed)" : "") +
      ". Posts keep working each night. The repeat-day warning is safe to confirm while you wait.");
  }
  return {
    title: wall ? "Ready to found the guild?" : "Raise the Palisade",
    building: id, fold: "buildings", target: "#building-" + id + " button",
    text: wall ? "The Hall opens expeditions. Daily pay starts and the seam closes once the camp is held. Build now to earn loot and XP, or keep mining for a reserve while the pit grows stronger." :
      t.buildings.gate ? "The Palisade adds 6 defence. With the gate that’s 9. Keep gathering during construction." : "The Palisade adds 6 defence. Until it is ready, staff the barricade or build a Pit Gate.",
    todo: wall ? "Build in Guild when ready." : "Start the Palisade in Defences.",
  };
}

/** Resolve the current instruction from live town state without moving the
 * saved cursor. All the alternative camp routes share the same build step. */
export function guide(ix: Index, t: TownState, step: TutorialStep): TutorialStep {
  if (step.id === "build") {
    const hint=campHint(ix,t);
    return {...step,fold:undefined,...hint,
      offerHall:!!t.buildings.palisade && !t.buildings["guild-hall"] && !underConstruction(t,"guild-hall") && hint.building!=="guild-hall"};
  }
  if (step.id === "first-hires") {
    const count = t.roster.filter(h=>!h.porter).length;
    return {...step, title:"Your first heroes · "+count+" of 3",
      target:"#recruits-heading",
      text:"Choose an available class, then Hire and confirm. Look for a front line and healing. Porters carry loot and use a free place.",
      todo:t.freeHires+" free signing"+(t.freeHires===1?"":"s")+" left. Pick for me fills the remaining places."};
  }
  if (step.id==="debrief") {
    const trip=t.trips.at(-1);
    if(trip?.account) return {...step,title:"Witness report · "+trip.account.by,
      text:trip.account.by+" left on floor "+trip.account.floor+". Read what they saw. Check the Pit for missing crew before planning another trip."};
    const loot=t.haul.length;
    return {...step,title:(trip?.name || "Expedition")+" · first report",
      text:"Check who made it home, injuries and XP. Coins are already in the treasury. "+
        (loot?loot+(loot===1?" item awaits":" items await")+" your decision. Choose Next to review the haul.":"No haul to settle. Choose Next to plan another trip.")};
  }
  if(step.id==="camp-held"){
    const miner=t.roster.find(h=>!h.porter&&inCampClass(ix,h)&&!awaySet(t).has(h.id));
    if(miner)return {...step,target:"#hero-card-"+miner.id+" .train-box",
      todo:miner.name+" qualifies for "+ix.cls(bestClass(ix,miner.stats)).name+". Choose the starred class or another available role. Aim for a front line and healing."};
  }
  if (step.id === "posts" && (t.posts.salvage?.length ?? 0) >= 3)
    return { ...step, target: "#post-seam", todo: "Put the fourth miner on Work the seam." };
  if (step.id === "away") {
    if (t.volunteersDay === t.day && !t.outings.length && t.party.length && !t.camp)
      return { ...step, title: "Your volunteers are ready", fold: "party", target: ".party-orders",
        text: "The volunteers brought their own kit. Try a short trip to floor 1 to rebuild your funds.",
        todo: "Check the retreat rule before sending them out." };
    const action = recovery(ix, t);
    if (action?.fold === "away")
      return { ...step, title: "Overdue", target: "#" + action.target, text: action.text, todo: action.label };
    if (action && (!action.label || action.fold === "recruits" || action.fold === "market" || action.fold === "back"))
      return { ...step, title: "Regroup", fold: action.fold || undefined,
        target: action.target ? "#" + action.target : ".town-top",
        text: action.text, todo: action.label || "Open Menu and choose Load to switch slots." };
    const out = t.outings[0];
    if (!out) return { ...step, title: "Check the pit", fold: "lost", target: "#lost-heading", text: "Check for missing heroes and recovery options.", todo: "Look under The Pit." };
    return { ...step, title:out.name+" · expected day "+out.expected, todo:"Check Next day at the top of the screen.",
      text:"Today is day "+t.day+". Check tonight’s defence, then use Next day until the crew returns. You can work in town between nights." };
  }
  if (step.id === "promotion") {
    const h = pendingPromotion(t);
    const up = h?.levelUps[0];
    if (!h || !up) return step;
    const target = "#level-up-" + h.id;
    if (!up.classId) return { ...step, target, title: h.name + " reached level " + up.level,
      text: "Stay with " + ix.cls(h.classId).name + " to build on existing skills, or start another class at level 1. This choice is permanent.",
      todo: "Choose which class gets the level." };
    const choices = [up.offers.length ? "a perk" : "", up.freeStat ? "a stat" : ""].filter(Boolean);
    return { ...step, target, title: h.name + " · " + ix.cls(up.classId).name,
      text: choices.length ? "The class gains are in. Choose " + choices.join(" and ") + " to finish this level." : "Review the new class gains.",
      todo: "Press "+levelSteps(up).action+" to confirm." };
  }
  if (step.id === "again") {
    if (pendingPromotion(t)) return { ...step, title: "Your heroes earned a level", fold: "roster",
      target: "#level-up-" + pendingPromotion(t)!.id, text: "Spend the new level before the next trip. Open Guild → Roster → Review all level-ups to see who’s ready." };
    if(!t.party.length&&t.outings.length)
      return {...step,title:"Waiting for news",target:".next-day",fold:undefined,
        text:t.outings.map(o=>o.name+" · expected day "+o.expected).join(". ")+". Use Next day to wait, or prepare another crew."};
    const why = cantLaunch(ix, t);
    if (why) return { ...step, text: why + " Check supplies before going back. I’ll return for your first level-up." };
  }
  if (!["gear", "party", "orders", "send"].includes(step.id)) return step;
  const away = awaySet(t);
  const heroes = t.roster.filter(h => !h.porter && !away.has(h.id));
  const trained = heroes.filter(h => !inCampClass(ix, h));
  const fit = trained.filter(h => fitForPost(h, away));
  const miner = heroes.find(h => inCampClass(ix, h) && fitForPost(h, away));
  const missing = fit.find(h => !t.party.includes(h.id));
  if(step.id==="orders"&&t.party.length&&!t.parties.length&&!cantLaunch(ix,t))
    return {...step,text:"Try a delve on floor 1 with the default retreat rule. Save as Party A keeps this lineup and its orders. You can also save when sending."};
  if (step.id === "gear" && fit.some(h => t.party.includes(h.id))) {
    const unarmed=fit.filter(h=>t.party.includes(h.id) && (!h.equipment.weapon || ix.item(h.equipment.weapon).tags.includes("makeshift")));
    const departure={...t,roster:t.roster.filter(h=>!t.party.includes(h.id)&&!t.porters.includes(h.id))};
    const due=owedTotal(t)+retainerBill(ix,departure);
    const pay=" If this party leaves now, keep "+due+" gold for tonight’s home payroll and arrears.";
    const extra=t.freeHires ? "You still have "+t.freeHires+" free signing"+(t.freeHires===1?"":"s")+" in Recruits. " : missing&&t.party.length<partySlots(ix,t)?"Add more heroes in Roster or choose Review kit. ":"";
    return !unarmed.length ? { ...step, text: extra+"Everyone has a proper weapon. Check armour and healing supplies, then choose Next for orders." }
      : {...step,text:extra+"Check weapons for "+unarmed.map(h=>h.name).join(", ")+". Kit out party uses stores first. Check the cost before buying."+pay+" Choose Next for orders."};
  }
  if (fit.length < 2 && miner && !t.trips.length && !t.outings.length)
    return { ...step, fold: "roster", target: "#hero-card-"+miner.id+" .train-box", title: "Train another adventurer", text: "Choose a class for " + miner.name + " or use Pick for me.", todo: "Train a fit miner." };
  if (!trained.length)
    return { ...step, fold: "recruits", target: "#recruits-heading", title: "Recruit adventurers", text: "Hire someone who can go below. Porters only carry supplies.", todo: "Check Looking for work." };
  if (!fit.length) {
    const days = Math.min(...trained.map(h => Math.max(1, ...h.injuries.map(i => healingNights(ix,t,i.days)))));
    return { ...step, fold: "roster", target: ".next-day", title: "Time to recover",
      text: "No trained hero can leave today. Check again in " + days + (days === 1 ? " day." : " days.") + " You can hire or train others while you wait.",
      todo: "Use Next day to rest." };
  }
  if ((step.id === "party" || (step.id === "gear" && !t.party.length)) && missing)
    return { ...step, fold: "roster", ...(step.id === "gear" ? { title: "Pick the party", text: "Add a fit hero to equip the party." } : {}), target: "#hero-card-" + missing.id + " .hero-actions", todo: "Add " + missing.name + " or another fit hero." };
  const why = cantLaunch(ix, t);
  if (why && (step.id === "send" || step.id === "orders")) {
    const blocked = t.roster.find(h => [...t.party, ...t.porters].includes(h.id) && !fitForPost(h, away));
    return { ...step, title: "Before you leave", text: why,
      fold: blocked || !t.party.length ? "roster" : "party",
      target: blocked || !t.party.length ? "#hero-card-" + (blocked ?? missing)!.id + " .hero-actions" : ".party-orders",
      todo: blocked ? "Deselect them or wait for recovery." : t.party.length ? "Review the orders." : "Add a fit hero." };
  }
  return step;
}
