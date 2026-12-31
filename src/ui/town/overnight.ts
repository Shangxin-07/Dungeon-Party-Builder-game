import { branches } from "../../sim/town/specialisations";
import { casualties } from "./casualties";
import type { Index } from "../../sim/library";
import type { TownState } from "../../sim/town";

/** Only compare the two snapshots around Rest. Buying or selling later that
 * morning must not change the numbers, and loading a save isn't a new day. */
export function overnight(ix: Index, before: TownState, after: TownState): string {
  const parts = [after.day===before.day+1?"Day " + after.day:"Days "+before.day+"–"+after.day];
  for(const a of after.overland?.reports??[])if(a.back>before.day)parts.push("Back from "+a.place);
  const night = after.pit.at(-1);
  if (night && night.day === before.day) {
    const result = night.result ?? (night.outcome === "held" ? "Held" :
      night.outcome === "repelled" ? "Raid repelled" : "Town overrun");
    if(night.intercepted)parts.push("War band intercepted");
    parts.push(night.strength
      ? result + " (" + night.strength + " vs " + night.defence + " defence)"
      : night.intercepted?"No attack reached the wall":"Quiet night");
    if(night.strength>night.defence)parts.push((night.strength-night.defence)+" strength breached the wall");
    if(night.damage?.length)parts.push("Damaged · "+night.damage.map(id=>ix.building(id).name).join(", "));
  }
  if (before.camp && !after.camp) parts.push("Guild open");
  const change = (label: string, value: number) => {
    if (value) parts.push((value > 0 ? "+" : "−") + Math.abs(value) + " " + label);
  };
  const pending=after.haul.filter(h=>h.day===after.day);
  change(pending.length?"gold in purse before haul sales":"gold", after.gold - before.gold);
  if(pending.length)parts.push(pending.length+" unsold · shares already deducted");
  const ids = new Set([...Object.keys(after.materials), ...Object.keys(before.materials)]);
  for (const id of ids) {
    const delta = (after.materials[id] ?? 0) - (before.materials[id] ?? 0);
    if (delta) change(ix.item(id).name.toLowerCase(), delta);
  }
  for (const job of before.construction) {
    const remaining = after.construction.find(c => c.building === job.building && c.repair===job.repair);
    parts.push(ix.building(job.building).name + (job.specialisation ? " · "+branches[job.specialisation].name : "") + (remaining
      ? " · " + remaining.daysLeft + (remaining.daysLeft === 1 ? " workday left" : " workdays left")
      : " ready"));
  }
  for (const h of after.roster) {
    const old = before.roster.find(v => v.id === h.id);
    if (old?.injuries.length && !h.injuries.length) parts.push(h.name + " recovered");
  }
  for (const t of after.trips) {
    if (!before.trips.some(old => old.seed === t.seed && old.account?.by === t.account?.by))
      if (!casualties(t)) parts.push("News from " + (t.name ?? "below"));
  }
  return parts.join("  ·  ");
}
