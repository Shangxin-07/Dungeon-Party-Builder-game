import { fieldJob } from "../expedition/objectives";
import { rememberLineup } from "./lineup";
/**
 * Picking the party, standing orders, parties on file and rescue plans.
 */
import type { StandingOrders } from "../expedition";
import { fatigueTier,type Hero } from "../hero";
import type { Index } from "../library";
import { type TownState, type SavedParty, TownError } from "./state";
import { awaySet, findHero, searchFloor } from "./read";
import { edit, hero } from "./internal";
import { pickLeader } from "../leadership";
import { mainClass } from "../levels";

/** Add a hero to the party, or take them out of it. */
export function toggleParty(ix: Index, town: TownState, heroId: string): TownState {
  const t = edit(town);
  delete t.restoreCrew;
  const h = hero(t, heroId);
  if (h.porter) {
    t.editedFor = [...t.party];
    const slots = ix.lib.town.porters.slots;
    if (t.porters.includes(heroId)) t.porters = t.porters.filter((id) => id !== heroId);
    else if (t.porters.length >= slots)
      throw new TownError(`Only ${slots} porters can go with one party.`);
    else t.porters.push(heroId);
    return t;
  }
  delete t.editedFor;
  if (t.party.includes(heroId)) {
    t.party = t.party.filter((id) => id !== heroId);
    if (t.leader === heroId) delete t.leader;
    if (t.deputy === heroId) delete t.deputy;
  } else {
    // No cap on heroes (M7.10): the leader's command decides how well they go together.
    t.party.push(heroId);
  }
  return t;
}

/**
 * Make a hero in the party its leader (M7.05, DESIGN.md §17.5). Without a
 * pick, the hero with the best Leadership leads.
 */
export function setLeader(_ix: Index, town: TownState, heroId: string): TownState {
  if (!town.party.includes(heroId)) throw new TownError("Only someone in the party can lead it.");
  const t = { ...town, leader: heroId, editedFor: [...town.party] };
  if (t.deputy === heroId) delete t.deputy;
  return t;
}

export function setDeputy(ix: Index, town: TownState, id?: string): TownState {
  if (id && !town.party.includes(id)) throw new TownError("Choose a deputy from this crew.");
  const crew = town.party.flatMap(member => findHero(town,member) ?? []);
  if (id && !crew.some(h=>h.id===id && !h.porter)) throw new TownError("Only an adventurer can be deputy.");
  if (id && pickLeader(ix,crew,town.leader)?.id === id) throw new TownError("Choose someone other than the leader.");
  const t = { ...town, editedFor: [...town.party] };
  if (id) t.deputy = id;
  else delete t.deputy;
  if (t.restoreCrew) t.restoreCrew = {...t.restoreCrew, deputy:id};
  return t;
}

export function setOrders(_ix: Index, town: TownState, orders: StandingOrders): TownState {
  if(orders.objective && !fieldJob(orders)) orders={...orders,objective:undefined};
  if(orders.bearer && (town.orders.targetFloor!==orders.targetFloor || orders.mission || orders.seal || orders.stone || orders.core || orders.lair || orders.rescue))
    orders={...orders,bearer:undefined};
  return { ...town, orders, editedFor: [...town.party] };
}

/** The saved party in this slot, if there's one on file. */
export const savedParty = (town: TownState, slot: number): SavedParty | undefined =>
  town.parties[slot];

export const crewKey=(ids:string[])=>[...ids].sort().join("|");

export function updateRotation(t:TownState,old:string[],current:string[]){
  const key=crewKey(old);
  return t.rotationPair?.map(k=>k===key?crewKey(current):k);
}

export function filedAway(t:TownState,slot:number){
  const p=t.parties[slot], away=awaySet(t);
  return !!p && [...p.heroes,...p.porters].some(id=>away.has(id));
}

export const filedCrew=(t:TownState)=>t.parties.find(p=>
  p.heroes.length===t.party.length && p.heroes.every(id=>t.party.includes(id)));

function protectAway(t:TownState,slot:number){
  if(!filedAway(t,slot))return;
  const p=t.parties[slot]!;
  if(t.overland?.active.some(a=>a.crew.some(id=>p.heroes.includes(id))))throw new TownError("A member is away overland. Save the temporary crew as a new party.");
  const leave=t.personal?.away.find(r=>[...p.heroes,...p.porters].includes(r.id));
  throw new TownError((leave?"A member is on leave until day "+leave.back:"This party is away below")+
    ". Save the temporary crew as a new party.");
}

/** Default name for a party slot: Party A, Party B, ... */
export const partyLetter = (slot: number) => `Party ${String.fromCharCode(65 + slot)}`;

/** The first "Party A", "Party B"... not already on file. */
export function freePartyName(town: TownState): string {
  const taken = new Set(town.parties.map((p) => p.name));
  for (let i = 0; i < 26; i++) if (!taken.has(partyLetter(i))) return partyLetter(i);
  return `Party ${town.parties.length + 1}`;
}

/**
 * Keep the current party, porters and orders on file in a slot. Any number
 * can be kept (M9.03): the slot after the last adds a new one.
 */
