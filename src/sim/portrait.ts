import type {Hero} from "./hero";
import {hashText} from "./rng";

type Identity=Pick<Hero,"id"|"name"|"portraitVariant">;

export function portraitPicker(hero:Identity){
  const seed=hero.id+":"+hero.name.replace(/, Risen$/,"")+(hero.portraitVariant?"#"+hero.portraitVariant:"");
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
