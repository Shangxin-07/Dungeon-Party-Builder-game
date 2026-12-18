import type {ItemDef} from "./types";

// A second expedition follows the letter. The choice on the first trip
// determines whose trail we follow and how far down we have to go.
export const heirlooms={
  steps:["Foundling’s Bell","WIL","A bell with the Temple stamp. The little names inside match the coats.","Ring it for the children"],
  bell:["Knotkeeper’s Loop","DEX","My sister’s rope ends here. A loop of silver wire holds the last knot.","Leave a lifeline"],
  farm:["Harvest Hook","END","The missing harvest went to the miners. They left a hook hanging over a sack for next spring.","Plant the last sack"],
  kin:["Red Bowl","CHA","My foster mother sent the chipped red bowl down with the children who fled. It still smells of stew.","Feed the stragglers"],
  debt:["Bailiff’s Seal","CHA","The wax on the last writ is soft. With this seal we can free every debtor on the list.","Stamp the writs paid"],
  grave:["Pell’s Lantern","END","Pell left his lantern burning in the burial chamber. A hundred eyes open when I lift it.","Light the graveyard"],
  shrine:["Pilgrim’s Cairn","WIL","A smooth stone for each pilgrim who never made it back. There’s a space for mine.","Complete the cairn"],
  ink:["Cartographer’s Lens","INT","Through the tutor’s lens I can see the old lettering. The miners were mapping a way out.","Copy the escape routes"],
  pay:["Last Paymaster’s Buckle","STR","The company buckle holds a folded list of survivors. Half the names are still owed wages.","Pay the survivors"],
  coast:["Tidemark Compass","DEX","This needle points to water. There’s a dry route under the coast road after all.","Lead the sick home"],
  tally:["Seventh Shift Token","PER","The tally fits a slot on the lift. Seven miners rode it out. Dad was the last to pull the lever.","Open the lift for everyone"],
  badge:["Drummer’s Clasp","WIL","The drum skin is gone. Its brass clasp still holds the muster roll. My name was never struck out.","Send the roll home"],
} as const;
export const relics:ItemDef[]=Object.entries(heirlooms).map(([id,[name,stat]],cell)=>({
  id:"legacy-"+id,name,icon:{sheet:"heirlooms",cell},slot:"offhand",value:65,tags:["charm","heirloom"],
  passives:[{type:"modifyStat",stat,amount:2},{type:"modifyStat",stat:"evasion",amount:1}]
}));
