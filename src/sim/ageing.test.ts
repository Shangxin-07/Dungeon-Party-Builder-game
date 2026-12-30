import {createElement as el} from "react";
import {renderToStaticMarkup as render} from "react-dom/server";
import {it,expect} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {CareerYears} from "../ui/town/Roster";
import {faceOf,silverTint} from "../ui/art/Portrait";
import {exportSave,importSave} from "./save";
import {autoStart,newTown,type TownState} from "./town";
import {birthdays,calendarMorning} from "./town/calendar";
import {ageing,birthDay,coaching,fieldCoach,recoveryRate} from "./town/ageing";
import {DAYS_PER_YEAR as year} from "./town/year";
import {restDays} from "./town/recovery";
import {restHero} from "./town/wounds";
import {expeditionRate,tripXp} from "./town/homecoming";
import type {ExpeditionResult} from "./expedition";

const guild=()=>autoStart(ix,newTown(ix,heroNames,4));
const save=(t:TownState)=>exportSave(t,new Date(0));
const reload=(t:TownState)=>importSave(ix,save(t));

it("keeps individual ages through reloads, promotions, roster order and a renamed survivor",()=>{
  const t=guild(),before=save(t);
  const dates=t.roster.map(h=>birthDay(t,h));
  expect(new Set(dates).size).toBeGreaterThan(1);
  expect(save(t)).toBe(before);
  const u=reload(t);
  u.roster.reverse();
  u.day+=20*year;
  for(const h of u.roster){
    h.level++;
    h.name+=", Risen";
    const i=t.roster.findIndex(x=>x.id===h.id);
    expect(birthDay(u,h)).toBe(dates[i]);
    expect(ageing(u,h)!.age).toBe(ageing(t,t.roster[i]!)!.age+20);
  }
});

it("uses the child's real birthday once, even after joining and retiring",()=>{
  const t=guild(),h=t.roster[0]!;
  const life=h.civilian={home:"home",born:t.day-18*year,trade:"smith"};
  t.people={...t.people,[h.id]:{id:h.id,name:h.name,role:"daughter",life,joined:t.day}};
  expect(ageing(t,h)?.age).toBe(18);
  t.roster.shift();
  t.settlement={retired:[{hero:h,day:t.day,role:"Advisor"}],called:[],wallets:{},visits:0};
  const day=t.day+year*25;
  expect(birthdays(t,day,day).filter(b=>b.name===h.name)).toEqual([{name:h.name,age:43,day}]);
});

it("previews a changing rest rate across a birthday and records the sign once",()=>{
  const t=guild(),h=t.roster[0]!,a=ageing(t,h)!;
  t.day=a.born+a.paceAt*year-1;
  h.fatigue=54;
  expect(recoveryRate(ix,h,t)).toBe(20);
  expect(restDays(ix,h,t)).toBe(2);
  t.day++;
  calendarMorning(t);
  const u=reload(t),hero=u.roster[0]!;
  calendarMorning(u);
  expect(u.records[hero.id]!.diary!.filter(d=>d.words===ageing(u,hero)!.sign)).toHaveLength(1);
  expect(render(el(CareerYears,{town:u,h:hero}))).toContain("recover 19 fatigue");
  restHero(ix,hero,1,u);
  expect(hero.fatigue).toBe(35);
  expect(restDays(ix,hero,u)).toBe(1);
  u.day+=6*year;
  expect(recoveryRate(ix,hero,u)).toBe(18);
  u.day+=30*year;
  expect(recoveryRate(ix,hero,u)).toBe(16);
  expect(hero.stats).toEqual(h.stats);
  expect(u.roster).toHaveLength(t.roster.length);
  expect(u.settlement?.retired??[]).toHaveLength(0);
});

it("silvers existing layers in stages without replacing the face",()=>{
  const t=guild(),h=t.roster[0]!,face=faceOf(h);
  const silver=Array.from({length:45},(_,i)=>ageing(t,h,t.day+i*year)!.silver);
  expect(silver).toEqual([...silver].sort((a,b)=>a-b));
  expect(silver.at(-1)).toBe(1);
  expect(new Set(silver).size).toBeGreaterThan(10);
  expect(silverTint("brown",.5)).toContain("grayscale(0.5)");
  expect(faceOf(h)).toEqual(face);
});

