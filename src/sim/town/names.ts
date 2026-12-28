import { clerkName } from "./clerk";
import type { TownState } from "./state";
export function reservedNames(town: TownState) {
  const taken = new Set([...town.roster, ...town.recruits].map((h) => h.name));
  for (const loss of town.civilianLosses ?? []) taken.add(loss.person.name);
  for (const home of Object.values(town.foothold?.homes??{})) taken.add(home.resident.hero.name);
  for (const r of town.folk?.residents ?? []) taken.add(r.hero.name);
  for (const v of town.evenings?.contacts ?? []) taken.add(v.hero.name);
  if (town.evenings?.visitor) taken.add(town.evenings.visitor.hero.name);
  if (town.evenings?.pending?.guest)
    taken.add(town.evenings.pending.guest.name);
  for (const site of town.sites)
    for (const x of site.trapped) taken.add(x.hero.name);
  for (const x of [...town.memorial, ...town.departed]) taken.add(x.name);
  for (const x of [
    ...(town.settlement?.retired ?? []),
    ...(town.companions.exits ?? []),
  ])
    taken.add(x.hero.name);
  for (const o of town.offers) if (o.hero) taken.add(o.hero.name);
  for (const r of Object.values(town.records))
    if (r.unfinishedTrail) taken.add(r.unfinishedTrail.name);
  for (const body of town.bodies) taken.add(body.hero.name);
  for (const q of town.stories?.threads ?? []) {
    taken.add(q.name);
    if (q.heirName) taken.add(q.heirName);
  }
  taken.add(clerkName(town.advisor?.seed ?? town.seed));

  for(const person of Object.values(town.people??{}))taken.add(person.name);
  for (const f of town.families ?? []) {
    for (const member of Object.values(f.names ?? {})) taken.add(member);
  }
  return taken;
}
