import { Gateway } from "../ui/town/Hearthstone";
import { storyStep } from "./town/progression";
import { expect,it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { heroNames,library } from "../content";
import { indexLibrary } from "./library";
import { guildNight } from "./pressure";
import { autoStart,newTown,launchAndWait,raiseGateway,mendGateway,saveParty } from "./town";
import { gatewaysNow,gatewayParts,queueGatewayParts,forecastHorizon,gatewayAlert } from "./town/gateways";
import { exportSave,importSave } from "./save";
import { noteShards,cantChallenge } from "./town/shards";
import { sameOrders } from "./town/parties";
import { blessings } from "./town/renown";
import { StoryLedger } from "../ui/tutorial/StoryLedger";
import { foremanNotes,shiftBoard } from "./town/story";

const ix=indexLibrary(library);
const guild=(seed=1)=>autoStart(ix,newTown(ix,heroNames,seed));
const gate=(id="diggings")=>({stone:"seal-stone-"+id+"-cleansed",day:100,setting:"shut" as const,level:1,damaged:false,strain:0});

it.each([1,2,3,4,5])("matches observed breaches without intervention, guild %i",seed=>{
  const t=guild(seed);
  const d=t.dungeon;
  d.days=seed%2?100:196;
  d.stones[1]={...gate(),level:seed%2+1,setting:seed===3?"open":"shut"};
  d.stones[2]={...gate("warrens"),setting:seed===5?"trickle":"shut"};
  d.floors[1]!.population=ix.floor(2).capacity+seed;
  d.floors[2]!.population=ix.floor(3).capacity+seed*2;
  const before=structuredClone(d);
  const estimates=gatewaysNow(ix,t);
  expect(d).toEqual(before);
  const breached=new Map<number,number>();
  let model=d;
  for(let i=1;i<=forecastHorizon;i++){
    model=guildNight(ix,model,true).dungeon;
    for(const {floor} of estimates)if(model.stones[floor]?.damaged&&!breached.has(floor))breached.set(floor,i);
  }
  expect(breached.size).toBeGreaterThan(0);
  for(const g of estimates)expect(g.days).toBe(breached.get(g.floor)??Infinity);
  d.stones[1].damaged=true;
  expect(gatewaysNow(ix,t)[0]?.alert).toBe("Breached");
  expect(gatewayAlert(25,false,false,2)).toBe("Urgent");
});

it("counts only completed scouting and qualifying hunts, remembers tracks and enforces readiness",()=>{
  const t=guild();
  const id="diggings-bearer";
  const r=launchAndWait(ix,t,heroNames).lastTrip!.result;
  const scout={...r,shards:[],deepestFloor:1,outcome:"returned" as const,orders:{...r.orders,targetFloor:1,mission:"scout" as const}};
  noteShards(ix,t,{...scout,outcome:"retreated"},true);
  noteShards(ix,t,{...scout,orders:{...scout.orders,rescue:"lost"}},true);
  expect(t.shards[id]?.tracks).toBeUndefined();
  noteShards(ix,t,scout,true);
  noteShards(ix,t,{...scout,orders:{...scout.orders,mission:undefined,clearPercent:50}},true);
  expect(t.shards[id]?.tracks).toBe(2);
  const order={...t.orders,targetFloor:1,bearer:id};
  expect(cantChallenge(ix,t,order)).toContain("mapped");
  noteShards(ix,t,scout,true);
  const u=importSave(ix,exportSave(t,new Date(0)));
  expect(u.shards[id]?.tracks).toBe(3);
  expect(cantChallenge(ix,u,order)).toContain("14");
  for(const h of u.roster)h.level=8;
  expect(cantChallenge(ix,u,order)).toBeUndefined();
  expect(sameOrders(u.orders,order)).toBe(false);
  expect(saveParty(ix,{...u,orders:order},0).parties[0]?.orders.bearer).toBeUndefined();
});

it("queues missing repair parts once and keeps the story through mending and raising",()=>{
  const t=guild();
  t.day=120;
  t.gold=2000;
  t.firstShift=t.roster.slice(0,1).map(({name,id})=>({name,id}));
  t.dungeon.stones[1]={...gate(),damaged:true,crew:[t.roster[0]!.name],reported:101};
  t.dungeon.stones[2]=gate("warrens");
  expect(blessings(ix,t)).toHaveLength(1);
  for(const job of gatewayParts(ix,t,1)!.jobs){
    t.buildings[job.workshop]=1;
    for(const id of Object.keys(job.materials))t.materials[id]=100;
  }
  const htmlBefore=renderToStaticMarkup(createElement(Gateway,{town:t,act:()=>{},floor:1}));
  expect(htmlBefore).toContain("Queue missing parts");
  expect(htmlBefore).toContain("Blacksmith staffing");
  const queued=queueGatewayParts(ix,t,1);
  expect(gatewayParts(ix,queued,1)?.jobs).toHaveLength(0);
  expect(()=>queueGatewayParts(ix,queued,1)).toThrow();
  expect(queued.dungeon.stones[1]?.damaged).toBe(true);
  Object.assign(t.materials,{planks:50,"iron-bands":50});
  const u=raiseGateway(ix,mendGateway(ix,t,1),1);
  expect(new Set(blessings(ix,u).map(b=>b.way.blessing.name)).size).toBe(2);
  const loaded=importSave(ix,exportSave(u,new Date(0)));
  const html=renderToStaticMarkup(createElement(StoryLedger,{town:loaded,close:()=>{}}));
  expect(html).toContain("Mended on day 120");
  expect(html).toContain("Raised on day 120");
  expect(shiftBoard(loaded).join(" ")).toContain("brass nail");
  expect(foremanNotes(loaded)[0]?.text).toContain("First repair");
});

it("guides a partial, unseen variant to the field before suggesting a desk",()=>{
  const t=guild();
  t.buildings.library=1;
  t.materials["shard-diggings"]=2;
  t.shards["diggings-bearer"]={found:1};
  t.shards["diggings-cache"]={found:1};
  t.research.monsters["spider-matriarch"]=1;
  expect(storyStep(ix,t).text).toContain("The Warrens");
  t.records[t.roster[0]!.id]!.seen.push("spider-matriarch");
  expect(storyStep(ix,t).text).toContain("Study Spider Matriarch");
});
