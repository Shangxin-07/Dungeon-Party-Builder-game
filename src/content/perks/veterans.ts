import type {Derived, PassiveEffect, PerkDef} from "../types";

const stat=(stat:Derived, amount:number):PassiveEffect=>({type:"modifyStat",stat,amount});
const skill=(skill:string, amount:number):PassiveEffect=>({type:"modifySkill",skill,amount});
const ward=(damageType:"cold"|"fire"|"piercing"|"slashing"|"crushing",percent:number):PassiveEffect=>
  ({type:"resist",damageType,percent});

const gates=[8,13,18,24,30];
function path(job:string, name:string, description:string,...passives:PassiveEffect[]):PerkDef[]{
  const key=name.toLowerCase().replaceAll(" ","-");
  return gates.map((minLevel,i)=>({
    id:key+"-"+(i+1), name:name+" "+["I","II","III","IV","V"][i],
    classes:job?[job]:[], minLevel:job?Math.max(11,minLevel):minLevel, passives, description,
    ...(i?{requiresPerk:key+"-"+i}:{}),
  }));
}

// Ranks stack. One candidate per path keeps the other offer slots distinct.
export const veteranPerks=[
  ...path("","Long March","+5 max HP.",stat("maxHp",5)),
  ...path("","Steady Nerves","+1 resist and +1 initiative.",stat("resist",1),stat("initiative",1)),
  ...path("","Cold Watch","Take 4% less cold damage.",ward("cold",4)),
  ...path("","Kiln Duty","Take 4% less fire damage.",ward("fire",4)),
  ...path("","Sure Footing","+1 evasion and +2 stealth.",stat("evasion",1),skill("stealth",2)),
  ...path("","Lamplight","+1 accuracy and +2 appraisal.",stat("accuracy",1),skill("appraisal",2)),
  ...path("","Watch Captain","+4 leadership and +2 max HP. After 10 trips led, +1 command from rank I, shared with other command perks.",skill("leadership",4),stat("maxHp",2)),
  ...path("fighter","Pit Guard","+1 armour.",stat("armor",1)),
  ...path("fighter","Hammer Drill","+1 attack and +1 accuracy.",stat("attack",1),stat("accuracy",1)),
  ...path("fighter","Brace for Impact","Take 5% less crushing damage.",ward("crushing",5)),
  ...path("scout","First Light","+2 initiative and +2 scouting.",stat("initiative",2),skill("scouting",2)),
  ...path("scout","Called Shot","+1 attack and +1 accuracy.",stat("attack",1),stat("accuracy",1)),
  ...path("scout","Low Profile","Take 5% less piercing damage.",ward("piercing",5)),
  ...path("cleric","Field Surgery","+1 spell power and +3 medicine.",stat("spellPower",1),skill("medicine",3)),
  ...path("cleric","Vigil","+5 mana and +1 resist.",stat("mana",5),stat("resist",1)),
  ...path("cleric","Grave Rites","+8% damage against undead.",{type:"bonusVsTag",tag:"undead",percent:8}),
  ...path("mage","Long Study","+1 spell power and +3 lore.",stat("spellPower",1),skill("lore",3)),
  ...path("mage","Deep Breathing","+8 mana.",stat("mana",8)),
  ...path("mage","Quick Chant","+2 initiative and +2 mana.",stat("initiative",2),stat("mana",2)),
  ...path("guardian","Shield Drill","+1 armour and +2 leadership.",stat("armor",1),skill("leadership",2)),
  ...path("guardian","Firm Stance","+4 max HP and +1 resist.",stat("maxHp",4),stat("resist",1)),
  ...path("hospitaller","Clean Dressings","+4 medicine and +3 mana.",skill("medicine",4),stat("mana",3)),
  ...path("hospitaller","Swift Hands","+1 spell power and +1 initiative.",stat("spellPower",1),stat("initiative",1)),
  ...path("elementalist","Thermal Balance","Take 3% less fire and cold damage.",ward("fire",3),ward("cold",3)),
  ...path("elementalist","Prism Study","+1 spell power and +3 mana.",stat("spellPower",1),stat("mana",3)),
  ...path("dungeon-delver","Seam Reader","+3 appraisal and +1 accuracy.",skill("appraisal",3),stat("accuracy",1)),
  ...path("dungeon-delver","Echo Sounding","+3 scouting and +1 initiative.",skill("scouting",3),stat("initiative",1)),
  ...path("paladin","Chapel Guard","+1 armour and +2 medicine.",stat("armor",1),skill("medicine",2)),
  ...path("paladin","Hallowed Steel","+1 attack and +1 spell power.",stat("attack",1),stat("spellPower",1)),
  ...path("spellblade","Rune Edge","+1 attack and +4 mana.",stat("attack",1),stat("mana",4)),
  ...path("spellblade","Mirror Step","+1 spell power and +1 evasion.",stat("spellPower",1),stat("evasion",1)),
  ...path("assassin","Blind Corner","+1 attack and +3 stealth.",stat("attack",1),skill("stealth",3)),
  ...path("assassin","Silent Draw","+2 accuracy and +1 initiative.",stat("accuracy",2),stat("initiative",1)),
  ...path("frost-mage","Rime Mantle","+1 armour and +3 mana.",stat("armor",1),stat("mana",3)),
  ...path("frost-mage","Winter Dawn","+1 spell power and +1 initiative.",stat("spellPower",1),stat("initiative",1)),
];

