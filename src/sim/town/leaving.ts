import { tidyPosts } from "./posts";
import { tidyDesks } from "./research";
import type { TownState } from "./state";
import { tidyBenches } from "./workshops";

/**
 * Take a hero off the roster, the next party, the porters and the lead. Their
 * gear and any farewell are up to the caller (quit, dismiss, retire), and so is
 * tidying the posts, desks and benches (tidyWork): a quitter's place there
 * clears at the end of the day.
 */
export function leaveGuild(t: TownState, id: string): void {
  t.roster = t.roster.filter((x) => x.id !== id);
  t.party = t.party.filter((x) => x !== id);
  t.porters = t.porters.filter((x) => x !== id);
  if (t.leader === id) delete t.leader;
  if (t.deputy === id) delete t.deputy;
}

/** Take anyone who has left the guild off the posts, desks and benches. */
export function tidyWork(t: TownState): void {
  tidyPosts(t);
  tidyDesks(t);
  tidyBenches(t);
}
