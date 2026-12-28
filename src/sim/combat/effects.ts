import { scaledAmount } from "../abilities";
/**
 * What abilities, statuses and triggers do: weapon attacks, damage, healing,
 * statuses and summons. The loop only knows these effect *types*; every
 * ability is data.
 */
import type { ActiveEffect, DamageType } from "../../content/types";
import { bonusVsTags, resistance } from "../stats";
import { foeSheet, type CombatEvent, type Fighter } from "./types";
import { AMBUSH_BONUS, BattleBase, BLEED_ROUNDS, clamp } from "./base";

/** Effects on fighters. Extended by Battle. */
export class BattleEffects extends BattleBase {
  /** Run effects in order. A missed weapon attack cancels the rest for that target. */
  protected applyEffects(
    actor: Fighter,
    target: Fighter,
    effects: readonly ActiveEffect[],
    basic: boolean,
    cast?: CombatEvent["cast"],
  ): void {
    for (const e of effects) {
      if (target.state === "dead") return;
      // Triggers (such as a slime splitting) may intervene between a hit and its
      // secondary effect. Link only the direct result of each effect to the cast.
      const start=this.log.length;
      let landed=true;
      switch (e.type) {
        case "weaponAttack":
          landed=this.weaponAttack(actor, target, e.damagePercent ?? 0, basic);
          break;
        case "dealDamage": {
          let amount = scaledAmount(e, this.stat(actor, "spellPower"));
          amount *= 1 + bonusVsTags(this.passives(actor), target.tags) / 100;
          this.damage(target, Math.round(amount), e.damageType, false, actor);
          break;
        }
        case "heal":
          this.heal(target, Math.round(scaledAmount(e, this.stat(actor, "spellPower"))), actor.uid);
          break;
        case "applyStatus":
          this.applyStatus(target, e.status, e.turns, e.chance ?? 1, actor);
          break;
        case "summon":
          this.summon(actor, e.monster, e.count);
          break;
      }
      const result=this.log[start];
      if(cast&&result?.actor===actor.uid)result.cast=cast;
      if(!landed)return;
    }
  }

  protected weaponAttack(
    actor: Fighter,
    target: Fighter,
    extraPercent: number,
    basic: boolean,
    /** The off hand's second blow (M9.04) instead of the main weapon. */
    offhand = false,
  ): boolean {
    const off = offhand ? actor.offhand : undefined;
    const hitChance = clamp(
      0.75 + (this.stat(actor, "accuracy") - this.stat(target, "evasion")) * 0.03,
      0.15,
      0.95,
    );
    const withWeapon = off
      ? ` with the ${off.name} in the other hand`
      : basic
        ? ` with ${actor.weapon.name}`
        : "";
    if (!this.rng.chance(hitChance)) {
      const text = off
        ? `${actor.name} stabs at ${target.name}${withWeapon} and misses.`
        : basic
          ? `${actor.name} swings at ${target.name}${withWeapon} and misses.`
          : `${actor.name} misses.`;
      this.emit({ kind: "miss", actor: actor.uid, target: target.uid, text });
      return false;
    }
    const atk = Math.max(1, this.stat(actor, "attack") + (off?.attackDelta ?? 0));
    let raw = this.rng.int(Math.ceil(atk / 2), atk);
    let percent =
      extraPercent + (off?.damagePercent ?? 0) + bonusVsTags(this.passives(actor), target.tags);
    // Only the striking weapon contributes. Spell damage and the other hand
    // cannot borrow a rune, even on a weapon with innate tag bonuses.
    const rune = (off ?? actor.weapon).enchantment;
    const active = rune && target.tags.includes(rune.tag) ? rune : undefined;
    if (active) percent += active.percent;
    if (this.ambushing.has(actor.uid) || actor.hidden) percent += AMBUSH_BONUS;
    // Lurking (M9.04): a hero swinging a melee weapon from the back row who
    // isn't hidden can barely reach. Ranged and reach weapons are fine.
    if (
      actor.side === "party" &&
      actor.row === "back" &&
      !actor.hidden &&
      !actor.weapon.ranged &&
      !actor.weapon.reach
    )
      percent += this.ix.lib.stealth.lurk.backRowMelee;
    const plain = active ? Math.round(raw * (1 + (percent - active.percent) / 100)) : undefined;
    raw *= 1 + percent / 100;
    if (basic || off) {
      this.emit({
        kind: "hit",
        actor: actor.uid,
        target: target.uid,
        text: off
          ? `${actor.name} strikes again${withWeapon}.`
          : `${actor.name} hits ${target.name}${withWeapon}.`,
      });
    }
    const before = target.hp;
    const effect = (off ?? actor.weapon).rune;
    this.damage(target, Math.round(raw), off?.damageType ?? actor.weapon.damageType, true, actor, active?.name, plain, rune?.name);
    if (target.hp < before && actor.state === "up") {
      if (effect === "thirst" && actor.hp < actor.derived.maxHp)
        this.heal(actor, Math.ceil((before - Math.max(0,target.hp))/8), actor.uid, "Thirst");
      if (effect === "embers" && target.state === "up")
        this.damage(target, 2, "fire", false, actor, "Embers");
    }
    return true;
  }