export function saveParty(ix: Index, town: TownState, slot: number, name?: string): TownState {
  if (slot < 0 || slot > town.parties.length) throw new TownError("No such party on file.");
  protectAway(town,slot);
  if (!town.party.length) throw new TownError("Pick some heroes first.");
  const t = edit(town);
  delete t.editedFor;
  // Sealing the stairs (M7.16) is a one-off: it isn't kept on file.
  const { seal: _seal, stone: _stone, bearer: _bearer, ...orders } = ordinaryOrders(t.orders);
  const old = t.parties[slot];
  const captain = pickLeader(ix,t.party.flatMap(id=>findHero(t,id) ?? []),t.leader);
  t.parties[slot] = {
    name: name?.trim() || old?.name || freePartyName(t),
    heroes: [...t.party],
    porters: [...t.porters],
    ...(t.leader && t.party.includes(t.leader) ? { leader: t.leader } : {}),
    ...(t.deputy && t.party.includes(t.deputy) && t.deputy !== captain?.id ? { deputy: t.deputy } : {}),
    orders,
  };
  return t;
}

/** Keep the current party on file as a new one (M9.03, the "Add party" button). */
export const addParty = (ix: Index, town: TownState, name?: string): TownState =>
  saveParty(ix, town, town.parties.length, name);

/** Take a party off file. Its heroes stay in the guild. */
export function removeParty(_ix: Index, town: TownState, slot: number): TownState {
  protectAway(town,slot);
  if (!savedParty(town, slot)) throw new TownError("Nothing on file there.");
  const t = edit(town);
  t.parties = t.parties.filter((_, i) => i !== slot);
  return t;
}

/** Rename a party on file. */
export function renameParty(_ix: Index, town: TownState, slot: number, name: string): TownState {
  protectAway(town,slot);
  if (!savedParty(town, slot)) throw new TownError("Nothing on file there yet.");
  const t = edit(town);
  t.parties[slot]!.name = name.trim() || t.parties[slot]!.name;
  return t;
}

/** Who from a party on file is still with the guild (the dead, lost and departed drop out). */
export function partyOnFile(town: TownState, slot: number): { heroes: Hero[]; porters: Hero[] } {
  const p = savedParty(town, slot);
  const get = (ids: readonly string[]) =>
    ids.map((id) => findHero(town, id)).filter((h): h is Hero => !!h);
  return { heroes: get(p?.heroes ?? []), porters: get(p?.porters ?? []).filter((h) => !!h.porter) };
}

/**
 * Who on a party's file won't go with it (playtest 2026-12-20): a crew sent
 * from file after a death used to go short, without its cleric, and nobody
 * said so. One line for the send dialog, or nothing if the crew is whole.
 */
export function fileGap(ix: Index, town: TownState, slot: number): string | undefined {
  const p = savedParty(town, slot);
  if (!p) return undefined;
  const missing = p.heroes.filter((id) => !findHero(town, id));
  if (!missing.length) return undefined;
  const words = missing.map((id) => {
    const body = town.bodies.find((b) => b.hero.id === id);
    if (body) return body.hero.name + " (fallen, body at the Temple)";
    const gone = town.memorial.find((m) => m.heroId === id);
    if (gone) return gone.name + (gone.fate === "lost" ? " (lost below)" : " (dead)");
    return "someone who left the guild";
  });
  const { heroes } = partyOnFile(town, slot);
  const going = heroes.filter((h) => !h.porter);
  const role = (ai: string) => going.some((h) => ix.cls(mainClass(h)).ai === ai);
  return (
    words.join(", ") + " won't go: " + p.name + " is " + going.length + " of " + p.heroes.length +
    (role("healer") ? "." : ", with no healer.")
  );
}

export function readyForRotation(ix:Index,t:TownState,h:Hero){
  return !awaySet(t).has(h.id)&&h.condition==="ok"&&h.hp>0&&!h.injuries.length&&!fatigueTier(ix,h);
}

/** A working copy only. Departure still uses the regular warnings and checks. */
export function pickAvailable(ix:Index,t:TownState,slot:number){
  const draft=pickParty(ix,t,slot);
  const ready=(id:string)=>readyForRotation(ix,t,findHero(draft,id)!);
  rememberLineup(draft);
  draft.party=draft.party.filter(ready);
  if(draft.restoreCrew) draft.restoreCrew.selected=[...draft.party];
  draft.porters=draft.porters.filter(ready);
  if(!draft.party.length)throw new TownError("Nobody is ready. Wait or pick a different crew.");
  if(draft.leader&&!draft.party.includes(draft.leader))delete draft.leader;
  if(draft.deputy&&!draft.party.includes(draft.deputy))delete draft.deputy;
  return draft;
}

/**
 * Make a party on file the next party: its heroes, porters and orders. Anyone
 * no longer with the guild is left out. A rescue run already planned stays planned.
 */
