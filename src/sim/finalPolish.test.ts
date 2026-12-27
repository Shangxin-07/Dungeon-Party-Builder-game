import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {addParty,autoStart,newTown} from "./town";
import {assignBench,cancelJob,chainQuote,componentPlan,orderForecast,queueChain,queuedStone,reliefWorker,workshopDay} from "./town/workshops";
import {line} from "./town/episodes";
import {canStaffWithSettler} from "./town/folk";
import {cantChallenge} from "./town/shards";
import {conversations} from "../ui/tutorial/conversations";

const ix=indexLibrary(library);
const stone="seal-stone-diggings-cleansed";
function setup(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.gold=5000;
  t.posts={};
  Object.assign(t.buildings,{temple:1,blacksmith:1,sawmill:1});
  t.materials={"shard-diggings":3,"iron-ore":50,timber:50};
  return t;
}

it("shows committed shards across forging methods and predicts the night the linked stone finishes",()=>{
  const start=setup();
  let t=queueChain(ix,start,stone);
  const job=queuedStone(ix,t,1)!;
  expect(job.held?.["shard-diggings"]).toBe(3);
  expect(componentPlan(ix,t,stone).blocked).toMatch(/reserved/);
  expect(chainQuote(ix,t,"seal-stone-diggings-bound").blocked).toMatch(/reserved/);
  expect(()=>queueChain(ix,t,stone)).toThrow(/reserved/);
  expect(orderForecast(ix,t,job)).toMatch(/Blacksmith/);
  const cancelled=cancelJob(ix,t,"temple",job.id);
  expect(cancelled.materials["shard-diggings"]).toBe(3);
  expect(queuedStone(ix,cancelled,1)).toBeUndefined();
  for(const [i,id] of ["temple","sawmill","blacksmith"].entries())
    t=assignBench(ix,t,t.roster[i]!.id,id);
  const before=JSON.stringify(t);
  const forecast=orderForecast(ix,t,job);
  expect(JSON.stringify(t)).toBe(before);
  let nights=0;
  while(queuedStone(ix,t,1)&&nights<40){workshopDay(ix,t,new Set());nights++;}
  expect(t.materials[stone]).toBe(1);
  expect(forecast).toContain("Expected day "+(t.day+nights)+" ");
});

it("uses idle settlers, porters and unattached heroes before the filed front line",()=>{
  const start=setup();
  start.party=[start.roster[0]!.id];
  const t=queueChain(ix,addParty(ix,start),stone);
  t.folk.count=1;
  expect(canStaffWithSettler(ix,t,"blacksmith")).toBe(true);
  t.folk.count=0;
  expect(reliefWorker(ix,t,"blacksmith")!.spare.id).not.toBe(start.party[0]);
  t.roster[2]!.porter={watched:0,xp:0};
  const suggestions=["blacksmith","sawmill"].map(id=>reliefWorker(ix,t,id)!.spare.id);
  expect(suggestions).toContain(t.roster[2]!.id);
  expect(new Set(suggestions).size).toBe(2);
  expect(suggestions).not.toContain(start.party[0]);
});

it("names the crew holding a mapped trail and retires obsolete shard advice",()=>{
  const t=setup();
  const bearer="diggings-bearer";
  t.shards[bearer]={tracks:3};
  const orders={...t.orders,targetFloor:1,bearer,clearPercent:undefined};
  t.outings=[{expected:12,name:"Blue shift",result:{orders}} as typeof t.outings[number]];
  expect(cantChallenge(ix,t,orders)).toMatch(/Blue shift.*day 12/);
  t.outings=[];
  for(const s of ix.lib.shards.filter(s=>s.floor<=4))for(const item of s.shards)t.shards[item.id]={found:1};
  expect(conversations(ix,t).some(m=>m.id==="first-shard")).toBe(false);
});

it("uses the relationship in a letter without guessing a guardian’s pronouns",()=>{
  const request={kind:"family",storyId:"stones"} as const;
  expect(line({...request,relative:"mother"},0)).toContain("She’s asked");
  expect(line({...request,relative:"father"},1)).toContain("He knew");
  expect(line({...request,relative:"temple guardian"},0)).toContain("They’ve asked");
});
