import type {LevelUp} from "../sim/hero";

export function levelSteps(up:LevelUp) {
  const perk=up.offers.length>0;
  const stat=up.freeStat;
  const pending=!up.classId?"Choose a class":perk
    ? stat?"Choose a perk and a stat":"Choose a perk"
    : stat?"Assign a free stat point":"Class gains applied · finish level";
  const action=perk?"Learn it":stat?"Apply point":"Finish level";
  return {perk,stat,pending,action};
}
