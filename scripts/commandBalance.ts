// Each seed trains one roster. All sizes take prefixes of it. Command budgets
// change through the rules table so neither combat stats nor perks change.
import assert from "node:assert/strict";
import { heroNames, library } from "../src/content";
import { addNewFloors, newDungeon } from "../src/sim/dungeon";
import { DEFAULT_ORDERS, runExpedition, type ExpeditionResult } from "../src/sim/expedition";
import { createStarterParty, heroSheet } from "../src/sim/hero";
import { partyCommand } from "../src/sim/leadership";
import { Expedition } from "../src/sim/expedition/run";
import { runCombat } from "../src/sim/combat";
import { crewTactics } from "../src/sim/crewTactics";
import { chooseClass, gainXp, spendLevelUp, xpForLevel } from "../src/sim/levels";
import { indexLibrary } from "../src/sim/library";
import { createRng } from "../src/sim/rng";
import { counts, record, risk } from "./commandTrials";

const trials = Number(process.argv[2] ?? 50);
const floor = Number(process.argv[3] ?? 5);
assert(Number.isSafeInteger(trials) && trials > 0, "Supply a positive seed count");
assert(floor === 5 || floor === 7, "Choose floor 5 or 7");
const level = floor === 5 ? 9 : 12;
const ix = indexLibrary(library);
const dungeon = newDungeon(ix);
if (floor === 7) {
  dungeon.hearts.hearthstone = { reached: 1, shut: { day: 1, by: "Test" } };
  addNewFloors(ix, dungeon);
}
const lineup = ["fighter","cleric","mage","scout","fighter","cleric","mage","scout","fighter","mage"];
function train(seed: number) {
  const rng = createRng(seed);
  const heroes = createStarterParty(ix, heroNames, rng, lineup);
  for (const h of heroes) {
    gainXp(ix, h, xpForLevel(ix, level) - h.xp, rng);
    while (h.levelUps.length) {
      const up = h.levelUps[0]!;
      if (!up.classId) chooseClass(ix, h, h.classId, rng);
      spendLevelUp(ix, h, up.offers[0], up.freeStat ? "END" : undefined, rng);
    }
    const sheet = heroSheet(ix,h).derived;
    h.hp = sheet.maxHp;
    h.mana = sheet.mana;
    h.morale = 50;
  }
  return heroes;
}

const sizes = [4, 6, 8, 10];
// Keep generated alignments for this separate access check. Nobody has led a trip.
if (process.argv.includes("--rosters")) {
  const crews = Array.from({length:trials}, (_,i) => train(i+1));
  const limits = [8, 9, 10, 11, 12, 13, 14];
  console.log(["level","size","crews","naturalFits","anyFits","meanNaturalLimit","meanNaturalUse",
    ...limits.map(n=>"naturalFitsAt"+n)].join(","));
  for (const size of sizes) {
    const fits = limits.map(() => 0);
    let naturalFits=0, anyFits=0, capacity=0, used=0;
    for (const roster of crews) {
      const party=roster.slice(0,size);
      const natural=partyCommand(ix,party);
      capacity+=natural.command;
      used+=natural.used;
      limits.forEach((limit,i) => { if (natural.used <= limit) fits[i]++; });
      if (!natural.over) naturalFits++;
      if (party.some(h=>!partyCommand(ix,party,h.id).over)) anyFits++;
    }
    console.log([level,size,trials,naturalFits,anyFits,(capacity/trials).toFixed(2),(used/trials).toFixed(2),...fits].join(","));
  }
} else if (process.argv.includes("--archers")) {
  compareArchers();
} else if (process.argv.includes("--cohesion")) {
  compareCohesion();
} else if (process.argv.includes("--succession")) {
  compareSuccession();
} else if (process.argv.includes("--veterans")) {
  compareVeterans();
} else {
  compare();
}

