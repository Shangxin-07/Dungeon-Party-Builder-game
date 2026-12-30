import {hashText} from "./rng";
import type {Hero} from "./hero";

// Stable across save upgrades, and independent of alignment and class.
export const traits=[
  {name:"Cautious",wish:"rest",line:"Let’s check the way out first.",description:"Asks for rest sooner and takes reckless losses hard."},
  {name:"Driven",wish:"training",line:"I’ve been practising for this.",description:"Seeks training and organises drills."},
  {name:"Bookish",wish:"library",line:"I’ve kept notes.",description:"Wants a Library and studies with companions."},
  {name:"Sociable",wish:"tavern",line:"I could use some company.",description:"Wants a Tavern and brings people together."},
  {name:"Practical",wish:"equipment",line:"Let’s check the kit before we leave.",description:"Values equipment and tends to the guild’s supplies."}
] as const;
export type Temperament=typeof traits[number]["name"];
export function temperament(h:Pick<Hero,"id"|"name"|"roots">){
  const inherited=h.roots?.resemblance?.trait;
  return (inherited&&traits.find(t=>t.name===inherited))||traits[hashText("temperament/"+h.id+"/"+h.name)%traits.length]!;
}
