import {campaignNames} from "../content/names";
import {hashText} from "./rng";

export type Sex="female"|"male";
export type Identity={
  sex:Sex; face:number; skin:number; eyes:number; hair:number; dye:number;
  ageing:number; legacy?:boolean;
};

// Keep the original mixed roll order, including its campaign RNG consumption.
// The extended name list has two authored blocks following the founders.
const femaleNames=new Set([
  ..."Wren Ilsa Maren Sela Hollis Juno Nessa Tamsin Brenna Cass Dagny Fern Hild Jessa Linnet Mabry Nim Rhosyn Tilda Vesna Yeva Ailsa Bess Della Jess Kitta Nell Pella Sybil Verity Willa Ysold Zella".split(" "),
  ...campaignNames.slice(campaignNames.indexOf("Ada"))
]);
const maleNames=new Set([...campaignNames,"Bob","Fred","Ned","Leof","Zeb","Mabon","Venn","Piers","Kit"]);
export function namedSex(name:string,id:string):Sex{
  const first=name.split(/[, ]/)[0]!;
  if(femaleNames.has(first))return "female";
  if(maleNames.has(first))return "male";
  return hashText("sex/"+id)<0x80000000?"female":"male";
}
export function identity(id:string,name:string,sex=namedSex(name,id)):Identity{
  const roll=(key:string,n:number)=>Math.floor(hashText(id+"/"+name+"/"+key)*n/4294967296);
  return {sex,face:roll("bone",48),skin:roll("complexion",12),eyes:roll("iris",8),
    hair:roll("cut",24),dye:roll("shade",12),ageing:roll("years",11)-5};
}
export const fitHead=(face:number)=>face<8?4:face<40?0:1;
export function validIdentity(i:Identity|undefined){
  if(i===undefined)return true;
  const within=(v:number,n:number)=>Number.isInteger(v)&&v>=0&&v<n;
  return !!i&&(i.sex==="male"||i.sex==="female")&&within(i.face,48)&&within(i.skin,12)&&
    within(i.eyes,8)&&within(i.hair,24)&&within(i.dye,12)&&within(i.ageing+5,11)&&
    (i.legacy===undefined||i.legacy===true);
}

export function inherit(child:Identity,first:Identity,second?:Identity):Identity{
  const other=second??child;
  const average=Math.round((first.skin+other.skin)/2);
  // Independent choices for facial structure, eyes and hair. A recessive
  // colour can differ from both parents. Never copy a haircut or a scar.
  return {...child,face:first.face,
    skin:Math.min(11,Math.max(0,average+(child.skin%3)-1)),
    eyes:child.eyes===7?child.eyes:child.eyes%2?first.eyes:other.eyes,
    dye:child.dye===11?child.dye:child.dye%2?other.dye:first.dye,
    ageing:Math.round((child.ageing+first.ageing+other.ageing)/3)};
}
