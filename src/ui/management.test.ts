import {it,expect} from "vitest";
import {heroNames} from "../content";
import {ix} from "./game";
import {clearRoster,matchingHeroes} from "./town/management";
import {applyPlans} from "./town/trainingPlans";
import {autoStart,newTown,queueJob,setFolkJob,type TownState} from "../sim/town";
import {DEFAULT_ORDERS} from "../sim/expedition/orders";
import {coverOnce,coverPlan} from "../sim/town/benchCover";
import {packFromStores} from "../sim/town/gear";
import {cancelJob,workshopDay} from "../sim/town/workshops";
import {maintain,orderPlan,runNow,setOrders,type Orders} from "../sim/town/delegation";
import {settleResidents,teach} from "../sim/town/residents";
import {exportSave,importSave} from "../sim/save";

const daily:Orders={targets:{},reserve:9999,wear:0,coverQueues:true};
const load=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
function guild(count=4){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.gold=500;t.posts={};
  Object.assign(t.buildings,{sawmill:1,blacksmith:1,farm:1,cottages:2});
  t.folk={count,food:20,jobs:{}};
  settleResidents(ix,t);
  t.materials={timber:8,"iron-ore":6};
  return queueJob(ix,queueJob(ix,t,"sawmill","planks"),"blacksmith","iron-bands");
}

it("combines crew, alignment, role and name filters and only applies visible plans",()=>{
  const t=guild(),a=t.roster[0]!,b=t.roster[1]!;
  t.parties=[a,b].map((h,i)=>({name:"Party "+i,heroes:[a.id,h.id],porters:[],orders:DEFAULT_ORDERS}));
  t.parties[0]!.heroes=[a.id];
  for(const h of [a,b]){
    h.level=5;h.classes={[h.classId]:4};
    h.levelUps=[{level:5,offers:[],freeStat:false}];
  }
  t.trainingPlans={[a.id]:"class",[b.id]:"class"};
  const shown=matchingHeroes(t,{...clearRoster,query:a.name.toUpperCase(),status:"train",crew:"0",alignment:a.alignment});
  expect(shown).toEqual([a]);
  expect(matchingHeroes(t,{...clearRoster,query:ix.cls(a.classId).name})).toContain(a);
  expect(matchingHeroes(t,{...clearRoster,crew:"none"})).not.toContain(b);
  const u=applyPlans(t,new Set(shown.map(h=>h.id)));
  expect(u.roster[0]!.levelUps[0]?.classId).toBe(a.classId);
  expect(u.roster[1]!.levelUps[0]?.classId).toBeUndefined();
});

it("only packs eligible heroes once from existing stock without touching equipment or spending",()=>{
  const t=guild(),h=t.roster[0]!;
  h.pack=[];
  t.stash=["healing-potion","bandages","healing-potion","bandages"];
  const u=packFromStores(ix,t,[h.id,h.id]);
  expect(u.roster[0]!.pack.length).toBeGreaterThan(0);
  expect(u.roster[0]!.equipment).toEqual(h.equipment);
  expect(u.roster.slice(1)).toEqual(t.roster.slice(1));
  expect(u.gold).toBe(t.gold);
  expect(packFromStores(ix,u,[h.id]).stash).toEqual(u.stash);
  h.porter={watched:0,xp:0};
  expect(()=>packFromStores(ix,t,[h.id])).toThrow();
});

it("uses one free worker per matching shop, respects qualifications and rejects changed quotes",()=>{
  const t=guild();
  const specialist=t.folk.residents![0]!;
  specialist.lessons={"workshop:blacksmith":4};
  const plan=coverPlan(ix,t);
  expect(plan).toHaveLength(2);
  expect(new Set(plan.map(c=>c.worker)).size).toBe(2);
  expect(plan.find(c=>c.shop==="blacksmith")?.worker).toBe(specialist.hero.id);
  const shops=["blacksmith"],quote=coverPlan(ix,t,shops);
  const u=load(coverOnce(ix,t,shops,quote));
  expect(u.folk.jobs).toEqual({"workshop:blacksmith":1});
  expect(u.roster).toEqual(t.roster);
  expect(()=>coverOnce(ix,u,shops,quote)).toThrow(/changed/);
  expect(cancelJob(ix,u,"blacksmith",quote[0]!.order).folk.jobs).toEqual({});
});

it("does not take an apprentice, teacher or occupied worker or staff blocked work",()=>{
  let t=setFolkJob(ix,guild(3),"post:lookout",1);
  const [pupil,teacher]=t.folk.residents!;
  teacher!.shifts=5;
  t=teach(ix,t,pupil!.hero.id,teacher!.hero.id);
  t=setFolkJob(ix,t,"post:lookout",0);
  t.workshops.blacksmith!.queue[0]!.held={};
  expect(coverPlan(ix,t).map(c=>c.worker)).toEqual([t.folk.residents![2]!.hero.id]);
  t.damaged.push("sawmill");
  expect(coverPlan(ix,t)).toEqual([]);
});

it("makes cover opt-in, respects holds and logs zero-cost work once before releasing only temporary staff",()=>{
  const base=setFolkJob(ix,guild(),"workshop:sawmill",1);
  expect(runNow(ix,base).folk.jobs).toEqual(base.folk.jobs);
  for(const o of [{...daily,paused:true},{...daily,skipDay:base.day}])
    expect(runNow(ix,setOrders(ix,base,o)).folk.jobs).toEqual(base.folk.jobs);
  base.dungeon.pressure={charge:0,waves:2,pending:{floor:1,due:3,siege:true}};
  const t=setOrders(ix,base,{...daily,holdSiege:true});
  expect(orderPlan(ix,t,t.delegation!).cover).toEqual([]);
  const u=load(runNow(ix,t,true));
  expect(u.folk.jobs["workshop:blacksmith"]).toBe(1);
  expect(u.gold).toBe(t.gold);
  maintain(ix,u,true);
  expect(u.delegationLog?.[0]?.cover).toHaveLength(1);
  for(let i=0;i<10;i++)workshopDay(ix,u,new Set());
  maintain(ix,u);
  expect(u.folk.jobs).toEqual({"workshop:sawmill":1});
});
