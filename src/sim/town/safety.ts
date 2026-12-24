import type { Index } from "../library";
import type { TownState } from "./state";
import { residents } from "./civilians";
import { book, edit, news } from "./internal";
import { awaySet, defence, forecast, standing } from "./read";
import { guildNight } from "../pressure";
import { shaftRisk } from "./cage";
import { note } from "../chronicle";
import { consider } from "./convictions";
import { nudgeMorale } from "../morale";

type Route = "shelter" | "wagon";
export type Plan = { day: number; orders: { home: string; ids: string[]; route: Route }[] };
export type PersonAtRisk = { id: string; name: string; relation: string; connections: string[] };
export type HouseholdWatch = {
  home: string;
  address: string;
  people: PersonAtRisk[];
  route?: Route;
};
export type NightWatch = {
  loss?: string;
  day: number;
  gap: number;
  reached: HouseholdWatch[];
  protectedCount: number;
  exposed: number;
};
export const wagonCost = 15;
export const hallSpace = (t: TownState) =>
  standing(t, "guild-hall") ? 2 + 2 * t.buildings["guild-hall"]! : 0;
export const former = (status: string) => status !== "alive" && status !== "dying";

// Rebuild from tonight's occupants. Never move a replacement into a booked seat.
export function households(t: TownState) {
  const groups = new Map<string, HouseholdWatch>();
  const links = new Map<string, string[]>();
  for (const f of t.families ?? [])
    for (const k of Object.values(f.kin)) if (k.personId) links.set(k.personId, f.members);
  for (const row of residents(t)) {
    const home = row.life.home,
      loc = t.homes?.[home];
    if (!loc?.local || former(row.status)) continue;
    const group = groups.get(home) ?? { home, address: loc.address, people: [] as PersonAtRisk[] };
    const owner = t.people?.[row.id]?.owner;
    group.people.push({
      id: row.id,
      name: row.name,
      relation: row.relation,
      connections: owner ? [owner] : [...(links.get(row.id) ?? [])],
    });
    groups.set(home, group);
  }
  const guest = t.evenings?.visitor;
  if (guest && guest.until >= t.day && !t.roster.some((h) => h.id === guest.hero.id)) {
    const home = "guest/" + guest.hero.id;
    groups.set(home, {
      home,
      address: "Visitors’ lodgings",
      people: [
        {
          id: guest.hero.id,
          name: guest.hero.name,
          relation: guest.name + "’s " + guest.relation + " · visiting",
          connections: [guest.from],
        },
      ],
    });
  }
  const orders = t.safety?.day === t.day ? t.safety.orders : [];
  for (const group of groups.values()) {
    const order = orders.find((o) => o.home === group.home);
    if (order && group.people.every((p) => order.ids.includes(p.id))) group.route = order.route;
  }
  // The guest house is beside the gate. Numbered doors run outwards from the pit.
  return [...groups.values()].sort(
    (a, b) =>
      (parseInt(a.address) || 0) - (parseInt(b.address) || 0) || a.address.localeCompare(b.address),
  );
}
export function assess(t: TownState, gap: number, groups = households(t)): NightWatch {
  const reached = groups.slice(0, Math.floor(Math.max(0, gap) / 6));
  const count = (rows: HouseholdWatch[]) => rows.reduce((n, g) => n + g.people.length, 0);
  return {
    day: t.day,
    gap: Math.max(0, gap),
    reached,
    exposed: count(reached.filter((g) => !g.route)),
    protectedCount: count(reached.filter((g) => g.route)),
  };
}
export function freePlaces(t: TownState, groups = households(t)) {
  return (
    hallSpace(t) - groups.reduce((n, g) => n + (g.route === "shelter" ? g.people.length : 0), 0)
  );
}
export function protect(town: TownState, home: string, route: Route | "cancel") {
  if (town.closed || town.camp) return town;
  const groups = households(town),
    g = groups.find((x) => x.home === home);
  if (!g || g.route === route) return town;
  const prior = town.safety?.day === town.day ? town.safety.orders : [],
    old = prior.find((o) => o.home === home);
  if (route === "cancel" && !old) return town;
  if (route === "shelter" && freePlaces(town, groups) < g.people.length) return town;
  const cost =
    ((route === "wagon" ? g.people.length : 0) - (old?.route === "wagon" ? old.ids.length : 0)) *
    wagonCost;
  if (cost > 0 && cost > town.gold) return town;
  const t = edit(town);
  const orders = prior.filter((o) => o.home !== home);
  if (route !== "cancel") orders.push({ home, route, ids: g.people.map((p) => p.id) });
  t.safety = { day: t.day, orders };
  book(t, "defending", -cost);
  return t;
}

