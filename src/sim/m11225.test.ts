import { expect, it } from "vitest";
import { library, heroNames } from "../content";
import { indexLibrary } from "./library";
import { autoStart, newTown, launch, type TownState } from "./town";
import { newBody, resurrect } from "./town/bodies";
import { tributeDay, tribute } from "./town/legacy";
import { shiftBoard } from "./town/story";
import { chooseEvening, eveningDay, eveningDue, pauseReason } from "./town/evenings";
import { investigateReturn, respond } from "./town/investigations";
import { benchWarnings, coverBench, assignBench, queueJob } from "./town/workshops";
import { departureRisks } from "./town/career";
import { usualDays } from "./town/read";
import { fragment, line } from "./town/episodes";
import { news } from "./town/internal";
import { openVisit } from "./town/visitHistory";
import { venueVisit, credit } from "./town/settlement";
import { importSave, exportSave } from "./save";
import { conversations, decisions } from "../ui/tutorial/conversations";

const ix=indexLibrary(library);
const guild=()=>autoStart(ix,newTown(ix,heroNames,14));
const load=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));

it("keeps three companions distinct and honours a return out of order",()=>{
  const previous=guild();
  let t=load(previous);
  t.firstShift=t.roster.map(({id,name})=>({id,name}));
  const survivor=t.roster[0]!;
  const lost=t.roster.splice(1,3);
  t.party=[survivor.id];
  t.companions.bonds[survivor.id]=lost.map(({id,name},i)=>({
    id,name,last:1,floor:2,returns:6,rescues:0,relationship:(["friends","rivals","mentor"] as const)[i]
  }));
  for(const h of lost){
    h.condition="dead"; h.hp=0;
    t.memorial.push({heroId:h.id,day:t.day,floor:2,fate:"dead",record:t.records[h.id]!,name:h.name,classId:h.classId});
    t.bodies.push(newBody(t,h,t.day,2));
  }
  t.lossReports=[{id:"trip",day:t.day,account:"Floor 2",party:"Party A",
    people:lost.map(({id,name,alignment,classId})=>({id,name,alignment,classId,state:"dead"}))}];
  tributeDay(ix,t,previous);
  expect(survivor.memories?.recent.map(r=>r.words).join(" ")).toMatch(/grip/);
  expect(Object.keys(survivor.memories!.absent!)).toHaveLength(3);
  for(const v of t.stories!.tributes!)t=tribute(ix,t,v.id,"honour");
  expect(t.stories!.tributes!.filter(v=>v.ending?.includes("set a place"))).toHaveLength(1);
  t.buildings.temple=1;t.gold=10000;t.materials["bone-dust"]=100;
  t=load(resurrect(ix,t,t.bodies[0]!.id));
  expect(t.roster[0]!.memories?.fallenId).toBe(lost[2]!.id);
  expect(Object.keys(t.roster[0]!.memories!.absent!)).toHaveLength(2);
  expect(t.lossReports![0]!.people[0]?.resolved).toContain("Raised");
  expect(t.lossReports![0]?.read).toBeFalsy();
  expect(shiftBoard(t).join(" ")).toContain(lost[0]!.name+" fell with Party A");
  for(const b of [...t.bodies])t=resurrect(ix,t,b.id);
  expect(t.roster[0]!.memories?.fallen).toBeUndefined();
  expect(t.lossReports![0]?.read).toBe(true);
});

