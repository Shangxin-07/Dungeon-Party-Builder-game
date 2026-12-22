/**
 * Raids (DESIGN.md §4, §8). Whatever climbs out of the pit at night meets the
 * town's defences first. The walls hold back `defence` strength; anything left
 * over is a raid. Healthy heroes at home fight the raiders with the normal
 * combat sim. If nobody can stop them, the raiders steal gold and damage
 * buildings (never destroy them).
 *
 * The fight is written in the same log format as an expedition, so the town
 * can play it back on the watch screen.
 */
import { foeSheet, runCombat } from "./combat";
import { rollEncounter } from "./encounter";
import type { ExpeditionEvent, HeroStatus } from "./expedition";
import { heroSheet, type Hero } from "./hero";
import type { Index } from "./library";
import type { Rng } from "./rng";

export type RaidOutcome =
  /** The walls held: nothing got through. */
  | "held"
  /** Heroes at home beat the raiders. */
  | "repelled"
  /** Heroes at home lost. */
  | "overrun"
  /** Nobody fit to fight was home. */
  | "unopposed";

export type DefenceResult = "Intercepted"|"Held"|"Repelled"|"Costly victory"|"Overrun";
export function verdict(r:RaidReport):DefenceResult {
  if(r.outcome==="held")return "Held";
  if(r.outcome!=="repelled")return "Overrun";
  return r.damaged.length||r.after.some(h=>h.condition==="dead")?"Costly victory":"Repelled";
}

export interface RaidReport {
  wave?: { name:string; fatigue:number };
  day: number;
  /** Monsters that climbed out, their level and total strength. */
  climbed: number;
  level: number;
  strength: number;
  defence: number;
  /** Strength that got past the defences. */
  leftover: number;
  outcome: RaidOutcome;
  /** Monster ids that reached the town. */
  raiders: string[];
  /** The defenders as they were when the raid started. */
  defenders: Hero[];
  /** Defenders after the fight. */
  after: Hero[];
  kills: number;
  /** Kills per defender id. */
  heroKills: Record<string, number>;
  goldStolen: number;
  /** Building ids damaged. */
  damaged: string[];
  /** Watchable fight. Empty if there was no fight. */
  log: ExpeditionEvent[];
}

export interface RaidInput {
  attack?:import("./pressure").Muster;
  shaft?:boolean;
  day: number;
  climbed: number;
  level: number;
  strength: number;
  defence: number;
  /** Heroes at home, healthy or not. The fit ones fight. */
  home: readonly Hero[];
  gold: number;
  /** Building ids that raiders could damage (built, not raid-proof, not already damaged). */
  targets: readonly string[];
  previousBreaches?:number;
  /** What the Library knows about the raiders (M7.07): monster id -> tier. */
  research?: Readonly<Record<string, number>>;
}

/** Heroes fit to fight off a raid, strongest first. */
export function fitDefenders(ix: Index, home: readonly Hero[]): Hero[] {
  const rules = ix.lib.dungeon.raids;
  return home
    .filter((h) => {
      // Porters don't fight, not even for the town.
      if (h.porter) return false;
      const max = heroSheet(ix, h).derived.maxHp;
      return h.condition === "ok" && h.hp >= (max * rules.defenderMinHpPercent) / 100;
    })
    .sort((a, b) => heroSheet(ix, b).derived.maxHp - heroSheet(ix, a).derived.maxHp)
    .slice(0, rules.maxDefenders);
}

// The wall filters the wave before the fight. A large breach lets organised
// groups through with the stragglers. Opening camp raids retain their old size.
export function breach(strength:number, defence:number, day:number, previous=0) {
  const gap = Math.max(0,strength-defence);
  const pressure=gap && day>=15 ? Math.min(previous,2) : 0;
  const rank = day<15 ? 0 : Math.min(2,(gap>=8 ? 2 : gap>=4 ? 1 : 0)+pressure);
  return {gap,rank, name:["Stragglers","Raiding band","Siege party"][rank]!,
    fatigue:rank*8, multiplier:1+rank*0.5};
}

