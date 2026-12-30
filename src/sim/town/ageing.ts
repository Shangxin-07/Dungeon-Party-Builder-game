import type {Hero} from "../hero";
import type {Index} from "../library";
import {hashText} from "../rng";
import type {TownState} from "./state";
import {DAYS_PER_YEAR,yearsSince} from "./year";

// No new clock or mutable stats. The original signing date and identity
// survive a new name, promotion, old expedition snapshot or resurrection.
export function birthDay(t:TownState,h:Hero){
  const known=h.civilian?.born??t.people?.[h.id]?.life?.born;
  if(known!==undefined)return known;
  const record=t.records[h.id];
  if(!record||h.roots)return;
  const seed=(t.advisor?.seed??0)+"/born/"+h.id;
  return record.joined-(28+hashText(seed)%10)*DAYS_PER_YEAR-hashText(seed+"/day")%DAYS_PER_YEAR;
}

const signs=[
  ["I started holding the map a little further away.","I draw the turns bigger now. The whole crew borrows my maps."],
  ["It takes me a little longer to loosen my shoulders.","I showed the crew how to balance a pack without twisting."],
  ["I stretch my fingers before I fasten the buckles.","I can lace a boot in the dark by counting the eyelets."],
  ["I take a minute on the bottom step before the climb.","I can set a pace that gets the last pair home with breath to spare."],
  ["I’ve taken to warming my boots before I put them on.","I can tell which stair we’re on by the way the stone wears a sole."],
  ["I’ve started turning my good ear towards the scout.","I taught the new hands our old signals for walking in silence."]
] as const;

export function ageing(t:TownState,h:Hero,day=t.day){
  const born=birthDay(t,h);
  if(born===undefined)return;
  const age=yearsSince(born,day);
  const key=(t.advisor?.seed??0)+"/age/"+h.id;
  const greyAt=34+hashText(key+"/grey")%14;
  const silver=Math.max(0,Math.min(1,(age-greyAt+1)/20));
  const paceAt=42+hashText(key+"/pace")%9;
  const slower=Math.max(0,Math.min(4,1+Math.floor((age-paceAt)/6)));
  const words=signs[hashText(key+"/voice")%signs.length]!;
  const sign=age<paceAt?undefined:words[age<paceAt+6?0:1];
  return {born,age,silver,paceAt,slower,sign};
}

export function recoveryRate(ix:Index,h:Hero,t?:TownState,day=t?.day){
  const adjustment=t?ageing(t,h,day)?.slower??0:0;
  return Math.max(1,ix.lib.wear.restPerDay-adjustment);
}

export const veteranTrips=20;
export function coaching(t:TownState,h:Hero){
  const rec=t.records[h.id];
  if(!rec||rec.trips<veteranTrips||h.porter||h.untrained||h.condition==="dead")return 0;
  // Time in service improves teaching. A lifetime spent in town alone
  // cannot substitute for experience underground.
  return 4+Math.min(4,Math.max(0,Math.floor(yearsSince(rec.joined,t.day)/2)));
}

// Evaluate the actual survivors before XP or trip counters change. An
// existing mentor may teach across classes. Other teachers need class experience.
export function fieldCoach(t:TownState,pupil:Hero,crew:readonly Hero[]){
  const r=t.records[pupil.id];
  if(!r||r.trips>=veteranTrips||pupil.porter||pupil.untrained||pupil.condition==="dead")return;
  let best:{teacher:Hero;points:number;bonded:boolean}|undefined;
  for(const teacher of crew){
    if(teacher.id===pupil.id)continue;
    const points=coaching(t,teacher);
    if(!points||t.records[teacher.id]!.trips-r.trips<10)continue;
    const tie=t.companions.bonds[pupil.id]?.find(b=>b.id===teacher.id)?.relationship;
    const bonded=tie==="mentor";
    if(tie==="rivals"||tie==="estranged"||tie==="student"||(!bonded&&!teacher.classes[pupil.classId]))continue;
    if(!best||(bonded!==best.bonded?bonded:points>best.points))best={teacher,points,bonded};
  }
  return best;
}