  protected damage(
    target: Fighter,
    raw: number,
    type: DamageType,
    armored: boolean,
    source?: Fighter,
    rune?: string,
    plain?: number,
    equipped?: string,
  ): void {
    // A ward nothing gets through until the guild has researched it (M7.07).
    const strike=equipped&&source ? {runeStrike:{name:equipped,matched:!!rune,wielder:source.name}} : {};
    const ward = this.wardOf(target);
    if (ward) {
      this.emit({
        kind: "damage", actor: source?.uid, ...strike,
        target: target.uid,
        amount: 0,
        text: `${target.name} shrugs it off (${ward}).`,
        hp: this.hp(target),
      });
      return;
    }
    // What the Library knows (M7.07): the party hits a Studied monster harder,
    // and a Mastered one's resistances only half work (immunities stay).
    const rules = this.ix.lib.research;
    const tier = this.tierOf(target);
    let resist = resistance(this.passives(target), type);
    if (tier >= 3 && resist > 0 && resist < 100) resist = (resist * rules.masteredResist) / 100;
    const research = source?.side === "party" && tier >= 2 ? 1 + (rules.damage[tier - 2] ?? 0) / 100 : 1;
    const armor = armored ? this.stat(target, "armor") : 0;
    const damageFor = (hit:number) => resist >= 100 ? 0 : Math.max(1, Math.round(hit * research * (1 - resist / 100) - armor));
    const amount = damageFor(raw);
    const mitigation={resist,...(armored?{armor}:{})};
    // Compare the same roll after mitigation and exclude overkill.
    const extra = Math.min(target.hp, amount) - (plain === undefined ? 0 : Math.min(target.hp, damageFor(plain)));
    let note = "";
    if (resist >= 100) note = " (immune)";
    else if (resist > 0) note = " (resisted)";
    else if (resist < 0) note = " (weak spot!)";
    if (source && this.ambushing.has(source.uid)) note += " (ambush!)";
    else if (source?.hidden && armored) note += " (from the shadows!)";
    if (amount === 0) {
      this.emit({
        kind: "damage", actor: source?.uid, mitigation, ...strike,
        target: target.uid,
        amount: 0,
        text: `${target.name} shrugs it off${note}.`,
        hp: this.hp(target),
      });
      return;
    }
    if (rune) note += " (" + rune + ")";
    target.hp = Math.max(0, target.hp - amount);
    this.emit({
      kind: "damage", actor: source?.uid, mitigation,
      target: target.uid,
      amount,
      ...strike,
      ...(rune ? {enchantment:{name:rune,amount:extra}} : {}),
      text: `${target.name} takes ${amount} ${type} damage${note}.`,
      hp: this.hp(target),
    });

    if (target.hp === 0) {
      if (target.side === "party") {
        target.state = "downed";
        target.bleed = BLEED_ROUNDS;
        target.statuses = [];
        this.emit({ kind: "downed", target: target.uid, text: `${target.name} goes down!` });
        this.checkExposed();
      } else if (this.cheatsDeath(target, type)) {
        // Back on its feet (a "slain" trigger): not a kill yet.
      } else {
        target.state = "dead";
        if (target.monsterId) this.kills.push(target.monsterId);
        if (target.risenId) this.risenSlain.push(target.risenId);
        this.emit({
          kind: "killed",
          ...(target.tags.includes("undead") ? {undeadSlain:target.name.replace(/ [A-Z]$/, "")} : {}),
          actor: source?.uid,
          target: target.uid,
          text: `${target.name} is slain.`,
        });
      }
      this.reportCooperation();
    }
    this.fireTriggers(target, amount);
  }

  protected reportCooperation(): void {
    if (!this.cooperation) return;
    for (const text of this.cooperation.changes(this.round)) this.emit({kind:"ground",text});
  }

  /**
   * Warn when nobody in the party's front row is standing but someone in the
   * back row is: monsters' melee attacks can reach the back row now. Warns
   * again if the front row gets back up and falls a second time.
   */
  protected checkExposed(): void {
    const party = this.fighters.filter((f) => f.side === "party" && f.state === "up");
    const open = !party.some((f) => f.row === "front") && party.some((f) => f.row === "back");
    if (open && !this.exposed && this.winner() === "none") {
      const anyFront = this.fighters.some((f) => f.side === "party" && f.row === "front");
      const text = anyFront
        ? "The front row has fallen: the back row is exposed!"
        : "Nobody holds the front row: the back row is exposed!";
      this.emit({ kind: "exposed", text });
    }
    this.exposed = open;
  }

