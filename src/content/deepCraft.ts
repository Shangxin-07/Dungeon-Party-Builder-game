import {defineMaterial,type ItemDef,type RecipeDef} from "./types";

// A single part can complete a field tool or pay for one matching master rune.
export const deepParts:ItemDef[]=[
  defineMaterial({id:"ward-key",name:"Ward Key",value:0,icon:{sheet:"deepCraft",cell:0},
    blurb:"Blacksmith 2 · for a Keeper’s Clasp or the Unmaking rune."}),
  defineMaterial({id:"split-prism",name:"Split Prism",value:0,icon:{sheet:"deepCraft",cell:1},
    blurb:"Sawmill 2 · for a Twilight Lens or the Fracture rune."}),
  defineMaterial({id:"rime-paste",name:"Rime Paste",value:0,icon:{sheet:"deepCraft",cell:2},
    blurb:"Apothecary 2 · for a Frostseal or the Quench rune."}),
];

export const deepAccessories:ItemDef[]=[
  {id:"keeper-clasp",name:"Keeper’s Clasp",value:180,slot:"accessory",tags:["clasp"],icon:{sheet:"deepCraft",cell:3},
    blurb:"Floor 6 · a fighter can pry open enemy plates without a War Pick.",
    passives:[{type:"modifyStat",stat:"armor",amount:1},{type:"modifyStat",stat:"initiative",amount:-2}]},
  {id:"twilight-lens",name:"Twilight Lens",value:210,slot:"accessory",tags:["lens"],icon:{sheet:"deepCraft",cell:4},
    blurb:"Floor 7 · a scout can mark a path through smoke. Floor 8 · a mage can separate reflections.",
    passives:[{type:"modifyStat",stat:"accuracy",amount:3},{type:"modifyStat",stat:"evasion",amount:-1}]},
  {id:"frostseal",name:"Frostseal",value:245,slot:"accessory",tags:["amulet"],icon:{sheet:"deepCraft",cell:5},
    blurb:"Floor 9 · a mage can cool the ash. Floor 10 · a fighter can shield the crew from heat.",
    passives:[{type:"resist",damageType:"fire",percent:15},{type:"modifyStat",stat:"initiative",amount:-2}]},
];

export const specialistRecipes:RecipeDef[]=[
  {id:"cut-key",workshop:"blacksmith",level:2,makes:"ward-key",stat:"DEX",work:2,gold:110,
    materials:{"ward-cog":1,"iron-ore":3}},
  {id:"split-light",workshop:"sawmill",level:2,makes:"split-prism",stat:"DEX",work:2,gold:135,
    materials:{"prism-splinter":2,"spider-silk":2}},
  {id:"distil-rime",workshop:"apothecary",level:2,makes:"rime-paste",stat:"INT",work:2,gold:150,
    materials:{"heart-coal":2,"grave-ash":2,glowcap:1}},
  {id:"file-clasp",workshop:"blacksmith",level:2,makes:"keeper-clasp",stat:"STR",work:3,gold:245,
    materials:{"ward-key":1,"iron-bands":2}},
  {id:"set-lens",workshop:"blacksmith",level:2,makes:"twilight-lens",stat:"DEX",work:3,gold:285,
    materials:{"split-prism":1,"silk-cord":1}},
  {id:"bind-frost",workshop:"blacksmith",level:3,makes:"frostseal",stat:"INT",work:4,gold:360,
    materials:{"rime-paste":1,"deep-silver":1}},
];