function compare() {
  const budgets = [6, 8, 9, 18].map(command => indexLibrary({
    ...library, leadership: { ...library.leadership, command: [{ from: 0, command }] },
  }));
  const profiles = ["neutral", "evil", "adjacent", "opposite"];
  const rows = new Map<string, ReturnType<typeof counts>>();
  for (let seed = 1; seed <= trials; seed++) {
    const roster = train(seed);
    for (const size of sizes) {
      for (const profile of profiles) {
        const party = roster.slice(0, size).map((h,i) => ({
          ...h, alignment: profile === "evil" || (profile !== "neutral" && i % 2) ? "evil" :
            profile === "opposite" ? "good" : "neutral",
        }));
        // Once the crew fits, a larger limit produces identical orders and risks.
        let safe: ExpeditionResult | undefined;
        for (const rules of budgets) {
          const c = partyCommand(rules, party, party[0]!.id);
          const key = [floor, size, profile, c.command, c.used, c.over, (risk(c)*100).toFixed(1)].join(",");
          const row = rows.get(key) ?? counts();
          rows.set(key, row);
          const result: ExpeditionResult = safe ?? runExpedition(ix, party, { ...DEFAULT_ORDERS, targetFloor: floor, core: true },
            seed, dungeon.floors, { leader: { id: c.leader!.id, disobey: c.disobey, desert: c.desert } });
          if (!c.over) {
            assert(!result.deserters?.length && !result.disobeyed);
            safe = result;
          }
          record(row, result, size);
        }
      }
    }
  }
  console.log(["floor","size","profile","limit","used","over","riskPct", ...Object.keys(counts())].join(","));
  for (const [key,row] of rows) {
    assert.equal(row.returned + row.retreated + row.holed + row.wiped, trials);
    console.log([key, ...Object.values(row)].join(","));
  }
}

// Hold the leader's underlying Leadership at the top tier. Only the command
// calculation sees the synthetic training record, leaving the fighters identical.
function compareVeterans() {
  const stages = [
    {name:"capped", trips:0, courses:0},
    {name:"practised", trips:10, courses:0},
    {name:"drilled", trips:25, courses:2},
    {name:"discount", trips:10, courses:0},
    {name:"exceptional", trips:25, courses:2},
  ];
  const discount = indexLibrary({...library, leadership:{...library.leadership,
    alignCost:library.leadership.alignCost.map(n=>Math.max(1,n-0.5))}});
  const rows = new Map<string, ReturnType<typeof counts>>();
  for (let seed=1; seed<=trials; seed++) {
    const roster = train(seed);
    for (const size of [8,10]) {
      const party = roster.slice(0,size).map((h,i)=>({...h,alignment:i%2?"evil":"neutral"}));
      let safe: ExpeditionResult | undefined;
      for (const stage of stages) {
        const lead=structuredClone(party[0]!);
        lead.lead={trips:stage.trips, points:100, streak:0, courses:stage.courses, traits:[]};
        lead.perks=lead.perks.filter(id=>!library.leadership.commandPerks.includes(id));
        if(stage.name==="exceptional"){
          lead.perks.push("watch-captain-1");
          lead.lead.traits.push({id:"inspiring",day:1,party:"Test"});
        }
        const c=partyCommand(stage.name==="discount"?discount:ix,[lead,...party.slice(1)],lead.id);
        const key=[floor,size,stage.name,c.used,c.command].join(",");
        const row=rows.get(key)??counts();
        rows.set(key,row);
        const result: ExpeditionResult = (!c.over && safe) || runExpedition(ix,party,
          {...DEFAULT_ORDERS,targetFloor:floor,core:true},seed,dungeon.floors,
          {leader:{id:lead.id,disobey:c.disobey,desert:c.desert}});
        if (!c.over) safe=result;
        record(row,result,size);
      }
    }
  }
  console.log(["floor","size","stage","used","limit",...Object.keys(counts())].join(","));
  for(const [key,row] of rows) console.log([key,...Object.values(row)].join(","));
}

