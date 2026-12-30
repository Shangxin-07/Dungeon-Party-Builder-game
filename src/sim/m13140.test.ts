import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown,type TownState} from "./town";
import {syncFamilies} from "./town/origins";
import {schedule} from "./town/leaveCalendar";
import {grant,leaveDay,leaveDays} from "./town/leave";
import {visits,archive} from "./town/visitHistory";
import {nextPlan,planLine} from "./town/lifePlans";
import {exportSave,importSave} from "./save";
import {opinion} from "./town/loyalty";

const ix=indexLibrary(library);
const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.day=70;
  syncFamilies(ix,t);
  t.records[t.roster[0]!.id]!.trips=10;
  t.personal={away:[],next:70,serial:5,nextFamilySlot:50,visits:{},bereaved:{},care:0,events:[]};
  return t;
}
function ask(t:TownState){
  t.personal!.next=t.day;
  const q=schedule(t,t.personal!,new Set())!.q;
  expect(q.plan).toBeDefined();
  return q;
}
function tick(t:TownState,day:number){
  t.day=day;
  t.personal!.next=5000;
  leaveDay(ix,t,()=>{});
}

it("keeps a named civilian's ambition alive through leave, missed visits, archival and reload",()=>{
  let t=guild();
  const q=ask(t),id=q.id,pid=q.personId!,person=t.people![pid]!;
  const home=t.homes![person.life!.home]!;
  home.local=false;
  expect(leaveDays(t,q)).toBe(2);
  home.local=true;
  expect(leaveDays(t,q)).toBe(1);
  expect(visits(t,id)[0]!.title).toContain(person.name);
  t=reload(grant(t,id,q.kind));
  tick(t,71);
  expect(opinion(t,id).score).toBe(1);
  expect(t.records[id]!.contacts).toMatchObject([{id:pid,days:1,first:71}]);
  tick(t,77);
  expect(visits(t,id)[0]!.letter).toBe(planLine(q.plan!,person.name,3));
  expect(nextPlan(t,t.roster[0]!,visits(t,id))).toBeUndefined();
  t.day=110;
  const second=ask(t);
  expect(second).toMatchObject({personId:pid,plan:{step:1,attended:true}});
  tick(t,second.due+1);
  expect(opinion(t,id).score).toBe(0);
  const live=t.personal!.requests![id]!;
  for(let day=116;day<140;day++)live.push({kind:"friend",scene:0,day,outcome:"missed"});
  archive(t,id);
  t=reload(t);
  t.day=157;
  const third=ask(t);
  expect(third).toMatchObject({personId:pid,plan:{step:2,attended:false,key:q.plan!.key}});
  expect(visits(t,id).at(-1)?.title).toContain("couldn’t get away");
  t=grant(t,id,third.kind);
  tick(t,158);
  expect(t.records[id]!.contacts).toMatchObject([{id:pid,days:2,reunion:expect.stringContaining("87 days")}]);
  expect(t.people![pid]!.life!.interest).toMatchObject({chapter:3,attended:true});
  t.day=300;
  expect(nextPlan(t,t.roster[0]!,visits(t,id))).toBeUndefined();
});

it("withdraws a missing civilian's invitation without charging trust",()=>{
  const t=guild(),q=ask(t);
  const p=t.people![q.personId!]!;
  p.absence={state:"missing",day:t.day};
  tick(t,q.due+1);
  expect(visits(t,q.id)[0]?.outcome).toBe("cancelled");
  expect(opinion(t,q.id).score).toBe(0);
  t.day=180;
  expect(nextPlan(t,t.roster[0]!,visits(t,q.id))).toBeUndefined();
  delete p.absence;
  expect(nextPlan(t,t.roster[0]!,visits(t,q.id))?.plan).toEqual(q.plan);
});

it("offers distinct stories for each motivation without reusing another civilian's tale",()=>{
  const t=guild(),h=t.roster[0]!,seen=new Set();
  for(const motive of ["gold","glory","knowledge","comrades"]){
    h.motivation=motive;
    for(let i=0;i<2;i++){
      const {plan}=nextPlan(t,h,[])!;
      (t.sceneCounts??={})["plan/"+plan.key]=70;
      for(const step of [0,1,2])for(const n of [0,1,2,3] as const)
        seen.add(planLine({...plan,step},"Pell",n));
    }
    expect(nextPlan(t,h,[])).toBeUndefined();
  }
  expect(seen.size).toBe(96);
});

it("does not send a cheerful follow-up from someone lost after the visit",()=>{
  let t=guild();
  const q=ask(t);
  t=grant(t,q.id,q.kind);
  tick(t,t.personal!.away[0]!.back);
  t.people![q.personId!]!.absence={state:"deceased",day:t.day+1};
  tick(t,t.day+6);
  expect(visits(t,q.id)[0]?.letter).toBeUndefined();
  expect(t.records[q.id]!.letters).toHaveLength(0);
});