function alternative(job:string,id:string,name:string,description:string,...passives:PassiveEffect[]):PerkDef{
  return {id,name,description,classes:[job],passives};
}

export const veteranMilestones=[
  alternative("guardian","gate-keeper","Gate Keeper","+4 armour.",stat("armor",4)),
  alternative("guardian","shield-captain","Shield Captain","+12 leadership and +15 max HP. After 10 trips led, +1 command shared with other command perks.",skill("leadership",12),stat("maxHp",15)),
  alternative("hospitaller","steady-hands","Steady Hands","+3 spell power and +10 medicine.",stat("spellPower",3),skill("medicine",10)),
  alternative("hospitaller","night-nurse","Night Nurse","+20 mana and +4 initiative.",stat("mana",20),stat("initiative",4)),
  alternative("elementalist","furnace-heart","Furnace Heart","+4 spell power.",stat("spellPower",4)),
  alternative("elementalist","winter-glass","Winter Glass","+15 mana and +5 resist.",stat("mana",15),stat("resist",5)),
  alternative("dungeon-delver","hidden-passage","Hidden Passage","+10 scouting and +3 evasion.",skill("scouting",10),stat("evasion",3)),
  alternative("dungeon-delver","salvage-master","Salvage Master","+10 appraisal and +2 carry slots.",skill("appraisal",10),stat("carrySlots",2)),
  alternative("fighter","hold-fast","Hold Fast","+4 armour and +4 resist.",stat("armor",4),stat("resist",4)),
  alternative("fighter","breach-leader","Breach Leader","+6 attack and +5 initiative.",stat("attack",6),stat("initiative",5)),
  alternative("fighter","last-rampart","Last Rampart","+45 max HP and +6 resist.",stat("maxHp",45),stat("resist",6)),
  alternative("fighter","living-fortress","Living Fortress","+10 armour and +10 resist.",stat("armor",10),stat("resist",10)),
  alternative("scout","vital-shot","Vital Shot","+4 attack and +4 accuracy.",stat("attack",4),stat("accuracy",4)),
  alternative("scout","slip-the-net","Slip the Net","+6 evasion and +5 resist.",stat("evasion",6),stat("resist",5)),
  alternative("scout","thorn-coat","Thorn Coat","+5 armour and +30 max HP.",stat("armor",5),stat("maxHp",30)),
  alternative("scout","untouchable","Untouchable","+12 evasion and +12 initiative.",stat("evasion",12),stat("initiative",12)),
  alternative("cleric","keep-the-faith","Keep the Faith","+4 armour and +20 max HP.",stat("armor",4),stat("maxHp",20)),
  alternative("cleric","morning-prayer","Morning Prayer","+5 spell power and +5 initiative.",stat("spellPower",5),stat("initiative",5)),
  alternative("cleric","long-vigil","Long Vigil","+50 mana and +6 resist.",stat("mana",50),stat("resist",6)),
  alternative("cleric","temple-warden","Temple Warden","+10 armour, +8 resist and +5 spell power.",stat("armor",10),stat("resist",8),stat("spellPower",5)),
  alternative("mage","glass-ward","Glass Ward","+3 armour and +5 resist.",stat("armor",3),stat("resist",5)),
  alternative("mage","first-spark","First Spark","+4 spell power and +6 initiative.",stat("spellPower",4),stat("initiative",6)),
  alternative("mage","stone-skin","Stone Skin","+6 armour and +30 max HP.",stat("armor",6),stat("maxHp",30)),
  alternative("mage","time-weaver","Time Weaver","+12 initiative, +8 evasion and +6 spell power.",stat("initiative",12),stat("evasion",8),stat("spellPower",6)),
];
