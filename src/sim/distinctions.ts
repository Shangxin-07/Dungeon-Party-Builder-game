import type {PassiveEffect} from "../content/types";

export const distinctions = {
  survivor: {name:"Back on My Feet", bonus:"+1 resist",
    effect:{type:"modifyStat",stat:"resist",amount:1}},
  rescue: {name:"No One Left Below", bonus:"+4 medicine",
    effect:{type:"modifySkill",skill:"medicine",amount:4}},
  undead: {name:"Rest in Peace", bonus:"+5% damage against undead",
    effect:{type:"bonusVsTag",tag:"undead",percent:5}},
} satisfies Record<string,{name:string;bonus:string;effect:PassiveEffect}>;

export type Distinction = {id:keyof typeof distinctions; day:number; deed:string};
