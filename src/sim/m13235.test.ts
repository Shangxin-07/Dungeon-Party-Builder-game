import {expect,it} from "vitest";
import {library,heroNames} from "../content";
import {frontierCrew} from "../../scripts/frontierCrew";
import {indexLibrary} from "./library";
import {createRng} from "./rng";
import {runCombat} from "./combat";
import {bossMoves,resolveMove} from "./combat/bossMoves";
import {autoStart,newTown} from "./town";
import {chooseLegacy,type AfterStone} from "./town/afterStone";
import {legacies} from "./town/heartLegacy";
import {wayEffects} from "./town/core";
import {majorThreat} from "./town/majorThreat";
import {shardPlaces} from "./shards";
import {exportSave,importSave} from "./save";

const ix=indexLibrary(library);
const crew=()=>frontierCrew(ix,createRng(14),6,11,"new",6);

it("shows the counter before a challenge and records the same move in combat",()=>{
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.roster=crew();
  t.party=t.roster.map(h=>h.id);
  const s=[...shardPlaces(ix).values()].find(({source})=>source.kind==="bearer"&&source.monster==="last-warden")!.source;
  if(s.kind!=="bearer")throw new Error("Missing bearer");
  t.orders={...t.orders,bearer:s.id,targetFloor:6,formation:"line"};
  expect(majorThreat(ix,t)?.notes.join(" ")).toContain("Falling lintel");
  const fight=runCombat(ix,t.roster,["last-warden"],{seed:3,expeditionFloor:6,tactics:t.orders,maxRounds:2});
  const hit=fight.log.find(e=>e.bossMove);
  expect(hit?.round).toBe(2);
  expect(hit?.bossMove).toEqual({name:"Falling lintel",countered:true,perTarget:9});
  expect(hit?.groupTargets?.length).toBeGreaterThan(1);
  const heroes=fight.fighters.filter(h=>h.side==="party");
  for(const h of heroes)h.row="back";
  heroes[0]!.row="front";
  expect(resolveMove(bossMoves["last-warden"]!,heroes,t.orders)).toMatchObject({blocked:false,amount:18});
  expect(resolveMove(bossMoves.lightdrinker!,heroes,{formation:"loose"}).blocked).toBe(true);
  heroes[0]!.state="downed";
  expect(resolveMove(bossMoves.lightdrinker!,heroes,{formation:"loose"}).blocked).toBe(false);
});

it("does not add expedition mechanics to arena fights or the opening floors",()=>{
  const fight=runCombat(ix,crew(),["last-warden"],{seed:3});
  expect(fight.log.some(e=>e.bossMove)).toBe(false);
  for(const m of Object.keys(bossMoves))expect(ix.monster(m).id).toBe(m);
  expect(bossMoves.hearthborn).toBeUndefined();
});

it.each(["mended","bound"] as const)("requires a completed %s chapter and keeps a single legacy across reload",way=>{
  const t=autoStart(ix,newTown(ix,heroNames,4));
  const c:AfterStone={way,start:1,secure:34,visits:[],pensions:[],watches:[],entries:[]};
  t.afterStone=c;
  expect(legacies(c)).toEqual([]);
  expect(()=>chooseLegacy(t,"school")).toThrow();
  c.finish=t.day=43;
  const basic=legacies(c);
  c.secure++;
  c.visits.push({hero:"A",person:"B",period:0});
  c.pensions.push("C");
  expect(()=>chooseLegacy(t,way==="bound"?"school":"drills")).toThrow();
  const improved=legacies(c);
  expect(improved.map(l=>l.effect)).toEqual(way==="bound"?
    [{type:"defence",amount:4},{type:"xpPercent",amount:10}]:
    [{type:"housing",amount:3},{type:"recruitPicks",amount:2}]);
  for(const [i,l] of improved.entries()){
    expect(l.effect).not.toEqual(basic[i]!.effect);
    const v=importSave(ix,exportSave(chooseLegacy(t,l.id),new Date(0)));
    expect(wayEffects(ix,v)).toContainEqual(l.effect);
    expect(v.afterStone?.legacy).toBe(l.id);
    expect(()=>chooseLegacy(v,improved[1-i]!.id)).toThrow();
    expect(c.legacy).toBeUndefined();
  }
});

it("a held line drives back a living escort on the grate round only",()=>{
  const fight=runCombat(ix,crew(),["banked-fire","stoker","lamplighter","stoker","lamplighter","stoker"],{
    seed:33,expeditionFloor:7,tactics:{formation:"line"},maxRounds:3,
  });
  expect(fight.log.some(e=>e.round===2&&e.text.includes("drives the escort back"))).toBe(true);
  const enemies=fight.fighters.filter(f=>f.side==="monsters"&&f.monsterId!=="banked-fire").map(f=>f.uid);
  const acted=(round:number)=>fight.log.some(e=>e.round===round&&["action","hit","miss"].includes(e.kind)&&e.actor&&enemies.includes(e.actor));
  expect(acted(2)).toBe(false);
  expect(acted(3)).toBe(true);
});