export function resolveRaid(ix: Index, input: RaidInput, rng: Rng): RaidReport {
  const rules = ix.lib.dungeon.raids;
  const leftover = Math.max(0, input.strength - input.defence);
  const report: RaidReport = {
    day: input.day,
    climbed: input.climbed,
    level: input.level,
    strength: input.strength,
    defence: input.defence,
    leftover,
    outcome: "held",
    raiders: [],
    defenders: [],
    after: [],
    kills: 0,
    heroKills: {},
    goldStolen: 0,
    damaged: [],
    log: [],
  };
  if (leftover <= 0) return report;

  const wave = breach(input.strength,input.defence,input.day,input.previousBreaches);
  report.wave = {name:wave.name, fatigue:wave.fatigue};
  const level = Math.max(input.level,1+wave.rank,
    input.attack&&input.day>60&&leftover>=4 ? Math.min(6,3+Math.floor(input.day/30),2+Math.floor(leftover/6)) : 1);
  if(!input.attack)report.raiders = rollEncounter(ix, 1, rng, {
    level,
    power: leftover * rules.powerPerStrength * wave.multiplier,
  });
  if(input.attack){
    const {floor,siege,allies}=input.attack;
    const names=["giant-rat","goblin-sapper","skeleton","drowned-miner","lost-delver","stair-warden","ember-moth","glimmer-stalker","ash-wraith","kiln-drake"];
    report.wave.name=ix.floor(floor).name+(siege?" siege":" raiders");
    // Use ordinary raiders, never an invulnerable floor guardian at home.
    const origin=names[floor-1]??"goblin";
    const veteran=input.day>60;
    const limit=veteran ? Math.min(9,3+Math.floor(leftover/5)) : 6;
    report.raiders=rollEncounter(ix,floor,rng,{power:Math.min(veteran?62:32,6+leftover*2),max:limit})
      .map(id=>ix.monster(id).ward?origin:id);
    report.raiders[0]=origin;
    if(veteran&&leftover>=4){
      const officers=["goblin-archer","goblin-boss","skeleton-captain","shaft-eel","ore-golem",
        "stair-warden","stoker","geode-hulk","ash-wraith","kiln-drake"];
      const officer=officers[floor-1]??origin;
      const reinforcements=Math.min(3,Math.floor(leftover/5)+Number(siege));
      for(let i=0;i<reinforcements&&report.raiders.length<limit;i++)
        report.raiders.push(i===0&&!ix.monster(officer).ward?officer:origin);
    }
    if(allies)report.raiders.push(names[allies-1]??"goblin");
    if(input.shaft)report.raiders.push("goblin-sapper");
  }
  const defenders = fitDefenders(ix, input.home);
  report.defenders = structuredClone(defenders);

  let won = false;
  if (defenders.length) {
    const fight = runCombat(ix, defenders, report.raiders, {
      seed: rng.int(0, 2 ** 31 - 1),
      noBleeding: true,
      level,
      ...(wave.rank ? {ground:{
        name: wave.name, description:wave.name,
        text: wave.name+" · raiders gain +"+2*wave.rank+" attack and +"+3*wave.rank+" initiative through the breach.",
        monsters:[{type:"modifyStat" as const,stat:"attack" as const,amount:2*wave.rank},
          {type:"modifyStat" as const,stat:"initiative" as const,amount:3*wave.rank}]
      }}:{}),
      ...(input.research ? { research: input.research } : {}),
    });
    report.after = fight.party;
    report.kills = fight.kills.length;
    for (const e of fight.log) {
      if (e.kind === "killed" && e.actor && defenders.some((h) => h.id === e.actor))
        report.heroKills[e.actor] = (report.heroKills[e.actor] ?? 0) + 1;
    }
    won = fight.winner !== "monsters";
    report.outcome = won ? "repelled" : "overrun";
    report.log = raidLog(ix, report, fight);
  } else {
    report.outcome = "unopposed";
  }

  if (won && input.attack?.siege && leftover>=6 && input.targets.length)
    report.damaged.push(rng.pick(input.targets));
  if (!won) {
    report.goldStolen = Math.min(input.gold, (leftover + (input.day>=15?Math.min(2,input.previousBreaches??0):0)) * rules.goldPerStrength);
    const pool = [...input.targets];
    const hits = Math.min(pool.length, Math.min(input.attack?2:Infinity,Math.floor(leftover / rules.strengthPerDamage)));
    for (let i = 0; i < hits; i++) {
      report.damaged.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]!);
    }
  }
  return report;
}

/** Turn the raid fight into the watchable log format. */
function raidLog(
  ix: Index,
  report: RaidReport,
  fight: ReturnType<typeof runCombat>,
): ExpeditionEvent[] {
  const snapshot = (heroes: readonly Hero[]): HeroStatus[] =>
    heroes.map((h) => {
      const d = heroSheet(ix, h).derived;
      return {
        uid: h.id,
        name: h.name,
        hp: h.hp,
        maxHp: d.maxHp,
        mana: h.mana,
        maxMana: d.mana,
        condition: h.condition,
      };
    });
  const names = (xs: readonly string[]) =>
    xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : (xs[0] ?? "");
  const log: ExpeditionEvent[] = [];
  const at = { floor: 0, room: 0 };
  log.push({
    kind: "raid",
    text:
      `Night of day ${report.day}: ${report.climbed} monsters climb out of the pit ` +
      `(strength ${report.strength}). The walls stop ${report.defence} strength. ` +
      `${report.raiders.length} ${report.raiders.length===1?"raider breaks":"raiders break"} through.`,
    ...at,
    party: snapshot(report.defenders),
  });
  const foes = fight.fighters.filter((f) => f.side === "monsters").slice(0, report.raiders.length);
  log.push({
    kind: "fight",
    text: `${names(report.defenders.map((h) => h.name))} face ${names(foes.map((f) => f.name))}.`,
    ...at,
    party: snapshot(report.defenders),
    monsters: foes.map(foeSheet),
  });
  for (const e of fight.log) {
    if (e.kind !== "start") log.push({ kind: "combat", text: e.text, ...at, combat: e });
  }
  const ending =
    fight.winner === "monsters"
      ? "The defenders fall. The raiders run loose through the town."
      : "The raiders are beaten back into the pit.";
  log.push({ kind: "raid", text: ending, ...at, party: snapshot(fight.party) });
  return log;
}
