/**
 * Combat AIs. Each class and monster names an AI by id; the combat loop asks
 * it for an action on each turn. To add a new behaviour, register a function
 * here (or from anywhere with registerAi) and reference its id from content.
 * The combat loop never needs to change.
 */
import type { AbilityDef, DamageType } from "../content/types";
import { attackChoice } from "./priorities";
import type { Fighter } from "./combat";
import type { Index } from "./library";
import type { Rng } from "./rng";

export type Action =
  | { kind: "ability"; ability: string; target: string }
  | { kind: "item"; item: string; target: string }
  | { kind: "wait" };

/** What an AI can see and ask about on its turn. */
export interface BattleView {
  readonly self: Fighter;
  /** Same side, any state except dead (includes self). */
  readonly allies: readonly Fighter[];
  /** Other side, standing only. */
  readonly enemies: readonly Fighter[];
  readonly ix: Index;
  readonly rng: Rng;
  /** Abilities this fighter knows, plus the basic "attack". */
  abilities(): AbilityDef[];
  /** Ready to use: enough mana, off cooldown, not used up for this fight. */
  canAfford(ability: AbilityDef): boolean;
  /** Fighters this ability could be aimed at right now. */
  targets(ability: AbilityDef): Fighter[];
  /**
   * Damage types this foe is known to be weak to (M7.07): only for a monster
   * the guild has Studied, and only for the party. Empty otherwise.
   */
  weakTo(foe: Fighter): readonly DamageType[];
}

export type Ai = (view: BattleView) => Action;

const registry = new Map<string, Ai>();

export function registerAi(id: string, ai: Ai): void {
  registry.set(id, ai);
}
export function getAi(id: string): Ai {
  const ai = registry.get(id);
  if (!ai) throw new Error(`Unknown AI id "${id}"`);
  return ai;
}
export function hasAi(id: string): boolean {
  return registry.has(id);
}

// ---------------------------------------------------------------------------
// Helpers shared by the built-in AIs
// ---------------------------------------------------------------------------

const hpFraction = (f: Fighter) => f.hp / f.derived.maxHp;

function lowest<T>(items: readonly T[], score: (t: T) => number): T | undefined {
  let best: T | undefined;
  for (const t of items) if (best === undefined || score(t) < score(best)) best = t;
  return best;
}

function attack(view: BattleView, choose: (targets: Fighter[]) => Fighter | undefined): Action {
  const basic = view.abilities().find((a) => a.id === "attack")!;
  const target = choose(view.targets(basic));
  return target ? { kind: "ability", ability: "attack", target: target.uid } : { kind: "wait" };
}

/** Drink a healing consumable if HP is below the threshold. */
function healSelfWithItem(view: BattleView, threshold: number): Action | undefined {
  const { self, ix } = view;
  if (hpFraction(self) >= threshold) return undefined;
  const item = self.pack.find((id) => {
    const def = ix.item(id);
    return def.slot === "consumable" && def.use?.some((e) => e.type === "heal");
  });
  return item ? { kind: "item", item, target: self.uid } : undefined;
}

const byTag = (view: BattleView, tag: string) =>
  view.abilities().filter((a) => a.tags.includes(tag) && view.canAfford(a));

/** Most expensive first: the bigger spell is usually the better one. */
const priciest = (abilities: AbilityDef[]) =>
  [...abilities].sort((a, b) => (b.cost ?? 0) - (a.cost ?? 0));

const statusesOf = (a: AbilityDef) =>
  a.effects.flatMap((e) => (e.type === "applyStatus" ? [e.status] : []));

/** The damage types a spell deals. */
const typesOf = (a: AbilityDef) =>
  a.effects.flatMap((e) => (e.type === "dealDamage" ? [e.damageType] : []));

/**
 * The spell for this target (M7.07): one that hits a weak spot the guild has
 * Studied, else the first (priciest) one.
 */