  /**
   * A "slain" trigger (§21): the bones pull themselves back together, unless
   * the killing blow was of a kind that finishes them. True if it got up.
   */
  protected cheatsDeath(f: Fighter, type: DamageType): boolean {
    const i = f.triggers.findIndex(
      (t, n) =>
        t.on === "slain" && !(t.once && f.firedTriggers.has(n)) && !t.unless?.includes(type),
    );
    if (i < 0) return false;
    const t = f.triggers[i]!;
    f.firedTriggers.add(i);
    if (t.message)
      this.emit({ kind: "action", actor: f.uid, text: t.message.replace("{self}", f.name) });
    this.applyEffects(f, f, t.effects, false);
    if (f.hp <= 0) f.hp = 1;
    return true;
  }

  protected fireTriggers(f: Fighter, amount: number): void {
    f.triggers.forEach((t, i) => {
      if (t.on !== "damaged") return;
      if (t.once && f.firedTriggers.has(i)) return;
      if (t.minDamage !== undefined && amount < t.minDamage) return;
      if (t.ifAlive && f.state !== "up") return;
      f.firedTriggers.add(i);
      if (t.message)
        this.emit({ kind: "action", actor: f.uid, text: t.message.replace("{self}", f.name) });
      this.applyEffects(f, f, t.effects, false);
    });
  }

  protected heal(target: Fighter, amount: number, actor: string, rune?: string): void {
    const before = target.hp;
    target.hp = Math.min(target.derived.maxHp, target.hp + amount);
    const gained = target.hp - before;
    if (target.state === "downed" && target.hp > 0) {
      target.state = "up";
      target.bleed = BLEED_ROUNDS;
      this.emit({
        kind: "revived", actor,
        target: target.uid,
        amount: gained,
        text: `${target.name} is back on their feet (+${gained} HP).`,
        hp: this.hp(target),
      });
      this.checkExposed();
      this.reportCooperation();
      return;
    }
    this.emit({
      kind: "heal", actor,
      target: target.uid,
      amount: gained,
      ...(rune ? {enchantment:{name:rune,amount:gained}} : {}),
      text: `${target.name} recovers ${gained} HP${rune?" ("+rune+")":""}.`,
      hp: this.hp(target),
    });
  }

  protected applyStatus(
    target: Fighter,
    id: string,
    turns: number,
    chance: number,
    source: Fighter,
  ): void {
    if (target.state !== "up") return;
    const friendly = source.side===target.side;
    const status = this.ix.status(id);
    // Willpower shrugs off some effects: each point of resist is -1% chance.
    // Nobody resists a friend's war cry.
    const resist = friendly ? 0 : this.stat(target, "resist") / 100;
    if (!this.rng.chance(chance * (1 - resist))) return;
    const existing = target.statuses.find((s) => s.id === id);
    if (existing) existing.turns = Math.max(existing.turns, turns);
    else target.statuses.push({ id, turns });
    // A friendly status (a war cry) helps its target; anything else hurts it.
    const helps = friendly === (target.side === "party");
    this.emit({
      kind: "status",
      actor: source.uid,
      condition: {id, turns:existing?.turns??turns, beneficial:friendly, ...(existing?{refreshed:true}:{})},
      target: target.uid,
      tone: helps ? "good" : "bad",
      text: `${target.name} is ${status.name.toLowerCase()}.`,
    });
  }

  protected tickStatuses(f: Fighter): void {
    for (const s of [...f.statuses]) {
      const def = this.ix.status(s.id);
      if (def.perTurn) {
        const start=this.log.length;
        this.applyEffects(f, f, def.perTurn, false);
        // A tick can also trigger a summon or counter-effect. Label only the direct change.
        const change=this.log[start];
        if(change?.target===f.uid && (change.kind==="damage"||change.kind==="heal"))change.periodic=s.id;
      }
      if (f.state !== "up") return;
      s.turns--;
      this.countdowns.push({uid:f.uid,id:s.id,turns:s.turns});
      if (s.turns <= 0) {
        f.statuses = f.statuses.filter((x) => x !== s);
        this.emit({
          kind: "status-end",
          target: f.uid,
          text: `${f.name} is no longer ${def.name.toLowerCase()}.`,
        });
      }
    }
  }

  protected summon(actor: Fighter, monsterId: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const f = this.fromMonster(monsterId, actor.side, true);
      this.fighters.push(f);
      this.emit({
        kind: "summon",
        actor: actor.uid,
        target: f.uid,
        text: `${f.name} joins the fight.`,
        hp: this.hp(f),
        name: f.name,
        sheet: foeSheet(f),
      });
    }
  }
}
