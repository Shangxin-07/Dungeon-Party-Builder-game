import {buildingPlan} from "./map/activity";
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
import {beginChapter,chapterAction,homeCalls,chapterMorning} from "../../sim/town/afterStone";
import {savings} from "../../sim/town/settlement";
import {rest} from "../../sim/town/days";
import {gatewayLimit} from "../../sim/dungeon";
import {renderToStaticMarkup} from "react-dom/server";
import {createElement} from "react";
import {AfterStone} from "./AfterStone";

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


function finalChoice(id:"mended"|"bound"){
  const t=campaign(),heart=ix.lib.hearts.at(-1)!;
  const way=heart.ways!.find(w=>w.id===id)!;
  t.buildings[way.workshop]=1;
  Object.assign(t.materials,way.materials);
  t.dungeon.stones[9]={stone:"seal-stone-ember-deeps-cleansed",level:1,day:240,damaged:false,strain:10,setting:"shut"};
  return chooseWay(ix,t,heart,id);
}

it.each(["mended","bound"] as const)("keeps transport while suppressing redundant defences only after Mend · %s",way=>{
  const t=finalChoice(way);
  t.buildings["mine-cage"]=1;
  t.buildings.palisade=1;
  expect(buildingPlan(ix,t,"mine-cage").next).toBeDefined();
  expect(!!buildingPlan(ix,t,"palisade").next).toBe(way==="bound");
});

it.each(["mended","bound"] as const)("cleans obsolete hunts in old saves only after Mend · %s",way=>{
  const old=finalChoice(way);
  old.orders.clearPercent=75;
  const copy=importSave(ix,exportSave(old,new Date(0)));
  expect(copy.orders.clearPercent).toBe(way==="mended"?undefined:75);
});

it("keeps the Long Peace optional, saves household visits and pays each pension once",()=>{
  expect(()=>beginChapter(campaign())).toThrow();
  const old=finalChoice("mended");
  expect(old.dungeon.stones[9]?.strain).toBe(0);
  expect(rest(ix,old,heroNames).afterStone).toBeUndefined();
  const t=beginChapter(importSave(ix,exportSave(old,new Date(0))));
  expect(()=>beginChapter(t)).toThrow();
  for(const home of Object.values(t.homes??{}))home.local=true;
  const call=homeCalls(t)[0]!;
  expect(call).toBeDefined();
  const u=chapterAction(ix,t,{kind:"visit",id:call.person.id});
  expect(homeCalls(u)).toHaveLength(0);
  expect(u.afterStone!.entries.at(-1)?.text).toContain(call.person.name);
  const hero=u.roster.pop()!;
  u.settlement={retired:[{hero,day:u.day,role:"Advisor"}],wallets:{},called:[],visits:0};
  const pay={kind:"pension",id:hero.id} as const;
  const v=chapterAction(ix,u,pay);
  expect(v.gold).toBe(u.gold-250);
  expect(savings(v,hero)).toBe(250);
  expect(()=>chapterAction(ix,v,pay)).toThrow();
  const saved=importSave(ix,exportSave(v,new Date(0)));
  expect(saved.afterStone).toEqual(v.afterStone);
  expect(renderToStaticMarkup(createElement(AfterStone,{town:saved,act:()=>{}}))).toContain("Pension paid");
});

it("keeps strain after binding and counts only intact, restrained gates below 70%",()=>{
  const t=beginChapter(finalChoice("bound")),gate=t.dungeon.stones[9]!;
  expect(gate.strain).toBe(10);
  gate.strain=gatewayLimit(ix,gate)*.8;
  const u=chapterAction(ix,t,{kind:"watch"});
  expect(u.gold).toBe(t.gold-500);
  expect(u.dungeon.stones[9]!.strain).toBeCloseTo(gatewayLimit(ix,gate)*.55);
  expect(()=>chapterAction(ix,u,{kind:"watch"})).toThrow();
  expect(()=>chapterAction(ix,u,{kind:"visit",id:"any"})).toThrow();
  const g=u.dungeon.stones[9]!;
  for(let i=1;i<=42;i++){
    u.day++;
    g.setting=i<=2?"open":"trickle";
    g.damaged=i===3;
    g.strain=i===4?gatewayLimit(ix,g)*.7:0;
    chapterMorning(ix,u);
  }
  expect(u.afterStone!.secure).toBe(38);
  expect(u.afterStone!.finish).toBe(u.day);
  expect(u.afterStone!.entries.at(-1)?.text).toContain("38 of 42");
});

