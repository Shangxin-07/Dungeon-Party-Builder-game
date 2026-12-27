// Extend the Act Two test's six-hero fixture. Count every departure, including
// parties that turn back before the boss, and report the conditional win rate.
import assert from "node:assert/strict";
import {heroNames,library} from "../src/content";
import {careers} from "../src/content/classes/careers";
import {addNewFloors,newDungeon} from "../src/sim/dungeon";
import {DEFAULT_ORDERS,runExpedition} from "../src/sim/expedition";
import {createStarterParty,heroSheet} from "../src/sim/hero";
import {chooseClass,gainXp,spendLevelUp,xpForLevel} from "../src/sim/levels";
import {indexLibrary} from "../src/sim/library";
import {createRng} from "../src/sim/rng";
import {gearId,stateFor} from "../src/sim/equipment";

const ix=indexLibrary(library);
const trials=Number(process.argv[2]??50);
assert(Number.isSafeInteger(trials)&&trials>0);
const dungeon=newDungeon(ix);
dungeon.hearts.hearthstone={reached:1,shut:{day:1,by:"Test"}};
addNewFloors(ix,dungeon);
const lineup=["fighter","fighter","cleric","mage","scout","cleric"];

function crew(seed:number,level:number,build:string){
  const rng=createRng(seed);
  const heroes=createStarterParty(ix,heroNames,rng,lineup);
  for(const h of heroes){
    const branch=careers.find(c=>c.requires?.classLevels?.[h.classId]);
    const specialise=build==="specialists"||build===branch?.id;
    gainXp(ix,h,xpForLevel(ix,level)-h.xp,rng);
    while(h.levelUps.length){
      const up=h.levelUps[0]!;
      const id=specialise&&up.level>10?branch!.id:h.classId;
      if(!up.classId)chooseClass(ix,h,id,rng,()=>true);
      assert.equal(up.classId,id);
      spendLevelUp(ix,h,up.offers[0],up.freeStat?"END":undefined,rng,()=>true);
    }
    if(build==="decorated")h.distinctions=(["survivor","rescue","undead"] as const)
      .map(id=>({id,day:1,deed:"Test"}));
    if(build==="masterwork"){
      h.equipment.weapon=gearId({...stateFor(ix.item(h.equipment.weapon!)),quality:4});
    }
    const sheet=heroSheet(ix,h);
    h.hp=sheet.derived.maxHp;
    h.mana=sheet.derived.mana;
  }
  return heroes;
}

console.log("Level Build Sent Reached Shut CleanWins Shut/Reached");
for(const level of [12,14]){
  for(const build of ["base","decorated","masterwork",...careers.map(c=>c.id),"specialists"]){
    let reached=0,won=0,clean=0;
    for(let seed=1;seed<=trials;seed++){
      const r=runExpedition(ix,crew(seed,level,build),
        {...DEFAULT_ORDERS,targetFloor:7,core:true},seed,dungeon.floors);
      if(!r.core)continue;
      assert.equal(r.core.heart,"coalstone");
      reached++;
      if(r.core.shut){
        won++;
        if(!r.party.some(h=>h.condition==="dead"))clean++;
      }
    }
    console.log(level,build,trials,reached,won,clean,reached?(100*won/reached).toFixed(1)+"%":"-");
  }
}
