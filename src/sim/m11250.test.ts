import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { heroNames, library } from "../content";
import { Gateway } from "../ui/town/Hearthstone";
import { NewsStrip } from "../ui/town/NewsStrip";
import { Briefing } from "../ui/town/Briefing";
import { indexLibrary } from "./library";
import { addNewFloors } from "./dungeon";
import { guildNight } from "./pressure";
import { knownMonsters, monsterTier } from "./research";
import { autoStart, newTown, chooseWay, type TownState } from "./town";
import { exportSave, importSave } from "./save";
import { endingPage, storyDay } from "./town/story";
import { compareSettings, reinforce, gatewaysNow, gatewayAlert, huntRelief, maintenance } from "./town/gateways";
import { fieldCases, investigateReports } from "./town/research";
import { assignBench, queueJob, reliefWorker, staffPausedBench, stalledWorkshops } from "./town/workshops";
import { cupStory } from "./town/settlement";
import { tributeDay } from "./town/legacy";
import { chooseEvening, eveningDay } from "./town/evenings";
import { shelf } from "./town/books";

const ix=indexLibrary(library);
const guild=()=>autoStart(ix,newTown(ix,heroNames,14));
const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));

function lateTown(level=1){
  const t=guild();
  t.day=250;
  for(const h of library.hearts.slice(0,2)) {
    t.dungeon.hearts[h.id]={reached:1,shut:{day:100,by:"A"}};
    addNewFloors(ix,t.dungeon);
  }
  for(const s of library.shards){
    t.dungeon.stones[s.floor]={stone:"seal-stone-"+s.id+"-cleansed",day:120,level,
      setting:"shut",strain:0,damaged:false};
  }
  t.buildings.temple=1;
  t.buildings["black-market"]=1;
  t.gold=5000;
  Object.assign(t.materials,{"deep-silver":20,"iron-bands":20,planks:20,"bone-dust":20,"spider-silk":20,glowcap:20});
  return t;
}

it.each([1,2,3])("forecasts the entire chain at tier %i after save and reload",level=>{
  const t=lateTown(level);
  expect(t.dungeon.floors).toHaveLength(10);
  t.dungeon.floors.forEach((f,i)=>{f.population=ix.floor(i+1).capacity*1.45;});
  const saved=reload(t);
  const gates=gatewaysNow(ix,saved);
  expect(gates).toHaveLength(9);
  let d=saved.dungeon;
  const observed=new Map<number,number>();
  for(let day=1;day<=90;day++){
    d=guildNight(ix,d,true).dungeon;
    for(const g of gates)if(d.stones[g.floor]!.damaged&&!observed.has(g.floor))observed.set(g.floor,day);
  }
  expect(observed.size).toBeGreaterThan(0);
  for(const g of gates)expect(g.days).toBe(observed.get(g.floor)??Infinity);
});

it.each(["bound","mended"])("pays for %s once and keeps only the earned ending after reload",way=>{
  const t=lateTown(),heart=library.hearts.at(-1)!;
  t.dungeon.hearts[heart.id]={reached:t.day,shut:{day:t.day,by:"A"}};
  storyDay(ix,t);
  const u=reload(chooseWay(ix,reload(t),heart,way));
  expect(u.gold).toBe(t.gold-heart.ways!.find(w=>w.id===way)!.gold);
  expect(endingPage(ix,u,heart.id,way)?.id).toBe("emberstone-"+way);
  const other=way==="bound"?"mended":"bound";
  expect(endingPage(ix,u,heart.id,other)).toBeUndefined();
  expect(()=>chooseWay(ix,u,heart,other)).toThrow(/already/);
  expect(u.dungeon.floors.every(f=>f.population===0)).toBe(way==="mended");
});

it("prices upkeep, protects old saves and only relieves the stairs above a qualifying hunt",()=>{
  const t=lateTown();
  t.dungeon.stones[1]!.strain=21;
  t.dungeon.stones[2]!.strain=24;
  const u=reload(reinforce(ix,t,2));
  expect(t.dungeon.stones[2]!.strain).toBe(24);
  expect(u.gold).toBe(4970);
  expect(u.materials.planks).toBe(18);
  expect(u.materials["iron-bands"]).toBe(19);
  expect(u.dungeon.stones[2]!.strain).toBeCloseTo(13.5);
  expect(()=>reinforce(ix,u,2)).toThrow(/today/);
  u.day++;
  u.gold=0;
  expect(maintenance(ix,u,2).blocked).toMatch(/gold/);
  huntRelief(ix,u,3,2);
  expect(u.dungeon.stones[2]!.strain).toBeCloseTo(13.5);
  huntRelief(ix,u,3,22);
  expect(u.dungeon.stones[2]!.strain).toBeCloseTo(7.5);
  expect(u.dungeon.stones[1]!.strain).toBe(21);
  expect(gatewayAlert(3,false,false,10)).toBe("Holding");
  expect(gatewayAlert(3,false,false,2)).toBe("Urgent");
  expect(renderToStaticMarkup(createElement(Gateway,{town:u,floor:2,act:()=>{}}))).toContain("Gate 1 may strain faster");
});

