import {defineClass, type ClassDef} from "../types";
import fighter from "./fighter";
import cleric from "./cleric";
import mage from "./mage";
import scout from "./scout";

// Keep the trade's portrait layers and kit guidance, never its recruit stats.
function trade(parent:ClassDef, cell:number) {
  const {hats,row,likes,startingKit,ai}=parent;
  return {icon:{sheet:"careers" as const,cell},hats,row,likes,startingKit,ai,kind:"advanced" as const};
}

export const careers = [
  defineClass({
    ...trade(fighter,0), id:"guardian", name:"Guardian",
    blurb:"Protects the whole crew against physical hits, then weakens the biggest threat.",
    requires:{classLevels:{fighter:10},stats:{END:16},building:"training-yard"},
    mainStats:["END","WIL"], growth:{END:1,WIL:1},
    abilities:{"close-ranks":1,"check-the-blade":3},
    perLevel:[{type:"modifyStat",stat:"armor",amount:0.4},{type:"modifyStat",stat:"maxHp",amount:2}],
    milestones:{5:["gate-keeper","shield-captain"]},
  }),
  defineClass({
    ...trade(cleric,1), id:"hospitaller", name:"Hospitaller",
    blurb:"Stabilises a fallen or critically hurt ally, then keeps the crew fighting with group heals.",
    requires:{classLevels:{cleric:10},stats:{WIL:16},building:"temple"},
    mainStats:["WIL","INT"], growth:{WIL:1,INT:1},
    abilities:{"field-stitches":1,"ward-round":3},
    perLevel:[{type:"modifySkill",skill:"medicine",amount:2},{type:"modifyStat",stat:"mana",amount:2}],
    milestones:{5:["steady-hands","night-nurse"]},
  }),
  defineClass({
    ...trade(mage,2), id:"elementalist", name:"Elementalist",
    blurb:"Exploits studied weaknesses with fire and cold spells against single foes or groups.",
    requires:{classLevels:{mage:10},stats:{INT:16},building:"library"},
    mainStats:["INT","PER"], growth:{INT:1,PER:1},
    abilities:{"cinder-lance":1,"ice-shards":1,"sleet-storm":3},
    perLevel:[{type:"modifyStat",stat:"spellPower",amount:0.5},{type:"modifyStat",stat:"initiative",amount:1}],
    milestones:{5:["furnace-heart","winter-glass"]},
  }),
  defineClass({
    ...trade(scout,3), id:"dungeon-delver", name:"Dungeon Delver",
    blurb:"Finds trouble and treasure. Opens gaps in enemy armour for the rest of the crew.",
    requires:{classLevels:{scout:10},stats:{PER:16},building:"watchtower"},
    mainStats:["PER","END"], growth:{PER:1,END:1},
    abilities:{"fault-line":1,"dust-cloud":3},
    perLevel:[{type:"modifySkill",skill:"scouting",amount:2},{type:"modifySkill",skill:"appraisal",amount:2},
      {type:"modifyStat",stat:"carrySlots",amount:0.25}],
    milestones:{5:["hidden-passage","salvage-master"]},
  }),
];
