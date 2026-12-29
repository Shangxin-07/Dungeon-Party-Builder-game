// Controlled departures isolate kit, experience and numbers from the campaign bot.
import assert from "node:assert/strict";
import {library,heroNames} from "../src/content";
import {STATS} from "../src/content/types";
import {addNewFloors,newDungeon} from "../src/sim/dungeon";
import {gearId,stateFor} from "../src/sim/equipment";
import {DEFAULT_ORDERS,runExpedition} from "../src/sim/expedition";
import {createHero,heroSheet} from "../src/sim/hero";
import {majorFights} from "../src/sim/majorFights";
import {partyCommand} from "../src/sim/leadership";
import {chooseClass,gainXp,openClasses,spendLevelUp,xpForLevel} from "../src/sim/levels";
import {indexLibrary} from "../src/sim/library";
import {createRng} from "../src/sim/rng";
import {counts,record} from "./commandTrials";

const ix=indexLibrary(library);
const samples=Number(process.argv[2]??24);
assert(Number.isSafeInteger(samples)&&samples>0);
const jobs=["fighter","cleric","scout","mage"];
const trades=["guardian","hospitaller","dungeon-delver","elementalist"];
function train(seed:number,slot:number,level:number,specialise:boolean,quality:number){
  const rng=createRng(seed*31+slot);
  const job=jobs[slot%4]!,trade=trades[slot%4]!;
  const h=createHero(ix,{id:"hero-"+slot,name:heroNames[slot]!,classId:job},rng);
  h.alignment="neutral";
  h.morale=50;
  for(let n=2;n<=level;n++){
    gainXp(ix,h,xpForLevel(ix,n)-h.xp,rng,()=>true);
    const u=h.levelUps[0]!;
    const target=specialise&&openClasses(ix,h,()=>true).some(o=>o.cls.id===trade)?trade:job;
    if(!u.classId)chooseClass(ix,h,target,rng,()=>true);
    const stat=u.freeStat?[...ix.cls(target).mainStats,...STATS].find(s=>h.stats[s]<30):undefined;
    spendLevelUp(ix,h,u.wants??u.offers[0],stat,rng);
  }
  for(const slot of ["weapon","armor"] as const){
    const id=h.equipment[slot];
    if(id&&quality>1)h.equipment[slot]=gearId({...stateFor(ix.item(id)),quality});
  }
  const d=heroSheet(ix,h).derived;
  h.hp=d.maxHp;
  h.mana=d.mana;
  return h;
}

const isolate=process.argv[3]==="careers";
console.log("floor,size,level,quality,path,specialists,over,sent,reached,shut,intact,deathTrips,desertions,guardianRounds,guardianDeaths");
for(const floor of isolate?[7]:[5,7,10]){
  const dungeon=newDungeon(ix);
  for(const heart of library.hearts)if(heart.floor<floor){
    dungeon.hearts[heart.id]={reached:1,shut:{day:1,by:"Review"}};
    addNewFloors(ix,dungeon);
  }
  const veteran=floor===5?11:floor===7?14:17;
  const cases: [number,number,number,string][] = isolate?
    ["base",...jobs,"all"].map(path=>[6,veteran,2,path]):[
    [6,veteran,2,"base"],[6,veteran,2,"all"],[8,veteran,2,"base"],[8,veteran,4,"base"],
    [12,veteran,2,"base"],[12,veteran,1,"base"],[12,6,1,"base"],[12,6,4,"base"],
  ];
  for(const [size,level,quality,path] of cases){
    const row=counts();
    let over=0,trained=0,rounds=0,deaths=0;
    for(let i=1;i<=samples;i++){
      const seed=7919*i+floor;
      const crew=Array.from({length:size},(_,slot)=>train(seed,slot,level,path==="all"||path===jobs[slot%4],quality));
      trained+=crew.filter(h=>trades.some(id=>h.classes[id])).length;
      // Give even the shortcut arms an experienced captain to favour the bypass.
      const captain=partyCommand(ix,crew).leader!;
      captain.lead={trips:25,courses:2,points:30,streak:0,traits:[]};
      const {desert,disobey,over:excess}=partyCommand(ix,crew,captain.id);
      if(excess)over++;
      const result=runExpedition(ix,crew,{...DEFAULT_ORDERS,targetFloor:floor,core:true,formation:"line"},
        seed,dungeon.floors,{lift:Math.min(5,floor-1),leader:{id:captain.id,desert,disobey}});
      const guardian=majorFights(ix,result.log).find(f=>f.kind==="guardian"&&f.floor===floor);
      rounds+=guardian?.rounds??0;
      deaths+=guardian?.deaths??0;
      record(row,result,size);
    }
    assert.equal(row.sent,samples);
    assert(row.intact<=row.shut&&row.shut<=row.reached);
    console.log([floor,size,level,quality,path,trained,over,row.sent,row.reached,row.shut,row.intact,row.deathTrips,row.desertionTrips,rounds,deaths].join(","));
  }
}
