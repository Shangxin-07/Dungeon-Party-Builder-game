import {updateCare} from "./childCare";
import {DAYS_PER_YEAR} from "./year";
import type { TownState, Outing } from "./state";
import type { Evenings } from "./evenings";
import type { NightWatch, PersonAtRisk } from "./safety";
import type { RaidReport } from "../raid";
import { hashText } from "../rng";
import type { Reaction } from "./aftermath";
import { book,edit,news } from "./internal";
import { closeRequest } from "./visitHistory";

export type Loss = {
  day: number;
  address: string;
  person: PersonAtRisk;
  fate: "taken" | "killed";
  visitor?: Evenings["visitor"];
  reactions?: Record<string, Reaction>;
  rescued?: { day: number; by: string; crew?: string[] };
};

export const captive = (t: TownState) => t.civilianLosses?.find(l => l.fate === "taken" && !l.rescued);
export const ransomCost=(loss:Loss,t:TownState)=>Math.min(1200,300+10*(t.day-loss.day));
export function ransom(town:TownState){
  const t=edit(town),loss=captive(t);
  if(!loss||t.closed||t.day-loss.day<30||t.gold<ransomCost(loss,t))return town;
  book(t,"passage",-ransomCost(loss,t));
  bringBack(t,loss,"The ransom escort",[]);
  return t;
}
export const rescueOrder = "Send a new expedition targeting floor 1. Defeat at least one monster there and return without retreating. One captive per trip, oldest case first.";

function status(t: TownState, id: string, state: "alive" | "missing" | "deceased") {
  for (const f of t.families ?? [])
    for (const k of Object.values(f.kin))
      if (k.personId === id) {
        k.state = state;
        k.day = t.day;
      }
  const p = t.people?.[id];
  if (p) {
    if (state === "alive") delete p.absence;
    else p.absence = { state, day: t.day };
  }
}

// Only a lost fight can turn a forecast into a loss. Pick from the actual
// street list without consuming a combat roll or redirecting the attack.
export function breach(t: TownState, r: NightWatch, outcome: RaidReport["outcome"]) {
  if (r.gap < 12 || (outcome !== "overrun" && outcome !== "unopposed") ||
      t.day - (t.civilianLosses?.at(-1)?.day ?? -Infinity) < 30) return;
  const occupied = new Set(t.personal?.away.map(a => a.personId));
  for (const f of t.families ?? [])
    for (const k of Object.values(f.kin)) if (k.state !== "alive") occupied.add(k.personId);
  const candidates = r.reached.flatMap(g => g.route ? [] : g.people
    .filter(p => !occupied.has(p.id)).map(person => ({person, address:g.address})));
  if (!candidates.length) return;
  const key = (t.advisor?.seed ?? t.seed) + "/breach/" + t.day;
  const {person, address} = candidates[hashText(key) % candidates.length]!;
  const id = person.id;
  const visitor = t.evenings?.visitor?.hero.id === id ? t.evenings.visitor : undefined;
  const life = t.people?.[id]?.life ?? visitor?.hero.civilian;
  const adult = life && t.day - life.born >= 18 * DAYS_PER_YEAR;
  const fatal = adult && r.gap >= 18 && hashText(key + "/fate") % 3 === 0;
  const fate = fatal ? "killed" : "taken";
  const loss: Loss = {day:t.day, address, person, fate, reactions:{}};
  if (visitor) {
    if (!fatal) loss.visitor = visitor;
    delete t.evenings!.visitor;
  }
  (t.civilianLosses ??= []).push(loss);
  t.recruits = t.recruits.filter(h=>h.id!==id);
  status(t, id, fatal ? "deceased" : "missing");
  const p = t.personal;
  if (p) for (const slot of ["need", "following"] as const) {
    const q = p[slot];
    if (q?.personId !== id) continue;
    closeRequest(p, q.id, "cancelled");
    delete p[slot];
    if (slot === "need") p.next = t.day + 5;
  }
  // Suppress pending mail at the time of loss, even if rescued before delivery.
  for (const [hero, visits] of Object.entries(p?.requests ?? {})) {
    const record = t.records[hero];
    if (!record?.letters) continue;
    const days = new Set(visits.filter(v => v.personId === id).map(v => v.day));
    record.letters = record.letters.filter(l => l.requestDay === undefined || !days.has(l.requestDay));
  }
  const words = person.name + " (" + person.relation + ") was " + fate + " at " +
    address + ". The wall was breached by " + r.gap + " and nobody got them to safety.";
  r.loss = words;
  news(t, words + (fatal ? "" : " Tracks lead to the Diggings. " + rescueOrder), "bad");

}

type Return = Pick<Outing, "left" | "name"> & {
  result: Pick<Outing["result"], "outcome" | "floorKills" | "orders">;
};
export function recoverCivilian(t: TownState, trip: Return, crew: string[] = []) {
  const loss = captive(t);
  const { outcome, floorKills, orders } = trip.result;
  if (!loss || trip.left <= loss.day || orders.targetFloor !== 1) return;
  const {person} = loss;
  if (outcome !== "returned" || !(floorKills[1] ?? 0)) {
    news(t, trip.name + " could not reach " + person.name + ". " + rescueOrder, "story");
    return;
  }
  return bringBack(t,loss,trip.name,crew);
}
function bringBack(t:TownState,loss:Loss,by:string,crew:string[]){
  const {person}=loss;
  loss.rescued = {day:t.day,by,crew};
  status(t, person.id, "alive");
  for(const p of Object.values(t.people??{}))if(p.parent===person.id||p.parents?.includes(person.id)||p.id===person.id)updateCare(t,p);
  if (loss.visitor && t.evenings) {
    const v = loss.visitor;
    v.until = t.day + 4;
    if (t.evenings.visitor) (t.evenings.contacts ??= []).push(v);
    else {
      t.evenings.visitor = v;
      t.recruits.unshift(v.hero);
    }
    delete loss.visitor;
  }
  news(t, by + " brought " + person.name + " back alive from the Diggings.", "good");
  return person;

}