// Controlled stress test. Every crew loses the same captain to a hazard
// before its first room. The final control clears Doubted on the same deputy.
function compareSuccession() {
  class Drill extends Expedition {
    start() {
      this.hurt(this.party[0]!, 9999, "crushing");
      return this.run();
    }
  }
  const rows = new Map<string,ReturnType<typeof counts> & {unruly:number; furtherFalls:number}>();
  for (let seed=1; seed<=trials; seed++) {
    const party=train(seed).slice(0,8);
    for (const [i,h] of party.entries()) {
      h.alignment=i%2 ? "evil" : "neutral";
      if(i<3) h.lead={trips:25,points:100,courses:2,streak:0,
        traits:i===2?[{id:"doubted",day:1,party:"A",left:3}]:[]};
    }
    const captain=party[0]!.id;
    const cmd=partyCommand(ix,party,captain);
    for (const policy of ["automatic","veteran","doubted","cleared"]) {
      const deputy=policy==="automatic" ? undefined : party[policy==="veteran" ? 1 : 2]!.id;
      const crew=structuredClone(party);
      if (policy==="cleared") crew[2]!.lead!.traits=[];
      const result=new Drill(ix,crew,{...DEFAULT_ORDERS,targetFloor:floor,core:true},
        createRng(seed),dungeon.floors,{leader:{id:captain,deputy,disobey:cmd.disobey,desert:cmd.desert}},seed).start();
      const changes=result.log.flatMap(e=>e.handover??[]);
      assert(changes.length && changes[0]!.from===captain);
      if (deputy) assert.equal(changes[0]!.to,deputy);
      const row=rows.get(policy)??{unruly:0,furtherFalls:0,...counts()};
      if(changes[0]!.unrest) row.unruly++;
      if(changes.length>1) row.furtherFalls++;
      record(row,result,party.length);
      rows.set(policy,row);
    }
  }
  console.table(Object.fromEntries(rows));
}

// Keep combatants, captain, alignments and seed fixed. Only the orders and
// number of established crew members change. No familiarity discount.
function compareCohesion() {
  const rows=new Map<string, ReturnType<typeof counts>>();
  for(let seed=1; seed<=trials; seed++) {
    const party=train(seed).slice(0,8);
    party.forEach((h,i)=>{h.alignment=i%2?"evil":"neutral";});
    const captain=party[0]!;
    captain.lead={trips:25,points:100,courses:2,streak:0,traits:[]};
    const c=partyCommand(ix,party,captain.id);
    assert(!c.over);
    const leader={id:captain.id,desert:c.desert,disobey:c.disobey};
    for(const [formation,signal,regulars] of [
      [undefined,undefined,0],["line",undefined,0],["loose",undefined,0],
      ["line","mark",4],["line","mark",7],["line","mark",8],
      ["loose","quick",7],["loose","quick",8],
    ] as const) {
      const familiar=party.slice(0,regulars).map(h=>h.id);
      const familiarity=Object.fromEntries(party.map(h=>[h.id,
        familiar.includes(h.id)?familiar.filter(id=>id!==h.id):[]]));
      const result=runExpedition(ix,party,{...DEFAULT_ORDERS,targetFloor:floor,core:true,formation,signal},
        seed,dungeon.floors,{leader,familiarity});
      const key=[floor,formation??"standard",signal??"none",regulars].join(",");
      const row=rows.get(key)??counts();
      record(row,result,party.length);
      rows.set(key,row);
    }
  }
  console.log(["floor","formation","signal","regulars",...Object.keys(counts())].join(","));
  for(const [key,row] of rows) console.log([key,...Object.values(row)].join(","));
}

// Isolate the first attack against a back-row leader. Later hits consume
// different random rolls once a shot misses, so exclude those.
function compareArchers() {
  const party=createStarterParty(ix,heroNames,createRng(1),lineup.slice(0,4));
  const leader=party.find(h=>h.row==="back")!.id;
  for(const formation of [undefined,"loose"] as const) {
    let shots=0, misses=0;
    const {effects}=crewTactics(party,{...DEFAULT_ORDERS,formation},{});
    for(let seed=1; seed<=trials; seed++) {
      const r=runCombat(ix,party,["goblin-archer","goblin-archer"],{seed,leader,bonds:effects});
      const target=r.fighters.find(f=>f.heroId===leader)!.uid;
      const shot=r.log.find(e=>e.target===target && (e.kind==="hit" || e.kind==="miss"));
      if(shot) shots++;
      if(shot?.kind==="miss") misses++;
    }
    console.log(formation??"standard",{shots,misses});
  }
}
