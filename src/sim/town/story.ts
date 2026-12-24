/**
 * The story (M8.21, DESIGN.md §20): chapters (content/story/) open as the
 * guild earns them. Each brings news, a page of the Foreman's day-book for
 * the Foreman's pages panel, and maybe a reveal about a floor, shown with
 * that floor's shards.
 *
 * A chapter opens on the day its trigger is met: the guild starts delving,
 * enough shards are found, a Seal Stone is set, or a party reaches the
 * Hearthstone's heart (or shuts it off). Each opens once, ever.
 */
import type { ChapterDef, StoryTrigger } from "../../content/types";
import type { Index } from "../library";
import type { TownState } from "./state";
import { news } from "./internal";
import { heartState } from "../dungeon";

/** Has the guild done what this trigger asks? */
export function storyDue(ix: Index, town: TownState, when: StoryTrigger): boolean {
  switch (when.kind) {
    case "start":
      return !town.camp;
    case "shards":
      return Object.values(town.shards).filter((s) => s.found !== undefined).length >= when.count;
    case "sealed":
      return !!town.dungeon.stones[when.floor];
    case "core": {
      const s = heartState(town.dungeon, when.heart ?? ix.lib.hearts[0]!.id);
      return when.shut ? !!s.shut : s.reached > 0;
    }
    case "way":
      return heartState(town.dungeon, when.heart).way?.id === when.way;
  }
}

/** Open every chapter now due, in order, with its news (changes `t`). */
export function storyDay(ix: Index, t: TownState): void {
  for (const c of chapters(ix)) {
    if (t.story[c.id] !== undefined || !storyDue(ix, t, c.when)) continue;
    t.story = { ...t.story, [c.id]: t.day };
    news(t, c.news, "story");
  }
}

/** Every chapter, in order. */
export const chapters = (ix: Index): ChapterDef[] =>
  [...ix.lib.story].sort((a, b) => a.order - b.order);

/** The chapters the guild has opened, in order, with the day each opened. */
export const storySoFar = (ix: Index, town: TownState) =>
  chapters(ix).flatMap((c) =>
    town.story[c.id] !== undefined ? [{ chapter: c, day: town.story[c.id]! }] : [],
  );

/** What the opened chapters reveal about this floor. */
export const floorReveals = (ix: Index, town: TownState, floor: number): string[] =>
  storySoFar(ix, town)
    .filter((s) => s.chapter.reveal?.floor === floor)
    .map((s) => s.chapter.reveal!.text);

// Different fates of a single heart occupy one place in the day-book.
export function pageCount(ix:Index) {
  return new Set(chapters(ix).map(c=>c.when.kind==="way"?"way/"+c.when.heart:c.id)).size;
}

export function endingPage(ix:Index,t:TownState,heart:string,way?:string) {
  return storySoFar(ix,t).find(({chapter:{when}})=>way
    ? when.kind==="way" && when.heart===heart && when.way===way
    : when.kind==="core" && when.shut && (when.heart??ix.lib.hearts[0]!.id)===heart
  )?.chapter;
}

// The names belong to the original shift. Never reconstruct them from a later roster.
export function shiftBoard(t:TownState) {
  const shift=t.firstShift;
  if(!shift?.length) return [];
  const names=shift.map(h=>h.name).join(", ");
  const lines=["The first shift · "+names+". Someone chalked the names on a loose plank so the watch could count everyone back in."];
  if(t.camp) return lines;
  lines.push("The plank went up inside the Guild Hall. They hung the new slate beside it. Nobody wanted to wipe the old one clean.");
  if(t.story["first-shard"]!==undefined)
    lines.push("The first fragment left a scorch mark on the plank. The chalk inside the mark shines in the dark.");
  for(const miner of shift){
    for(const entry of t.records[miner.id]?.returnsFromDeath??[])
      lines.push("Day "+entry.died+" · "+miner.name+" fell"+(entry.party?" with "+entry.party:"")+
        ". Day "+entry.day+" · The watch chalked their name back in.");
  }
  for(const {floor,seal} of sealHistory(t)){
    const miners=shift.filter(h=>seal.crew?.includes(h.name)).map(h=>h.name);
    lines.push("Day "+seal.day+" · A brass nail marks floor "+floor+"."+
      (miners.length?" Beside it, the first shift’s marks — "+miners.join(", ")+".":""));
  }
  if(t.story["the-heart-stilled"]!==undefined)
    lines.push("When the first heart stopped, a name showed through under the chalk. Tamm. The watch moved the lantern closer.");
  if(t.story["coalstone-stilled"]!==undefined)
    lines.push("A strip of black stone now holds the chalk. The watch carved a notch for the hand that reaches for it without looking.");
  if(t.story["emberstone-mended"]!==undefined)
    lines.push("The names went dark at last. Someone traced each one in fresh chalk. There’s a drawing of a house underneath, with a window for every hand on that first shift.");
  else if(t.story["emberstone-bound"]!==undefined)
    lines.push("The old scorch mark is warm enough to dry wet gloves. The watch put up hooks, one under each name. The night shift still counts everyone back in.");
  return lines;
}

export function sealHistory(t:TownState){
  return Object.entries(t.dungeon.stones)
    .filter(([,s])=>s.reported!==undefined || !s.crew)
    .map(([f,seal])=>({floor:Number(f),seal})).sort((a,b)=>a.seal.day-b.seal.day);
}

/** Marginalia survive news expiry and don't change chapter completion. */
export function foremanNotes(t:TownState){
  const dates=Object.values(t.shards).flatMap(s=>s.found===undefined?[]:[s.found]).sort((a,b)=>a-b);
  const notes:[number|undefined,string][]=[
    [dates[1],"Two pieces. Tamm wouldn’t let me put them together until he’d drawn the edges."],
    [dates[4],"Five now. The men argue over which way up the marks go. Turn the lamp down and they all point home."],
    [dates[6],"The seventh has a thumbprint in it. The stone was soft when somebody pressed it."],
    [dates[7],"Number eight fits the notch in my desk. I cut that notch myself, yesterday."],
    [dates[10],"Eleven. Found the missing tally in my son’s best handwriting. He swears he never went below."],
    [dates[13],"One gap left in the rubbing. I know the shape of it so well I can feel it in my pocket."],
    [sealHistory(t).flatMap(s=>s.seal.mended??[]).sort((a,b)=>a-b)[0],"First repair. We left the seam showing so the next watch knows where to look."],
  ];
  return notes.flatMap(([day,text])=>day===undefined?[]:[{day,text}]).sort((a,b)=>b.day-a.day);
}
