/**
 * Backstories and surnames (M8.29, DESIGN.md §21): where a hero came from
 * before the pit (content/backstories/). Worked out from the hero's id and
 * name like their alignment, so they don't use up the dice and old saves get
 * the same ones every time they load.
 */
import type { BackstoryDef } from "../content/types";
import type { Index } from "./library";
import { createRng, hashText, pickWeighted } from "./rng";

/** A hero's backstory and surname, weighted by how well each fits their alignment. */
export function rollBackstory(
  ix: Index,
  id: string,
  name: string,
  alignment: string,
): { backstory: string; surname: string } {
  const rng = createRng(hashText(`${id}|${name}|backstory`));
  const list = ix.lib.backstories;
  const weight = (b: BackstoryDef) => b.weight * (b.alignments?.[alignment] ?? 1);
  const backstory = pickWeighted(rng, list, weight).id;
  return { backstory, surname: rng.pick(ix.lib.surnames) };
}

const details: Record<string,string[]> = {
  "farmhand": ["repaired ploughs","learned sums from seed bills","drove geese to market","guarded the early lambs","slept above the winter grain"],
  "hunter": ["can name a bird by its alarm call","learned to walk on pine needles","once tracked a stag for a week","still oils an old snare","counts winters by the fox pelts"],
  "miners-child": ["keeps a bent pit token","knows every shift whistle","still lays boots by the hearth","can tell bad air by a flame","grew up listening for the hoist"],
  "temple-orphan": ["learned letters from prayer cards","once slept in the choir loft","used to polish the altar brass","knows the morning bells by heart","keeps a ribbon from the Temple nursery"],
  "goblin-raised": ["still counts in the warren tongue","prefers a low ceiling","learned to cook over hot stones","can whistle through a reed","still eats from a little clay bowl"],
  "disgraced-noble": ["can seat a court by precedence","keeps a threadbare velvet coat","still writes in a chancery hand","sold the last silver spoon","never answers to a title"],
  "deserter": ["goes quiet at the sound of drums","can pack a bedroll in the dark","hates standing in ranks","cut the braid off an old coat","still marches in step"],
  "grave-digger": ["can carve a date with a nail","still carries a sprig of rosemary","remembers epitaphs by heart","grew lilies between the stones","judges soil with a heel"],
  "pilgrim": ["counts miles in worn soles","keeps a pouch of shrine dust","shares bread with passing strangers","wears a staff smooth each winter","knows the road by its wells"],
  "scholar": ["keeps ink under one nail","reads maps upside down","once copied a whole atlas","collects misprints","marks pages with dried leaves"],
  "sellsword": ["still checks every contract twice","mended tents for extra pay","keeps a purse of foreign coins","learned dice on picket duty","can sleep in wet armour"],
  "smuggler": ["knows the tides by smell","can tie knots behind a back","still checks for false bottoms","sleeps through a gale","can name every customs boat"],
};
// The first telling stays in the content definition, including for older saves.
const tellings:Record<string,readonly string[]>={
  "deserter":["The levy marched east. {name} slipped west and took a job at the pit.","{name} still owes a lord half a campaign and a pair of boots."],
  "disgraced-noble":["Back home, the family crest on {name}’s ring is as good as a summons for debt.","{name} arrived with a title, an empty purse and a letter from the bailiff."],
  "farmhand":["The farm paid in meals and a bed in the hayloft. {name} would like a wage.","{name} put down the scythe when the pit started hiring."],
  "goblin-raised":["The goblins who raised {name} taught the children to follow the draught home.","{name} grew up in a warren where the goblins kept a lamp burning for lost children."],
  "grave-digger":["{name} used to dig the town’s graves. The ones clawed open from inside paid twice.","{name} knows the burial ground by heart, right down to which plots need watching."],
  "hunter":["{name} traded a trap line in the valley for a share of what comes out of the pit.","A winter hunting the valley woods earned {name} less than a good week below."],
  "miners-child":["{name} was born here. The last shift took {name}’s father down the Old Delve and left his pay unclaimed.","Camp-born {name} still waits for word of a father missing since the last shift in the Old Delve."],
  "pilgrim":["{name} came to light a candle at the miners’ shrine and stayed to learn about the stone.","The road was meant to end at the shrine. For {name}, it led on down the shaft."],
  "scholar":["{name} left a city library to check a dubious footnote about the pit.","The city library had three different maps of the shaft. {name} came to settle the matter."],
  "sellsword":["{name} used to guard other people’s silver for a few pennies a day.","{name} has taken coin to fight under half a dozen colours."],
  "smuggler":["{name} knew every gap in the coast patrol until the excise men learned them too.","After years of moving untaxed cargo, {name} would rather take a chance underground."],
  "temple-orphan":["The Temple took {name} in as a foundling. The priests still send a loaf on feast days.","{name} came to the Temple in a basket and grew up among the novices."],
};
export function backstoryText(ix:Index,h:{name:string;backstory:string;id?:string;originDetail?:number;originLine?:number;roots?:{origin:string}}){
  if(h.roots)return h.roots.origin;
  const pool=details[h.backstory];
  const seed=hashText([h.id,h.name,h.backstory].join("/"))>>>0;
  const origin=(tellings[h.backstory]?.[(h.originLine??0)-1]??ix.backstory(h.backstory).text).replaceAll("{name}", h.name);
  if(!pool)return origin;
  const detail=h.name+" "+pool[(h.originDetail??seed)%pool.length]+".";
  return seed%2?detail+" "+origin:origin+" "+detail;
}
