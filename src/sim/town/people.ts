import { hashText } from "../rng";
import type { TownState } from "./state";
import type { Household } from "./origins";
import type { Purpose } from "./leave";
import { reservedNames } from "./names";

export type Person = {
  id: string;
  name: string;
  role: string;
  owner?: string;
  parent?: string;
};
export type Connection = {
  person?: Person;
  parentName?: string;
  encore?: "attended" | "missed";
};
export type Visit = Connection & {
  day: number;
  kind: Purpose;
  scene: number;
  relative?: string;
  outcome?: "granted" | "missed" | "left" | "cancelled";
  deferred?: number;
  returned?: number;
  report?: string;
  letter?: string;
};
const women =
  "Ailsa Bess Carys Della Enid Fenna Gwen Hilda Isolde Jess Kitta Lotte Morwen Nell Orla Pella Runa Sybil Tilda Una Verity Willa Ysold Zella".split(
    " ",
  );
const men =
  "Aldwin Bran Cormac Dafydd Emrys Fenn Giles Hal Idris Jory Kit Leof Mabon Ned Owain Piers Rhys Silas Tom Ulric Venn Wat Yorick Zeb".split(
    " ",
  );
// Keep names stable without consuming the expedition random stream.
function newPerson(
  t: TownState,
  id: string,
  role: string,
  owner?: string,
  parent?: string,
): Person {
  const pool = ["father", "brother"].includes(role)
    ? men
    : ["mother", "sister", "daughter"].includes(role)
      ? women
      : [...women, ...men];
  const start =
    hashText(id + "/" + (t.advisor?.seed ?? t.seed) + "/" + role) % pool.length;
  const used = reservedNames(t);
  for (let i = 0; ; i++) {
    const suffix =
      i < pool.length
        ? ""
        : " " +
          ["Ash", "Beck", "Dale", "Flint", "Reed", "Stone", "Vale"][
            Math.floor(i / pool.length - 1) % 7
          ] +
          (i >= 8 * pool.length ? " " + Math.floor(i / pool.length) : "");
    const name = pool[(start + i) % pool.length]! + suffix;
    if (!used.has(name)) return { id, name, role, owner, parent };
  }
}
export const pageant = 13;
function friend(
  f: Household,
  t: TownState,
  id: string,
  key: string,
  role: string,
  parent?: string,
) {
  const people = (f.people ??= {});
  const pid = id + "/" + key;
  return (people[pid] ??= newPerson(t, pid, role, id, parent));
}

type Request = Connection & {
  kind: Purpose;
  scene?: number;
  relative?: string;
};
export function connect(t: TownState, id: string, q: Request, legacy = false) {
  const f = t.families?.find((x) => x.members.includes(id));
  if (!f || q.person) return;
  if (q.relative) {
    q.person = f.kin[q.relative]?.person;
    return;
  }
  const scene = q.scene ?? 0;
  if (q.kind === "friend" || (q.kind === "pastime" && scene === 15)) {
    // Keep a small circle. Different trades need not all belong to one friend.
    q.person = friend(f, t, id, "friend-" + (scene % 3), "friend");
  } else if (q.kind === "pastime") {
    if (scene === 6) q.person = friend(f, t, id, "tutor", "old tutor");
    if (scene === 1) q.person = f.kin.father?.person;
    if (scene === pageant) {
      // Preserve the explicitly stated parent of every pre-145 pageant.
      const own =
        !legacy &&
        !f.people?.[id + "/godchild"] &&
        hashText(id + f.home) % 3 === 0;
      const parent = own ? undefined : friend(f, t, id, "friend-0", "friend");
      q.person = friend(
        f,
        t,
        id,
        own ? "daughter" : "godchild",
        own ? "daughter" : "friend’s child",
        parent?.id ?? id,
      );
      if (parent) q.parentName = parent.name;
    }
  }
}

export function nameHouseholds(t: TownState) {
  for (const f of t.families ?? []) {
    for (const [role, k] of Object.entries(f.kin)) {
      k.person ??= newPerson(t, f.members[0] + "/kin/" + role, role);
    }
    for (const id of f.members) {
      const name =
        t.roster.find((h) => h.id === id)?.name ??
        t.memorial.find((m) => m.heroId === id)?.name ??
        t.settlement?.retired.find((r) => r.hero.id === id)?.hero.name ??
        t.companions.exits?.find((r) => r.hero.id === id)?.hero.name;
      if (name) (f.names ??= {})[id] = name;
    }
  }
}
export function recoverLinks(t: TownState) {
  const p = t.personal;
  if (!p) return;
  for (const [id, visits] of Object.entries(p.requests ?? {})) {
    for (const q of visits) {
      // Historical unnamed friends cannot reliably be identified.
      if (
        q.relative ||
        (q.kind === "pastime" && [1, 6, pageant].includes(q.scene))
      )
        connect(t, id, q, true);
    }
  }
  for (const q of [...p.away, p.need]) {
    if (!q) continue;
    connect(t, q.id, q, true);
    const entry = p.requests?.[q.id]?.at(-1);
    if (
      entry &&
      entry.kind === q.kind &&
      entry.scene === q.scene &&
      ("asked" in q ? q.asked : !entry.outcome)
    )
      Object.assign(entry, {
        person: q.person,
        parentName: q.parentName,
        deferred: "later" in q ? q.later : undefined,
      });
  }
}

// A second invitation uses the original child's identity and the actual decision.
export function revisit(history: Visit[], day: number): Connection | undefined {
  const first = history.find(
    (q) => q.kind === "pastime" && q.scene === pageant && q.person && !q.encore,
  );
  if (
    !first ||
    day - first.day < 28 ||
    history.some((q) => q.encore) ||
    !(first.outcome === "granted" || first.outcome === "missed")
  )
    return;
  return {
    person: first.person,
    parentName: first.parentName,
    encore: first.outcome === "granted" ? "attended" : "missed",
  };
}
