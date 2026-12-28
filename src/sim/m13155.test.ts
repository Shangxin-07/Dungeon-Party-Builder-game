import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown,queueJob,repair,type TownState} from "./town";
import {activeHands,buyFood,foodOrder,folkDay,folkScared,garden,releaseCover,setFolkJob,supplies,whyNoSettlers} from "./town/folk";
import {residentDay,residents,settleResidents,enlist} from "./town/residents";
import {exportSave,importSave} from "./save";
import {needsYou} from "../ui/town/needs";

const ix=indexLibrary(library);
const load=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
function guild(count=7){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.day=55;t.gold=1000;t.posts={};
  Object.assign(t.buildings,{cottages:2,farm:1,market:1,sawmill:1});
  t.folk={count,food:2,jobs:{}};
  return t;
}

it("connects food, garden labour and beds without changing normal taxes",()=>{
  const t=guild();
  expect(supplies(ix,t)).toMatchObject({shortage:56,sustainable:5,net:-2});
  expect(needsYou(ix,t).some(n=>n.key==="folk-risk")).toBe(true);
  const u=setFolkJob(ix,t,garden,1);
  expect(()=>setFolkJob(ix,u,garden,2)).toThrow();
  expect(supplies(ix,u)).toMatchObject({grown:7,sustainable:7,week:2});
  expect(whyNoSettlers(ix,u)).toMatch(/food/);
  expect(needsYou(ix,u).some(n=>n.key==="folk-risk")).toBe(false);
  folkDay(ix,u);
  expect(u.folk.food).toBe(2);
  expect(u.gold).toBe(t.gold+7);
  u.day++;
  expect(supplies(ix,u).tax).toBe(3);
  u.damaged.push("farm");
  expect(supplies(ix,u).grown).toBe(0);
  releaseCover(ix,u);
  expect(u.folk.jobs[garden]).toBeUndefined();
});

it("caps deliveries and checks the Market, balance and capacity again when buying",()=>{
  const t=guild();
  const u=buyFood(ix,t);
  expect(u.folk.food).toBe(23);
  expect(u.gold).toBe(t.gold-42);
  expect(u.ledger.at(-1)).toMatchObject({kind:"bought",amount:-42});
  expect(foodOrder(ix,u)).toMatchObject({amount:17,price:34});
  expect(()=>buyFood(ix,buyFood(ix,u))).toThrow();
  u.damaged.push("market");
  expect(()=>buyFood(ix,u)).toThrow(/Market/);
  u.damaged=[];u.gold=33;
  expect(()=>buyFood(ix,u)).toThrow(/1 more gold/);
});

it("grants three shelter nights across saves and stops the countdown on repair",()=>{
  const t=guild(4);
  t.damaged.push("cottages");
  for(let i=0;i<3;i++){folkDay(ix,t);t.day++;}
  const u=load(t);
  expect(u.folk.count).toBe(4);
  expect(supplies(ix,u)).toMatchObject({displaced:4,leave:58});
  const v=repair(ix,u,"cottages");
  expect(v.folk.displacedSince).toBeUndefined();
  expect(supplies(ix,v).displaced).toBe(0);
  u.damaged.push("farm");
  u.folk.food=0;
  folkDay(ix,u);
  expect(u.folk.count).toBe(3);
  expect(u.folk.residents).toHaveLength(3);
});

it("preserves workers and beds when settlers flee or enlist, then reuses an empty bed",()=>{
  let t=guild(4);
  t.roster=t.roster.slice(0,2);t.party=[];
  t=setFolkJob(ix,t,"workshop:sawmill",1);
  const worker=t.folk.residents!.find(r=>r.job)!;
  const bed=worker.bed;
  folkScared(ix,t,{outcome:"overrun"} as TownState["raids"][number]);
  expect(t.folk.count).toBe(3);
  expect(t.folk.residents!.find(r=>r.job)?.hero.id).toBe(worker.hero.id);
  t=load(enlist(ix,t,worker.hero.id));
  expect(t.folk.jobs).toEqual({});
  const before=residents(ix,t).map(r=>r.bed);
  t.folk.count++;
  settleResidents(ix,t);
  expect(t.folk.residents!.map(r=>r.bed)).toEqual([...before,bed]);
});

it("does not award training or cart progress just for holding an empty bench",()=>{
  let t=setFolkJob(ix,guild(4),"workshop:sawmill",1);
  t=setFolkJob(ix,t,"post:lookout",1);
  const worker=t.folk.residents!.find(r=>r.job==="workshop:sawmill")!;
  for(let i=0;i<6;i++)residentDay(ix,t);
  expect(worker.preferred).toBe("workshop:sawmill");
  expect(t.folk.residents!.find(r=>r.hero.id===worker.hero.id)?.shifts).toBeUndefined();
  expect(t.folk.residents!.some(r=>r.shared)).toBe(false);
  t.materials.timber=10;
  t=queueJob(ix,t,"sawmill","planks");
  expect(activeHands(ix,t,residents(ix,t)).size).toBe(2);
  residentDay(ix,t);
  expect(t.folk.residents!.find(r=>r.hero.id===worker.hero.id)).toMatchObject({shifts:1,shared:1});
});
