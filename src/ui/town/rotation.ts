import {advancePrice,grievance,opinion,refuses} from "../../sim/town/loyalty";
import {boundary} from "../../sim/town/care";
import {commandIssue} from "../../sim/leadership";
import { describeParty, partyAlignment } from "../../sim/alignment";
import { openClasses } from "../../sim/training";
import { inCampClass, type Hero } from "../../sim/hero";
import type { Index } from "../../sim/library";
import { DEFAULT_ORDERS } from "../../sim/expedition";
import { partySlots, rosterSize, addParty, awaySet, nextCommand, retainer, type TownState } from "../../sim/town";

import { restDays } from "../../sim/town/recovery";
export { restDays };

export function payrollAfter(ix: Index, t: TownState) {
  const out = new Set([...awaySet(t), ...t.party, ...t.porters]);
  return t.camp ? 0 : t.roster.reduce((sum,h) => sum + (out.has(h.id) ? 0 : retainer(ix,h)), 0);
}

export function joining(ix: Index, t: TownState, h: Hero) {
  const crew = t.roster.filter(m => t.party.includes(m.id));
  if (!crew.length || h.porter || t.camp) return;
  if (t.party.includes(h.id)) {
    const remaining=crew.filter(m=>m.id!==h.id);
    if (!remaining.length) return;
    const mix=partyAlignment(ix,remaining);
    return {removing:true, issue:mix.divided||mix.friction, text:describeParty(ix,remaining)};
  }
  const party = [...crew,h];
  const mood = partyAlignment(ix,party);
  const issue = mood.divided || mood.friction || !!mood.mismatched.length;
  const issueText = commandIssue(nextCommand(ix,{...t, roster:[...t.roster.filter(m => m.id !== h.id), h],
    party:party.map(m => m.id)}));
  const text = mood.divided ? describeParty(ix,party) :
    mood.clashing.length ? "Daily morale loss for " + mood.clashing.map(m => m.name).join(", ") :
    describeParty(ix,party) + (mood.friction ? " · Good and Evil friction" : "");
  return { issue: issue || !!issueText, text: text + (issueText ? " · " + issueText : "") };
}

function openings(ix: Index, t: TownState) {
  // Keep absent members in their saved seats, even during a one-trip substitution.
  const guild = trained(ix,t);
  return t.parties.filter(p => p.heroes.length < crewCapacity(ix,t))
    .map(p => ({name:p.name, crew:guild.filter(m => p.heroes.includes(m.id))}))
    .filter(p => p.crew.length);
}

function tally(ix: Index, members: Hero[]) {
  const counts = new Map<string, number>();
  for (const m of members) counts.set(m.alignment, (counts.get(m.alignment) ?? 0) + 1);
  return [...counts].sort((a,b) => b[1]-a[1])
    .map(([id,n]) => n+" "+ix.alignment(id).name).join(", ");
}

export function rotationFit(ix: Index, t: TownState, h: Hero, roles: string[]) {
  const choices = openings(ix,t).filter(({crew}) => roles.some(role => !crew.some(m => hasClass(m,role))));
  const options = choices.map(({name,crew}) => {
    const next = [...crew,h];
    const mood = partyAlignment(ix,next);
    const issue = mood.divided || mood.friction;
    const cost = !issue ? "" : mood.divided && !mood.friction
      ? " Divided. Everyone loses 1 base morale per two days below, rounded up each trip."
      : " "+describeParty(ix,next);
    return {issue, text:name+" would have "+tally(ix,next)+"."+cost};
  });
  return options.find(o => !o.issue) ?? options[0];
}

/**
 * How a recruit sits with the whole guild, not just the party being picked
 * (playtest 2026-12-19): the guild's alignments with them counted in, and
 * which parties on file they could join and still have two-thirds agree.
 */