function pair(){
  const t=guild(),teacher=t.roster[0]!,pupil=t.roster[1]!;
  teacher.classes[pupil.classId]=1;
  t.records[teacher.id]!.trips=20;
  t.party=[teacher.id,pupil.id];
  const result={party:[teacher,pupil],outcome:"returned",deepestFloor:5,kills:[]} as unknown as ExpeditionResult;
  return {t,teacher,pupil,result};
}

it("previews and awards one field bonus, preserves a first lesson and keeps retired teaching separate",()=>{
  const {t,teacher,pupil,result}=pair();
  expect(coaching(t,teacher)).toBe(4);
  t.day+=8*year;
  const preview=expeditionRate(t,pupil,5);
  expect(preview.rate-preview.base).toBe(8);
  const earned=tripXp(ix,t,result);
  expect(earned.xp[pupil.id]).toBe(Math.round(earned.xpEach*preview.rate/100));
  expect(earned.discoveries[0]?.words).toContain(teacher.name);
  const u=reload(t);
  expect(u.records[pupil.id]!.diary?.[0]?.words).toBe(earned.discoveries[0]?.words);
  expect(u.records[teacher.id]!.diary?.[0]?.words).toContain(pupil.name);
  expect(tripXp(ix,u,result).discoveries).toHaveLength(0);
  expect(u.records[pupil.id]!.lessons).toBeUndefined();
  const veteran={...teacher,id:"retired",level:20};
  u.buildings["guild-hall"]=1;
  u.settlement={retired:[{hero:veteran,role:"Advisor",day:1}],called:[],wallets:{},visits:0};
  const advice=expeditionRate(u,pupil,5);
  expect(advice.coach).toBeUndefined();
  expect(advice.rate-advice.base).toBe(10);
});

it("requires enough shared experience and respects existing ties and actual returns",()=>{
  const {t,teacher,pupil,result}=pair(),crew=result.party;
  const student=t.records[pupil.id]!;
  student.trips=11;
  expect(fieldCoach(t,pupil,crew)).toBeUndefined();
  student.trips=10;
  expect(fieldCoach(t,pupil,crew)?.teacher).toBe(teacher);
  teacher.classes={};
  expect(fieldCoach(t,pupil,crew)).toBeUndefined();
  t.companions.bonds[pupil.id]=[{name:teacher.name,id:teacher.id,returns:1,rescues:0,last:1,floor:1,relationship:"mentor"}];
  expect(fieldCoach(t,pupil,crew)?.bonded).toBe(true);
  result.outcome="holed";
  expect(tripXp(ix,t,result).discoveries).toHaveLength(0);
  teacher.condition="dead";
  expect(fieldCoach(t,pupil,crew)).toBeUndefined();
  teacher.condition="ok";
  teacher.classes[pupil.classId]=1;
  t.companions.bonds[pupil.id]![0]!.relationship="rivals";
  expect(fieldCoach(t,pupil,crew)).toBeUndefined();
});

it("keeps six two-sided lessons distinct across households and reloads",()=>{
  const {t,teacher,pupil,result}=pair();
  const stories=new Set<string>(),teachers=new Set<string>();
  let u=t;
  for(let i=0;i<6;i++){
    const id="learner"+i;
    u.records[id]={...u.records[pupil.id]!,diary:[]};
    const crew=[structuredClone(teacher),{...structuredClone(pupil),id}];
    const completed=tripXp(ix,u,{...result,party:crew});
    const words=completed.discoveries[0]!.words;
    expect(u.records[id]!.diary?.[0]?.words).toBe(words);
    stories.add(words);
    teachers.add(u.records[teacher.id]!.diary![0]!.words);
    if(i===2)u=reload(u);
  }
  expect(stories.size).toBe(6);
  expect(teachers.size).toBe(6);
});
