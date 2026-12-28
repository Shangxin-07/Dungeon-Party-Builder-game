import type {Derived,ItemDef,PassiveEffect} from "../content/types";

interface Fitting {
  id:string;
  name:string;
  slot:"weapon"|"armor"|"accessory";
  level:number;
  gold:number;
  cost:Record<string,number>;
  effects:PassiveEffect[];
  magic?:boolean;
}
const stat=(stat:Derived,amount:number):PassiveEffect=>({type:"modifyStat",stat,amount});
const skill=(skill:string,amount:number):PassiveEffect=>({type:"modifySkill",skill,amount});

// One material slot. Each option gives up something even on an otherwise plain item.
export const fittings:readonly Fitting[]=[
  {id:"weighted",name:"Weighted",slot:"weapon",level:2,gold:220,magic:false,
    cost:{"iron-bands":2,"fang-steel":1},effects:[stat("attack",3),stat("accuracy",-4),stat("initiative",-2)]},
  {id:"channelled",name:"Channelled",slot:"weapon",level:2,gold:260,magic:true,
    cost:{"deep-silver":1,"votive-silver":2},effects:[stat("spellPower",3),stat("attack",-2),stat("initiative",-2)]},
  {id:"swift",name:"Swift",slot:"weapon",level:1,gold:105,
    cost:{"silk-cord":1,"iron-ore":2},effects:[stat("initiative",5),stat("accuracy",3),stat("attack",-1)]},
  {id:"riveted",name:"Riveted",slot:"armor",level:2,gold:240,
    cost:{"iron-bands":2,"iron-ore":3},effects:[stat("armor",3),stat("evasion",-4),skill("stealth",-10)]},
  {id:"silklined",name:"Silk-lined",slot:"armor",level:1,gold:120,
    cost:{"silk-cord":2},effects:[stat("evasion",5),skill("stealth",10),stat("armor",-1)]},
  {id:"grounded",name:"Grounded",slot:"armor",level:2,gold:310,
    cost:{"ward-cog":1,"deep-silver":1},effects:[stat("resist",4),{type:"resist",damageType:"fire",percent:30},stat("initiative",-3)]},
  {id:"assayer",name:"Assayer’s",slot:"accessory",level:1,gold:140,
    cost:{"deep-silver":1},effects:[skill("appraisal",15),stat("initiative",-2)]},
  {id:"pathfinder",name:"Pathfinder’s",slot:"accessory",level:1,gold:130,
    cost:{"silk-cord":1,"beast-fang":1},effects:[skill("scouting",12),stat("evasion",-2)]},
  {id:"medic",name:"Medic’s",slot:"accessory",level:2,gold:235,
    cost:{"ash-salt":2,"votive-silver":1},effects:[skill("medicine",12),stat("spellPower",2),stat("accuracy",-4)]},
];

export const spellWeapon=(item:ItemDef)=>!!item.passives?.some(p=>
  p.type==="modifyStat"&&p.stat==="spellPower"&&p.amount>0);

export function fits(item:ItemDef,f:Fitting){
  return item.slot===f.slot && (f.magic===undefined || f.magic===spellWeapon(item));
}