export function pickParty(ix: Index, town: TownState, slot: number): TownState {
  const p = savedParty(town, slot);
  if (!p) throw new TownError("Nothing on file there yet.");
  const { heroes, porters } = partyOnFile(town, slot);
  if (!heroes.length) throw new TownError(`Nobody from ${p.name} is still with the guild.`);
  const t = edit(town);
  delete t.editedFor;
  delete t.restoreCrew;
  t.party = heroes.filter((h) => !h.porter).map((h) => h.id);
  t.porters = porters.slice(0, ix.lib.town.porters.slots).map((h) => h.id);
  if(t.party.length<p.heroes.length) rememberLineup(t,p.heroes,p.leader,p.deputy);
  if (p.leader && t.party.includes(p.leader)) t.leader = p.leader;
  else delete t.leader;
  if (p.deputy && t.party.includes(p.deputy)) t.deputy = p.deputy;
  else delete t.deputy;
  const { rescue, mission } = t.orders;
  t.orders = rescue ? { ...ordinaryOrders(p.orders), objective:undefined, rescue, mission } : { ...p.orders };
  const floor = searchFloor(t);
  if (floor) {
    t.orders.targetFloor = floor;
    delete t.orders.core; delete t.orders.stone; delete t.orders.seal; delete t.orders.lair; delete t.orders.clearPercent;
  }
  return t;
}

/**
 * Make the next trip a search (DESIGN.md §10, §17.3): for a lost party's
 * site, or for a party that's out and overdue. A "rescue" mission comes back
 * for the living, travelling fast; a "recover" mission brings home the dead
 * and everything they had.
 */
export function planRescue(
  _ix: Index,
  town: TownState,
  id: string,
  mission: "rescue" | "recover" = "recover",
): TownState {
  const site = town.sites.find((s) => s.id === id && !s.outing);
  const outing = town.outings.find((o) => o.id === id);
  if (!site && !outing) throw new TownError("Nobody is waiting there any more.");
  if (outing && town.day <= outing.expected)
    throw new TownError(`${outing.name} isn't due back until day ${outing.expected}.`);
  const t = { ...town, orders: { ...town.orders, rescue: id, mission } };
  delete t.orders.objective;
  delete t.orders.bearer;
  // A desperate last stand should not silently become the rescue crew’s orders.
  if(t.orders.retreat.kind==="never")t.orders.retreat={kind:"hero-hp-below",percent:30};
  const floor = searchFloor(t) ?? 1;
  t.orders.targetFloor = floor;
  delete t.orders.core; delete t.orders.stone; delete t.orders.seal; delete t.orders.lair; delete t.orders.clearPercent;
  return t;
}

/**
 * Whether the next party's orders are the ones on file: same floor, retreat,
 * loot, hunting, mission and lair. A search planned on top doesn't count.
 */
export function sameOrders(onFile: StandingOrders, next: StandingOrders): boolean {
  const a = ordinaryOrders(onFile);
  const b = ordinaryOrders(next);
  return (
    a.targetFloor === b.targetFloor &&
    JSON.stringify(a.retreat) === JSON.stringify(b.retreat) &&
    a.loot === b.loot &&
    a.formation === b.formation && a.signal === b.signal &&
    (a.clearPercent ?? 0) === (b.clearPercent ?? 0) &&
    a.objective === b.objective && a.stone === b.stone && a.bearer === b.bearer &&
    a.mission === b.mission &&
    a.lair === b.lair
  );
}

/**
 * What differs between the party being picked and a party on file with the
 * same heroes (M9.21, #120): orders, porters, leader and deputy. Empty when they match.
 */
export function fileDrift(ix: Index, town: TownState, onFile: SavedParty): string[] {
  const out: string[] = [];
  if (!sameOrders(onFile.orders, town.orders)) out.push("orders");
  const porters = (a: readonly string[], b: readonly string[]) =>
    a.length === b.length && a.every((id) => b.includes(id));
  if (!porters(onFile.porters, town.porters)) out.push("porters");
  // Who would actually lead (playtest 2026-12-19): a party home from a trip
  // keeps the leader it had, named, even when the card left it to the best
  // leader. That's only a difference if someone else would lead.
  const crew = town.party.map((id) => findHero(town, id)).filter((h): h is Hero => !!h);
  const picked = town.leader && town.party.includes(town.leader) ? town.leader : undefined;
  const saved = onFile.leader && town.party.includes(onFile.leader) ? onFile.leader : undefined;
  if (pickLeader(ix, crew, saved)?.id !== pickLeader(ix, crew, picked)?.id) out.push("leader");
  const deputy = town.deputy === pickLeader(ix,crew,picked)?.id ? undefined : town.deputy;
  if (onFile.deputy !== deputy) out.push("deputy");
  return out;
}

/** Back to an ordinary trip. */
export function cancelRescue(_ix: Index, town: TownState): TownState {
  return { ...town, editedFor: undefined, orders: ordinaryOrders(town.orders) };
}

/**
 * Orders without any search (that belongs to the moment). A scout mission
 * (M7.08) is the party's own, so it stays.
 */
function ordinaryOrders(o: StandingOrders): StandingOrders {
  const { rescue: _, mission, ...orders } = o;
  return !o.rescue && (mission === "scout" || mission === "sneak")
    ? { ...orders, mission }
    : orders;
}