function rightSpell(view: BattleView, spells: AbilityDef[], target: Fighter): AbilityDef {
  const weak = view.weakTo(target);
  return spells.find((a) => typesOf(a).some((t) => weak.includes(t))) ?? spells[0]!;
}

const hurts = (a: AbilityDef) =>
  a.effects.some((e) => e.type === "weaponAttack" || e.type === "dealDamage");

/** A once-a-fight pick-me-up such as Second Wind (tag "recover"), when hurt. */
function recover(view: BattleView, threshold: number): Action | undefined {
  if (hpFraction(view.self) >= threshold) return undefined;
  const a = byTag(view, "recover").find((x) => x.target === "self");
  return a ? { kind: "ability", ability: a.id, target: view.self.uid } : undefined;
}

/**
 * Martial techniques (tag "martial"), from the class list or the weapon in
 * hand: a sweeping attack if two or more foes are in reach, otherwise one of
 * the ready moves at random. Moves that only weaken (Mark Prey) go on the
 * biggest foe not already suffering it; moves that hurt use `choose`.
 */
function technique(
  view: BattleView,
  choose: (targets: Fighter[]) => Fighter | undefined,
): Action | undefined {
  const moves = byTag(view, "martial").filter(
    (a) => a.target !== "self" && !a.tags.includes("recover"),
  );
  const sweep = moves.find((a) => a.target === "all-enemies" && view.targets(a).length >= 2);
  if (sweep) return { kind: "ability", ability: sweep.id, target: view.targets(sweep)[0]!.uid };
  const single = moves.filter((a) => a.target === "enemy");
  if (!single.length) return undefined;
  const signature = single.find(a=>["shadow-strike","holy-strike","flame-blade","check-the-blade","fault-line"].includes(a.id));
  const finisher = single.find(a=>a.id==="flurry" && view.targets(a).some(f=>hpFraction(f)<0.4));
  const move = signature ?? finisher ?? view.rng.pick(single);
  const fresh = (f: Fighter) => !statusesOf(move).some((s) => f.statuses.some((x) => x.id === s));
  const targets = view.targets(move).filter(fresh);
  const target = hurts(move) ? choose(targets) : lowest(targets, (f) => -f.hp);
  return target ? { kind: "ability", ability: move.id, target: target.uid } : undefined;
}

/**
 * Monsters pick on the softest target in reach more often than not (M7.06,
 * DESIGN.md §17.6): the hero in the thinnest armour, so the one you didn't
 * gear properly is the one who goes down (ties: the most hurt). Otherwise
 * anyone in reach.
 */
export const PREY_ON_WEAKEST = 0.8;
function preyOn(view: BattleView, targets: Fighter[]): Fighter | undefined {
  if (!targets.length) return undefined;
  if (targets.length > 1 && view.rng.chance(PREY_ON_WEAKEST))
    return lowest(targets, (f) => f.derived.armor + f.hp / 1000);
  return view.rng.pick(targets);
}

// ---------------------------------------------------------------------------
// Built-in AIs
// ---------------------------------------------------------------------------

// Also used in the departure briefing so an unused group attack is never promised.
export function bruteSpecial(a: AbilityDef) {
  return a.id !== "attack" && a.target === "enemy" &&
    (a.tags.includes("damage") || a.tags.includes("debuff"));
}

/** Monsters: sometimes use a special ability, otherwise hit someone in reach. */
registerAi("brute", (view) => {
  const { self, rng } = view;
  // A leader's war cry, once there's someone to rally.
  const rally = byTag(view, "rally")[0];
  if (rally && view.allies.filter((a) => a.state === "up").length >= 2)
    return { kind: "ability", ability: rally.id, target: self.uid };
  const summon = byTag(view, "summon")[0];
  if (summon && rng.chance(0.5)) return { kind: "ability", ability: summon.id, target: self.uid };
  const specials = view.abilities().filter(a => bruteSpecial(a) && view.canAfford(a));
  const trained=self.tags.includes("elite")||self.tags.includes("champion");
  if (specials.length && view.rng.chance(trained?0.8:0.5)) {
    const ability = view.rng.pick(specials);
    const targets = view.targets(ability);
    if (targets.length)
      return { kind: "ability", ability: ability.id, target: (trained?lowest(targets,hpFraction)!:view.rng.pick(targets)).uid };
  }
  return attack(view, (t) => preyOn(view, t));
});

