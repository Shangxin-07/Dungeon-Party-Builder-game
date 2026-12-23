import type { Index } from "../library";
import { monsterTier, monsterNeeds } from "../research";
import { shardPlace, stoneOf } from "../shards";
import { standing } from "./read";
import { shardProgress, type ShardStatus } from "./shards";
import type { TownState } from "./state";
import { benches } from "./workshops";
import { chapters } from "./story";

interface Step {
  text: string;
  fold: string;
  priority: number;
}
function clue(ix: Index, t: TownState, s: ShardStatus, levels: number): Step {
  const { source, set } = shardPlace(ix, s.id);
  const where =
    "Floor " + s.floor + " · " + ix.floor(s.floor).name + " (for the floor " + set.floor + " seal). ";
  const trip = (priority: number, text: string) => ({ priority, text: where + text, fold: "party" });
  if (s.state === "lead")
    return trip(1, "The Library marked the spot. Send a normal delve here to dig up the shard.");
  if (source.kind === "cache")
    return trip(
      5,
      "Explore rooms with Scouting above " + source.hidden + " for a chance to spot the hidden shard.",
    );
  if (source.kind === "bearer")
    return trip(
      levels >= source.stand ? 4 : 7,
      "More orders → thin it out. During extra fights at " +
        Math.round(source.below * 100) +
        "% capacity or less the bearer may appear. It takes " +
        source.stand +
        " combined levels of conscious heroes to face it. Longer hunts risk exhaustion.",
    );
  const missing = source.monsters.filter((m) => monsterTier(ix, t, m) < 2);
  const met = missing.find((m) => monsterTier(ix, t, m) === 1);
  if (missing.length && !met)
    return trip(
      6,
      "The Library needs reports of " +
        missing.map((m) => ix.monster(m).name).join(" and ") +
        " before it can map this shard.",
    );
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
  return { priority: met ? 3 : 2, fold: "research", text: where + work };
}

// Keep the destination separate from the seal it serves. Only use reports
// the guild has received, even when an outing already has a result.
export function floorClues(ix: Index, t: TownState, floor: number, levels: number) {
  return shardProgress(ix, t).flatMap((f) =>
    f.shards
      .filter((s) => s.floor === floor && s.state !== "found")
      .map((s) => ({ id: s.id, ...clue(ix, t, s, levels) })),
  );
}
export function storyStep(ix: Index, t: TownState) {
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
  const options: Step[] = [];
  for (const { set, held, need, shards } of floors) {
    const floor = set.floor;
    if (t.dungeon.stones[floor]) continue;
    const stone = (id: string) => stoneOf(ix, id)?.set.floor === floor;
    if (Object.keys(t.materials).some((id) => t.materials[id] && stone(id)))
      return {
        goal,
        fold: "party",
        text:
          "The Seal Stone is ready. Send a strong party to floor " +
          floor +
          " with orders to set it on the stairs. The floor below will fight back.",
      };
    if (held >= need)
      return {
        goal,
        fold: ix.lib.sealing.ways.some((w) => benches(ix, t, w.workshop)) ? "workshops" : "buildings",
        text:
          "All floor " + floor + " shards are home. Forge the Seal Stone at the Temple or Black Market.",
      };
    if (Object.values(t.workshops).some((w) => w.queue.some((j) => stone(ix.recipe(j.recipe).makes))))
      return {
        goal,
        fold: "workshops",
        text: "The floor " + floor + " Seal Stone is queued. Check the bench has a worker.",
      };
    const remaining = shards.filter((s) => s.state !== "found");
    if (!remaining.length)
      options.push({
        priority: 4,
        fold: t.sites.some((s) => !s.outing)
          ? "lost"
          : t.outings.length
            ? "away"
            : "party",
        text:
          "Floor " +
          floor +
          " is short of materials despite every discovery. Check outstanding trips and recovery sites.",
      });
    for (const s of remaining) {
      const step = clue(ix, t, s, levels);
      if (s.floor <= depth || (step.fold !== "party" && floor <= depth)) options.push(step);
      else if (s.floor === depth + 1)
        options.push({
          ...step,
          priority: 8,
          text: "When ready for a deeper trip, consider this lead. " + step.text,
        });
    }
  }
  return {
    goal,
    ...(options.sort((a, b) => a.priority - b.priority)[0] ?? {
      fold: "foremans-pages",
      text: "Review the Foreman’s pages for the way to the heart.",
    }),
  };
}