export function guildFit(ix: Index, t: TownState, h: Hero) {
  if (t.camp || h.porter || t.roster.some((m) => m.id === h.id)) return;
  const guild = trained(ix, t);
  const fits: string[] = [];
  const mends: string[] = [];
  const splits: string[] = [], clashes:string[]=[];
  const bad = (crew: Hero[]) => { const m = partyAlignment(ix, crew); return m.divided || m.mismatched.length > 0; };
  for (const p of openings(ix,t)) {
    const crew = p.crew;
    const before = bad(crew);
    const after = bad([...crew, h]);
    if (!after) (before ? mends : fits).push(p.name);
    else if (!before) (partyAlignment(ix,[...crew,h]).divided?splits:clashes).push(p.name);
  }
  const same = guild.filter((m) => m.alignment === h.alignment).length;
  const name = ix.alignment(h.alignment).name;
  const parts = [
    fits.length ? "fits " + fits.join(", ") : "",
    mends.length ? "would settle " + mends.join(", ") : "",
    clashes.length ? "would clash with "+clashes.join(", ") : "",
    splits.length ? "would split " + splits.join(", ") : "",
  ].filter(Boolean).join("; ");
  const text = "Guild with " + h.name + ": " + tally(ix,[...guild,h]) + ". " + (parts ? parts[0]!.toUpperCase() + parts.slice(1) + "." :
    same >= 2 ? "With two other " + name + " heroes, " + (name === "Evil" ? "an " : "a ") + name + " party of four works." :
    same ? "With one other " + name + " hero, a party of three works: two-thirds must share an alignment." :
    "No other " + name + " hero yet: two-thirds of a party must share an alignment.");
  return { text, issue: !fits.length && !mends.length && (clashes.length>0 || splits.length > 0 || !same) };
}

export function trained(ix: Index, t: TownState) {
  return t.roster.filter(h => !h.porter && !inCampClass(ix,h));
}

/** Count trained heroes, including those away. A multiclass hero can cover a
 * role, but still takes only one place in the roster. */
const hasClass = (h: Hero, id: string) => h.classId === id || !!h.classes[id];
export function coverage(ix: Index, t: TownState) {
  const heroes = trained(ix,t);
  const fronts = heroes.filter(h=>h.row==="front").length;
  const clerics = heroes.filter(h=>hasClass(h,"cleric")).length;
  const scouts = heroes.filter(h=>hasClass(h,"scout")).length;
  const missing = [
    ...(fronts<2 ? ["fighter"] : []),
    ...(clerics<2 ? ["cleric"] : []),
    ...(scouts<2 ? ["scout"] : []),
  ];
  return {count: heroes.length, fronts, clerics, scouts, missing};
}

export function roleOptions(ix: Index, t: TownState, h: Hero) {
  const open = h.untrained ? openClasses(ix,h.stats) : [h.classId];
  return coverage(ix,t).missing.filter(id=>open.includes(id));
}

function cost(ix: Index, t: TownState, crew: Hero[]) {
  const a = partyAlignment(ix,crew);
  const cmd = nextCommand(ix,{...t, party:crew.map(h=>h.id), porters:[], leader:undefined});
  return (cmd.over ? 200 : 0) + (crew.every(h=>h.row === "back") ? 100 : 0) +
    a.clashing.length * 10 + (a.divided ? 12 : 0) + (a.friction ? 6 : 0) +
    (crew.some(h=>hasClass(h,"cleric")) ? 0 : 8) + (crew.some(h=>hasClass(h,"scout")) ? 0 : 3);
}

export const crewCapacity=(ix:Index,t:TownState)=>Math.min(partySlots(ix,t),Math.floor(rosterSize(ix,t)/2));

