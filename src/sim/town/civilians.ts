import {adopted} from "./childCare";
import {DAYS_PER_YEAR,yearsSince} from "./year";
import { hashText } from "../rng";
import type { TownState } from "./state";
import type { Household } from "./origins";
import type { Person } from "./people";

export type Move={day:number;from:string;to:string;district:number};
export type Home = { address: string; local: boolean; moves?:Move[] };
export type Life = { home: string; born: number; trade: string; interest?:{title:string;day:number;chapter:number;attended:boolean} };

const streets = ["Lamp Row", "Foundry Lane", "The Steps", "Copper Court", "Market Hill"];
const villages = ["Alder Ford", "Low Fell", "Stonecross", "Reedbank", "Westmere"];
const trades = [
  "cooper",
  "weaver",
  "potter",
  "beekeeper",
  "dairy hand",
  "baker",
  "dyer",
  "carter",
  "cobbler",
  "chandler",
  "miller",
  "gardener",
];

// Allocate once, independently of the expedition and dialogue random streams.
function settle(t: TownState, id: string, role: string, home: string, guest = false): Life {
  const roll = (key: string, n: number) => hashText((t.advisor?.seed ?? t.seed) + "/" + key) % n;
  const homes = (t.homes ??= {});
  if (!homes[home]) {
    const local = !guest && role !== "foster parent" && roll(home + "/town", 2) === 0;
    const places = local ? streets : villages;
    const street = places[roll(home + "/street", places.length)]!;
    const used = new Set(Object.values(homes).map((h) => h.address));
    for(const h of Object.values(homes))if(h.moves?.length)used.add(h.moves[0]!.from);
    let n = 1 + roll(home + "/number", 36);
    while (used.has(n + " " + street)) n++;
    homes[home] = { local, address: n + " " + street };
  }
  const child = role === "daughter" || role === "son" || role === "friend’s child";
  const elder = ["mother", "father", "temple guardian", "foster parent", "old tutor"].includes(
    role,
  );
  const years = child ? 6 + roll(id, 5) : elder ? 55 + roll(id, 13) : 25 + roll(id, 13);
  const trade =
    role === "old tutor"
      ? "teacher"
      : role === "temple guardian"
        ? "temple keeper"
        : role === "father" &&
            id.endsWith("/kin/father") &&
            t.families?.some(
              (f) => f.kin.father?.personId === id && f.kin.father.state === "missing",
            )
          ? "miner"
          : trades[roll(id + "/trade", trades.length)]!;
  return {
    home,
    born: t.day - years * DAYS_PER_YEAR - roll(id + "/birthday", DAYS_PER_YEAR),
    trade,
  };
}

export function housePerson(t: TownState, p: Person, shared?: string) {
  if (p.life) return;
  const parent = p.parent ? t.people?.[p.parent] : undefined;
  if (parent && parent !== p && !parent.life)
    parent.life = settle(t, parent.id, parent.role, parent.id);
  p.life = settle(t, p.id, p.role, parent?.life?.home ?? shared ?? p.id);
}
export function houseGuest(t: TownState) {
  const v = t.evenings?.visitor;
  if (v) v.hero.civilian ??= settle(t, v.hero.id, v.relation, "guest/" + v.hero.id, true);
}
export function populateHomes(t: TownState) {
  for (const f of t.families ?? []) {
    const home = "family/" + f.members[0];
    for (const k of Object.values(f.kin)) {
      const p = k.personId ? t.people?.[k.personId] : undefined;
      if (p && !p.life) {
        housePerson(t, p, home);
        // When upgrading, age an absent relative at the last known date.
        if (k.day !== undefined && k.state !== "alive" && k.state !== "dying")
          p.life!.born += k.day - t.day;
      }
    }
    for (const id of f.members) {
      const child = t.people?.[id + "/daughter"];
      if (child) housePerson(t, child, home);
    }
  }
  for (const p of Object.values(t.people ?? {})) housePerson(t, p);
  houseGuest(t);
  for (const v of t.evenings?.contacts ?? [])
    v.hero.civilian ??= settle(t, v.hero.id, v.relation, "guest/" + v.hero.id, true);
}

export function details(t: TownState, life: Life, day = t.day) {
  const age = yearsSince(life.born,day);
  const work = age < 5 ? "young child" : age < 13 ? "schoolchild" : age < 18 ? "apprentice " + life.trade : life.trade;
  return { age, work, home: t.homes?.[life.home] };
}
export function address(home: Home) {
  return (home.local ? "In town" : "Elsewhere") + " · " + home.address;
}
export function residents(t: TownState) {
  const rows: {
    id: string;
    name: string;
    relation: string;
    life: Life;
    status: Household["kin"][string]["state"];
    day?: number;
  }[] = [];
  const owned = new Map<string, Person[]>();
  for (const p of Object.values(t.people ?? {}))
    if (p.owner && !p.joined) {
      const list = owned.get(p.owner) ?? [];
      list.push(p);
      owned.set(p.owner, list);
    }
  for (const f of t.families ?? []) {
    const family = f.members.map((id) => f.names?.[id] ?? f.home).join(" & ");
    for (const [role, k] of Object.entries(f.kin)) {
      if (f.members.length > 1 && ["brother", "sister"].includes(role) && k.state === "alive")
        continue;
      const p = k.personId ? t.people?.[k.personId] : undefined;
      if (p?.life)
        rows.push({
          id: p.id,
          name: p.name,
          life: p.life,
          relation: role + " of " + family,
          status: k.state,
          day: k.day,
        });
    }
    for (const id of f.members) {
      const owner = f.names?.[id] ?? f.home;
      for (const p of owned.get(id) ?? []) {
        if (!p.life) continue;
        const parent = p.parent ? t.people?.[p.parent] : undefined;
        rows.push({
          id: p.id,
          name: p.name,
          life: p.life,
          relation: p.parents ? (adopted(p)?"adopted child":p.role)+" of "+owner+" and "+
            (t.people?.[p.parents[1]]?.name??t.families?.find(f=>f.members.includes(p.parents![1]))?.names?.[p.parents[1]]??"their partner") : adopted(p) ? "adopted child of "+owner+" · child of "+parent?.name
            : parent
            ? "child of " + parent.name + " · godchild of " + owner
            : p.role + " of " + owner,
          status: p.absence?.state ?? "alive", day: p.absence?.day,
        });
      }
    }
  }
  return rows;
}
