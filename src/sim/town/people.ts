import {identity,type Identity} from "../identity";
import {DAYS_PER_YEAR} from "./year";
import { housePerson, populateHomes } from "./civilians";
import { hashText } from "../rng";
import type { TownState } from "./state";
import { storyKey, type StoryId } from "./leaveStories";
export { pageant } from "./leaveStories";
import type { Purpose } from "./leave";
import { reservedNames } from "./names";

export type Person = {
  identity?:Identity;
  parents?:[string,string];
  placement?:"birth"|"adoption";
  care?: import("./childCare").CareEntry[];
  resemblance?: import("./familyTree").Resemblance;
  school?: import("./education").School;
  apprentice?: number;
  application?: number;
  joined?: number;
  absence?: {state:"missing" | "deceased"; day:number};
  life?: import("./civilians").Life;
  id: string;
  name: string;
  role: string;
  owner?: string;
  parent?: string;
};
export type Connection = {
  plan?:import("./lifePlans").Plan;
  path?:number;
  reprise?:boolean;
  alternate?:boolean;
  recovery?: import("./aftermath").RecoveryVisit;
  follow?: import("./followUps").FollowUp;
  personId?: string;
  storyId?: StoryId;
  encore?: "attended" | "missed";
};
export type Visit = Connection & {
  day: number;
  offered?: boolean;
  title?: string;
  kind: Purpose;
  scene: number;
  relative?: string;
  outcome?: "granted" | "missed" | "left" | "cancelled";
  deferred?: number;
  returned?: number;
  report?: string;
  letter?: string;
  letterDay?: number;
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
export function newPerson(
  t: TownState,
  id: string,
  role: string,
  used: Set<string>,
  owner?: string,
  parent?: string,
): Person {
  const pool = ["father", "brother", "son"].includes(role)
    ? men
    : ["mother", "sister", "daughter"].includes(role)
      ? women
      : [...women, ...men];
  const start = hashText(id + "/" + (t.advisor?.seed ?? t.seed) + "/" + role) % pool.length;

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
    if (!used.has(name)) {
      used.add(name);
      const sex=women.includes(pool[(start+i)%pool.length]!)?"female":"male";
      return ((t.people ??= {})[id] = { id, name, role, owner, parent, identity:identity(id,name,sex) });
    }
  }
}

type Request = Connection & {
  kind: Purpose;
  scene?: number;
  relative?: string;
};
export function connect(t: TownState, id: string, q: Request, legacy = false) {
  if(q.plan)return;
  const key = (q.storyId = storyKey(q));
  const f = t.families?.find((f) => f.members.includes(id));
  if (!f || q.personId) return;
  const people = (t.people ??= {});
  let used: Set<string> | undefined;
  function link(label: string, role: string, parent?: string) {
    const pid = id + "/" + label;
    const p = people[pid] ?? newPerson(t, pid, role, (used ??= reservedNames(t)), id, parent);
    housePerson(t, p, role === "daughter" ? "family/" + f!.members[0] : undefined);
    return p.id;
  }
  if (q.relative) q.personId = f.kin[q.relative]?.personId;
  else if (q.kind === "friend" || key === "portrait") {
    const circle: Partial<Record<StoryId, number>> = {
      quilt: 1, dog: 1, swim: 2, flute: 2, lanterns: 2,
      bakery: 1,
      ferry: 1,
      moving: 1,
      bridge: 1,
      wedding: 2,
      mill: 2,
      honey: 2,
    };
    q.personId = link("friend-" + (circle[key] ?? 0), "friend");
  } else if (key === "tutor") q.personId = link("tutor", "old tutor");
  else if (key === "father-tally") q.personId = f.kin.father?.personId;
  else if (key === "pageant-tree") {
    const born=people[id]?.life?.born;
    const oldEnough=born===undefined||t.day-born>=28*DAYS_PER_YEAR;
    const own = oldEnough && !legacy && !people[id + "/godchild"] && hashText(id + f.home) % 3 === 0;
    q.personId = own
      ? link("daughter", "daughter", id)
      : link("godchild", "friend’s child", link("friend-0", "friend"));
  }
}

export function nameHouseholds(t: TownState) {
  let used: Set<string> | undefined;
  const names = new Map<string, string>();
  for (const x of [...(t.companions.exits ?? []), ...(t.settlement?.retired ?? [])])
    names.set(x.hero.id, x.hero.name);
  for (const m of t.memorial) if (m.heroId) names.set(m.heroId, m.name);
  for (const h of t.roster) names.set(h.id, h.name);
  for (const f of t.families ?? []) {
    for (const [role, k] of Object.entries(f.kin)) {
      if (k.personId && t.people?.[k.personId]) continue;
      const pid = f.members[0] + "/kin/" + role;
      k.personId = (
        t.people?.[pid]?.role === role
          ? t.people[pid]
          : newPerson(t, pid, role, (used ??= reservedNames(t)))
      ).id;
    }
    for (const id of f.members) {
      const name = names.get(id);
      if (name) (f.names ??= {})[id] = name;
    }
  }
  populateHomes(t);
}

export function recoverLinks(t: TownState) {
  const p = t.personal;
  if (!p) return;
  for (const [id, visits] of Object.entries(p.requests ?? {})) {
    for (const q of visits) {
      // Historical unnamed friends cannot reliably be identified.
      if (q.relative || ["father-tally", "tutor", "pageant-tree"].includes(storyKey(q)))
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
        personId: q.personId,
        deferred: "later" in q ? q.later : undefined,
      });
  }
}

// A second invitation uses the original child's identity and the actual decision.
export function revisit(
  history: readonly Visit[],
  day: number,
  t?: TownState,
): Connection | undefined {
  const first = history.find((q) => storyKey(q) === "pageant-tree" && q.personId && !q.encore);
  if (
    !first ||
    (t && first.personId && t.people?.[first.personId]?.absence) ||
    day - first.day < 28 ||
    (t &&
      first.personId &&
      day >= (t.people?.[first.personId]?.life?.born ?? Infinity) + 13 * DAYS_PER_YEAR) ||
    history.some((q) => q.encore) ||
    !(first.outcome === "granted" || first.outcome === "missed")
  )
    return;
  return {
    path: first.path??0,
    personId: first.personId,
    encore: first.outcome === "granted" ? "attended" : "missed",
  };
}

// Settlers are not roster recruits. Register just their correspondent so that
// local relatives share the same shelter, breach and rescue rules as everyone else.
export function stationContact(t:TownState,h:import("../hero").Hero){
  const families=t.families??=[];
  let family=families.find(f=>f.members.includes(h.id));
  const known=family&&Object.values(family.kin).find(k=>k.state==="alive"&&k.personId&&t.people?.[k.personId]);
  if(known?.personId)return known.personId;
  if(!family){
    family={members:[h.id],names:{[h.id]:h.name},home:h.surname,kin:{}};
    families.push(family);
  }
  const roles=["sister","mother","brother"];
  const role=h.roots||Object.keys(family.kin).length?"old friend":
    h.backstory==="temple-orphan"?"temple guardian":h.backstory==="goblin-raised"?"foster parent":
    roles[hashText(t.seed+"/"+h.id)%roles.length]!;
  const id=h.id+"/surface";
  const person=t.people?.[id]??newPerson(t,id,role,reservedNames(t));
  housePerson(t,person,"family/"+h.id);
  family.kin[role]??={personId:id,state:"alive"};
  return id;
}
