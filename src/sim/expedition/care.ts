import {forgeable, gearId, stateFor} from "../equipment";
/**
 * Looking after the party: hurting and healing, first aid between rooms, and
 * what fits in the packs.
 */
import type { DamageType } from "../../content/types";
import { heroSheet, type Hero } from "../hero";
import { treasureValue, appraise, itemSize, rollLootTable, rollValue, worthPerSlot, type HaulItem } from "../loot";
import { resistance } from "../stats";
import {
  BANDAGE_BELOW,
  DOWNED_LOAD,
  MANA_REGEN_DIVISOR,
  REVIVE_BASE,
  REVIVE_LATE,
  REVIVE_SCALE,
  VALUABLE_PER_SLOT,
} from "./tuning";
import { an, TripBase } from "./trip";
import { precious } from "../shards";

/** Wounds, first aid and packs. Extended by TripFights. */
export class TripCare extends TripBase {
  /** Trap damage and the like. Resistances help; armour doesn't. */
  protected hurt(hero: Hero, raw: number, type: DamageType): void {
    if (hero.condition !== "ok") return;
    const resist = resistance(heroSheet(this.ix, hero).passives, type);
    const amount = resist >= 100 ? 0 : Math.max(1, Math.round(raw * (1 - resist / 100)));
    hero.hp = Math.max(0, hero.hp - amount);
    this.emit("trap", `${hero.name} takes ${amount} ${type} damage.`);
    if (hero.hp === 0) {
      hero.condition = "downed";
      this.emit("trap", `${hero.name} goes down!`);
      this.reviewCommand();
    }
  }

  protected heal(hero: Hero, amount: number): number {
    if (hero.condition === "dead" || amount <= 0) return 0;
    const before = hero.hp;
    hero.hp = Math.min(this.maxHp(hero), hero.hp + amount);
    if (hero.condition === "downed" && hero.hp > 0) {
      hero.condition = "ok";
      this.carried.delete(hero.id);
      this.emit("medicine", `${hero.name} is back on their feet.`);
      this.reviewCommand();
    }
    return hero.hp - before;
  }

  protected restoreMana(hero: Hero, amount: number): number {
    if (hero.condition === "dead") return 0;
    const before = hero.mana;
    hero.mana = Math.min(this.maxMana(hero), hero.mana + amount);
    return hero.mana - before;
  }

  // -------------------------------------------------------------------------
  // Between rooms: catch breath, first aid, repack
  // -------------------------------------------------------------------------

  protected betweenRooms(): void {
    for (const h of this.conscious()) {
      const wil = heroSheet(this.ix, h).stats.WIL;
      const recovery=Math.ceil(wil / MANA_REGEN_DIVISOR);
      this.restoreMana(h, h.mana<this.maxMana(h)/4?recovery+1:recovery);
    }
    this.firstAid();
    this.repack();
    if (!this.conscious().length) this.wiped = true;
  }

  /**
   * The best Medicine in the party tries to get downed heroes up, then uses
   * bandages on the worst wounds. Good Medicine gets more out of each bandage.
   */
  protected firstAid(): void {
    const medic = this.best("medicine");
    if (!medic) return;
    const skill = medic.value / 100;
    // Late in a long day, the downed are harder to bring round (M7.06).
    const late = Math.min(1, this.awake / this.ix.lib.time.awakeHours);
    const chance = (REVIVE_BASE + REVIVE_SCALE * skill) * (1 - REVIVE_LATE * late);

    for (const h of this.party.filter((x) => x.condition === "downed")) {
      if (this.rng.chance(chance)) {
        this.emit("medicine", `${medic.hero.name} tends to ${h.name}.`);
        this.heal(h, 1 + Math.floor(medic.value / 10));
      } else if (!this.carried.has(h.id)) {
        this.carried.add(h.id);
        const text = `${medic.hero.name} can't bring ${h.name} round. They'll be carried.`;
        this.emit("medicine", text);
      }
    }

    for (;;) {
      const patient = this.conscious()
        .filter((h) => h.hp < this.maxHp(h) * BANDAGE_BELOW)
        .sort((a, b) => a.hp / this.maxHp(a) - b.hp / this.maxHp(b))[0];
      if (!patient) return;
      const holder = this.alive().find((h) => h.pack.some((id) => this.isFirstAid(id)));
      if (!holder) return;
      const idx = holder.pack.findIndex((id) => this.isFirstAid(id));
      const item = this.ix.item(holder.pack.splice(idx, 1)[0]!);
      const base = (item.use ?? []).reduce((s, e) => s + (e.type === "heal" ? e.amount : 0), 0);
      const gained = this.heal(patient, Math.round(base * (1 + skill)));
      this.emit(
        "medicine",
        `${medic.hero.name} uses ${item.name.toLowerCase()} on ${patient.name} (+${gained} HP).`,
      );
    }
  }

  protected isFirstAid = (id: string) => this.ix.item(id).tags.includes("first-aid");

