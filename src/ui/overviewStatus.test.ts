import { expect,it } from "vitest";
import { heroNames } from "../content";
import { addParty,autoStart,launchAndWait,newTown,queueJob, type TownState } from "../sim/town";
import { staffPausedBench, reliefWorker } from "../sim/town/workshops";
import { ix } from "./game";
import { crewReadiness,formationRisk,gateWatch,rescueTiming,staffing } from "./town/overviewStatus";
import { buildersWork } from "../sim/town/buildings";
import { buildingPlan, daysToFinish } from "./town/map/activity";
import { haulSale, folkOpenings } from "../sim/town";
import { reportLine } from "./town/casualties";

const guild=()=>autoStart(ix,newTown(ix,heroNames,4));

it("warns about one remaining back-row adventurer without changing the saved crew",()=>{
  const t=guild();
  const crew=t.roster.slice(0,3);
  t.party=crew.map(h=>h.id);
  const filed=addParty(ix,t,"First shift");
  const last={...crew[0]!,row:"back" as const};
  expect(formationRisk([last])).toContain("Solo trip");
  expect(formationRisk([last],true)).toContain("Solo rescue");
  expect(formationRisk([last])).toContain("No front row");
  expect(crewReadiness(ix,filed,0,[last])).toContain("2 absent");
  expect(filed.parties[0]!.heroes).toHaveLength(3);
});

it("updates paused work after the suggested worker takes over",()=>{
  const t=guild();
  t.buildings.blacksmith=1;
  t.materials["iron-ore"]=2;
  const paused=queueJob(ix,t,"blacksmith","iron-bands");
  const shop=(state:TownState)=>staffing(ix,state).shops.find(s=>s.id==="blacksmith")!;
  expect(shop(paused).paused).toBe(true);
  const cover=reliefWorker(ix,paused,"blacksmith")!;
  expect(shop(paused).status).toContain(cover.spare.name);
  expect(shop(staffPausedBench(ix,paused,"blacksmith",cover.job,cover.spare.id)).paused).toBe(false);
});

it("prioritises a breach above a healthy upper seal",()=>{
  const t=guild();
  const gate={stone:"seal-stone-diggings-cleansed",day:1,setting:"shut" as const,level:1,damaged:false,strain:0};
  t.dungeon.stones[1]=gate;
  t.dungeon.stones[2]={...gate,stone:"seal-stone-warrens-cleansed",damaged:true};
  expect(gateWatch(ix,t).map(g=>g.floor)).toEqual([2,1]);
});

it("uses the first rescue deadline and protects unknown sites",()=>{
  const t=guild();
  const site={id:"s",day:1,floor:3,room:1,bodies:[],items:[],trapped:[
    {hero:t.roster[0]!,until:t.day+4},{hero:t.roster[1]!,until:t.day+1}]};
  expect(rescueTiming(t,{...site,outing:"hidden"})).toBeUndefined();
  expect(rescueTiming(t,{...site,unknown:true})).toBeUndefined();
  expect(rescueTiming(t,site)?.late).toBe(true);
  t.buildings["mine-cage"]=2;
  expect(rescueTiming(t,site)?.text).toContain(t.roster[1]!.name);
  expect(rescueTiming(t,site)?.late).toBe(false);
});

it("keeps the expedition result out of a partial account",()=>{
  const trip=launchAndWait(ix,guild(),heroNames).lastTrip!;
  expect(reportLine({...trip,account:{by:"Wren",floor:1,room:2}})).toBe("Partial account · Wren left on floor 1");
});

it("only reports a rescue if the search party also made it home",()=>{
  const t=launchAndWait(ix,guild(),heroNames);
  const trip=t.trips[0]!;
  trip.result.rescued=[{...t.roster[0]!,name:"Edwin"}];
  trip.rescuedCivilian="Una";
  trip.result.outcome="returned";
  expect(reportLine(trip)).toContain("Rescued · Edwin, Una · Brought home by "+trip.result.party[0]!.name);
  expect(reportLine({...trip,account:{by:"Wren",floor:1,room:2}})).not.toContain("Una");
  for(const outcome of ["wiped","holed","retreated","returned"] as const){
    trip.result.outcome=outcome;
    expect(reportLine(trip).includes("Rescued")).toBe(outcome==="retreated"||outcome==="returned");
  }
});

it("uses each report’s own chosen sales and deducts shares once",()=>{
  const t=launchAndWait(ix,guild(),heroNames);
  const trip=t.lastTrip!;
  trip.coins=0;
  trip.result.gifts=[];
  trip.shares={one:5};
  trip.receipts={pending:["mine"],sales:3};
  const item={id:"mine",from:"A",day:1,item:"chainmail",value:60,estimate:60};
  t.haul=[item,{...item,id:"other"}];
  expect(reportLine(trip,t,{mine:"sell"})).toContain("Est. +"+(haulSale(ix,t,item)-2)+" gold");
  expect(reportLine(trip,t,{mine:"keep"})).toContain("Est. -2 gold");
  trip.receipts={pending:[],sales:9};
  expect(reportLine(trip,t)).toMatch(/ · \+4 gold after shares$/);
  expect(reportLine({...trip,held:1,receipts:undefined},t)).toContain("unknown");
});

it("projects the Mine Cage finish with helpers shared by older jobs",()=>{
  const t=guild();
  t.construction=[{building:"library",level:1,daysLeft:3,started:t.day,helped:0.6}];
  const plan=buildingPlan(ix,t,"mine-cage");
  const cage={building:"mine-cage",level:1,daysLeft:plan.next!.days,started:t.day};
  t.construction.push(cage);
  expect(daysToFinish(ix,t,cage)).toBe(plan.duration);
  let elapsed=0;
  while(t.construction.includes(cage)&&elapsed<=cage.started+plan.next!.days){
    buildersWork(ix,t,new Set());
    elapsed++;
  }
  expect(elapsed).toBe(plan.duration);
  expect(t.buildings["mine-cage"]).toBe(1);
});

it("counts bench vacancies only when there is work for settlers",()=>{
  const t=guild();
  const posts=folkOpenings(ix,t);
  t.buildings.blacksmith=1;
  expect(folkOpenings(ix,t)).toBe(posts);
  t.workshops.blacksmith={workers:[],queue:[{id:"j1",recipe:"iron-bands",done:0}]};
  expect(folkOpenings(ix,t)).toBeGreaterThan(posts);
});