it("pauses a Library decision, including the final day, without redating the investigation",()=>{
  const t=guild(),h=t.roster.find(x=>t.party.includes(x.id))!;
  t.buildings.library=1;
  investigateReturn(t,h,new Set([1]));
  const started=t.day;
  t.evenings={log:[],last:started,recent:[],speakers:[],pending:{
    day:started,kind:"library",who:h.id,roll:50,title:"A book",text:"Read?",choices:["Bind it"]}};
  t.day+=2;
  let away=launch(ix,t,heroNames);
  for(let i=0;i<6;i++){
    away.day++;
    eveningDay(ix,away,heroNames);
    if(i===2)away=load(away);
  }
  const e=away.evenings!.pending!;
  expect(e.day).toBe(started);
  expect(pauseReason(away,e)).toContain("away");
  expect(decisions(ix,away,conversations(ix,away)).find(x=>x.m.evening)?.due).toBeUndefined();
  expect(respond(away,1,h.id,"accept")).toBe(away);
  away.outings=[]; away.day++;
  eveningDay(ix,away,heroNames);
  expect(eveningDue(e)).toBe(away.day);
  expect(chooseEvening(ix,away,e.day,0).evenings?.pending).toBeUndefined();
  const q=respond(away,1,h.id,"accept").investigations![0]!;
  expect(q.opened).toBe(started);
  expect(q.accepted).toBe(away.day);
  away.day++;
  eveningDay(ix,away,heroNames);
  expect(away.evenings?.pending?.day).not.toBe(started);
});

it("offers bench cover before departure, honours civilian cover and never spends during preview",()=>{
  let t=guild();
  t.posts={};t.buildings.temple=1;t.gold=5000;
  const stone="seal-stone-diggings-cleansed";
  Object.assign(t.materials,{"shard-diggings":3,"iron-bands":2,planks:4});
  t.party=[t.roster[0]!.id];
  t=assignBench(ix,queueJob(ix,t,"temple",stone),t.party[0]!,"temple");
  const before=structuredClone(t);
  const plan=benchWarnings(ix,t)[0]!;
  expect(departureRisks(ix,t).join(" ")).toMatch(/cleansed seal stone .*pauses/i);
  const covered=coverBench(ix,t,plan);
  expect(covered.workshops.temple?.workers).toContain(plan.replacement!.id);
  expect(benchWarnings(ix,covered)).toHaveLength(0);
  expect(t).toEqual(before);
  t.folk.jobs["workshop:temple"]=1;
  expect(benchWarnings(ix,t)).toHaveLength(0);
});

it("quotes the same return day as dispatch, including hunting and the cage",()=>{
  const t=guild();
  t.gold=5000;t.buildings["mine-cage"]=2;
  t.orders={...t.orders,targetFloor:3,clearPercent:75};
  const expected=t.day+usualDays(ix,t.orders,2);
  const reasons=departureRisks(ix,t).join(" ");
  expect(reasons).toContain("Expected home day "+expected);
  expect(reasons).toContain("without the hunt");
  expect(reasons).toContain("Search from day "+(expected+1));
  expect(launch(ix,t,heroNames).outings[0]?.expected).toBe(expected);
});

it("shares fragments across event types and remembers the telling of each visit",()=>{
  const t=guild(),pool=["One","Two","Three"];
  const first=fragment(t,"story",pool);
  const u=load(t);
  expect(new Set([first,fragment(u,"book",pool),fragment(u,"visit",pool)]).size).toBe(3);
  const p=u.personal??={away:[],care:0,events:[],next:1,serial:0,visits:{},bereaved:{}};
  const cases=u.roster.slice(0,2).map(h=>openVisit(u,p,{id:h.id,kind:"friend",scene:0,due:5,next:1,later:0}));
  expect(cases[0]?.alternate).not.toBe(cases[1]?.alternate);
  expect(line(cases[0]!,3,u)).not.toEqual(line(cases[1]!,3,u));
  expect(line(cases[0]!,0,load(u))).toBe(cases[0]?.title);
});

it("reports dice in first person and keeps distinct urgent news",()=>{
  const t=guild(),a=t.roster[0]!,b=t.roster[1]!;
  t.buildings.tavern=1;
  for(const [h,x] of [[a,b],[b,a]] as const){
    credit(t,h,20);
    t.companions.bonds[h.id]=[{id:x.id,name:x.name,last:1,floor:2,returns:3,rescues:0}];
  }
  venueVisit(ix,t,a,b,8);
  const words=t.news.at(-1)!.text;
  expect(words).toContain(a.name+" · I won 3 gold from "+b.name);
  t.day++;
  news(t,words,"story");
  expect(t.news.filter(n=>n.text===words)).toHaveLength(1);
  news(t,"Danger","bad");news(t,"Danger","bad");
  expect(t.news.filter(n=>n.text==="Danger")).toHaveLength(2);
});
