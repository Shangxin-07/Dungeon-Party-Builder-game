import {chapterDays,endeavour,type AfterStone} from "./afterStone";
import type { Index } from "../library";
import { knownMonsters, monsterTier, monsterNeeds } from "../research";
import { shardPlace, stoneOf } from "../shards";
import { fieldCases, studyPlan, type StudyPlan } from "./research";
import { standing,awaySet } from "./read";
import { cacheHint, huntHint, shardProgress, type ShardStatus } from "./shards";
import type { TownState } from "./state";
import { benches, costWords, hands, waitingOnParts } from "./workshops";
import { sealStoneId } from "../../content/types";
import { heartState } from "../dungeon";
import { currentHeart, coreBlockers, heartWay } from "./core";
import { chapters } from "./story";

interface Step {
  text: string;
  fold: string;
  priority: number;
}
function clue(ix: Index, t: TownState, s: ShardStatus, levels: number, status:StudyPlan["status"]): Step {
  const { source, set } = shardPlace(ix, s.id);
  const where =
    "Floor " + s.floor + " · " + ix.floor(s.floor).name + " (for the floor " + set.floor + " seal). ";
  const trip = (priority: number, text: string) => ({ priority, text: where + text, fold: "party" });
  if (s.state === "lead")
    return trip(1, "The Library marked the spot. Send a normal delve here to dig up the shard.");
  if (source.kind === "cache")
    return trip(
      5,
      "Explore rooms with Scouting above " + source.hidden + " for a chance to spot the hidden shard. "+cacheHint(t.shards[s.id]?.searches??0),
    );
  if (source.kind === "bearer")
    return trip(
      levels >= source.stand ? 4 : 7,
      huntHint(t.shards[s.id]?.tracks??0,source.stand,ix.monster(source.monster).name),
    );
  const known=knownMonsters(t);
  const missing = source.monsters.filter((m) => monsterTier(ix, t, m,known) < 2);
  const met = missing.find((m) => known.has(m) && monsterTier(ix, t, m,known) === 1);
  if (missing.length && !met) {
    const ready=fieldCases(ix,t).find(x=>missing.includes(x.id)&&x.count>=3);
    if(ready)return {priority:2,fold:"research",text:where+"Investigate "+ix.monster(ready.id).name+" in the floor "+ready.floor+" field reports, then assign a researcher."};
    return trip(
      6,
      "The Library needs reports of " +
        missing.map(m=>{
          const monster=ix.monster(m);
          const floor=Math.ceil(monster.variant?.minLevel??0);
          return monster.name+(floor && floor<=t.dungeon.floors.length ? " (try floor "+floor+" · "+ix.floor(floor).name+")":"");
        }).join(" and ") +
        " before it can map this shard. Encounter it or investigate three successful returns in Library research. Then study it.",
    );
  }
  const work = met
    ? "Study " +
      ix.monster(met).name +
      " (" +
      (t.research.monsters[met] ?? 0) +
      "/" +
      monsterNeeds(ix, ix.monster(met))[0] +
      ") to help map this shard."
    : "Map the shard (" +
      (s.points ?? 0) +
      "/" +
      source.points +
      "). Use a research desk or commission a survey.";
  if (!standing(t, "library"))
    return {
      priority: 4,
      fold: "buildings",
      text: where + (t.damaged.includes("library") ? "Repair" : "Build") + " the Library. " + work,
    };
  const state=met?"Study · "+status("monster:"+met)+". ":"";
  return { priority: met ? 3 : 2, fold: "research", text: where + work+" "+state+"Search · "+status("shard:"+s.id)+"." };
}

// Keep the destination separate from the seal it serves. Only use reports
// the guild has received, even when an outing already has a result.
export function floorClues(ix: Index, t: TownState, floor: number, levels: number) {
  let plan:StudyPlan|undefined;
  const status=(id:string)=>(plan??=studyPlan(ix,t)).status(id);
  return shardProgress(ix, t).flatMap((f) =>
    f.shards
      .filter((s) => s.floor === floor && s.state !== "found")
      .map((s) => ({ id: s.id, ...clue(ix, t, s, levels,status) })),
  );
}
interface StoryStep {
  goal: string;
  text: string;
  fold: string;
  floor?: number;
  missing?: Step[];
}

