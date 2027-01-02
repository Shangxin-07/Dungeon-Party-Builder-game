import {expect,it} from "vitest";
import {ix} from "../../ui/game";
import {engage,forecast,newSettlement,tickSettlement,validateSettlement,type Mission,type Settlement} from "./diggings";
import {census} from "./community";
import {newRecovery} from "./recovery";
import {makeCamp,openHall} from "./miners";

function guild(){
  const camp=makeCamp(ix,4);
  camp.day=120;
  camp.buildings.palisade=1;
  const town=openHall(ix,camp);
  town.day++;
  return town;
}

function year(s:Settlement){
  const raids:number[]=[];
  for(let month=1;month<=12;month++){
    const {raid}=tickSettlement(s);
    if(raid)raids.push(month);
    validateSettlement(s);
  }
  return raids;
}

it("compares four interventions from the same May checkpoint with a year of inaction",()=>{
  const town=guild(),before=structuredClone(town),start=newSettlement(4);
  expect(start.population).toBe(town.dungeon.floors[0]!.population);
  const branch=(mission?:Mission)=>{
    const s=structuredClone(start);
    if(mission){
      const crew=mission==="negotiate"?town.roster.slice(2,4):town.roster.slice(0,2);
      expect(engage(ix,town,s,crew,mission,"track").reward).toBeGreaterThan(0);
      validateSettlement(s);
    }
    const raids=year(s);
    expect(s.leader).toBe(start.leader);
    return [s.status,s.population,raids];
  };
  // Two migrants and one child in a well-fed year. The cut also costs
  // a hungry departure before a reinforcement reaches the empty post.
  expect(branch()).toEqual(["hostile",31,[2,6,10]]);
  expect(branch("patrol")).toEqual(["hostile",29,[6,10]]);
  expect(branch("supply")).toEqual(["hostile",26,[2,8]]);
  // The fifth defender is a scout drawn from the same settlement.
  expect(branch("assault")).toEqual(["taken",24,[]]);
  expect(branch("negotiate")).toEqual(["passage",31,[]]);
  expect(town).toEqual(before);
});

it("warns in time to intercept and returns surviving raiders without counting them twice",()=>{
  const town=guild(),s=newSettlement(4);
  expect(s.raidIn).toBe(2);
  const warning=tickSettlement(s);
  expect(warning.raid).toBe(false);
  expect(warning.events.join(" ")).toContain(s.leader+" will raid next month");
  const ignored=structuredClone(s);
  expect(tickSettlement(ignored).raid).toBe(true);
  expect(ignored).toMatchObject({raiders:0,population:28,raidIn:4});
  expect(forecast(s,"patrol","track")).toMatch(/2 raiders.*you strike first.*Two months.*Stop this raid/);
  expect(forecast(s,"patrol","tunnel")).not.toContain("strike first");
  const result=engage(ix,town,s,town.roster.slice(0,2),"patrol","track");
  expect(result.events[0]).toMatch(/Ragnhild, Tavish face Goblin, Goblin Archer/);
  expect(s).toMatchObject({guards:4,scouts:2,raiders:0,population:26,intelligence:1});
  expect(tickSettlement(s).raid).toBe(false);
});

it("keeps the raid warning after a wounded crew kills just one raider and retreats",()=>{
  const town=guild(),s=newSettlement(4);
  town.seed=16;
  const crew=town.roster.slice(2,4).map(h=>({...h,hp:1,equipment:{}}));
  const result=engage(ix,town,s,crew,"patrol","tunnel");
  expect(result).toMatchObject({reward:0,injured:crew[0]!.id});
  expect(s).toMatchObject({population:27,raiders:1,raidIn:2});
  validateSettlement(s);
  expect(tickSettlement(s).raid).toBe(false);
  expect(s).toMatchObject({raiders:1,raidIn:1});
  expect(tickSettlement(s).raid).toBe(true);
  expect(s).toMatchObject({raiders:0,population:27});
  validateSettlement(s);
});

it("shares scouts across routes and distinguishes a food shortage from stopped reinforcements",()=>{
  const town=guild(),crew=town.roster.slice(0,2),s=newSettlement(4);
  const tunnel=structuredClone(s);
  expect(forecast(s,"assault","tunnel")).toContain("Ambush with 2 intelligence");
  engage(ix,town,tunnel,crew,"supply","tunnel");
  engage(ix,town,s,crew,"supply","track");
  expect(s).toMatchObject({population:26,scouts:0,food:3,blocked:{track:4,tunnel:0}});
  expect(tunnel).toMatchObject({population:26,scouts:0,food:3,blocked:{track:0,tunnel:4}});
  expect(forecast(s,"assault","tunnel")).toContain("captain is on duty");
  expect(forecast(s,"supply","tunnel")).toContain("Unguarded");
  const both=structuredClone(s);
  engage(ix,town,both,town.roster.slice(2,4),"supply","tunnel");
  expect(both).toMatchObject({population:26,raiders:2,blocked:{track:4,tunnel:4}});
  const old=structuredClone(both);
  expect(engage(ix,town,both,crew,"supply","tunnel").reward).toBe(0);
  expect(both).toEqual(old);
  for(const state of [s,tunnel,both]){
    for(let i=1;i<=4;i++)expect(tickSettlement(state).raid).toBe(i===2);
    expect(state).toMatchObject({population:state===tunnel?26:25,blocked:{track:0,tunnel:0}});
    tickSettlement(state);
  }
  expect(tunnel).toMatchObject({population:26,scouts:2,recovery:{reinforcements:0}});
  expect(s).toMatchObject({population:25,scouts:0,recovery:{departed:1}});
  expect(s.food).toBeLessThan(tunnel.food);
  expect(s.morale).toBeLessThan(tunnel.morale);
});

