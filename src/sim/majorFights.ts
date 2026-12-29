import type { ExpeditionEvent } from "./expedition";
import type { Index } from "./library";
import { shardPlaces } from "./shards";

export type EncounterKind = "bearer" | "guardian" | "lair" | "variant";
const catalogues = new WeakMap<Index, Map<string, EncounterKind>>();
export function majorEnemies(ix: Index) {
  const cached = catalogues.get(ix);
  if (cached) return cached;
  const catalogue = new Map<string, EncounterKind>();
  for (const m of ix.lib.monsters) if (m.variant) catalogue.set(m.id,"variant");
  for (const l of ix.lib.lairs) catalogue.set(l.monster,"lair");
  for (const h of ix.lib.hearts) catalogue.set(h.guardian,"guardian");
  for (const {source} of shardPlaces(ix).values())
    if (source.kind==="bearer") catalogue.set(source.monster,"bearer");
  catalogues.set(ix,catalogue);
  return catalogue;
}

export interface MajorFight {
  floor: number;
  kind: EncounterKind;
  monster: string;
  escort: string[];
  summons: string[];
  slain: boolean;
  won: boolean;
  rounds: number;
  deaths: number;
  moves:{round:number;name:string;countered:boolean;targets:number;perTarget:number}[];
}

// Battle-local IDs repeat on the next encounter. Keep the opening group, reinforcements
// and kills together, even if the party meets the same monster again on the way home.
export function majorFights(ix: Index, log: readonly ExpeditionEvent[]) {
  const catalogue = majorEnemies(ix);
  const fights: MajorFight[] = [];
  const pending = new Map<string, MajorFight>();
  for (const e of log) {
    if (e.monsters) {
      pending.clear();
      for (const foe of e.monsters) {
        const monster = foe.monsterId;
        const kind = monster && catalogue.get(monster);
        if (!kind || !monster) continue;
        const escort = e.monsters.filter(x=>x.uid!==foe.uid).map(x=>x.monsterId ?? x.name);
        pending.set(foe.uid,{floor:e.floor, kind, monster, escort, summons:[], slain:false, won:false, rounds:0, deaths:0, moves:[]});
      }
    }
    const c=e.combat;
    if (!c || !pending.size) continue;
    if(c.bossMove&&c.actor)pending.get(c.actor)?.moves.push({
      ...c.bossMove,round:c.round,targets:c.groupTargets?.length??0,
    });
    if (c.kind==="died") for (const f of pending.values()) f.deaths++;
    if (c.kind==="summon" && c.sheet?.monsterId)
      for (const f of pending.values()) f.summons.push(c.sheet.monsterId);
    if (c.kind==="killed" && c.target) {
      const f=pending.get(c.target);
      if (f) f.slain=true;
    }
    if (c.kind==="end") {
      for (const f of pending.values()) {
        f.won=c.winner ? c.winner==="party" : c.tone==="good";
        f.rounds=c.round;
        fights.push(f);
      }
      pending.clear();
    }
  }
  return fights;
}
