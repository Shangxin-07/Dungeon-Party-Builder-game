import {fittings,fits,spellWeapon} from "./fittings";
import type { ItemDef, Library, PassiveEffect } from "../content/types";

export type Gear = NonNullable<ItemDef["gear"]>;
export const qualities = ["Poor", "Common", "Fine", "Exceptional", "Masterwork"];
export const treatments = ["iron","steel","silver","mithril","prism","votive","eelskin","clockwork","balanced","laminated","hardened","starforged","oathbound"];
export const weaponRunes = ["precision","haste","thirst","embers"];
export const armourRunes = ["ward","renewal","winter","antidote"];
export const forgeable = (i:ItemDef) =>
  (i.slot==="weapon" || i.slot==="armor") && !i.tags.includes("makeshift");
export const smithable = (i:ItemDef) => forgeable(i) || i.slot==="accessory";
export const stateFor = (i:ItemDef):Gear => i.gear ?? {
  base:i.baseWeapon ?? i.id, quality:1, material:"plain", rune:i.enchantment?.id ?? "none", wear:0
};

// The optional sixth field identifies one named weapon across every workshop change.
export const validInscription=(s:string)=>s.length<=24 && /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ’'-]*$/u.test(s) && s===s.trim();

// Canonical IDs keep the old save and inventory format. Resolve combinations lazily.
export function gearId(g:Gear) {
  if (!g.inscription && g.quality===1 && g.material==="plain" && !g.wear) {
    if (g.rune==="none") return g.base;
    if (![...weaponRunes,...armourRunes].includes(g.rune)) return g.base+"-rune-"+g.rune;
  }
  return [g.base,g.quality,g.material,g.rune,g.wear,g.inscription].filter(v=>v!==undefined).join("~");
}

