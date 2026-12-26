import {guildNight} from "../../sim/pressure";
import {beyondStone} from "../../sim/town/progression";
import {acknowledge,morningQueue} from "./Morning";
import {expect,it} from "vitest";
import {heroNames} from "../../content";
import {autoStart,chooseWay,launch,launchAndWait,newTown} from "../../sim/town";
import {coreNews} from "../../sim/town/core";
import {exportSave,importSave} from "../../sim/save";
import {ix} from "../game";
import {earnedEndings} from "./Ending";

function campaign(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  const crew=launch(ix,t,heroNames,"Last watch").outings[0]!;
  t.day=250;
  t.gold=5000;
  for(const heart of ix.lib.hearts){
    crew.result.core={heart:heart.id,day:1,shut:true};
    coreNews(ix,t,crew);
  }
  return t;
}

it("only records the crew when the news arrives and hides unwitnessed deaths",()=>{
  const t=autoStart(ix,newTown(ix,heroNames,4));
  const crew=launch(ix,t,heroNames,"Last watch").outings[0]!;
  crew.result.core={heart:"hearthstone",day:1,shut:true};
  crew.result.party[0]!.condition="dead";
  expect(earnedEndings(t)).toEqual([]);
  const witnessed=structuredClone(t);
  coreNews(ix,witnessed,crew);
  expect(witnessed.endings!.hearthstone!.roll[0]!.fell).toBe(true);
  coreNews(ix,t,crew,false);
  expect(t.endings!.hearthstone!.roll[0]!.fell).toBe(false);
});

it.each(["mended","bound"])("keeps only the earned %s ending, even after the guild changes",id=>{
  const t=campaign(),heart=ix.lib.hearts.at(-1)!;
  const way=heart.ways!.find(w=>w.id===id)!;
  t.buildings[way.workshop]=1;
  Object.assign(t.materials,way.materials);
  for(const h of t.roster)h.alignment="evil";
  const away=launch(ix,t,heroNames,"Other crew").outings[0]!;
  t.outings=[{...away,heroes:[t.roster[0]!.id],porters:[]}];
  const u=chooseWay(ix,t,heart,id);
  const key=heart.id+"/"+id;
  expect(u.endings![key]!.roll.map(h=>h.id)).toEqual([t.roster[1]!.id]);
  u.endings![key]!.read=true;
  u.roster=[];
  u.outings=[];
  u.trips=[];
  u.seed+=10;
  const saved=importSave(ix,exportSave(u,new Date(0)));
  expect(saved.endings![key]).toMatchObject({read:true,roll:[{alignment:"evil",words:expect.any(String)}]});
  expect(saved.endings!.hearthstone!.roll.length).toBeGreaterThan(0);
  expect(earnedEndings(saved).map(c=>c.id)).toEqual(["hearthstone","coalstone","emberstone",key]);
  delete saved.endings;
  expect(earnedEndings(saved).at(-1)?.id).toBe(key);
});

it("queues death, desertion, victory and the wall without repeating a past loss",()=>{
  const t=campaign(),h=t.roster[0]!;
  t.lossReports=[{id:"edwin",day:t.day,party:"Search",account:"Fell on the stairs.",
    people:[{id:h.id,name:"Edwin",classId:h.classId,alignment:h.alignment,state:"dead"}]}];
  t.pit.push({day:t.day-1,climbed:7,strength:14,level:2,defence:20,outcome:"held",attack:{floor:1,siege:false}});
  const trip=launchAndWait(ix,autoStart(ix,newTown(ix,heroNames,4)),heroNames).lastTrip!;
  t.trips=[{...trip,back:t.day,deserters:[{name:"Baird",floor:5,home:false}]}];
  expect(morningQueue(t).pending.map(p=>p.id)).toEqual(["loss","depart","ending","wall"]);
  expect(morningQueue(t).departures[0]!.text).toContain("Baird");
  const u=importSave(ix,exportSave(acknowledge(t,"edwin"),new Date(0)));
  u.day+=4;
  u.pit.at(-1)!.day=u.day-1;
  expect(morningQueue(u).pending.map(p=>p.id)).toEqual(["ending","wall"]);
  u.lossReports![0]!.read=false;
  expect(morningQueue(u).pending.map(p=>p.id)).toEqual(["ending","wall"]);
  expect(morningQueue(u).pages[0]!.id).toBe("loss");
});

it("keeps the Diggings above the seals after day 207 and opens the next act at each shutdown",()=>{
  const t=autoStart(ix,newTown(ix,heroNames,4));
  const crew=launch(ix,t,heroNames,"Last watch").outings[0]!;
  for(const [i,heart] of ix.lib.hearts.slice(0,2).entries()){
    t.day=208+i*50;
    crew.result.core={heart:heart.id,day:1,shut:true};
    coreNews(ix,t,crew);
    const next=ix.lib.hearts[i+1]!;
    expect(t.dungeon.floors.length).toBe(next.floor);
    expect(beyondStone(ix,heart.id)).toContain("floor "+(heart.floor+1)+" · "+ix.floor(heart.floor+1).name);
    expect(beyondStone(ix,heart.id)).toContain(next.stone);
    const d=t.dungeon;
    d.days=t.day-1;
    d.stones[1]={stone:"seal-stone-1-cleansed",day:100,level:2,setting:"shut",strain:0,damaged:false};
    d.floors[0]!.population=10;
    d.pressure={charge:0,waves:1,pending:{floor:1,due:d.days,siege:false}};
    expect(guildNight(ix,d,true).attack?.floor).toBe(1);
    d.pressure.pending!.floor=2;
    expect(guildNight(ix,d,true).attack).toBeUndefined();
  }
});