/**
 * Spells for heroes whose main style isn't casting (a Fighter with Mage levels,
 * DESIGN.md §9): pull a downed friend back up, or cast a damage spell after
 * techniques, an area one on a group. Heroes with no spells skip all this.
 */
function rescueSpell(view: BattleView): Action | undefined {
  if (!view.allies.some((a) => a.state === "downed")) return undefined;
  return healSomeone(view, 0);
}
function damageSpell(view: BattleView, choose: (t: Fighter[]) => Fighter | undefined) {
  const spells = priciest(byTag(view, "spell").filter((a) => a.tags.includes("damage")));
  const aoe = spells.find((a) => a.target === "all-enemies");
  if (aoe && view.enemies.length >= 2)
    return { kind: "ability", ability: aoe.id, target: view.enemies[0]!.uid } as Action;
  const singles = spells.filter((a) => a.target === "enemy");
  const target = singles.length ? choose(view.targets(singles[0]!)) : undefined;
  return target
    ? ({
        kind: "ability",
        ability: rightSpell(view, singles, target).id,
        target: target.uid,
      } as Action)
    : undefined;
}

/** A fighter can keep the medic alive even in a party without a second caster. */
function liftMedic(view: BattleView): Action | undefined {
  if (!view.self.heroId || view.self.side !== "party") return;
  const healer = (a:Fighter) => a.abilities.some(id=>view.ix.ability(id).tags.includes("heal"));
  const medic = view.allies.find(a=>a.state==="downed" && healer(a));
  if (!medic || view.allies.some(a=>a!==view.self && a.state==="up" && healer(a))) return;
  const item = view.self.pack.find(id=>view.ix.item(id).slot==="consumable" &&
    view.ix.item(id).use?.some(e=>e.type==="heal"));
  return item ? {kind:"item",item,target:medic.uid} : undefined;
}

function guardLine(view:BattleView):Action|undefined {
  const formation=byTag(view,"formation")[0];
  if(!formation || view.allies.some(a=>a.statuses.some(s=>s.id==="braced-line")))return;
  return {kind:"ability",ability:formation.id,target:view.self.uid};
}

/** Front-liners: go for the biggest threat in reach. */
registerAi("fighter", (view) => {
  const threat = (t: Fighter[]) => attackChoice(view.self, t, (f) =>
    -Math.max(f.derived.attack, f.abilities.length ? f.derived.spellPower : 0));
  return (
    recover(view, 0.35) ??
    healSelfWithItem(view, 0.35) ??
    rescueSpell(view) ??
    liftMedic(view) ??
    guardLine(view) ??
    technique(view, threat) ??
    damageSpell(view, threat) ??
    attack(view, threat)
  );
});

/** Ranged: pick off the most wounded enemy. */
registerAi("archer", (view) => {
  const weakest = (t: Fighter[]) => attackChoice(view.self, t, (f) => f.hp);
  return (
    recover(view, 0.35) ??
    healSelfWithItem(view, 0.35) ??
    rescueSpell(view) ??
    technique(view, weakest) ??
    damageSpell(view, weakest) ??
    attack(view, weakest)
  );
});

