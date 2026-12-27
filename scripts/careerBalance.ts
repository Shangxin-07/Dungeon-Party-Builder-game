// Match each build against the same encounters and combat seeds. Keep level-up
// randomness separate for each hero so one new career cannot reroll the crew.
import assert from "node:assert/strict";
import {library} from "../src/content";
import {STATS} from "../src/content/types";
import {runCombat} from "../src/sim/combat";
import {rollEncounter} from "../src/sim/encounter";
import {gearId,stateFor} from "../src/sim/equipment";
import {createHero,heroSheet,type Hero} from "../src/sim/hero";
import {chooseClass,gainXp,spendLevelUp,xpForLevel} from "../src/sim/levels";
import {indexLibrary} from "../src/sim/library";
import {createRng} from "../src/sim/rng";

// Diagnostic only. Remove the opening move without changing growth or perks.
const diagnostic=process.argv.includes("--skip-openers");
const ix=indexLibrary(diagnostic?{...library,classes:library.classes.map(cls=>({
  ...cls,abilities:Object.fromEntries(Object.entries(cls.abilities)
    .filter(([id])=>id!=="close-ranks"&&id!=="dust-cloud"))
}))}:library);
if(diagnostic)console.log("Diagnostic · Close Ranks and Dust Cloud disabled");
const samples=Number(process.argv[2]??100);
assert(Number.isSafeInteger(samples)&&samples>0);
const jobs=["fighter","cleric","mage","scout"];
const specialists=["guardian","hospitaller","elementalist","dungeon-delver"];
const builds=["base",...specialists,"paladin","spellblade","specialists"];
const kits=["battered","common","fine","masterwork"] as const;

function train(seed:number,slot:number,path:string){
  const rng=createRng(seed*31+slot);
  const job=jobs[slot]!;
  const h=createHero(ix,{id:job,name:job,classId:job},rng);
  h.alignment="good";
  // Give the same Fighter the prerequisites for both hybrid routes.
  if(!slot) h.stats={...h.stats,INT:12,WIL:12};
  const second=path==="paladin"?"cleric":path==="spellblade"?"mage":job;
  for(let level=2;level<=15;level++){
    const id=level<=5?job:level<=10?second:path;
    gainXp(ix,h,xpForLevel(ix,level)-h.xp,rng,()=>true);
    const up=h.levelUps[0]!;
    if(!up.classId)chooseClass(ix,h,id,rng,()=>true);
    assert.equal(up.classId,id);
    const stat=[...ix.cls(id).mainStats,...STATS].find(s=>h.stats[s]<30);
    spendLevelUp(ix,h,up.offers[0],up.freeStat?stat:undefined,rng);
  }
  assert.equal(h.classes[path],path===job?15:5);
  return h;
}

function equip(hero:Hero,kit:typeof kits[number]){
  const h=structuredClone(hero);
  const weapon=ix.item(h.equipment.weapon!);
  h.equipment.weapon=gearId({...stateFor(weapon),wear:kit==="battered"?12:0,
    quality:kit==="masterwork"?4:kit==="fine"?2:1});
  const sheet=heroSheet(ix,h).derived;
  h.hp=sheet.maxHp;
  h.mana=sheet.mana;
  return h;
}

for(const floor of [7,9]){
  const results=(diagnostic?["guardian","dungeon-delver","specialists"]:builds).flatMap(build=>kits.map(kit=>({build,kit,wins:0,losses:0,hp:0,rounds:0,fights:0})));
  for(let seed=1;seed<=samples;seed++){
    const rng=createRng(seed*7919+floor);
    const waves=Array.from({length:6},()=>{
      const foes=rollEncounter(ix,floor,rng);
      return {foes,options:{seed:rng.int(1,2**30),level:floor,expeditionFloor:floor,
        research:Object.fromEntries(foes.map(id=>[id,2]))}};
    });
    const trained=new Map<string,Hero>();
    for(const row of results){
      let party=jobs.map((job,i)=>{
        const branch=specialists[i]!;
        const hybrid=!i && ["paladin","spellblade"].includes(row.build);
        const path=hybrid?row.build:row.build===branch||row.build==="specialists"?branch:job;
        if(!trained.has(path))trained.set(path,train(seed,i,path));
        return equip(trained.get(path)!,row.kit);
      });
      const total=(team:Hero[])=>team.reduce((n,h)=>n+h.hp,0);
      const start=total(party);
      let won=true;
      for(const {foes,options} of waves){
        const fight=runCombat(ix,party,foes,options);
        row.fights++;
        row.rounds+=fight.rounds;
        party=fight.party;
        if(fight.winner!=="party"){won=false;break;}
        for(const h of party)if(h.condition==="downed"){h.condition="ok";h.hp=1;}
      }
      if(won){row.wins++;row.hp+=total(party)/start;}
      if(party.some(h=>h.condition==="dead"))row.losses++;
    }
  }
  console.log("Floor",floor,"·",samples,"sequences per cell");
  console.log("Build Kit Clear% AnyDeath% RemainingHP%(clears) Rounds/fight");
  const pct=(n:number)=>(100*n/samples).toFixed(1);
  for(const r of results)console.log(r.build,r.kit,pct(r.wins),pct(r.losses),
    r.wins?(100*r.hp/r.wins).toFixed(1):"-",(r.rounds/r.fights).toFixed(2));
}
