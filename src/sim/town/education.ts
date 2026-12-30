import {note} from "../chronicle";
import {hashText} from "../rng";
import {child} from "./childCare";
import {edit,news} from "./internal";
import {storyKey} from "./leaveStories";
import type {Person} from "./people";
import type {TownState} from "./state";
import {visits} from "./visitHistory";
import {DAYS_PER_YEAR,yearsSince} from "./year";

// The order matches the six pageant roles. Store the subject key, never the index.
export const courses = {
  herbs:{trade:"herbalist",skill:"medicine",start:"I pressed a leaf in my spelling book. Now I want to know its name.",
    project:"My first salve stained the sheets green.",memory:"I can dress a burn without sticking the linen to it."},
  stars:{trade:"mapmaker",skill:"lore",start:"The moon was on the wrong side of the school roof. I’ve been marking it every night.",
    project:"I drew the night road to the ford upside down.",memory:"Turn my map towards the moon and you can find the ford in the dark."},
  metalwork:{trade:"smith",skill:"leadership",start:"I want to make a dragon jaw that opens when you pull a string.",
    project:"We got three hammers tangled on one anvil.",memory:"At the forge I learnt to call the beat before anyone lost a thumb."},
  baking:{trade:"baker",skill:"appraisal",start:"I made a bun that bounced. Tomorrow I’ll try yeast.",
    project:"The flour weighed more on wet days. We paid for a lot of water.",memory:"I can tell good flour by rubbing a pinch between my fingers."},
  rivers:{trade:"ferry pilot",skill:"scouting",start:"We raced sticks under the bridge. Mine came back upstream.",
    project:"I marked the shallows with poles. The first flood took the lot.",memory:"I read the ripples now. The sandbanks move every spring."},
  mechanisms:{trade:"clockmaker",skill:"stealth",start:"I took the school clock apart. Does anyone know where this spring goes?",
    project:"My first clock woke the whole house on every tick.",memory:"I learnt how to quiet a ratchet. Door latches work much the same way."}
};
export type Subject=keyof typeof courses;
export const subjects=Object.keys(courses) as Subject[];
export type School={
  started:number; interest:Subject; subject:Subject;
  practical?:number; qualified?:number;
  lesson?:{day:number;pupil:string};
};

export function canStudy(t:TownState,p:Person){
  if(t.camp||t.closed||!child(p)||!p.life||!p.owner||p.absence||p.joined||p.apprentice||t.records[p.id])return false;
  const age=yearsSince(p.life.born,t.day);
  return age>=10&&age<13;
}

export function study(town:TownState,id:string,subject:Subject){
  const p=town.people?.[id];
  if(!p?.school||!canStudy(town,p)||!subjects.includes(subject)||p.school.subject===subject)return town;
  const t=edit(town);
  t.people![id]!.school!.subject=subject;
  return t;
}

export function schoolDay(t:TownState,p:Person){
  function tell(text:string){
    const line=p.name+" wrote, “"+text+"”";
    note(t,p.owner!,line);
    news(t,line,"story");
  }
  if(!p.school&&canStudy(t,p)){
    const play=visits(t,p.owner!).find(v=>v.personId===p.id&&storyKey(v)==="pageant-tree"&&!v.follow&&!v.encore);
    // A parent can pass on a trade by teaching it, including after adoption.
    const teacher=p.parents?.map(id=>t.people?.[id]?.school).find(s=>s?.qualified);
    const interest=(!play&&teacher?.subject)||subjects[play?(play.path??0):hashText(p.id)%subjects.length]||"herbs";
    p.school={started:t.day,interest,subject:interest};
    tell(courses[interest].start);
    news(t,"Choose "+p.name+"’s studies before age 13 under Looking for work. Left to decide, they’ll study "+interest+".","story");
  }
  const s=p.school;
  if(!s||s.qualified)return;
  const course=courses[s.subject];
  const age=yearsSince(p.life!.born,t.day);
  if(!p.apprentice&&age>=13)p.life!.trade=course.trade;
  if(!p.apprentice||t.day-p.apprentice<DAYS_PER_YEAR)return;
  if(!s.practical&&age>=15){
    s.practical=t.day;
    tell(course.project);
  }
  if(age>=18&&s.practical&&t.day>s.practical){
    s.qualified=t.day;
    tell(course.memory+" I can teach your crew if you like.");
  }
}

export function training(p:Person){
  const s=p.school;
  if(!s?.qualified)return;
  const practice:Record<string,number>={[courses[s.subject].skill]:5};
  if(p.care?.some(e=>e.kind==="scholarship")){
    const skill=courses[s.interest].skill;
    practice[skill]=(practice[skill]??0)+5;
  }
  return practice;
}

export function validSchool(t:TownState,p:Person){
  const s=p.school;
  if(s===undefined)return true;
  if(!s||!child(p)||!p.owner||!p.life||!subjects.includes(s.subject)||!subjects.includes(s.interest))return false;
  const born=p.life.born;
  const valid=(day:number,age:number)=>Number.isSafeInteger(day)&&day>0&&day<=t.day&&yearsSince(born,day)>=age;
  if(!valid(s.started,10)||yearsSince(born,s.started)>=13)return false;
  if(p.apprentice!==undefined&&(!valid(p.apprentice,13)||p.life.trade!==courses[s.subject].trade))return false;
  if(s.practical!==undefined&&(!p.apprentice||!valid(s.practical,15)||s.practical-p.apprentice<DAYS_PER_YEAR))return false;
  if(s.qualified!==undefined&&(!s.practical||!valid(s.qualified,18)||s.qualified<=s.practical))return false;
  return s.lesson===undefined||!!(s.lesson&&s.qualified&&valid(s.lesson.day,18)&&s.lesson.day>=s.qualified&&
    typeof s.lesson.pupil==="string"&&s.lesson.pupil.trim());
}