// No access to pre-rolled expedition results. A blind watch hears danger but cannot count it.
export function warning(
  ix: Index,
  t: TownState,
  wall = defence(ix, t, awaySet(t)),
  seen = forecast(ix, t)[0],
  extra = 0,
) {
  const raw = seen ? 0 : guildNight(ix, t.dungeon, true).day.strength;
  const high = seen?.strength ?? (raw ? raw + shaftRisk(t) : 0);
  const gap = high + (high ? extra : 0) - wall;
  return {
    blind: !seen,
    gap,
    estimate: seen?.estimate === undefined ? undefined : seen.estimate - wall,
  };
}
export function resolveSafety(t: TownState, gap: number) {
  const plan = t.safety;
  const groups = households(t);
  const result = assess(t, gap, groups);
  if (plan?.day === t.day) {
    const refund = plan.orders
      .filter(
        (o) => o.route === "wagon" && !groups.some((g) => g.home === o.home && g.route === "wagon"),
      )
      .reduce((n, o) => n + o.ids.length * wagonCost, 0);
    if (refund) {
      book(t, "defending", refund);
      news(t, "Unused evacuation bookings refunded · " + refund + " gold.", "story");
    }
  }
  delete t.safety;
  return result;
}
export function safetySummary(r: NightWatch) {
  const summary = r.reached.length
    ? r.protectedCount +
        " protected · " +
        r.exposed +
        " exposed · " +
        r.reached
          .map(
            (g) =>
              g.address +
              ": " +
              g.people.map((p) => p.name).join(", ") +
              " (" +
              (g.route === "wagon"
                ? "evacuated"
                : g.route === "shelter"
                  ? "sheltered"
                  : "exposed") +
              ")",
          )
          .join(" · ")
    : "No households reached.";
  return r.loss ? r.loss + " " + summary : summary;
}
export function afterSafety(
  ix: Index,
  t: TownState,
  r: NightWatch,
  away: ReadonlySet<string> = awaySet(t),
) {
  if (!r.reached.length) return;
  if (!r.loss) news(t, "Households · " + safetySummary(r), r.exposed ? "bad" : "good");
  for (const h of t.roster) {
    const known = r.reached.flatMap((g) =>
      g.people.filter((p) => p.connections.includes(h.id)).map((p) => ({ p, g })),
    );
    if (!known.length) continue;
    const risk = known.filter((x) => !x.g.route);
    if (!risk.length && !away.has(h.id)) nudgeMorale(ix, h, 2, "Loved ones protected", t.day);
    if (r.loss && t.civilianLosses?.at(-1)?.person.connections.includes(h.id)) continue;
    const { p, g } = risk[0] ?? known[0]!;
    if (g.route && !away.has(h.id) && h.condition==="ok")
      consider(t,h,"good","When the raid reached "+g.address+", "+p.name+
        (g.route==="wagon"?" was already on the wagon.":" had a place in the Hall."));
    note(
      t,
      h.id,
      g.route === "wagon"
        ? p.name + " was on the road before the fighting reached " + g.address + "."
        : g.route === "shelter"
          ? "I found " + p.name + " on the Guild Hall list. I read it twice."
          : "They got as far as " +
            g.address +
            ". I couldn’t settle until I heard from " +
            p.name +
            ".",
      false,
    );
  }
}