/** Heal a group if two or more are hurt, else the worst-off (downed first). */
function healSomeone(view: BattleView, below: number): Action | undefined {
  const { allies } = view;
  const heals = priciest(byTag(view, "heal"));
  const hurt = allies.filter((a) => a.state === "up" && hpFraction(a) < below);
  const down = allies.find(a=>a.state==="downed");
  const hands = heals.find(a=>a.id==="lay-on-hands");
  const critical = down ?? lowest(hurt.filter(a=>hpFraction(a)<0.35),hpFraction);
  if (hands && critical) return {kind:"ability",ability:hands.id,target:critical.uid};
  const group = heals.find((a) => a.target === "all-allies");
  const stitches = heals.find(a=>a.tags.includes("emergency"));
  if(stitches && critical)return {kind:"ability",ability:stitches.id,target:critical.uid};
  const single = heals.find(a=>a.target==="ally" && !a.tags.includes("emergency"));
  if (critical && single && (!group || allies.filter(a=>a.state==="downed").length<2))
    return {kind:"ability",ability:single.id,target:critical.uid};
  if (group && hurt.length >= 2)
    return { kind: "ability", ability: group.id, target: hurt[0]!.uid };
  const heal = single;
  if (!heal) return undefined;
  const patient = down ?? lowest(hurt, hpFraction);
  return patient ? { kind: "ability", ability: heal.id, target: patient.uid } : undefined;
}

/** Mana to keep back for one single-target heal. */
const healReserve = (view: BattleView) =>
  view.abilities().find((a) => a.tags.includes("heal") && !a.tags.includes("emergency") && a.target === "ally")?.cost ?? 0;

/** Casters: heal first, then area spells on groups, then single-target spells. */
registerAi("caster", (view) => {
  const { self, enemies } = view;
  const healing = healSomeone(view, 0.45);
  if (healing) return healing;
  const drink = healSelfWithItem(view, 0.3);
  if (drink) return drink;

  // Keep enough mana back for one heal.
  const reserve = healReserve(view);
  const spare = (a: AbilityDef) => self.mana - (a.cost ?? 0) >= reserve;
  const damage = priciest(
    byTag(view, "spell").filter((a) => a.tags.includes("damage") && spare(a)),
  );

  const areas = damage.filter(a=>a.target==="all-enemies");
  const aoe = areas.find(a=>enemies.some(e=>typesOf(a).some(d=>view.weakTo(e).includes(d)))) ?? areas[0];
  if (aoe && enemies.length >= 2)
    return { kind: "ability", ability: aoe.id, target: enemies[0]!.uid };

  const singles = damage.filter((a) => a.target === "enemy");
  if (singles.length) {
    const target = attackChoice(view.self, view.targets(singles[0]!), (f) => f.hp);
    if (target)
      return { kind: "ability", ability: rightSpell(view, singles, target).id, target: target.uid };
  }
  const weakest = (t: Fighter[]) => attackChoice(view.self, t, (f) => f.hp);
  return technique(view, weakest) ?? attack(view, weakest);
});

/**
 * Healers: keep the party standing. Heal earlier than a mage does, save
 * spells for the undead (or a full mana pool), and otherwise swing a weapon.
 */
registerAi("healer", (view) => {
  const { self } = view;
  const healing = healSomeone(view, 0.68);
  if (healing) return healing;
  const drink = healSelfWithItem(view, 0.3);
  if (drink) return drink;

  const holy = byTag(view,"martial").find(a=>a.id==="holy-strike");
  const foe = holy && attackChoice(self,view.targets(holy).filter(f=>f.tags.includes("undead")),f=>f.hp);
  if (holy && foe) return {kind:"ability",ability:holy.id,target:foe.uid};
  const healCost = healReserve(view);
  const flush = self.mana >= self.derived.mana * 0.75;
  const spell = byTag(view, "spell").find(
    (a) =>
      a.tags.includes("damage") &&
      a.target === "enemy" &&
      self.mana - (a.cost ?? 0) >= healCost * 2,
  );
  if (spell) {
    const targets = view.targets(spell);
    const undead = attackChoice(self,
      targets.filter((t) => t.tags.includes("undead")),
      (f) => f.hp,
    );
    const target = undead ?? (flush ? attackChoice(self,targets, (f) => f.hp) : undefined);
    if (target) return { kind: "ability", ability: spell.id, target: target.uid };
  }
  const weakest = (t: Fighter[]) => attackChoice(view.self, t, (f) => f.hp);
  return technique(view, weakest) ?? attack(view, weakest);
});
