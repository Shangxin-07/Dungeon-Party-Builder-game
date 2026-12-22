import {expect,it} from "vitest";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {heroNames,library} from "../content";
import {Council,Watch} from "../ui/town/Council";
import {indexLibrary} from "./library";
import {applyKills,newDungeon} from "./dungeon";
import {bandPower,guildNight} from "./pressure";
import {createRng} from "./rng";
import {resolveRaid} from "./raid";
import {gainXp,xpForLevel} from "./levels";
import {exportSave,importSave} from "./save";
import {autoStart,newTown,launch,defence,forecast,retainerBill} from "./town";
import {nightfall} from "./town/days";
import {payDay} from "./town/pay";
import {dependency} from "./town/buildings";
import {newBody,resurrect} from "./town/bodies";
import {commission,operations,upkeep,prepare,fieldRepair,specialist} from "./town/services";
import {forge} from "./town/forge";

const ix=indexLibrary(library);
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.gold=3000;
  t.day=42;
  t.dungeon.days=41;
  t.dungeon.floors[1]!.population=35;
  t.dungeon.pressure={charge:9,waves:2,pending:{floor:2,allies:3,siege:true,due:41}};
  t.materials={timber:3,"iron-ore":8};
  return t;
}

it("spaces calls to arms, including coordinated sieges, without changing camp nights",()=>{
  let d=newDungeon(ix);
  const warnings:number[]=[];
  for(let i=0;i<90;i++){
    expect(guildNight(ix,d,false).attack).toBeUndefined();
    const result=guildNight(ix,d,true);
    if(!d.pressure?.pending&&result.dungeon.pressure?.pending)warnings.push(i);
    d=result.dungeon;
    if(result.attack&&d.pressure!.waves%3===0)expect(result.attack.siege).toBe(true);
  }
  expect(warnings.length).toBeGreaterThan(6);
  expect(warnings.slice(1).every((day,i)=>day-warnings[i]!>=7&&day-warnings[i]!<=12)).toBe(true);
});

it("lets the crew suppress a muster, or stop it by blocking the route",()=>{
  const d=guild().dungeon,m=d.pressure!.pending!;
  const culled=applyKills(d,{2:3});
  expect(bandPower(culled,m)).toBeLessThan(bandPower(d,m));
  expect(guildNight(ix,applyKills(d,{2:35}),true).attack).toBeUndefined();
  d.seals={1:{day:40,barricade:"planks",strength:50,max:50}};
  expect(guildNight(ix,d,true).attack).toBeUndefined();
  expect(d.pressure?.pending).toEqual(m);
});

it("uses the same forecast and defence on the promised night even after a save",()=>{
  const t=guild();
  t.buildings.watchtower=2;
  t.buildings["mine-cage"]=1;
  t.cage={mode:"emergency",trips:0};
  const braced=importSave(ix,exportSave(prepare(t,"brace"),new Date()));
  expect(braced.materials.timber).toBeUndefined();
  expect(()=>prepare(braced,"patrol")).toThrow();
  const wall=defence(ix,t)+5;
  const prediction=forecast(ix,braced)[0]!.strength;
  expect(renderToStaticMarkup(createElement(Watch,{town:braced,act:()=>{}}))).toContain("Braced");
  nightfall(ix,braced,new Set());
  expect(braced.pit[0]).toMatchObject({strength:prediction,defence:wall});
  expect(braced.precautions).toBeUndefined();
});

it("uses only fit heroes left home on patrol and sends allies and shaft sappers",()=>{
  const t=guild(), p=prepare(t,"patrol");
  const away=new Set(t.roster.map(h=>h.id));
  expect(defence(ix,p,away)).toBe(defence(ix,t,away));
  expect(defence(ix,p)).toBeGreaterThan(defence(ix,t));
  const raid=resolveRaid(ix,{day:42,climbed:8,strength:21,defence:12,attack:t.dungeon.pressure!.pending,
    shaft:true,home:[],targets:["market","blacksmith","library"],gold:300,level:2},createRng(1));
  expect(raid.raiders).toContain("skeleton");
  expect(raid.raiders.filter(id=>id==="goblin-sapper").length).toBeGreaterThanOrEqual(2);
  expect(raid.damaged).toHaveLength(2);
});

