import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown,queueJob,type TownState} from "./town";
import {folkIdle,placeResident,setFolkJob,supplies} from "./town/folk";
import {residentDay,settleResidents,teach,enlist} from "./town/residents";
import {qualified,trades} from "./town/professions";
import {warningDays} from "./town/read";
import {exportSave,importSave} from "./save";

const ix=indexLibrary(library);
const load=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
function guild(count=4){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.day=55;t.gold=1000;t.posts={};
  t.roster=t.roster.slice(0,2);t.party=[];
  t.roster[0]!.alignment="evil";
  Object.assign(t.buildings,{cottages:2,farm:1,sawmill:1,blacksmith:1,temple:1,apothecary:1,"black-market":1});
  t.folk={count,food:20,jobs:{}};
  settleResidents(ix,t);
  return t;
}
function shifts(t:TownState,n:number){
  for(let i=0;i<n;i++){residentDay(ix,t);t.day++;}
  return t;
}
const local=(t:TownState,i:number)=>t.folk.residents![i]!;
const watch="post:lookout", garden="field:farm", mill="workshop:sawmill";

it("recognises existing qualifications and reserves one learner without taking another post",()=>{
  const base=guild(3);
  local(base,1).shifts=5;
  const t=setFolkJob(ix,load(base),watch,1);
  const teacher=local(t,1).hero.id, pupil=local(t,0).hero.id;
  expect(warningDays(ix,t)).toBe(2);
  let u=teach(ix,t,pupil,teacher);
  expect(folkIdle(t)).toBe(2);
  expect(folkIdle(u)).toBe(1);
  expect(u.folk.jobs).toEqual({[watch]:1});
  expect(()=>teach(ix,u,local(u,2).hero.id,teacher)).toThrow();
  expect(()=>placeResident(ix,u,pupil,garden)).toThrow();
  expect(()=>setFolkJob(ix,u,"post:salvage",2)).toThrow();
  u=load(shifts(u,2));
  u=placeResident(ix,u,teacher);
  shifts(u,5);
  expect(local(u,0).lessons?.[watch]).toBe(2);
  expect(warningDays(ix,u)).toBe(0);
  u=shifts(placeResident(ix,u,teacher,watch),2);
  expect(local(u,0).training).toBeUndefined();
  expect(folkIdle(u)).toBe(2);
  u=placeResident(ix,placeResident(ix,u,teacher),pupil,watch);
  expect(warningDays(ix,load(u))).toBe(2);
});

it("preserves lessons on cancellation or enlistment and allows independent completion",()=>{
  let t=shifts(setFolkJob(ix,guild(2),watch,1),5);
  const teacher=local(t,1).hero.id,pupil=local(t,0).hero.id;
  t=shifts(teach(ix,t,pupil,teacher),1);
  t=teach(ix,t,pupil);
  expect(folkIdle(t)).toBe(1);
  t=shifts(teach(ix,t,pupil,teacher),1);
  t=load(enlist(ix,t,teacher));
  expect(local(t,0).training).toBeUndefined();
  expect(local(t,0).lessons?.[watch]).toBe(2);
  expect(folkIdle(t)).toBe(1);
  t=shifts(placeResident(ix,t,pupil,watch),3);
  expect(warningDays(ix,t)).toBe(1);
  shifts(t,1);
  expect(warningDays(ix,t)).toBe(2);
});

it("includes qualified gardeners in food and arrival forecasts only on a working plot",()=>{
  let t=guild(1);
  const base=supplies(ix,t).grown;
  t=shifts(placeResident(ix,t,local(t,0).hero.id,garden),7);
  expect(supplies(ix,t).grown).toBe(base+2);
  shifts(t,1);
  expect(supplies(ix,t).grown).toBe(base+3);
  expect(local(t,0).shifts).toBeUndefined();
  t.damaged.push("farm");
  expect(supplies(ix,t).grown).toBe(0);
});

it("pauses teaching and service on an empty, blocked or damaged bench",()=>{
  let t=setFolkJob(ix,guild(3),mill,1);
  const teacher=local(t,2);
  teacher.shifts=5;
  t=teach(ix,t,local(t,0).hero.id,teacher.hero.id);
  shifts(t,5);
  expect(local(t,0).lessons).toBeUndefined();
  t.materials.timber=5;
  t=queueJob(ix,t,"sawmill","planks");
  const order=t.workshops.sawmill!.queue[0]!;
  order.held={};shifts(t,5);
  delete order.held;
  t.damaged.push("sawmill");shifts(t,5);
  expect(local(t,0).lessons).toBeUndefined();
  expect(local(t,2).serviceShifts).toBeUndefined();
  t.damaged=[];
  t=load(shifts(t,4));
  expect(qualified(local(t,0),mill)).toBe(true);
  expect(local(t,2).serviceShifts?.[mill]).toBe(4);
  const before=t.materials.planks??0;
  shifts(t,1);
  expect(t.materials.planks).toBe(before+1);
  expect(local(t,2).serviceShifts?.[mill]).toBe(0);
});

it.each(Object.entries(trades).filter(([,trade])=>trade.output))("delivers the right service for %s", (job,trade)=>{
  let t=guild(8);
  const r=t.folk.residents!.find(x=>x.preferred===job)!;
  r.shifts=5;
  t=placeResident(ix,t,r.hero.id,job);
  const shop=job.split(":")[1]!;
  if(job.startsWith("workshop:")){
    const recipe=ix.lib.recipes.find(x=>x.workshop===shop)!;
    t.workshops[shop]={workers:[],queue:[{id:"test",recipe:recipe.id,done:0}]};
  }
  const id=trade.output!;
  const stock=()=>id==="bandages"?t.stash.filter(x=>x===id).length:t.materials[id]??0;
  const before=stock();
  shifts(t,4);
  expect(stock()).toBe(before);
  shifts(t,1);
  expect(stock()).toBe(before+1);
});

it("rejects an orphaned apprenticeship instead of permanently reserving a worker",()=>{
  const t=guild(1);
  local(t,0).training={mentor:"gone",job:watch};
  expect(()=>load(t)).toThrow(/apprenticeship/);
});
