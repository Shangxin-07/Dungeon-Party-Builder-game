import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {applyKills,newDungeon,patrolNeeded} from "./dungeon";
import {bandPower,guildNight,patrolPreview,projectedBand} from "./pressure";
import {autoStart,newTown,defence} from "./town";
import {nightfall} from "./town/days";
import {prepare} from "./town/services";
import {exportSave,importSave} from "./save";

const ix=indexLibrary(library);
function guild(siege=true){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.gold=500;t.materials.timber=10;t.posts={};
  t.day=101;t.dungeon.days=100;
  for(const f of t.dungeon.floors)f.population=30;
  t.dungeon.pressure={charge:8,waves:2,pending:{floor:2,allies:3,due:102,siege}};
  return t;
}

it("shares patrols across crews, days and saves without pooling different floors or reusing kills",()=>{
  const t=guild();
  t.dungeon=applyKills(t.dungeon,{2:1,3:2});
  const d=importSave(ix,exportSave(t,new Date(0))).dungeon;
  d.days+=2;
  expect(patrolNeeded(d,2)).toBe(2);
  expect(patrolNeeded(d,3)).toBe(1);
  const u=applyKills(d,{2:2});
  expect(u.floors[1]?.lastCull).toBe(102);
  expect(patrolNeeded(u,2)).toBe(3);
  u.days++;
  expect(patrolNeeded(u,3)).toBe(3);
  expect(t.dungeon.floors[1]?.lastCull).toBeUndefined();
});

it.each([false,true])("cuts off a committed escort and matches the patrol preview, siege %s",siege=>{
  const t=guild(siege),d=t.dungeon,m=d.pressure!.pending!;
  const before=structuredClone(d);
  const normal=projectedBand(ix,d,m);
  const plan=patrolPreview(ix,d,m,3);
  expect(d).toEqual(before);
  expect(plan.strength).toBe(normal-(siege?8:4));
  expect(patrolPreview(ix,d,m,2).strength).toBeLessThan(plan.strength);
  t.dungeon=applyKills(d,{3:3});
  nightfall(ix,t,new Set());
  expect(t.dungeon.pressure?.pending?.cutOff).toBe(3);
  const u=importSave(ix,exportSave(t,new Date(0)));
  u.day++;nightfall(ix,u,new Set());
  u.day++;nightfall(ix,u,new Set());
  const n=u.pit.at(-1)!;
  expect(n.strength).toBe(plan.strength);
  expect(n.watch?.source?.allies).toBeUndefined();
  expect(n.watch?.source?.cutOff).toBe(3);
});

it("blocks support and then the main route independently",()=>{
  const d=guild().dungeon,m=d.pressure!.pending!;
  const seal={day:100,barricade:"planks",strength:100,max:100};
  const normal=bandPower(d,m);
  d.seals={2:seal};
  expect(bandPower(d,m)).toBe(normal-8);
  d.seals[1]=seal;
  expect(bandPower(d,m)).toBe(0);
});

it("uses the attack night for the defence ceiling and releases posts and muster when a crew goes below",()=>{
  const t=guild();
  Object.assign(t.buildings,{palisade:3,gate:2,watchtower:3});
  const ids=t.roster.slice(0,4).map(h=>h.id);
  t.posts={barricade:ids.slice(0,3),lookout:[ids[3]!]};
  const u=prepare(prepare(t,"brace"),"patrol");
  expect(defence(ix,u)).toBe(36);
  expect(defence(ix,u,new Set(),102)).toBe(47);
  expect(defence(ix,u,new Set(t.roster.map(h=>h.id)),102)).toBe(34);
});

it("keeps joint raids out of the opening and rewards rotating patrols over 180 nights",()=>{
  function run(patrol:boolean){
    let d=newDungeon(ix);
    let joint=0,siege=0,through=0;
    for(let i=0;i<280;i++){
      if(i>=100 && patrol && i%2===0)d=applyKills(d,{[1+(i/2)%d.floors.length]:3});
      const r=guildNight(ix,d,true);
      if(i<60 && !r.attack?.siege)expect(r.attack?.allies).toBeUndefined();
      if(i>=100 && r.attack){
        if(r.attack.siege)siege++;
        else if(r.attack.allies)joint++;
        if(r.day.strength>40)through++;
      }
      d=r.dungeon;
    }
    return {joint,siege,through};
  }
  const idle=run(false),active=run(true);
  expect(idle.joint).toBeGreaterThan(0);
  expect(active.siege).toBeGreaterThan(0);
  expect(active.through).toBeLessThan(idle.through);
});

it("adds 22 permanent defence at full investment and keeps the watch",()=>{
  const t=guild();
  Object.assign(t.buildings,{palisade:3,gate:2,watchtower:3});
  const base=defence(ix,t);
  Object.assign(t.buildings,{palisade:5,gate:4,watchtower:5});
  expect(defence(ix,t)).toBe(base+22);
  expect(ix.building("watchtower").levels[4]!.effects).toContainEqual({type:"raidWarning",days:2});
});
