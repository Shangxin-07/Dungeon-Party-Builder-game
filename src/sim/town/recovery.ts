import {recoveryRate} from "./ageing";
import {hasCivic} from "./civic";
import type { Hero } from "../hero";
import type { Index } from "../library";
import { awaySet, healingNights, maxHp, standing } from "./read";
import { TownError, type TownState } from "./state";
import { book, edit, news } from "./internal";

// Assumes full rest at home. Bench work and future raids can change this estimate.
export function restDays(ix: Index, h: Hero, t?: TownState) {
  const threshold = ix.lib.wear.tiers[0]!.at;
  // The morning of a birthday may have a different recovery rate.
  let fatigue=0, remaining=Math.min(100,h.fatigue);
  while(remaining>=threshold){
    fatigue++;
    remaining-=recoveryRate(ix,h,t,t?t.day+fatigue:undefined);
  }
  return Math.max(0, fatigue, ...h.injuries.map((i) => t?healingNights(ix,t,i.days):Math.ceil(i.days)));
}

export const treatments = {
  bath: { name: "Hot bath", building: "tavern", slot: "inn", price: 20, fatigue: 20, days: 0 },
  inn: { name: "Private rooms", building: "tavern", slot: "inn", price: 65, fatigue: 25, days: 0 },
  dress: { name: "First aid", building: "temple", slot: "prayer", price: 30, fatigue: 0, days: 0 },
  prayer: { name: "Temple care", building: "temple", slot: "prayer", price: 110, fatigue: 0, days: 2 },
  intensive: {
    name: "Intensive care",
    building: "temple",
    slot: "prayer",
    price: 210,
    fatigue: 0,
    days: 5,
  },
} as const;
export const fatigueRelief=(kind:Care,level:number)=>treatments[kind].fatigue+5*(level-1);
export type Care = keyof typeof treatments;
export function atHome(t: TownState) {
  const away = awaySet(t);
  return t.roster.filter((h) => !away.has(h.id) && h.condition !== "dead");
}

function treated(ix: Index, h: Hero, kind: Care, level: number) {
  const { fatigue, days } = treatments[kind];
  if (fatigue) return { ...h, fatigue: Math.max(0, h.fatigue - fatigueRelief(kind,level)) };
  const injuries = h.injuries.map((i) => ({ ...i, days: i.days - days })).filter((i) => i.days > 0);
  const result = { ...h, injuries };
  result.hp = maxHp(ix, result);
  result.condition = "ok";
  return result;
}

// The preview and the purchase use the same resulting heroes. Never pay for
// an unavailable patient or let two options bypass the daily building limit.
export function recoveryQuote(ix: Index, t: TownState, kind: Care, id = "") {
  const rule = treatments[kind];
  const { slot, building } = rule;
  const price=rule.price-(kind==="bath"&&hasCivic(t,"baths")?10:0);
  const level = t.buildings[building] ?? 0;
  const home = atHome(t);
  const changes = home
    .filter((h) => kind === "inn" || h.id === id)
    .filter((h) =>
      slot === "inn"
        ? h.fatigue > 0
        : kind === "dress"
          ? h.hp < maxHp(ix, h)
          : h.injuries.length > 0 || (kind === "prayer" && h.hp < maxHp(ix, h)),
    )
    .map((h) => {
      const after = treated(ix, h, kind, level);
      return { before: h, after, from: restDays(ix, h, t), to: restDays(ix, after, t) };
    });
  const reason =
    t.closed || t.camp || !standing(t, building)
      ? "Needs a working " + ix.building(building).name
      : kind === "intensive" && level < 2
        ? "Requires Temple level 2"
        : t.services?.[slot] === t.day
          ? "Already used today"
          : !changes.length
            ? slot === "inn"
              ? "No tired guests"
              : kind === "dress"
                ? "Needs missing HP"
                : "Choose a wounded hero at home"
            : undefined;
  const crews = t.parties.flatMap((p) => {
    const ids = [...p.heroes, ...p.porters];
    if (!ids.length || !ids.some((key) => changes.some((c) => c.before.id === key))) return [];
    const members = home.filter((h) => ids.includes(h.id));
    if (members.length !== ids.length) return [];
    const from = Math.max(...members.map((h) => restDays(ix, h, t)));
    const to = Math.max(
      ...members.map((h) => changes.find((c) => c.before.id === h.id)?.to ?? restDays(ix, h, t)),
    );
    return [{ name: p.name, from, to }];
  });
  return {
    ...rule,
    price,
    kind,
    id,
    changes,
    crews,
    eligible: !reason,
    blocked: reason ?? (t.gold < price ? "Short of gold" : undefined),
  };
}

export function buyCare(ix: Index, town: TownState, kind: Care, id = "") {
  const q = recoveryQuote(ix, town, kind, id);
  if (q.blocked) throw new TownError(q.blocked);
  const t = edit(town);
  (t.services ??= {})[q.slot] = t.day;
  book(t, "services", -q.price);
  for (const c of q.changes) {
    const h = t.roster.find((x) => x.id === c.after.id)!;
    if (q.slot === "inn") h.fatigue = c.after.fatigue;
    else Object.assign(h, { hp: c.after.hp, condition: c.after.condition, injuries: c.after.injuries });
  }
  news(
    t,
    q.name + " · " + q.changes.map((c) => c.before.name).join(", ") + " · " + q.price + " gold.",
    "good",
  );
  return t;
}

export function careOffers(ix: Index, t: TownState) {
  const home = atHome(t);
  const list: ReturnType<typeof recoveryQuote>[] = [];
  if (standing(t, "tavern")) {
    for (const h of home) if (h.fatigue > 0) list.push(recoveryQuote(ix, t, "bath", h.id));
    list.push(recoveryQuote(ix, t, "inn"));
  }
  if (standing(t, "temple"))
    for (const h of home) {
      if (h.hp < maxHp(ix, h)) list.push(recoveryQuote(ix, t, "dress", h.id));
      if (h.injuries.length) {
        list.push(recoveryQuote(ix, t, "prayer", h.id));
        if ((t.buildings.temple ?? 0) >= 2 && h.injuries.some((i) => i.days > 2))
          list.push(recoveryQuote(ix, t, "intensive", h.id));
      }
    }
  return list.filter((q) => q.eligible);
}