export function itemLookup(lib:Library, lookup:(id:string)=>ItemDef) {
  const cache = new Map<string,ItemDef>();
  return (id:string):ItemDef => {
    if (!id.includes("~")) return lookup(id);
    const cached = cache.get(id);
    if (cached) return cached;
    const [base="",q,material="",rune="",w,inscription] = id.split("~");
    const raw = lookup(base);
    const weapon = raw.slot==="weapon";
    const quality = Number(q), wear = Number(w);
    const gear = {base,quality,material,rune,wear,...(inscription ? {inscription} : {})};
    if (inscription && (!weapon || raw.tags.includes("legendary") || !validInscription(inscription)))
      throw new Error("Invalid weapon inscription");
    const enchantment = weapon ? lib.enchantments.find(e=>e.id===rune) : undefined;
    const fitting=fittings.find(f=>f.id===material);
    const allowedMaterial=fitting ? fits(raw,fitting) : material==="plain" || treatments.includes(material);
    if (!smithable(raw) || (raw.slot==="accessory" && (!fitting || quality!==1 || rune!=="none" || wear!==0)) || raw.baseWeapon || !qualities[quality] || !Number.isInteger(wear) ||
        wear<0 || wear>12 || gearId(gear)!==id ||
        !allowedMaterial ||
        (rune!=="none" && !enchantment && !(weapon?weaponRunes:armourRunes).includes(rune)))
      throw new Error("Unknown item id "+id);
    const passives:PassiveEffect[] = [...raw.passives??[]];
    const stat = (stat:"attack"|"spellPower"|"armor"|"accuracy"|"initiative"|"evasion",amount:number) => {
      if (amount) passives.push({type:"modifyStat",stat,amount});
    };
    const main = weapon ? "attack":"armor";
    const grade = quality-1; // Common is the unmodified catalogue item.
    stat(main,grade-Math.floor(wear/6));
    if (weapon) {
      if (spellWeapon(raw))
        stat("spellPower",grade);
      // Exceptional craftsmanship adds a single handling bonus, retained at Masterwork.
      if (quality>=3) {
        if (raw.tags.includes("bow") || raw.tags.includes("crossbow")) stat("accuracy",1);
        if (raw.tags.includes("dagger")) stat("initiative",1);
      }
    }
    if (fitting) passives.push(...fitting.effects);
    if (material==="iron") stat(weapon?"accuracy":"evasion",1);
    if (material==="steel") stat(main,1);
    if (material==="silver") {
      if (weapon) passives.push({type:"bonusVsTag",tag:"undead",percent:20});
      else passives.push({type:"resist",damageType:"cold",percent:25});
    }
    if (material==="mithril") { stat(main,1); stat("initiative",3); }
    if (material==="prism") {
      stat(main,1);
      passives.push({type:"resist",damageType:"fire",percent:25});
    }
    if (material==="votive") {
      if (weapon) passives.push({type:"bonusVsTag",tag:"undead",percent:15});
      else passives.push({type:"resist",damageType:"cold",percent:20});
    }
    if (material==="eelskin") {
      stat("initiative",2);
      if (!weapon) passives.push({type:"resist",damageType:"poison",percent:20});
    }
    if (material==="balanced") { stat("initiative",3); stat(weapon?"accuracy":"evasion",4); }
    if (material==="laminated") {
      stat(main,1);
      passives.push({type:"resist",damageType:"cold",percent:15},{type:"resist",damageType:"poison",percent:15});
    }
    if (material==="clockwork") { stat(main,1); stat(weapon?"accuracy":"evasion",3); }
    if (material==="hardened") { stat(main,2); stat("initiative",-1); }
    if(material==="oathbound"){
      stat(main,2);
      if(weapon)passives.push({type:"bonusVsTag",tag:"undead",percent:35});
      else passives.push({type:"resist",damageType:"cold",percent:40});
    }
    if (material==="starforged") {
      stat(main,2); stat("initiative",3);
      passives.push({type:"resist",damageType:"fire",percent:30});
    }
    if (rune==="precision") stat("accuracy",6);
    if (rune==="haste") stat("initiative",4);
    if (rune==="ward") stat("armor",1);
    if (rune==="winter" || rune==="antidote")
      passives.push({type:"resist",damageType:rune==="winter"?"fire":"poison",percent:35});
    const title = (s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
    // Keep the original name of an already named metal item, e.g. Iron Sword.
    const treatment = material!=="plain" && (fitting?.name ?? title(material));
    const treated = treatment && /^(Iron|Silver)\b/.test(raw.name)
      ? raw.name+" ("+treatment+" finish)" : [treatment,raw.name].filter(Boolean).join(" ");
    const name = [inscription && inscription+" ·",quality!==1 && qualities[quality],treated,rune!=="none" && "of "+(enchantment?.name??title(rune)),
      wear>=12?"(battered)":wear>=6?"(worn)":""].filter(Boolean).join(" ");
    const item = {...raw,id,name,passives,gear,enchantment,baseWeapon:weapon?base:undefined};
    cache.set(id,item);
    return item;
  };
}

/** Effective HP changed by runes, after armour, overkill and overhealing. */
export function runeTotals(log: readonly {combat?:import("./combat/types").CombatEvent}[]) {
  const sums = new Map<string,number>();
  for (const {combat} of log) {
    const effect = combat?.enchantment;
    if (!effect) continue;
    const label = effect.name + (combat.kind==="heal" ? " healing" : " extra damage");
    sums.set(label,(sums.get(label)??0)+effect.amount);
  }
  return [...sums];
}

// Count landed strikes, including wards and zero-gain hits. A decisive blow
// would have left the foe standing without the bonus on that same roll.
export function runeHits(log:readonly {combat?:import("./combat/types").CombatEvent}[]) {
  const rows=new Map<string,{hits:number;matches:number;extra:number;finishes:number}>();
  for(const {combat:c} of log){
    if(!c?.runeStrike)continue;
    const {name,wielder,matched}=c.runeStrike;
    const key=wielder+" · "+name;
    const row=rows.get(key)??{hits:0,matches:0,extra:0,finishes:0};
    row.hits++;
    if(matched)row.matches++;
    const gain=c.enchantment?.amount??0;
    row.extra+=gain;
    if(gain>0&&c.hp?.hp===0)row.finishes++;
    rows.set(key,row);
  }
  return [...rows];
}
