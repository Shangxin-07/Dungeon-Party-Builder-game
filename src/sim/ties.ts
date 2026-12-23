/**
 * Ties between heroes (M8.32, DESIGN.md §21, content/ties/): siblings, old
 * comrades, bad blood. A pair's tie comes from their backstories (and
 * surnames) and a roll from their two ids. Recorded introductions take priority. Ties matter when both go down together: a little morale
 * after the trip, and a small edge (or a snag) in every fight the other starts.
 */
import type { PassiveEffect, TieDef } from "../content/types";
import type { Hero } from "./hero";
import type { Index } from "./library";
import { createRng, hashText } from "./rng";

type Who = Pick<Hero, "id" | "name" | "backstory" | "surname" | "contacts" | "roots">;

export const knownFamily=(h:Who)=>!["temple-orphan","goblin-raised"].includes(h.backstory);
export function introduce(h:Hero,guest:Hero,relation:string){
  if(relation==="cousin"){
    if(!knownFamily(h)||!knownFamily(guest)||Object.values(h.contacts??{}).includes("cousin"))relation="old friend";
    else guest.surname=h.surname;
  }
  (guest.contacts??={})[h.id]=relation;
  return relation;
}

const fits = (ix: Index, h: Who, tags: readonly string[]) =>
  !tags.length || ix.backstory(h.backstory).tags.some((t) => tags.includes(t));

/**
 * The tie between two heroes, if any, with them in the order the tie names
 * them ({a} fits the first list, {b} the second).
 */
export function tieBetween<H extends Who>(
  ix: Index,
  x: H,
  y: H,
): { tie: TieDef; a: H; b: H } | undefined {
  if (x.id === y.id) return undefined;
  const [p, q] = x.id < y.id ? [x, y] : [y, x];
  const child = x.roots?.sponsor===y.id ? x : y.roots?.sponsor===x.id ? y : undefined;
  if (child) {
    const adult = child===x ? y : x;
    const tie:TieDef = {id:"family",name:"family",text:"{a} is the "+child.roots!.relation+" of {b}.",between:[[],[]],chance:1};
    return {tie,a:child,b:adult};
  }
  const relation=p.contacts?.[q.id]??q.contacts?.[p.id];
  if(relation){
    const tie:TieDef={id:"contact",name:relation,text:"{a} and {b} are "+relation+"s from before the guild.",
      between:[[],[]],chance:1};
    return {tie,a:p,b:q};
  }
  const rng = createRng(hashText(`${p.id}|${q.id}|tie`));
  for (const tie of ix.lib.ties) {
    // Every tie rolls, fitting or not, so adding one doesn't reshuffle the others.
    const roll = rng.next();
    if (tie.sameSurname && (p.roots||q.roots||!knownFamily(p)||!knownFamily(q)||p.surname !== q.surname ||
      (p.backstory!==q.backstory && [p,q].some(h=>["farmhand","miners-child"].includes(h.backstory))))) continue;
    const [first, second] = tie.between;
    const order: [H, H] | undefined =
      fits(ix, p, first) && fits(ix, q, second)
        ? [p, q]
        : fits(ix, q, first) && fits(ix, p, second)
          ? [q, p]
          : undefined;
    if (order && roll < tie.chance) return { tie, a: order[0], b: order[1] };
  }
  return undefined;
}

/** Every tie among a group of heroes. */
export function tiesAmong<H extends Who>(ix: Index, heroes: readonly H[]) {
  const out: { tie: TieDef; a: H; b: H }[] = [];
  for (let i = 0; i < heroes.length; i++)
    for (let j = i + 1; j < heroes.length; j++) {
      const t = tieBetween(ix, heroes[i]!, heroes[j]!);
      if (t) out.push(t);
    }
  return out;
}

/** A tie's line, with the names in. */
export const tieText = (t: { tie: TieDef; a: Who; b: Who }) =>
  t.tie.text.replaceAll("{a}", t.a.name).replaceAll("{b}", t.b.name);

/** Fight passives from ties, by hero id, for heroes whose partner is on their feet. */
export function bondsFor(
  ix: Index,
  standing: readonly Hero[],
): Record<string, readonly PassiveEffect[]> {
  const out: Record<string, PassiveEffect[]> = {};
  for (const { tie, a, b } of tiesAmong(ix, standing)) {
    if (!tie.passives?.length) continue;
    for (const h of [a, b]) (out[h.id] ??= []).push(...tie.passives);
  }
  return out;
}
