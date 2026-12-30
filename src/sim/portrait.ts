import type {Hero} from "./hero";
import {hashText} from "./rng";

type Identity=Pick<Hero,"id"|"name"|"portraitVariant">;

// Ordinary portraits use variants 1–24. Family variants reserve their low
// three bits for the inherited head. All other layers use the child's seed.
const familyBase=1024;
export const isFamilyVariant=(v:number)=>Number.isInteger(v)&&v>=familyBase&&v<familyBase+256;

export function portraitPicker(hero:Identity){
  const seed=hero.id+":"+hero.name.replace(/, Risen$/,"")+(hero.portraitVariant?"#"+hero.portraitVariant:"");
  const v=hero.portraitVariant;
  if(v!==undefined&&isFamilyVariant(v)){
    const own=hero.id+":"+hero.name.replace(/, Risen$/,"")+"#family"+Math.floor((v-familyBase)/8);
    return (what:string,n:number)=>what==="head"?(v%8)%n:hashText(own+":"+what)%n;
  }
  return (what:string,n:number)=>hashText(seed+":"+what)%n;
}

// Hats often hide the hair. Compare features still visible under the same hood.
function likeness(hero:Identity){
  const pick=portraitPicker(hero);
  const head=pick("head",8);
  const beard=pick("bearded",2)===0?pick("beard",8):-1;
  const colour=head===2&&pick("grey",2)?4:pick("colour",5);
  return [head,beard,colour].join("/");
}

export function distinguishPortrait(h:Hero,visible:(Hero|undefined)[]){
  const used=new Set(visible.flatMap(x=>x&&x.id!==h.id?[likeness(x)]:[]));
  for(let variant=1;variant<=24&&used.has(likeness(h));variant++)h.portraitVariant=variant;
}

// Use the same variant mechanism as ordinary recruits, so memorials and
// replays need no parent lookup. Keep a distinct silhouette under a hood.
export function familyVariant(person:Identity,parent:Identity){
  const head=portraitPicker(parent)("head",8);
  const original=likeness(parent);
  for(let i=0;i<32;i++){
    const portraitVariant=familyBase+8*i+head;
    if(likeness({...person,portraitVariant})!==original)return portraitVariant;
  }
  return familyBase+head;
}