it("opens the Matriarch desk topic without inventing a kill or giving free study",()=>{
  const t=guild(), id="spider-matriarch";
  t.buildings.library=1;
  t.fieldwork={returns:{2:2},reports:[]};
  expect(()=>investigateReports(ix,t,id)).toThrow();
  t.fieldwork.returns[2]=3;
  expect(fieldCases(ix,t).filter(q=>q.id===id)).toHaveLength(1);
  const u=reload(investigateReports(ix,t,id));
  expect(knownMonsters(t).has(id)).toBe(false);
  expect(monsterTier(ix,u,id)).toBe(1);
  expect(u.research.monsters[id]??0).toBe(0);
  expect(()=>investigateReports(ix,u,id)).toThrow();
});

it("replaces a stalled worker without poaching another post or changing a stale queue",()=>{
  let t=guild();
  t.posts={};t.buildings.temple=1;t.gold=5000;
  Object.assign(t.materials,{"shard-diggings":3,"iron-bands":2,planks:4});
  const id=t.roster[0]!.id;
  t=assignBench(ix,queueJob(ix,t,"temple","seal-stone-diggings-cleansed"),id,"temple");
  t.roster[0]!.hp=0;
  expect(stalledWorkshops(ix,t)).toContain("temple");
  const plan=reliefWorker(ix,t,"temple")!;
  expect(plan.release).toBe(id);
  expect(staffPausedBench(ix,t,"temple","stale",plan.spare.id)).toBe(t);
  const u=staffPausedBench(ix,t,"temple",plan.job,plan.spare.id);
  expect(stalledWorkshops(ix,u)).not.toContain("temple");
  expect(u.workshops.temple!.workers).toEqual([plan.spare.id]);
  expect(u.workshops.temple!.queue).toEqual(t.workshops.temple!.queue);
});

it("gives two survivors a single vigil and separate diary entries",()=>{
  const t=guild(), [a,b]=t.roster;
  t.day=90;
  t.stories={threads:[],tributes:[a!,b!].map((h,i)=>({who:h.id,day:87,fallen:"lost"+i,
    name:i?"Pell":"Ro",floor:2,id:"watch"+i,grieved:true,words:"Gone"}))};
  t.companions.bonds[a!.id]=[{id:b!.id,name:b!.name,last:85,floor:2,returns:5,rescues:0,relationship:"friends"}];
  tributeDay(ix,t,structuredClone(t));
  expect(t.stories.tributes!.map(v=>v.comforted)).toEqual([90,90]);
  expect(t.news.filter(n=>n.text.includes("until dawn"))).toHaveLength(1);
  expect(t.records[b!.id]!.diary!.some(d=>d.words.includes("stayed up"))).toBe(true);
});

it("continues the skittles story and distinguishes yesterday’s news",()=>{
  const t=guild();
  expect(cupStory(t)).toContain("leaks");
  const u=reload(t);
  expect(cupStory(u)).toContain("saucer");
  expect(cupStory(u)).toContain("soldered");
  u.news=[{day:u.day-1,text:"One mug"}];
  expect(renderToStaticMarkup(createElement(NewsStrip,{town:u,needs:[],onAll:()=>{}}))).toContain("Earlier · day "+(u.day-1));
  u.evenings={log:[],last:u.day,recent:[],speakers:[],pending:{day:u.day-2,kind:"gift",who:u.roster[0]!.id,roll:1,title:"A gift",text:"Choose",choices:["Yes","No"]}};
  expect(renderToStaticMarkup(createElement(Briefing,{town:u,needs:[]}))).toContain("due today");
});

it("keeps twenty distinct Library titles and resolves every choice on reloaded cards",()=>{
  let t=guild();t.buildings.library=1;
  t.records[t.roster[0]!.id]!.trips=1;
  const titles=new Set<string>();
  for(let i=0;i<shelf.length+5;i++){
    t.day+=12;
    (t.sceneCounts??={}).lastFavour=t.day;
    eveningDay(ix,t,heroNames);
    const e=t.evenings!.pending!;
    expect(e.kind).toBe("library");
    titles.add(e.title);
    t=reload(t);
    for(let c=0;c<3;c++)expect(chooseEvening(ix,t,t.day,c).evenings?.pending).toBeUndefined();
    t=chooseEvening(ix,t,t.day,1);
  }
  expect(titles.size).toBe(20);
});

it("previews pressure upstairs without applying any orders to the live game",()=>{
  const t=lateTown();
  t.dungeon.floors[2]!.population=90;
  t.dungeon.floors[1]!.population=50;
  const before=structuredClone(t.dungeon);
  const modes=compareSettings(ix,t,2);
  expect(modes.map(m=>m.setting)).toEqual(["shut","trickle","open"]);
  expect(modes[2]!.stairs[1]!.percent).toBeGreaterThan(modes[0]!.stairs[1]!.percent);
  expect(t.dungeon).toEqual(before);
});

it("keeps a promised favour and applies a toy or supplies exactly once",()=>{
  const t=guild(),h=t.roster[0]!;
  t.evenings={log:[],last:t.day,recent:[],speakers:[],pending:{day:t.day,kind:"gift",favour:"bench",who:h.id,roll:1,title:"Offcuts",text:"Choose",choices:["Boards","Toy"]}};
  const before=t.materials.planks??0;
  const u=chooseEvening(ix,reload(t),t.day,0);
  expect(u.materials.planks).toBe(before+2);
  expect(chooseEvening(ix,u,t.day,0)).toBe(u);
  const v=chooseEvening(ix,reload(t),t.day,1);
  expect(v.materials.planks??0).toBe(before);
  expect(v.news.at(-1)?.text).toContain("toys");
});
