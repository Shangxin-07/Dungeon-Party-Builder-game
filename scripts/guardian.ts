// node --import tsx scripts/guardian.ts 100
import {heroNames,library} from "../src/content";
import {newDungeon} from "../src/sim/dungeon";
import {DEFAULT_ORDERS,runExpedition} from "../src/sim/expedition";
import {createStarterParty,heroSheet,type Hero} from "../src/sim/hero";
import {chooseClass,gainXp,spendLevelUp,xpForLevel} from "../src/sim/levels";
import {indexLibrary} from "../src/sim/library";
import {createRng} from "../src/sim/rng";
import {forgeable,stateFor,gearId} from "../src/sim/equipment";

const baseline=process.argv.includes("--baseline");
const ix=indexLibrary(baseline ? {...library, hearts:library.hearts.map(h=>h.id==="hearthstone" ? {...h,escort:0.5} : h)} : library);
/** A party of `classes` at this level, healed up. */
function party(level: number, seed: number, classes: string[], quality: number): Hero[] {
  const rng = createRng(seed);
  const heroes = createStarterParty(ix, heroNames, rng, classes);
  const stats = ["END", "STR", "DEX", "WIL", "INT", "PER", "CHA"] as const;
  for (const h of heroes) {
    gainXp(ix, h, xpForLevel(ix, level) - h.xp, rng);
    while (h.levelUps.length) {
      const up = h.levelUps[0]!;
      if (!up.classId) chooseClass(ix, h, h.classId, rng);
      const free = up.freeStat
        ? stats.find((s) => {
            try {
              spendLevelUp(ix, structuredClone(h), up.offers[0], s, createRng(1));
              return true;
            } catch {
              return false;
            }
          })
        : undefined;
      spendLevelUp(ix, h, up.offers[0], free, rng);
    }
    for(const slot of ["weapon","armor"] as const){
      const item=h.equipment[slot];
      if(item && forgeable(ix.item(item))) h.equipment[slot]=gearId({...stateFor(ix.item(item)),quality});
    }
    const sheet = heroSheet(ix, h);
    h.hp = sheet.derived.maxHp;
    h.mana = sheet.derived.mana;
  }
  return heroes;
}


const trials=Number(process.argv[2]??100);
const classes=["fighter","cleric","mage","scout","fighter","cleric","mage","fighter"];
const floors=newDungeon(ix).floors;
// The first four stones require Studied knowledge of each Library shard source.
const research = Object.fromEntries(library.shards.filter(s=>s.floor<5).flatMap(s=>
  s.shards.flatMap(q=>q.kind==="library" ? q.monsters.map(id=>[id,2]) : [])));
const cases = [
  [4,9,2,false],[5,9,2,false],[6,9,2,false],[8,9,2,false],
  [8,11,3,false],[5,8,1,false],[8,9,1,false],[6,9,2,true],[8,9,2,true],
] as const;
console.log("size level quality scoutSwap trials reached shut cleanWins");
for (const [size,level,quality,swap] of cases) {
  const lineup = classes.slice(0,size);
  if (swap) lineup[5] = "scout";
  let reached = 0, won = 0, clean = 0;
  for (let seed=1; seed<=trials; seed++) {
    const heroes = party(level,seed,lineup,quality);
    const r = runExpedition(ix,heroes,{...DEFAULT_ORDERS,targetFloor:5,core:true},seed,floors,{research});
    if (!r.core) continue;
    reached++;
    if (r.core.shut) {
      won++;
      if (!r.party.some(h=>h.condition==="dead")) clean++;
    }
  }
  console.log([size,level,quality,swap,trials,reached,won,clean].join(" "));
}
