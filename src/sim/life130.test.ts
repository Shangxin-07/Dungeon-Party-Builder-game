import {it,expect} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {createRng} from "./rng";
import {autoStart,newTown,type TownState} from "./town";
import {exportSave,importSave} from "./save";
import {introduce,tieBetween} from "./ties";
import {pickName} from "./town/start";
import {mournFriend,welcomeBack} from "./town/care";
import {chronicle,trail} from "./chronicle";
import type {ExpeditionResult} from "./expedition";
import {line} from "./town/episodes";
import {grant,leaveDay,needWords} from "./town/leave";
import {homeLife,jointReturn} from "./town/lives";
import {opinion} from "./town/loyalty";
import {eveningDay} from "./town/evenings";
import {personalDay,tales} from "./town/stories";
import {investigateReturn,inheritTrail} from "./town/investigations";
import {learnMonster} from "./town/research";

const ix=indexLibrary(library);
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.day=26;
  return t;
}
const load=(t:TownState)=>importSave(ix,exportSave(t,new Date()));
const visit=(floor:number)=>({outcome:"returned",party:[],rescued:[],deepestFloor:floor,
  log:[{kind:"room",floor,room:1,text:""}]} as unknown as ExpeditionResult);
const bond=(t:TownState)=>{
  const a=t.roster[0]!,b=t.roster[1]!;
  t.companions.bonds[a.id]=[{id:b.id,name:b.name,returns:4,rescues:0,last:t.day,floor:1,relationship:"friends"}];
  return {a,b};
};
it("an introduction outranks a surname in either direction and survives reload",()=>{
  const t=guild(),{a,b}=bond(t);
  a.backstory=b.backstory="farmhand";
  expect(introduce(a,b,"cousin")).toBe("cousin");
  const u=load(t);
  expect(tieBetween(ix,u.roster[1]!,u.roster[0]!)?.tie.name).toBe("cousin");
  for(const story of ["temple-orphan","goblin-raised"]){
    a.backstory=story;
    delete b.contacts;
    expect(tieBetween(ix,a,b)?.tie.name).not.toBe("sibling");
    expect(introduce(a,b,"cousin")).toBe("old friend");
  }
});
it("reserves names even with a one-name pool and a memorial",()=>{
  const t=guild(),h=t.roster.shift()!;
  t.memorial.push({heroId:h.id,day:t.day,floor:1,fate:"dead",record:t.records[h.id]!,name:h.name,classId:h.classId});
  expect(pickName(t,[h.name],createRng(1))).toBe(h.name+" 2");
});
it("keeps historical grief and fear but updates the current memory",()=>{
  const t=guild(),{a,b}=bond(t);
  mournFriend(t,b.id,b.name);
  welcomeBack(t,b);
  expect(a.memories?.fear).toBe(1);
  expect(a.memories?.recent[0]?.words).toContain("I let "+b.name+" read one of the letters");
  expect(t.records[a.id]?.diary?.some(e=>e.words.includes("I keep starting letters to "+b.name))).toBe(true);
});
it("the survivor remembers both casualties and rescues",()=>{
  const t=guild(),{a,b}=bond(t),result=visit(1);
  chronicle(ix,t,a,{...result,party:[{...b,condition:"dead"}],rescued:[t.roster[2]!]},1);
  const text=t.records[a.id]?.diary?.map(e=>e.words).join(" ");
  expect(text).toContain(b.name+" died");
  expect(text).toContain(t.roster[2]!.name+" out alive");
});
it.each(library.backstories.map(b=>b.id))("two distinct %s trails keep the correct clues and rewards",story=>{
  const t=guild(),{a,b}=bond(t);
  a.backstory=b.backstory=story;
  for(const h of [a,b])chronicle(ix,t,h,visit(1),0);
  expect(trail(a).clue).not.toBe(trail(b).clue);
  const saved=load(t);
  for(const h of saved.roster.slice(0,2)){
    const path=trail(h);
    expect(trail(saved.records[h.id]!.unfinishedTrail!)).toEqual(path);
    for(let i=0;i<2;i++)chronicle(ix,saved,h,visit(path.floor),0);
    expect(h.legacy?.relic?.name).toContain(path.name);
  }
  const bonuses=saved.roster.slice(0,2).map(h=>h.legacy?.relic?.bonus);
  expect(bonuses.filter(b=>b==="attack")).toHaveLength(1);
  expect(["accuracy","initiative","resist","evasion"]).toContain(bonuses.find(b=>b!=="attack"));
});
it("the heir finishes the second version of a dead hero’s trail",()=>{
  const t=guild(),{a,b}=bond(t);
  a.backstory=b.backstory="hunter";
  for(const h of [a,b])chronicle(ix,t,h,visit(1),0);
  t.roster.splice(1,1);
  t.memorial.push({heroId:b.id,day:t.day,floor:1,fate:"dead",record:t.records[b.id]!,name:b.name,classId:b.classId});
  const u=load(inheritTrail(t,b.id,a.id));
  for(let i=0;i<2;i++)investigateReturn(u,u.roster[0]!,new Set([2]));
  expect(u.records[b.id]?.unfinishedTrail?.stage).toBe(3);
  expect(JSON.stringify(u.records[a.id]?.diary)).toContain(trail(b).name);
});
it("shared quest needs both people on another trip, pays once and closes on departure",()=>{
  const t=guild(),{a,b}=bond(t);
  jointReturn(t,[a,b],2);
  const u=load(t);
  u.day++;
  jointReturn(u,[a],2);
  expect(u.records[a.id]?.paired?.finished).toBeUndefined();
  for(let i=0;i<2;i++)jointReturn(u,[a,b],2);
  expect(opinion(u,a.id).score).toBe(1);
  expect(u.records[b.id]?.paired?.finished).toBe(u.day);
  t.roster.splice(1,1);
  homeLife(t,new Set());
  expect(t.records[a.id]?.paired?.closed).toBe(t.day);
});
it("home projects work without trips, skip absence and stop after completion",()=>{
  const t=guild(),a=t.roster[0]!;
  for(let i=0;i<35;i++){t.day++;homeLife(t,new Set(i<5?[a.id]:[]));}
  expect(t.records[a.id]?.homeDays).toBe(24);
  expect(opinion(t,a.id).score).toBe(1);
});
it("exam request, qualification and follow-up remain linked across saves",()=>{
  const t=guild(),h=t.roster[0]!;
  const tick=(u:TownState)=>leaveDay(ix,u,()=>{throw Error("Unexpected departure")});
  t.records[h.id]!.trips=3;
  tick(t);
  t.personal!.serial=2;
  delete t.personal!.need;
  tick(t);
  const exam=t.personal!.need!;
  expect(exam.kind).toBe("exam");
  expect(needWords(h,exam)).toContain(line(exam,0));
  const u=load(grant(t,h.id,"exam"));
  u.day+=4;tick(u);
  expect(u.records[h.id]?.qualifications).toEqual([exam.scene]);
  u.day+=6;tick(u);
  expect(u.personal?.events[0]?.words).toContain(line(exam,3));
});
it("evil heroes keep their anger when refused a final visit",()=>{
  const t=guild(),a=t.roster[0]!;
  a.alignment="evil";t.records[a.id]!.trips=3;
  leaveDay(ix,t,()=>{});
  t.day+=5;leaveDay(ix,t,()=>{});
  expect(t.personal?.events[0]?.words).toContain("You piece of shit");
});
it("a new volume changes the Library choices",()=>{
  const t=guild();
  t.buildings.library=1;
  t.records[t.roster[0]!.id]!.trips=1;
  const versions=new Set<string>();
  for(let i=0;i<3;i++){
    eveningDay(ix,t,heroNames);
    versions.add(JSON.stringify(t.evenings!.pending!.choices));
    delete t.evenings!.pending;t.day+=10;
  }
  expect(versions.size).toBe(3);
});
it("a liked weapon clears a stale replacement goal",()=>{
  const t=guild(),h=t.roster[0]!;
  h.likes="staff";h.equipment.weapon="staff";
  t.stories={threads:[],need:{kind:"equipment",who:h.id,day:1,level:1,weapon:"staff"}};
  personalDay(ix,t,new Set());
  expect(t.stories.need).toBeUndefined();
});
it("field study and personal clues do not assume unbuilt infrastructure",()=>{
  const t=guild();
  delete t.buildings.library;
  learnMonster(ix,t,"giant-rat",1000);
  expect(JSON.stringify(t.news)).toContain("The guild has");
  expect(JSON.stringify(tales)).not.toContain("the cage");
});
