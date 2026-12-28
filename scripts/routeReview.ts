import assert from "node:assert/strict";
import {library} from "../src/content";
import {indexLibrary} from "../src/sim/library";
import {createRng} from "../src/sim/rng";
import {addNewFloors,newDungeon} from "../src/sim/dungeon";
import {DEFAULT_ORDERS,runExpedition,tripDays,type StandingOrders} from "../src/sim/expedition";
import {fieldOutcome,jobs} from "../src/sim/expedition/objectives";
import {frontier} from "../src/sim/frontier";
import {fatigueCost} from "../src/sim/fatigue";
import {usualHours} from "../src/sim/town/read";
import {frontierCrew} from "./frontierCrew";

const ix=indexLibrary(library);
const cargo=process.argv.includes("--cargo");
const offset=Number(process.argv[4]??0);
assert(Number.isSafeInteger(offset)&&offset>=0);
const samples=Number(process.argv[2]??30);
assert(Number.isSafeInteger(samples)&&samples>0);
const floors=process.argv[3]?.split(",").map(Number)??[1,3,5,7,10];
const mean=(a:number[])=>a.length?(a.reduce((x,y)=>x+y,0)/a.length).toFixed(1):"";
const percentile=(a:number[],p:number)=>a.slice().sort((x,y)=>x-y)[Math.ceil(a.length*p)-1]??"";
console.log("floor,cage,job,size,level,sent,home,full,success,deathTrips,early,due,late,p10,p50,p90,inside,overdue,meanHours,meanFatigue"+(cargo?",meanSaleValue,ore,bands,silver":""));
for(const floor of floors){
  const d=newDungeon(ix);
  for(const h of library.hearts)if(h.floor<floor){
    d.hearts[h.id]={reached:1,shut:{day:1,by:"Review"}};
    addNewFloors(ix,d);
  }
  const size=frontier(floor).size,level=floor+2;
  for(let lift=0;lift<=Math.min(floor,5);lift++)for(const job of ["delve","survey",...jobs] as const){
    const orders:StandingOrders={...DEFAULT_ORDERS,targetFloor:floor,
      ...(job==="survey"?{mission:"scout"}:job==="delve"?{}:{objective:job})};
    const estimate=(rooms:"few"|"typical"|"many")=>tripDays(library.time.startHour,usualHours(ix,orders,lift,undefined,false,rooms));
    const early=estimate("few"),due=estimate("typical"),late=estimate("many");
    let home=0,success=0,deaths=0;
    const values:number[]=[];
    let ore=0,bands=0,silver=0;
    const days:number[]=[],hours:number[]=[],fatigue:number[]=[];
    for(let i=1;i<=samples;i++){
      const seed=(i+offset)*7919+floor;
      const crew=frontierCrew(ix,createRng(seed),size,level,"new",floor);
      for(const h of crew){h.alignment="neutral";h.morale=50;}
      const r=runExpedition(ix,crew,orders,seed,d.floors,{lift,research:{"foremans-shade":2}});
      if(r.party.some(h=>h.condition==="dead")) deaths++;
      if(r.outcome==="returned"||r.outcome==="retreated") home++;
      if(fieldOutcome(r)?.success??(r.outcome==="returned"))success++;
      if(r.outcome!=="returned")continue;
      if(cargo){
        let value=0;
        for(const h of r.haul){
          if(h.item==="iron-ore")ore++;
          if(h.item==="iron-bands")bands++;
          if(h.item==="deep-silver")silver++;
          if(!h.keep && ix.item(h.item).slot!=="material")value+=h.value;
        }
        values.push(value);
      }
      days.push(r.days);
      assert(r.hours!=null);
      hours.push(r.hours);
      fatigue.push(fatigueCost(ix,r).total);
    }
    console.log([floor,lift,job,size,level,samples,home,days.length,success,deaths,early,due,late,
      ...[.1,.5,.9].map(p=>percentile(days,p)),days.filter(x=>x>=early&&x<=late).length,
      days.filter(x=>x>due).length,mean(hours),mean(fatigue),...(cargo?[mean(values),ore,bands,silver]:[])].join(","));
  }
}
