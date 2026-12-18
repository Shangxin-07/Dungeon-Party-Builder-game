import type { Hero } from "../hero";
import type { Index } from "../library";
import { tieBetween } from "../ties";
import { awaySet } from "./read";
import type { Outing, TownState } from "./state";

export type Bond = {
  id: string; name: string; returns: number; rescues: number;
  last: number; floor: number; lost?: number; savedOn?: number; askedOn?: number;
};
export type Request = {
  id: string; who: string; friend: string; name: string; day: number;
  reason: string; state: "open" | "later" | "accepted" | "declined" | "together" | "apart";
  agreed?: boolean; outing?: string; answered?: number;
};
export type Companions = {
  bonds: Record<string, Bond[]>;
  requests: Request[];
  heard: string[];
};
export const emptyCompanions = (): Companions => ({bonds:{}, requests:[], heard:[]});
export const trust = (b: Bond) => b.returns + 3*b.rescues;
export const pending = (q: Request) => !q.answered && !q.outing;
export const involved = (q: Request, id: string) => q.who===id || q.friend===id;

export function waitingFor(t: TownState, q: Request) {
  const away = awaySet(t);
  for (const id of [q.who,q.friend]) {
    const h = t.roster.find(x=>x.id===id);
    if (!h) return "missing";
    if (away.has(id)) return h.name+" is away";
    if (h.injuries.length || h.condition!=="ok") return h.name+" needs to recover";
  }
}

export function answer(t: TownState, id: string, choice: "accepted"|"later"|"declined"): TownState {
  const q = t.companions.requests.find(r=>r.id===id);
  if (!q || !pending(q) || waitingFor(t,q)) return t;
  const updated: Request = {...q, state:choice, day:t.day};
  if (choice==="declined") updated.answered=t.day;
  return {...t,companions:{...t.companions,requests:t.companions.requests.map(r=>r===q ? updated : r)}};
}

// Called before the party leaves, while availability is still public information.
export function departTogether(t: TownState, outing: string) {
  for (const q of t.companions.requests) {
    if (!pending(q) || !t.party.includes(q.who) || waitingFor(t,q)) continue;
    if (t.party.includes(q.friend) || q.state==="accepted") {
      q.agreed=q.state==="accepted";
      q.outing=outing;
    }
  }
}

function bond(t: TownState, h: Hero, other: Hero, floor: number) {
  const list = t.companions.bonds[h.id] ??= [];
  let b = list.find(x=>x.id===other.id);
  if (!b) {
    b={id:other.id,name:other.name,returns:0,rescues:0,last:t.day,floor};
    list.push(b);
  }
  b.last=t.day;
  b.floor=floor;
  return b;
}

// Missing heroes can come back. A confirmed death or departure ends the request.
export function reconcile(t: TownState) {
  const active = new Set(t.roster.map(h=>h.id));
  const missing = new Set(t.memorial.filter(m=>m.fate==="lost").map(m=>m.heroId));
  for (const s of t.sites) for (const x of s.trapped) missing.add(x.hero.id);
  t.companions.requests=t.companions.requests.filter(q=>
    q.answered ? t.day-q.answered<14 : [q.who,q.friend].every(id=>active.has(id)||missing.has(id)));
}

/** Only a homecoming can establish a shared return. Never consult an outing in progress. */
export function rememberCrew(ix: Index,t: TownState,o: Outing) {
  const book=t.companions;
  if (book.heard.includes(o.id)) return;
  book.heard=[...book.heard,o.id].slice(-80);
  const {party,deserters,rescued,deepestFloor:floor}=o.result;
  const home=party.filter(h=>h.condition!=="dead" && !deserters?.some(d=>d.id===h.id));
  const fallen=party.filter(h=>h.condition==="dead");
  for (const h of home) {
    for (const friend of home) if (friend.id!==h.id) bond(t,h,friend,floor).returns++;
    for (const friend of fallen) bond(t,h,friend,floor).lost=t.day;
  }
  for (const h of rescued) for (const friend of home) {
    const b=bond(t,h,friend,floor);
    b.rescues++;
    b.savedOn=t.day;
  }
  for (const q of book.requests) if (q.outing===o.id && !q.answered) {
    if (!home.some(h=>h.id===q.who) || (o.heroes.includes(q.friend) && !home.some(h=>h.id===q.friend))) {
      delete q.outing;
      continue;
    }
    q.state=o.heroes.includes(q.friend) ? "together" : "apart";
    q.answered=t.day;
  }
  reconcile(t);
  if (fallen.length || book.requests.filter(q=>!q.answered).length>=2) return;
  // Keep a familiar crew from presenting another request on every return.
  if (!rescued.length && book.requests.some(q=>home.some(h=>involved(q,h.id)) &&
    (!q.answered || t.day-q.answered<3))) return;
  const busy=(id:string)=>book.requests.some(q=>involved(q,id) && (!q.answered || t.day-q.answered<6));
  const choices=[...rescued,...home].flatMap(h=>{
    if (busy(h.id) || h.porter || !t.roster.some(x=>x.id===h.id)) return [];
    return (book.bonds[h.id]??[]).flatMap(b=>{
      const friend=home.find(x=>x.id===b.id);
      if (!friend || busy(friend.id) || trust(b)<2 || !t.roster.some(x=>x.id===friend.id)) return [];
      const reverse=book.bonds[b.id]?.find(x=>x.id===h.id);
      const asked=Math.max(b.askedOn??0,reverse?.askedOn??0);
      if (asked && (b.savedOn??0)<=asked) return [];
      const tie=tieBetween(ix,h,friend)?.tie.id;
      if (tie==="bad-blood" || tie==="old-score") return [];
      const score=trust(b)+(b.savedOn===t.day?20:0)+(h.motivation==="comrades"?2:0)+(tie?1:0);
      return [{h,b,score}];
    });
  });
  const choice=choices.sort((a,b)=>b.score-a.score)[0];
  if (!choice) return;
  const {h,b}=choice;
  b.askedOn=t.day;
  const reason=b.savedOn ? b.name+" was on the crew that brought me home on day "+b.savedOn+"." :
    "We’ve come home together "+(b.returns===2?"twice":b.returns===3?"three times":b.returns+" times")+".";
  book.requests.push({id:"crew-"+o.id,who:h.id,friend:b.id,name:b.name,day:t.day,reason,state:"open"});
}