  // -------------------------------------------------------------------------
  // Loot and carrying
  // -------------------------------------------------------------------------

  /** Free carry slots: everyone standing carries, downed heroes are carried, and so do porters. */
  protected capacity(): number {
    let slots = 0;
    for (const p of this.extras.porters ?? []) slots += heroSheet(this.ix, p).derived.carrySlots;
    for (const h of this.conscious()) {
      slots += heroSheet(this.ix, h).derived.carrySlots - h.pack.length;
    }
    slots -= DOWNED_LOAD * this.party.filter((h) => h.condition === "downed").length;
    return slots;
  }

  protected load = () => this.haul.reduce((s, h) => s + itemSize(this.ix.item(h.item)), 0);

  protected findLoot(tableId: string, from: string, sayIfEmpty: boolean): void {
    const found = rollLootTable(this.ix, tableId, this.rng);
    this.collectLoot(found, from, sayIfEmpty);
  }

  protected collectLoot(found:string[], from:string, sayIfEmpty:boolean, fieldFind=false):void {
    if (!found.length) {
      if (sayIfEmpty) this.emit("loot", `Nothing worth taking in ${from}.`);
      return;
    }
    const appraiser = this.best("appraisal");
    for (let id of found) {
      let def = this.ix.item(id);
      if (forgeable(def) && !def.gear && !def.tags.includes("legendary")) {
        const roll = this.qualityRng.int(1,100);
        const quality = roll<=10 ? 0 : roll>98 && this.depth>=4 ? 3 : roll>90-this.depth ? 2 : 1;
        id = gearId({...stateFor(def),quality});
        def = this.ix.item(id);
      }
      if (def.slot === "consumable") {
        // Leave half of each pack for loot when picking up free supplies.
        // Explicitly packed supplies stay with their owner, even above this limit.
        const taker = this.conscious()
          .filter(h=>h.pack.length < Math.floor(heroSheet(this.ix,h).derived.carrySlots/2))
          .sort((a,b)=>a.pack.length-b.pack.length)[0];
        if (taker && this.load() < this.capacity()) {
          taker.pack.push(id);
          this.emit("loot", `${taker.name} finds ${an(def.name)} ${from}.`);
          continue;
        }
        // Spare supplies compete with other finds for space at their
        // appraised value. Bring them back to stores without selling them.
      }
      const rolled = rollValue(def, this.rng, this.depth, this.extras.openingLoot);
      const value = this.extras.openingLoot ? rolled : treasureValue(def, rolled, this.depth);
      const estimate = appraise(value, appraiser?.value ?? 0, this.rng);
      const item: HaulItem = { item: id, value, estimate };
      if (def.slot === "consumable") item.keep = true;
      if (fieldFind) item.fieldFind=true;
      if (this.searching) item.hidden = true;
      this.emit("loot", `Found ${an(def.name)} ${from} (worth about ${item.estimate}).`);
      if (!fieldFind && this.orders.loot === "valuable" && worthPerSlot(this.ix, item) < VALUABLE_PER_SLOT) {
        const grabber = this.greedy();
        if (grabber) {
          this.disobeyed++;
          this.emit("disobey", `Orders say leave the junk, but ${grabber.name} pockets it anyway.`);
        } else {
          const who = appraiser ? `${appraiser.hero.name} reckons it` : "It";
          this.emit("drop", `${who} isn't worth the space. Left behind.`);
          continue;
        }
      }
      this.haul.push(item);
      this.repack();
    }
  }

  /** A low-morale hero who grabs junk whatever the loot orders say. */
  protected greedy(): Hero | undefined {
    return this.conscious().find(
      (h) =>
        this.ix.motivation(h.motivation).lowMorale?.grabJunk && h.morale < this.ix.lib.morale.low,
    );
  }

  /** If the haul doesn't fit, leave behind whatever looks least valuable per slot. */
  protected repack(): void {
    const room = this.capacity();
    // Nobody leaves a shard of the Hearthstone or a Seal Stone behind (DESIGN.md §20).
    const shard = (h: HaulItem) => precious(this.ix, h.item);
    while (this.haul.some((h) => !shard(h)) && this.load() > room) {
      let worst = -1;
      this.haul.forEach((h, i) => {
        if (shard(h)) return;
        const other=this.haul[worst];
        if (!other || (other.fieldFind && !h.fieldFind) ||
            (!!other.fieldFind === !!h.fieldFind && worthPerSlot(this.ix,h)<=worthPerSlot(this.ix,other)))
          worst = i;
      });
      const [dropped] = this.haul.splice(worst, 1);
      const name = this.ix.item(dropped!.item).name.toLowerCase();
      const judge = this.best("appraisal");
      const who = judge ? `${judge.hero.name} (Appraisal ${judge.value})` : "The crew";
      const worth = Number(worthPerSlot(this.ix, dropped!).toFixed(1));
      this.emit("drop", `Packs are full. ${who} leaves the ${name} behind (about ${worth} gold per slot).`);
    }
  }
}
