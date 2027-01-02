import {pressure,recovery,wallOptions} from "./town/advice";
import {buildingPlan} from "./town/map/activity";
import {needsYou} from "./town/needs";
import {launch,waitUntilBack} from "../sim/town";
import {importSave,exportSave} from "../sim/save";
import {DebriefPanel} from "./town/Debrief";
import { createElement as el } from "react";
import { it, expect } from "vitest";
import { renderToStaticMarkup as render } from "react-dom/server";
import { heroNames } from "../content";
import { autoStart, newTown, addParty } from "../sim/town";
import { departureRisks } from "../sim/town/career";
import { ix } from "./game";
import { Overview } from "./town/Overview";
import { Watch } from "./town/Council";
import { GuildDesk } from "./town/GuildDesk";
import { Mix } from "./town/Alignment";
import { joining } from "./town/rotation";

const fresh=()=>autoStart(ix,newTown(ix,heroNames,4));
const noop=()=>{};

it("shows landmarks and a first crew action on a quiet morning",()=>{
  const town=fresh();
  town.parties=[];
  const page=render(el(Overview,{town,read:noop,needs:[]}));
  for(const label of ["Guild Hall","Blacksmith","Mine","Defences","Build your first crew"]) expect(page).toContain(label);
  expect(render(el(Watch,{town,act:noop}))).toBe("");
});

it("compares the siege with the current wall and keeps both responses",()=>{
  const t=fresh();
  t.dungeon.floors[1]!.population=35;
  t.dungeon.pressure={charge:9,waves:2,pending:{floor:2,allies:3,siege:true,due:t.dungeon.days}};
  const page=render(el(Watch,{town:t,act:noop}));
  expect(page).toMatch(/Siege · tonight/);
  expect(page).toMatch(/\d+ attack.*\d+ defence.*\d+ short/);
  expect(page).toContain("Brace gate");
  expect(page).toContain("Muster watch");
});

it("keeps each name and acknowledgement visible for multiple casualties",()=>{
  const town=fresh();
  const people=town.roster.slice(0,3).map(h=>({...h,state:"dead" as const}));
  town.lossReports=[{id:"outing",day:town.day,party:"Party A",account:"The stairs fell.",people}];
  const page=render(el(GuildDesk,{reportsOnly:true,town,act:noop}));
  expect(people).toHaveLength(3);
  for(const h of people) expect(page).toContain(h.name);
  expect(page).toContain("Acknowledge");
  expect(page).not.toContain("Payroll");
});

it("distinguishes a Good majority from a safe crew even without colour",()=>{
  const town=fresh();
  const heroes=town.roster.slice(0,3);
  town.party=heroes.map(h=>h.id);
  for(const h of heroes) h.alignment="good";
  const last=heroes[2]!;
  last.alignment="evil";
  const page=render(el(Mix,{heroes}));
  expect(page).toContain("Good crew");
  expect(page).toContain(last.name+" (Evil) clashes");
  expect(departureRisks(ix,town).join(" ")).toContain("2 base morale");
  expect(joining(ix,town,last)?.issue).toBe(false);
  last.alignment="neutral";
  expect(render(el(Mix,{heroes}))).toContain("Neutral");
  expect(departureRisks(ix,town).join(" ")).not.toContain("clashes");
  for(const h of heroes) h.alignment="evil";
  expect(render(el(Mix,{heroes}))).not.toContain("warn");
});

it("renders the saved lineup, with each name and emblem, without changing orders",()=>{
  const t=fresh();
  t.party=t.roster.slice(0,3).map(h=>h.id);
  const town=addParty(ix,t,"Night watch");
  const before=JSON.stringify(town);
  const page=render(el(Overview,{town,needs:[],read:noop}));
  expect(page).toContain("Night watch");
  for(const h of town.roster.slice(0,3)){
    expect(page).toContain(h.name);
    expect(page).toContain("creed "+h.alignment+" mini");
  }
  expect(JSON.stringify(town)).toEqual(before);
});

it("shows the full alignment beside each named face without hover or colour",()=>{
  const town=fresh();
  const heroes=town.roster.slice(0,3);
  heroes.forEach((h,i)=>{h.alignment=["good","evil","neutral"][i]!;});
  town.party=heroes.map(h=>h.id);
  const page=render(el(Overview,{town:addParty(ix,town,"Day shift"),needs:[],read:noop}));
  for(const hero of heroes){
    const badge=page.split(hero.name+'<span class="creed '+hero.alignment+' mini">')[1];
    expect(badge?.split("</span></span>")[0]).toContain("<span>"+ix.alignment(hero.alignment).name);
    expect(badge).not.toMatch(/^.{0,55}sr-only/);
  }
});

