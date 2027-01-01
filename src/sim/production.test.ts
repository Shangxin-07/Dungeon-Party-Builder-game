import {releaseCover} from "./town/folk";
import {settleResidents} from "./town/residents";
import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown,rest} from "./town";
import {orderPlan,runNow,setOrders,type Orders} from "./town/delegation";
import {cancelJob,manualFirst,queueJob,workshopDay} from "./town/workshops";
import {exportSave,importSave} from "./save";

const ix=indexLibrary(library);
const production={blacksmith:{recipe:"iron-bands",target:3}};
const orders:Orders={wear:0,limit:0,reserve:100,targets:{},production};
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.gold=500;
  t.stash=[];
  t.materials={"iron-ore":10,"spider-silk":8,timber:5};
  for(const [i,id] of ["blacksmith","sawmill","apothecary"].entries()){
    t.buildings[id]=1;
    t.workshops[id]={workers:[t.roster[i]!.id],queue:[]};
  }
  return setOrders(ix,t,orders);
}

it("queues a single whole batch at dawn and restarts only below target",()=>{
  const t=rest(ix,guild(),heroNames);
  expect(t.workshops.blacksmith!.queue).toMatchObject([{standingOrder:true,recipe:"iron-bands"}]);
  const again=runNow(ix,t);
  expect(again.materials["iron-ore"]).toBe(8);
  for(let i=0;i<2;i++)workshopDay(ix,again,new Set());
  expect(again.materials["iron-bands"]).toBe(2);
  const next=runNow(ix,again);
  for(let i=0;i<2;i++)workshopDay(ix,next,new Set());
  expect(next.materials["iron-bands"]).toBe(4);
  expect(runNow(ix,next).workshops.blacksmith!.queue).toHaveLength(0);
});

it("waits without spending for workers, repairs, inputs and manual work",()=>{
  const t=guild();
  t.workshops.blacksmith!.workers=[];
  expect(orderPlan(ix,t,orders).production[0]?.reason).toMatch(/worker/);
  t.folk.jobs["workshop:blacksmith"]=1;
  expect(orderPlan(ix,t,orders).batches).toHaveLength(1);
  t.damaged.push("blacksmith");
  expect(runNow(ix,t).materials).toEqual(t.materials);
  t.damaged=[];
  const busy=queueJob(ix,t,"blacksmith","iron-sword");
  expect(runNow(ix,busy).workshops.blacksmith!.queue).toHaveLength(1);
  t.materials={};
  expect(orderPlan(ix,t,orders).production[0]?.reason).toMatch(/Short of/);
});

it("never buys bandages twice and excludes reserved components",()=>{
  const o={...orders,limit:50,targets:{bandages:3},production:{apothecary:{recipe:"bandages",target:3}}};
  const t=runNow(ix,setOrders(ix,guild(),o));
  expect(t.stash).toEqual([]);
  expect(t.workshops.apothecary!.queue).toHaveLength(1);
  expect(runNow(ix,t).gold).toBe(500);
  t.workshops.apothecary!.queue[0]!.forJob="reserved";
  expect(orderPlan(ix,t,o).lines.find(l=>l.item.id==="bandages")?.count).toBe(3);
});

it("shares silk and gold across orders, retains the cap after a refund and reload",()=>{
  const rule={sawmill:{recipe:"braid-cord",target:1}};
  const o={...orders,limit:12,production:rule};
  const t=guild();
  expect(orderPlan(ix,t,{...o,production:{...rule,apothecary:{recipe:"bandages",target:1}}}).batches).toHaveLength(1);
  expect(orderPlan(ix,t,{...o,reserve:489}).batches).toHaveLength(0);
  const paid=runNow(ix,setOrders(ix,t,o));
  expect(paid.gold).toBe(488);
  const back=cancelJob(ix,paid,"sawmill",paid.workshops.sawmill!.queue[0]!.id);
  expect(back.gold).toBe(500);
  expect(back.materials).toEqual(t.materials);
  expect(back.delegation?.production?.sawmill).toBeUndefined();
  const loaded=importSave(ix,exportSave(back,new Date(0)));
  expect(runNow(ix,setOrders(ix,loaded,o)).gold).toBe(500);
});

it("moves urgent work ahead without losing progress or charging twice",()=>{
  const t=runNow(ix,guild());
  t.workshops.blacksmith!.queue[0]!.done=.4;
  const queued=queueJob(ix,t,"blacksmith","iron-sword");
  const next=manualFirst(queued,"blacksmith");
  expect(next.workshops.blacksmith!.queue).toMatchObject([{recipe:"iron-sword"},{done:.4,standingOrder:true}]);
  expect(next.materials).toEqual(queued.materials);
  expect(queued.workshops.blacksmith!.queue[0]!.done).toBe(.4);
  expect(()=>manualFirst(next,"blacksmith")).toThrow();
});

it("rejects wrong benches, invalid targets and all seal recipes",()=>{
  const t=guild();
  const stone=ix.lib.recipes.find(r=>ix.item(r.makes).tags.includes("seal-stone"))!;
  for(const [id,recipe,target] of [["blacksmith","planks",1],["sawmill","planks",100],[stone.workshop,stone.id,1]] as const)
    expect(()=>setOrders(ix,t,{...orders,production:{[id]:{recipe,target}}})).toThrow();
});

it("returns a displaced smith to the repaired bench unless already reassigned",()=>{
  const t=guild(),key="workshop:blacksmith";
  t.workshops.blacksmith!.workers=[];
  t.folk.count=1;
  t.folk.jobs[key]=1;
  settleResidents(ix,t);
  const smith=t.folk.residents![0]!;
  expect(smith.job).toBe(key);
  t.damaged.push("blacksmith");
  releaseCover(ix,t);
  expect(t.folk.residents![0]!.job).toBeUndefined();
  const copy=importSave(ix,exportSave(t,new Date(0)));
  copy.damaged=[];
  releaseCover(ix,copy);
  releaseCover(ix,copy);
  expect(copy.folk.jobs[key]).toBe(1);
  expect(copy.folk.residents![0]!.job).toBe(key);
  t.damaged=[];
  t.folk.jobs["post:salvage"]=1;
  t.folk.residents![0]!.job="post:salvage";
  releaseCover(ix,t);
  expect(t.folk.jobs[key]).toBeUndefined();
});