it.each(["mended","bound"] as const)("plays 42 actual %s nights with a mid-chapter reload and no repeated closing entry",way=>{
  let t=beginChapter(finalChoice(way));
  t.gold=50000;
  for(let day=1;day<=42;day++){
    t=rest(ix,t,heroNames);
    if(day===22)t=importSave(ix,exportSave(t,new Date(0)));
    if(day<42)expect(t.afterStone?.finish).toBeUndefined();
  }
  expect(t.afterStone?.finish).toBe(t.day);
  expect(t.afterStone?.entries).toHaveLength(4);
  expect(rest(ix,t,heroNames).afterStone).toEqual(t.afterStone);
  expect(()=>beginChapter(t)).toThrow();
});


it.each([0,1,2])("remembers the visit from fortnight %i after a reload and a move",phase=>{
  const t=beginChapter(finalChoice("mended"));
  t.day+=phase*14;
  for(const home of Object.values(t.homes??{}))home.local=true;
  const {hero,person,address}=homeCalls(t)[0]!;
  const visited=chapterAction(ix,t,{kind:"visit",id:person.id});
  const loaded=importSave(ix,exportSave(visited,new Date(0)));
  loaded.homes![person.life.home]!.address="New address";
  loaded.day=t.day+42-phase*14;
  chapterMorning(ix,loaded);
  const closing=loaded.afterStone!.entries.at(-1)!.text;
  expect(closing).toContain(hero.name);
  expect(closing).toContain(person.name);
  if(phase===1)expect(closing).toContain(address);
  expect(closing).not.toContain("New address");
  const older=structuredClone(visited);
  delete older.afterStone!.visits[0]!.memory;
  const fallback=importSave(ix,exportSave(older,new Date(0)));
  fallback.day=loaded.day;
  chapterMorning(ix,fallback);
  expect(fallback.afterStone!.entries.at(-1)!.text).toContain("spare chair");
});

it("rejects unreadable chapter records and legacy choices from the other ending",()=>{
  const t=beginChapter(finalChoice("bound"));
  t.day+=42;
  chapterMorning(ix,t);
  for(const patch of [{visits:null},{entries:[]},{legacy:"school"},{way:"mended"}]){
    const broken=structuredClone(t);
    Object.assign(broken.afterStone!,patch);
    expect(()=>importSave(ix,exportSave(broken,new Date(0)))).toThrow(/Emberstone chapter/);
  }
});

import {townHistory} from "./remembrance";
import {watchProgress} from "../../sim/town/progression";
import {campaignMilestones} from "./earnedEndings";
import {StoryLedger} from "../tutorial/StoryLedger";
import {chooseLegacy} from "../../sim/town/afterStone";

it.each(["bound","mended"] as const)("records only earned pages and the %s legacy across reload",way=>{
  expect(campaignMilestones(newTown(ix,heroNames,4))).toEqual([]);
  const t=beginChapter(finalChoice(way));
  t.day+=42;
  chapterMorning(ix,t);
  const done=chooseLegacy(t,way==="bound"?"rampart":"cottages");
  const loaded=importSave(ix,exportSave(done,new Date(0)));
  const entries=campaignMilestones(loaded);
  expect(entries).toHaveLength(4+done.afterStone!.entries.length);
  const history=townHistory(loaded);
  for(const entry of entries)expect(history.filter(e=>e.text===entry.text&&e.day===entry.day)).toHaveLength(1);
  const html=renderToStaticMarkup(createElement(StoryLedger,{town:loaded,close:()=>{}}));
  expect(html).toContain(entries.at(-1)!.text);
  expect(html).toContain(way==="bound"?"The Emberstone is bound":"The Emberstone is whole");
  expect(html).not.toContain(way==="bound"?"The Emberstone is whole":"The Emberstone is bound");
});
it("stops promising double rewards once eight nights have been lost",()=>{
  const c=beginChapter(finalChoice("bound")).afterStone!;
  expect(watchProgress(c,c.start+7)).toContain("35 more");
  expect(watchProgress(c,c.start+8)).toContain("Standard");
  c.secure=35;
  expect(watchProgress(c,c.start+35)).toContain("earned");
});

import {fundGreen} from "../../sim/town/afterStone";
import {wayEffects} from "../../sim/town/core";
it.each(["mended","bound"] as const)("funds the green once after the %s legacy and preserves the reward",way=>{
  const t=beginChapter(finalChoice(way));
  t.day+=42;
  chapterMorning(ix,t);
  expect(()=>fundGreen(t)).toThrow();
  const choice=chooseLegacy(t,way==="bound"?"drills":"school");
  choice.gold=499;
  expect(()=>fundGreen(choice)).toThrow();
  choice.gold=5000;
  const first=fundGreen(choice);
  expect(choice.afterStone?.green).toBeUndefined();
  const done=fundGreen(fundGreen(importSave(ix,exportSave(first,new Date(0)))));
  expect(done.gold).toBe(0);
  expect(wayEffects(ix,done)).toContainEqual({type:"housing",amount:2});
  done.gold=5000;
  expect(()=>fundGreen(done)).toThrow();
});
