import type {BuildingEffect} from "../../content/types";
import type {AfterStone} from "./afterStone";

export const chapterDays=42;
export const chapterTitle=(way:string)=>way==="bound"?"The Kiln watch":"The Long Peace";

export type LegacyId="cottages"|"school"|"rampart"|"drills";
export interface HeartLegacy {
  id:LegacyId;
  name:string;
  text:string;
  effect:BuildingEffect;
}

export function legacies(c?:AfterStone):HeartLegacy[]{
  if(!c?.finish)return [];
  if(c.way==="mended"){
    const beds=2+c.visits.length;
    const picks=1+c.pensions.length;
    return [
      {id:"cottages",name:"Lantern Row",text:"Turn the old guardrooms into homes. +"+beds+" beds, including one for each household visit.",effect:{type:"housing",amount:beds}},
      {id:"school",name:"The veterans’ school",text:"School instructors can teach successive pupils in two safe dungeon returns and coach across classes. Compare "+picks+" extra candidate"+(picks===1?"":"s")+" per recruit, including one per pension.",effect:{type:"recruitPicks",amount:picks}},
    ];
  }
  const success=c.secure>=35;
  const defence=success?4:2;
  const xp=success?10:5;
  return [
    {id:"rampart",name:"The iron parapet",text:"Line the town walls with Kiln iron. +"+defence+" town defence.",effect:{type:"defence",amount:defence}},
    {id:"drills",name:"Keepers’ drills",text:"Teach every crew the watch’s signals. +"+xp+" percentage points to expedition XP.",effect:{type:"xpPercent",amount:xp}},
  ];
}

export function chosenLegacy(c?:AfterStone){
  return c?.legacy?legacies(c).find(l=>l.id===c.legacy):undefined;
}
