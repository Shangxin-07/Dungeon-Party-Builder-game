import type { Index } from "../library";
import type { TownState } from "./state";
import type { Person } from "./people";
import { syncFamilies } from "./origins";
import { archive } from "./visitHistory";
import { storyKey } from "./leaveStories";
import { line } from "./episodes";

// v34 stored one copy per occurrence. The household is authoritative.
export function migratePeople(ix: Index, t: TownState) {
  const people = (t.people ??= {});
  function intern(ref: object) {
    const old = ref as { person?: Person; personId?: string; parentName?: string };
    if (old.person) {
      const { id } = old.person;
      people[id] ??= old.person;
      old.personId = id;
      delete old.person;
    }
    delete old.parentName;
  }
  for (const family of t.families ?? []) {
    const old = family as { people?: Record<string, Person> };
    for (const person of Object.values(old.people ?? {})) people[person.id] ??= person;
    delete old.people;
    for (const kin of Object.values(family.kin)) intern(kin);
  }
  syncFamilies(ix, t);
  const p = t.personal;
  if (!p) return;
  for (const q of [...p.away, p.need]) {
    if (!q) continue;
    intern(q);
    q.storyId = storyKey(q);
  }
  for (const [id, history] of Object.entries(p.requests ?? {})) {
    for (const v of history) {
      intern(v);
      v.storyId = storyKey(v);
      v.title ??= line(v, 0, t);
    }
    archive(t, id);
  }
}