it("charges upgraded services weekly, protecting payroll and suspending damaged sites",()=>{
  const t=guild();
  t.buildings.blacksmith=2;
  const reserve=7*retainerBill(ix,t);
  const due=upkeep(t)*7;
  expect(due).toBeGreaterThanOrEqual(35);
  t.gold=reserve+12;
  operations(ix,t);
  expect(t.gold).toBe(reserve);
  t.damaged.push("blacksmith");
  t.buildings["mine-cage"]=3;
  expect(dependency(t,"mine-cage")).toBeTruthy();
  expect(upkeep(t)*7).toBe(due-35);
  const repaired=fieldRepair(ix,t,"blacksmith");
  expect(dependency(repaired,"mine-cage")).toBeUndefined();
  expect(repaired.materials["iron-ore"]).toBe(4);
  expect(repaired.gold).toBe(t.gold);
});

it("allows a single premium purchase a week and quotes valid inventory",()=>{
  let t=guild();
  for(const day of [22,29,36]){
    t.day=day;
    const shop=specialist(ix,t);
    expect(ix.item(shop.item).gear?.quality).toBe(3);
    expect(renderToStaticMarkup(createElement(Council,{town:t,act:()=>{}}))).toContain(shop.name);
    t=commission(ix,t,"purchase");
    expect(t.stash).toContain(shop.item);
    expect(()=>commission(ix,t,"purchase")).toThrow();
  }
  expect(t.gold).toBe(380);
});

it("keeps rooms and healing at home and research tied to known monsters",()=>{
  const t=guild();
  Object.assign(t.buildings,{library:1,temple:1,tavern:1});
  const h=t.roster[0]!;
  h.fatigue=30;
  h.hp=1;
  const rested=commission(ix,t,"inn");
  expect(rested.roster[0]!.fatigue).toBe(15);
  expect(()=>commission(ix,rested,"inn")).toThrow();
  expect(commission(ix,t,"prayer",h.id).roster[0]!.hp).toBeGreaterThan(1);
  expect(()=>commission(ix,t,"lesson","giant-rat")).toThrow();
  t.records[h.id]!.seen.push("giant-rat");
  expect(commission(ix,t,"lesson","giant-rat").research.monsters["giant-rat"]).toBe(35);
  const out=launch(ix,guild(),heroNames);
  out.buildings.temple=1;
  out.roster[0]!.hp=1;
  expect(()=>commission(ix,out,"prayer",out.outings[0]!.heroes[0])).toThrow();
});

it("offers a masterwork and an optional vigil to spare a level",()=>{
  const t=guild();
  Object.assign(t.buildings,{temple:2,blacksmith:2});
  Object.assign(t.materials,{"bone-dust":10,"mithril-ore":1,"deep-silver":1});
  t.stash.push("iron-staff");
  const made=forge(ix,t,{item:"iron-staff"},"Commission a masterwork");
  expect(made.stash.some(id=>ix.item(id).gear?.quality===4)).toBe(true);
  const hero=t.roster.pop()!;
  gainXp(ix,hero,xpForLevel(ix,6),createRng(5));
  const b=newBody(t,hero,40,3);
  t.bodies.push(b);
  const ordinary=resurrect(ix,t,b.id),vigil=resurrect(ix,t,b.id,true);
  expect(vigil.gold).toBe(ordinary.gold-500);
  expect(vigil.roster.at(-1)!.level).toBe(ordinary.roster.at(-1)!.level+1);
});

it("leaves seven payrolls intact after a lean week and charges full upkeep with a surplus",()=>{
  const t=guild();
  Object.assign(t.buildings,{blacksmith:2,library:2,watchtower:2});
  const due=7*upkeep(t);
  operations(ix,t);
  expect(t.gold).toBe(3000-due);
  t.day+=7;
  t.gold=7*retainerBill(ix,t);
  operations(ix,t);
  for(let i=0;i<7;i++){
    t.day++;
    payDay(ix,t);
  }
  expect(t.gold).toBe(0);
  expect(t.roster.every(h=>!h.owed)).toBe(true);
});

it("moves an advance party only through open stairs and clears it after a patrol",()=>{
  const d=newDungeon(ix);
  d.days=14;
  d.floors[1]!.population=20;
  const moved=guildNight(ix,d,true).dungeon;
  expect(moved.floors[0]!.vanguard).toBe(2);
  expect(applyKills(moved,{1:3}).floors[0]!.vanguard).toBeUndefined();
  d.seals={1:{day:14,barricade:"planks",strength:50,max:50}};
  expect(guildNight(ix,d,true).dungeon.floors[0]!.vanguard).toBeUndefined();
});
