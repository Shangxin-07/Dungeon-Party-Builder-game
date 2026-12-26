import type { ItemDef, PassiveEffect, DamageType } from "./types";
import { defineMaterial } from "./types";

type Stats = Partial<Record<Extract<PassiveEffect,{type:"modifyStat"}>["stat"],number>>;
function piece(id:string, name:string, value:number, slot:ItemDef["slot"], tags:string,
  stats:Stats, damageType?:DamageType, ability?:string): ItemDef {
  return { id, name, value, slot, tags:tags.split(" "), damageType, ranged:tags.includes("ranged"),
    abilities:ability ? [ability] : undefined,
    passives: Object.entries(stats).map(([stat,amount]) => ({type:"modifyStat", stat:stat as keyof Stats, amount})) };
}

export const arsenal: ItemDef[] = [
  piece("longsword","Longsword",95,"weapon","sword blade melee",{attack:7,accuracy:1},"slashing","disarm"),
  piece("halberd","Halberd",135,"weapon","axe spear melee heavy reach",{attack:8,initiative:-3},"slashing","cleave"),
  piece("flail","Flail",90,"weapon","mace melee",{attack:7,accuracy:-2},"crushing","crush"),
  piece("rapier","Rapier",85,"weapon","sword blade melee",{attack:5,accuracy:6,initiative:2},"piercing","disarm"),
  piece("wand","Wand",115,"weapon","staff ranged",{attack:3,spellPower:4},"fire"),
  piece("greatsword","Greatsword",175,"weapon","sword blade heavy melee",{attack:10,initiative:-4,evasion:-3},"slashing","cleave"),
  piece("throwing-knives","Throwing Knives",65,"weapon","dagger blade ranged",{attack:4,initiative:4},"piercing"),
  piece("padded","Padded Coat",28,"armor","armor light",{armor:1,evasion:2}),
  piece("studded-leather","Studded Leather",75,"armor","armor light",{armor:3,evasion:1}),
  piece("brigandine","Brigandine",115,"armor","armor medium",{armor:5,evasion:-1}),
  piece("plate","Plate",195,"armor","armor heavy noisy",{armor:8,evasion:-5,initiative:-2}),
  piece("robes","Runespun Robes",85,"armor","armor light",{armor:1,spellPower:2}),
  piece("ring-focus","Ring of Focus",125,"accessory","ring",{accuracy:4}),
  piece("amulet-oak","Oakheart Amulet",155,"accessory","amulet",{armor:1}),
  piece("quickstep","Quickstep Clasp",105,"accessory","clasp",{initiative:3}),
  piece("ratcatcher","Skrag’s Last Laugh",200,"weapon","dagger blade melee legendary",{attack:7,initiative:4,accuracy:3},"piercing","disarm"),
  piece("shift-bell","Last Shift Bell",230,"accessory","amulet legendary",{armor:1,spellPower:2}),
  piece("mirror-mail","King’s Reflection",290,"armor","armor legendary",{armor:6,evasion:2}),
].map((item,cell) => ({...item,icon:{sheet:"arsenal",cell},
  passives:item.tags.includes("noisy") ? [...item.passives??[],{type:"modifySkill",skill:"stealth",amount:-25}] : item.passives}));

export const stock = [
  ["flail","rapier","throwing-knives","padded","studded-leather","robes","quickstep"],
  ["longsword","halberd","wand","brigandine","ring-focus","amulet-oak"],
  ["plate","greatsword"],
];

export const components = [
  ["fang-steel","Fang steel","Fangs and ore folded at a level 2 forge."],
  ["ash-salt","Ash salt","Grave ash purified at the Apothecary."],
  ["silk-cord","Braided silk cord","Waxed spider silk from the Sawmill."],
  ["votive-silver","Votive silver","Clear three foes in the Bone Halls. For a holy edge."],
  ["eel-hide","Eel hide","Clear three foes in the Flooded Shafts. For waterproof armour."],
  ["ward-cog","Ward cog","Clear three foes on the Keepers’ Stair. For reinforced gear."],
  ["black-coke","Black coke","Clear three foes in the Coal Halls. For hardened steel."],
  ["kiln-star","Kiln star","Clear three foes in the Kiln. For a starforged finish."],
  ["beast-fang","Sawtooth fang","Beasts of the upper tunnels."],
  ["grave-ash","Grave ash","Recovered from the undead."],
  ["heart-coal","Heart coal","Ember-touched creatures."],
  ["mithril-ore","Mithril ore","The Old Delve, constructs and crystal-grown foes."],
  ["prism-splinter","Prism splinter","Crystal-grown creatures."],
].map(([id,name,blurb],cell) => defineMaterial({id:id!,name:name!,blurb:blurb!,value:0,icon:{sheet:"components",cell}}));
