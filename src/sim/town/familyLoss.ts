import {note} from "../chronicle";
import {hashText} from "../rng";
import type {Household} from "./origins";
import type {TownState} from "./state";
import {takeLine} from "./variation";
import {DAYS_PER_YEAR,yearsSince} from "./year";

// One chance per relative per year of their life, in thousandths. A skipped
// request window mustn't reroll a young sibling's health each morning.
export function illnessRisk(age:number){
  if(age<18)return 0;
  if(age<40)return 1;
  if(age<55)return 8;
  if(age<65)return 35;
  if(age<75)return 90;
  if(age<85)return 200;
  return 400;
}

export const respite=2*DAYS_PER_YEAR;

export function familyEmergency(t:TownState,f:Household,opening:boolean){
  const recent=(day?:number)=>day!==undefined&&t.day-day<respite;
  if(Object.values(f.kin).some(k=>k.state==="dying"||
    ((k.state==="deceased"||k.state==="farewell")&&recent(k.day))))return;
  if(t.memorial.some(m=>m.fate==="dead"&&m.heroId&&f.members.includes(m.heroId)&&recent(m.day))||
    t.civilianLosses?.some(l=>l.fate==="killed"&&recent(l.day)&&l.person.connections.some(id=>f.members.includes(id)))||
    t.relationships?.some(r=>r.ids.some(id=>f.members.includes(id))&&r.events.some(e=>e.stage==="loss"&&recent(e.day))))return;

  let selected:string|undefined;
  let highest=0;
  for(const [role,k] of Object.entries(f.kin)){
    if(k.state!=="alive"||!k.personId||(f.members.length>1&&["brother","sister"].includes(role)))continue;
    const person=t.people?.[k.personId];
    if(!person?.life||person.absence||person.joined)continue;
    const age=yearsSince(person.life.born,t.day);
    const risk=illnessRisk(age);
    if(!risk)continue;
    // The first family emergency can still introduce an elder's farewell.
    // Once a guild has faced one crisis every relative uses the yearly roll.
    const roll=hashText([t.advisor?.seed??0,"illness",person.id,age].join("/"))%1000;
    if((opening&&age>=55||roll<risk)&&risk>highest){
      highest=risk;
      selected=role;
    }
  }
  return selected;
}

// Let siblings remember the same relative in their own time. A reunion or
// rescue has its own follow-up in aftermath and is never a natural farewell.
export function rememberFamily(t:TownState,id:string,f:Household){
  let latest=0,role="";
  for(const [name,k] of Object.entries(f.kin)){
    if((k.state==="farewell"||k.state==="deceased")&&k.day&&k.day>latest&&
       f.members.some(x=>t.personal?.goodbyes?.[x]?.includes(name)||t.personal?.bereaved[x]?.includes(name))){
      latest=k.day;
      role=name;
    }
  }
  if(!latest||t.day-latest<90||t.day-latest>respite)return;
  const key="remembrance/"+id;
  if((t.sceneCounts?.[key]??0)>=latest)return;
  (t.sceneCounts??={})[key]=latest;
  const pid=f.kin[role]!.personId;
  const name=pid&&t.people?.[pid]?.name;
  note(t,id,"Remembering my "+role+(name?" "+name:"")+". "+takeLine(t,"remembrance",[
    "I told a funny story from home today. For once I got all the way to the end.",
    "I went through the old letters and tied them up again with a fresh ribbon.",
    "I put some flowers by the window. Just seeing them there helped.",
    "I taught someone the way we kept score at home. We still argued over it.",
    "I used the good cup this morning. It seemed a shame to leave it on the shelf.",
    "I caught myself humming on the walk home. I hadn’t noticed how long it had been."
  ]));
}