/** The stair opened by this chapter, even when rereading it in a later act. */
export function beyondStone(ix:Index,id:string){
  const index=ix.lib.hearts.findIndex(h=>h.id===id);
  const heart=ix.lib.hearts[index],next=ix.lib.hearts[index+1];
  if(!heart||!next)return;
  const depth=heart.floor+1;
  const reward=index===0?"Once you hold floor 5, a forward camp can support a permanent foothold. ":
    "The last descent needs seals on floors 7, 8 and 9. Beyond them lies the choice to mend or bind the Emberstone. ";
  return reward+"The stair below the "+heart.stone+" opens onto floor "+depth+" · "+ix.floor(depth).name+
    ". The next heart is the "+next.stone+" on floor "+next.floor+
    ". Hold every gateway above it before the assault. Seals block the stairs, but monsters already above them can regroup. Patrol the Diggings to protect the town.";
}

export function storyStep(ix: Index, t: TownState, plan?:StudyPlan): StoryStep {
  const status=(id:string)=>(plan??=studyPlan(ix,t)).status(id);
  if (t.camp) return { goal:"Hold the camp", text:"Keep the miners safe and open the guild to begin the Foreman’s day-book.", fold:"camp" };
  const heart = currentHeart(ix,t);
  const state = heartState(t.dungeon,heart.id);
  if (state.shut) {
    const way = heartWay(t,heart);
    const c=t.afterStone;
    if(c?.finish&&!c.legacy)return {goal:"Choose a permanent legacy",text:"Compare both legacies in the Pit when you’re ready.",fold:"hearthstone"};
    if(c?.endeavour&&!c.endeavour.finish){
      const goal=endeavour(c.way);
      return {goal:goal.title,text:c.endeavour.credit+" / "+goal.target+" "+goal.unit+" · "+goal.text,fold:"hearthstone"};
    }
    if(c)return {goal:c.way==="mended"?"The Long Peace":"The Kiln watch",
      text:c.finish?c.entries.at(-1)!.text:"Day "+(t.day-c.start+1)+" of 42 · "+(c.way==="mended"?"Review family visits and pensions.":watchProgress(c,t.day)),fold:"foremans-pages"};
    return way ? { goal:way.ending.title, text:way.ending.text+" An optional 42-night chapter is available in the Pit.", fold:"foremans-pages" }
      : { goal:"The last decision", text:"Compare mending and binding the stone in the Pit. The choice is permanent.", fold:"hearthstone" };
  }
  const blockers = coreBlockers(ix,t,heart);
  const breach = blockers.find(b=>t.dungeon.stones[b.floor]?.damaged);
  if (breach) return {
    goal:"Restore the gateway on floor "+breach.floor,
    text:"Mend the breached gateway below "+ix.floor(breach.floor).name+" before attempting the heart.",
    fold:"hearthstone", floor:breach.floor,
  };
  if (!blockers.length) return {
    goal:state.reached ? "Return to the heart" : "The way to the heart is open",
    text:"In Guild → Prepare expedition → Orders, select floor "+heart.floor+". Under The heart · "+heart.stone+", choose “shut it off for good”.",
    fold:"party",
  };
  const floors = shardProgress(ix, t);
  const count = floors.flatMap((f) => f.shards).filter((s) => s.state === "found").length;
  const page = chapters(ix).find((c) => c.when.kind === "shards" && t.story[c.id] === undefined);
  const goal =
    page?.when.kind === "shards"
      ? count >= page.when.count
        ? "New page due at day’s end."
        : "Day-book page at " +
          page.when.count +
          (page.when.count === 1 ? " discovery (" : " discoveries (") +
          count +
          " found). "
      : "";
  const depth = Math.max(
    1,
    ...Object.values(t.records).map((r) => r.deepest),
    ...t.memorial.map((m) => m.record.deepest),
  );
  const levels = t.roster.filter((h) => t.party.includes(h.id)).reduce((n, h) => n + h.level, 0);
  const routes: (StoryStep & { rank:number; left:number; priority:number })[] = [];
  for (const { set, held, need, shards } of floors) {
    const floor = set.floor;
    if (t.dungeon.stones[floor] || floor >= heart.floor) continue;
    const stone = (id:string) => stoneOf(ix,id)?.set.floor === floor;
    const name = "Floor "+floor+" · "+ix.floor(floor).name;
    const route = (rank:number, stage:string, fold:string, text:string, missing:Step[]=[]) => {
      routes.push({rank, floor, left:need-held, priority:missing[0]?.priority??0,
        goal:name+" · "+stage, fold, text, missing});
    };
    if (Object.keys(t.materials).some(id=>t.materials[id] && stone(id))) {
      route(0,"Seal Stone ready","party","Send a strong party to floor "+floor+" with orders to set the stone on the stairs. The floor below will fight back.");
    } else if (t.outings.some(o=>o.result.orders.stone && stone(o.result.orders.stone))) {
      route(1,"Stone on expedition","away","Wait for the crew’s report before sending another stone.");
    } else if (Object.values(t.workshops).some(w=>w.queue.some(j=>stone(ix.recipe(j.recipe).makes)))) {
      const [shop,w]=Object.entries(t.workshops).find(([,w])=>w.queue.some(j=>stone(ix.recipe(j.recipe).makes)))!;
      const first=w.queue[0]!;
      const workers=hands(ix,t,shop,awaySet(t)).length;
      const state=waitingOnParts(ix,first)?"Awaiting components":!workers?"Assign a worker":
        stone(ix.recipe(first.recipe).makes)?"In progress":"Another job is ahead";
      route(2,"Seal Stone queued","workshops",ix.building(shop).name+" · "+state+" · "+workers+" working hands");
    } else if (held >= need) {
      route(3,"All shards home",ix.lib.sealing.ways.some(w=>benches(ix,t,w.workshop))?"workshops":"buildings",
        "Forge the Seal Stone at the Temple or Black Market. It takes "+
        costWords(ix,ix.recipe(sealStoneId(set,ix.lib.sealing.ways[0]!.id)))+
        ". See Seal stones → Component plan in the workshop to order missing parts.");
    } else {
      const missing = shards.filter(s=>s.state!=="found").map(s=>{
        const step = clue(ix,t,s,levels,status);
        if (s.floor<=depth || step.fold!=="party") return step;
        return {...step, priority:8+s.floor-depth, text:"When ready for a deeper trip, consider this lead. "+step.text};
      }).sort((a,b)=>a.priority-b.priority);
      const next = missing[0];
      const stage = held+"/"+need+" shards in store";
      if (!next) {
        route(4,stage,t.sites.length?"lost":t.outings.length?"away":"party",
          "All shards were discovered. Check outstanding trips and recovery sites for the missing materials.");
      } else {
        route(4,stage,next.fold,next.text,missing);
      }
    }
  }
  // Finish work in progress before starting another set. When equally close,
  // prefer a lead the selected crew can follow at its current depth.
  const best = routes.sort((a,b)=>a.rank-b.rank || a.left-b.left || a.priority-b.priority || a.floor!-b.floor!)[0];
  if (!best) return {goal,fold:"foremans-pages",text:"Review the Foreman’s pages for the way to the heart."};
  return {floor:best.floor, fold:best.fold, text:best.text, missing:best.missing,
    goal:[best.goal, goal.trim()].filter(Boolean).join(" · ")};
}

export function watchProgress(c:AfterStone,day:number){
  const needed=35-c.secure;
  const remaining=chapterDays-(day-c.start);
  return c.secure+" secure nights · "+(needed<=0?"Double bonus earned":
    needed>remaining?"Standard bonus at the end of the watch":needed+" more needed for the double bonus");
}