/** Keep the exhaustive split for the first hall. Add pairs greedily at larger halls. */
export function rotation(ix: Index, t: TownState) {
  const away = awaySet(t);
  const pool = trained(ix,t).filter(h=>!away.has(h.id))
    .sort((a,b)=>restDays(ix,a,t)-restDays(ix,b,t)).slice(0,2*crewCapacity(ix,t));
  if (pool.length < 8) return;
  let best: Hero[][] = [], score = Infinity;
  for (let i=1;i<6;i++) for (let j=i+1;j<7;j++) for (let k=j+1;k<8;k++) {
    const a = [pool[0]!,pool[i]!,pool[j]!,pool[k]!];
    const b = pool.slice(0,8).filter(h=>!a.includes(h));
    for(let n=8;n+1<pool.length;n+=2){
      const x=pool[n]!,y=pool[n+1]!;
      const value=(c:Hero[],p:Hero)=>cost(ix,t,[...c,p])+Math.abs(c.reduce((sum,h)=>sum+h.level,0)+p.level-
        (a.concat(b,x,y).reduce((sum,h)=>sum+h.level,0)/2));
      const swap=value(a,x)+value(b,y)>value(a,y)+value(b,x);
      a.push(swap?y:x);
      b.push(swap?x:y);
    }
    const value = cost(ix,t,a) + cost(ix,t,b) +
      Math.abs(a.reduce((s,h)=>s+h.level,0)-b.reduce((s,h)=>s+h.level,0)) +
      Math.min(...[a,b].map(c=>Math.max(...c.map(h=>restDays(ix,h,t)))))*3;
    if (value < score) { score=value; best=[a,b]; }
  }
  return best;
}

/** File only. Leave the active party, orders, leader and all previous files alone. */
export function fileRotation(ix: Index,t: TownState,teams: Hero[][]) {
  let next=t;
  for (const crew of teams) {
    const party=crew.map(h=>h.id);
    if (next.parties.some(p=>p.heroes.length===party.length && party.every(id=>p.heroes.includes(id)))) continue;
    const saved = addParty(ix,{...next, party, leader:undefined, deputy:undefined, porters:[], orders:{...DEFAULT_ORDERS}});
    next={...next, parties:saved.parties};
  }
  return {...next,rotationPair:teams.map(c=>c.map(h=>h.id).sort().join("|"))};
}

export function crewLine(ix: Index, t: TownState, heroes: Hero[], context:"suggested"|"filed"="suggested", leader?:string) {
  const away = awaySet(t);
  const days = Math.max(0,...heroes.map(h=>restDays(ix,h,t)));
  const cond = heroes.some(h=>away.has(h.id)) ? "Away" :
    days ? "Rest " + days + (days === 1 ? " day" : " days") : "Rested";
  const front = heroes.some(h=>h.row === "front");
  const issue = commandIssue(nextCommand(ix,{...t,party:heroes.map(h=>h.id),leader,porters:[]}));
  // Filed cards already show both Mix and the formation warning beside Send.
  const formation=context==="filed"?"":" · "+describeParty(ix,heroes)+(!front?" · no front row":"");
  return cond + formation +
    (issue ? " · " + issue : "") +
    (heroes.some(h=>hasClass(h,"cleric")) ? "" : " · no cleric, check healing supplies");
}

/** Quote against the proposed orders, even before the reserve joins the draft. */
export function coverTerms(t: TownState, h: Hero) {
  if (h.porter) return "";
  const draft = t.party.includes(h.id) ? t : {...t, party:[...t.party,h.id]};
  const trust = opinion(draft,h.id);
  const label = "Trust " + trust.score;
  const limit = boundary(draft,h);
  if (limit) return label + " · " + limit;
  if (!refuses(draft,h.id)) return label + (trust.advance ? " · advance paid" : "");
  const loss=grievance(draft,h.id);
  if(loss)return label+" · rescue "+loss.person.name+" on floor 1 first";
  const cost = advancePrice(draft,h.id);
  return label + " · refuses floor " + draft.orders.targetFloor + " without " + cost +
    " gold for this trip" + (cost > t.gold ? " · short " + (cost-t.gold) + " gold" : "");
}