it("shows the danger of structural damage and both unaffordable responses before expanding details",()=>{
  const t=fresh();
  t.dungeon.floors[1]!.population=35;
  t.dungeon.pressure={charge:9,waves:2,pending:{floor:2,allies:3,siege:true,due:t.dungeon.days}};
  t.gold=0;
  t.materials.timber=0;
  const banner=render(el(Watch,{town:t,act:noop})).split("<details>")[0]!;
  expect(banner).toContain("can damage a building");
  expect(banner).toContain("Short of timber");
  expect(banner).toContain("Short of gold");
  expect(banner.match(/disabled=/g)).toHaveLength(2);
});

it("keeps a discovery with its own crew through save and reload",()=>{
  let town=autoStart(ix,newTown(ix,heroNames,1));
  const h=town.roster[0]!;
  town.stories={threads:[{key:"farm",who:h.id,name:h.name,stage:"search"}]};
  for(let i=0;i<2;i++){
    town.party=town.roster.slice(i*2,i*2+2).map(hero=>hero.id);
    town=launch(ix,town,heroNames,i?"Party B":"Party A");
  }
  // Model a successful search at the required depth without replaying the campaign.
  town.outings[0]!.result.deepestFloor=2;
  const back=importSave(ix,exportSave(waitUntilBack(ix,town,heroNames),new Date(0)));
  const report=back.trips.find(t=>t.name==="Party A")!;
  expect(report.discoveries).toMatchObject([{who:h.id,title:"Winter wheat"}]);
  expect(back.trips.find(t=>t.name==="Party B")?.discoveries).toBeUndefined();
  const page=render(el(DebriefPanel,{review:{pick:undefined,picked:{},setPicked:noop,setPick:noop},town:{...back,trips:[report]},act:noop,onWatch:noop}));
  expect(page).toContain("Winter wheat");
  expect(page.indexOf("Winter wheat")).toBeLessThan(page.indexOf("gold after shares"));
});

it("shows the actual building stage and a repair route even without hover",()=>{
  const town=fresh();
  const page=()=>render(el(Overview,{town,read:noop,needs:[]}));
  expect(page()).not.toContain("Blacksmith, level");
  town.construction.push({building:"blacksmith",level:1,daysLeft:1,started:town.day});
  expect(page()).toContain("Building level 1 · 1 workday left");
  town.construction=[];
  town.buildings.blacksmith=1;
  town.damaged=["blacksmith"];
  expect(page()).toContain("Damaged · Review repairs");
});

it("separates the original rescue deadline from current aftercare",()=>{
  const town=waitUntilBack(ix,launch(ix,fresh(),heroNames),heroNames);
  const trip=town.trips[0]!;
  const h=town.roster[0]!;
  trip.lossSite="known";
  trip.result.outcome="holed";
  trip.trapped=[h.name];
  town.roster=town.roster.filter(p=>p.id!==h.id);
  town.sites.push({id:"known",floor:1,room:3,day:town.day,items:[],bodies:[],trapped:[{hero:h,until:town.day+1}]});
  const page=()=>render(el(DebriefPanel,{review:{pick:undefined,picked:{},setPicked:noop,setPick:noop},town,act:noop,onWatch:noop}));
  expect(page()).toContain("Review rescue");
  expect(page()).toContain("supplies through day "+(town.day+1));
  expect(page()).not.toContain("of 4 home");
  town.sites=[];
  town.roster.push({...h,fatigue:90});
  expect(page()).not.toContain("supplies through");
  expect(page()).toContain("Reported trapped on day");
  expect(page()).toContain("Recovering at home today");
  expect(page()).toContain("Town services");
});

it("leaves wall repairs in Buildings after Mend without urging the guild to pay",()=>{
  const t=fresh();
  t.buildings.gate=2;
  t.damaged=["gate"];
  const page=()=>render(el(Overview,{town:t,read:noop,needs:[]}));
  t.dungeon.hearts.emberstone={reached:1,shut:{day:t.day,by:"A"},way:{id:"bound",day:t.day}};
  expect(page()).toContain("Pit Gate offline");
  t.dungeon.hearts.emberstone.way!.id="mended";
  expect(page()).not.toContain("Pit Gate offline");
  t.pit.push({day:t.day-1,climbed:1,strength:50,defence:0,level:5,outcome:"repelled"});
  expect(pressure(ix,t)).toBeUndefined();
  expect(recovery(ix,t)).toBeUndefined();
  expect(needsYou(ix,t).some(n=>n.key==="damaged")).toBe(false);
  expect(wallOptions(ix,t)).toEqual([]);
  expect(buildingPlan(ix,t,"gate")).toMatchObject({damaged:true,peaceful:true,fix:expect.any(Number)});
  t.buildings.blacksmith=1;
  t.damaged.push("blacksmith");
  expect(page()).toContain("Blacksmith offline");
  expect(needsYou(ix,t).find(n=>n.key==="damaged")?.target).toBe("building-blacksmith");
  expect(recovery(ix,t)?.target).toBe("building-blacksmith");
});
