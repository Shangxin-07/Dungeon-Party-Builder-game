// The original tree is path zero, including in saves predating role selection.
export const roles=["a tree","the moon","a dragon","a baker","the sea","a clock"] as const;
const memories=[
  "waved and I nearly dropped my leaves.",
  "spotted me winking through the clouds.",
  "hid under a bench when I roared.",
  "asked for a second bun even though the first was a sock.",
  "disappeared under my blue silk wave.",
  "kept time while I struck thirteen."
];
const prompts=[
  ["I rustled the programme like leaves and it all came back.","a copy of the programme. Under ‘prompt’ it says my name."],
  ["I made a crescent with my hands. Out came the whole speech about the night.","a silver moon with two hands drawn round it."],
  ["I ducked under the bench. One splendid roar and the words came tumbling out.","a little drawing of my boots sticking out from under a bench."],
  ["I mimed kneading a loaf. The next words came out in time with my fists.","a bread roll stamped with two little fists."],
  ["I rocked from side to side. The front row joined in and the speech sailed home.","a paper boat with the whole front row aboard."],
  ["I tapped out twelve beats. On the thirteenth the line came out clear as a bell.","a clock face with thirteen numbers and my name in the middle."]
];
export function pageantMemory(path:number,name:string,missed:boolean,waited:boolean){
  const role=roles[path]??roles[0];
  return "I was "+role+" in the pageant. "+(missed?"I could see the empty seat from the stage.":
    (waited?"I kept asking whether I should save a seat. ":"")+name+" "+(memories[path]??memories[0]));
}
export function encoreLine(path:number,name:string,missed:boolean,i:number){
  const role=roles[path]??roles[0], [cue,letter]=prompts[path]??prompts[0]!;
  return [
    missed?"I missed "+name+"’s turn as "+role+". I’ve been sent another ticket. There’s a seat circled twice in pencil.":
      name+" has a speaking part this time. I’ve been asked to sit in the same seat as when they played "+role+".",
    name+" forgot the line. "+cue,
    "I sent my ticket back to "+name+". I’ll always think of that child as "+role+".",
    name+" sent me "+letter
  ][i]!;
}
