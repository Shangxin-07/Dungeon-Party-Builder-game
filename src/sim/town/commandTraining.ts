import type { Index } from "../library";
import { commandBreakdown } from "../leadership";
import { book, edit, news } from "./internal";
import { awaySet, findHero, standing } from "./read";
import { TownError, type TownState } from "./state";

export function commandCourse(ix: Index, t: TownState, id: string) {
  const hero = findHero(t,id);
  if (!hero) throw new TownError("That hero has left the guild.");
  const rating = commandBreakdown(ix,hero);
  const course = ix.lib.leadership.courses[rating.courses];
  const blocked = !course ? "All courses complete"
    : t.closed || t.camp || hero.porter || hero.untrained ? "Needs a trained adventurer in an active guild"
    : awaySet(t).has(id) || hero.condition !== "ok" ? "Wait for the leader to return fit"
    : rating.trips < course.trips ? `Lead ${course.trips} trips first (${rating.trips}/${course.trips})`
    : !standing(t,"training-yard") || t.buildings["training-yard"]! < course.yard
      ? `Needs a working Training Yard at level ${course.yard}`
    : t.gold < course.price ? `Short of ${course.price-t.gold} gold` : undefined;
  return { course, rating, blocked };
}

export function trainCommand(ix: Index, town: TownState, id: string, name: string): TownState {
  const {course, rating, blocked} = commandCourse(ix,town,id);
  if (blocked) throw new TownError(blocked);
  if (!course || course.name !== name) throw new TownError("Review the next command course.");
  const t = edit(town);
  const h = findHero(t,id)!;
  h.lead!.courses = rating.courses + 1;
  book(t,"services",-course.price);
  news(t,`${h.name} completed ${course.name}. Command rose from ${rating.total} to ${rating.total+1}.`,"good");
  return t;
}