it("applies actual combat losses on a failed assault while scouts survive to warn the guards",()=>{
  const town=guild(),before=structuredClone(town),crew=town.roster.slice(2,4),s=newSettlement(4);
  expect(forecast(s,"assault","track")).toMatch(/High danger.*4 guards.*Two months.*ends raids/);
  const result=engage(ix,town,s,crew,"assault","track");
  expect(result.reward).toBe(0);
  expect(crew.map(h=>h.id)).toContain(result.injured);
  expect(result.events.join(" ")).toMatch(/Goblin gate captain.*Goblin Archer.*ruined stockade.*scouts warned/);
  expect(s).toMatchObject({defences:0,scouts:2,status:"hostile"});
  expect(s.population).toBe(28-s.community.groups.guards.lost);
  expect(forecast(s,"assault","track")).toContain("4 guards and 2 scouts");
  expect(town).toEqual(before);
  const reloaded:Settlement=JSON.parse(JSON.stringify(s));
  expect(tickSettlement(s)).toEqual(tickSettlement(reloaded));
  expect(s).toEqual(reloaded);
  expect(s.defences).toBe(0);
});

it("lets a refusal change the next negotiation, honours safe passage and never pays it twice",()=>{
  const town=guild(),crew=town.roster.slice(2,4),s=newSettlement(4);
  expect(forecast(s,"negotiate","tunnel")).toMatch(/No combat.*CHA 18\+/);
  const refusal=engage(ix,town,s,crew,"negotiate","tunnel");
  expect(refusal.events.join(" ")).toMatch(/Wren.*CHA 17.*bloody road.*refused/);
  expect(refusal.reward).toBe(0);
  expect(s).toMatchObject({population:28,raidIn:2,status:"hostile",intelligence:1});
  expect(forecast(s,"negotiate","tunnel")).toContain("CHA 14+");
  expect(engage(ix,town,s,crew,"negotiate","tunnel").reward).toBe(30);
  expect(s).toMatchObject({status:"passage",population:28,guards:4,scouts:2,raiders:0});
  const atPeace=structuredClone(s);
  expect(engage(ix,town,s,crew,"assault","track").reward).toBe(0);
  expect(year(s)).toEqual([]);
  // Civilian life continues without new armies or a return to hostilities.
  expect(s).toMatchObject({status:"passage",raidIn:0,population:31,recovery:{births:1,migrants:2,reinforcements:0}});
  expect(s.community.groups).toEqual(atPeace.community.groups);
  expect(s.community.routes).toEqual(atPeace.community.routes);
});

it("bounds growth and never deploys the same goblin twice even when only the leader remains",()=>{
  const town=guild(),s=newSettlement(4);
  for(let i=0;i<10;i++)year(s);
  expect(s.population).toBe(40);
  Object.assign(s,{population:3,guards:0,scouts:0,raiders:2,food:0,morale:0});
  s.community=census(s,4);
  s.recovery=newRecovery(s);
  engage(ix,town,s,town.roster.slice(0,2),"patrol","track");
  expect(s.population).toBe(1);
  for(let i=0;i<120;i++){
    if(i%4===0){s.blocked.track=4;s.community.routes.track.holder="guild";}
    expect(tickSettlement(s).raid).toBe(false);
    validateSettlement(s);
    expect(s.population).toBe(1);
  }
});

it("rejects damaged deployment counts, leadership, warning dates and routes",()=>{
  const s=newSettlement(4);
  validateSettlement(s,4);
  expect(()=>validateSettlement(s,1)).toThrow(/Diggings/);
  for(const change of [
    {population:8},{population:41},{leader:""},{guards:5},{scouts:-1},{raiders:0},{raidIn:3},
    {morale:3.5},{food:7},{intelligence:4},{defences:-1},{blocked:{track:2,tunnel:5}},{status:"passage"},
    {blocked:{track:0,tunnel:0,pass:1}},
  ])expect(()=>validateSettlement({...s,...change} as Settlement)).toThrow(/Diggings/);
});
