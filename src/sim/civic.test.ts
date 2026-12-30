import {expect,it} from "vitest";
import {timeFixture} from "../../scripts/timeFixture";
import {campaignNames} from "../content/names";
import {ix} from "../ui/game";
import {rest,type TownState} from "./town";
import {exportSave,importSave} from "./save";
import {weeklyEconomy} from "./town/economy";
import {grantLand,grants} from "./town/expansion";
import {settleResidents,residentDay,teach} from "./town/residents";
import {setFolkJob,supplies} from "./town/folk";
import {buildSite} from "./town/districtBuild";
import {civicProjects} from "./town/civic";
import {fundCivic} from "./town/civicBuild";
import {dayInTown,endOfDay} from "./town/days";
import {healingNights} from "./town/read";
import {buyCare,recoveryQuote} from "./town/recovery";

function start(way:"bound"|"mended"="mended"){
  const t=timeFixture(way);
  Object.assign(t.buildings,{cottages:3,farm:3,tavern:1});
  Object.assign(t.materials,{timber:60,planks:60,"iron-bands":20});
  t.folk={count:6,food:38,jobs:{}};
  settleResidents(ix,t);
  delete t.economy;
  t.damaged=[];
  return grantLand(ix,t,"Mill Lane");
}
const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));

it.each(["bound","mended"] as const)("keeps all five projects alongside a working granary after %s",way=>{
  let t=buildSite(ix,start(way),"district:grain",0);
  const worker=t.folk.residents!.find(r=>r.job==="district:grain")!.hero.id;
  for(const [i,p] of civicProjects.entries()){
    const place=grants[i]!.name;
    if(i){
      t.land!.population=grants[i-1]!.capacity;
      t=grantLand(ix,t,place);
    }
    const before=t;
    t=fundCivic(ix,t,p.id,place);
    expect(t.gold).toBe(before.gold-p.gold);
    for(const [key,n] of Object.entries(p.materials))expect(t.materials[key]).toBe(before.materials[key]!-n);
  }
  const v=rest(ix,reload(t),campaignNames);
  expect(v.land!.civic).toEqual(civicProjects.map(p=>p.id));
  expect(v.folk.residents!.find(r=>r.hero.id===worker)?.job).toBe("district:grain");
  expect(weeklyEconomy(v)?.reconciled).toBe(true);
});

it("rejects stale quotes, missing funds, duplicate projects and corrupt land",()=>{
  const t=start();
  const fund=(u:TownState)=>fundCivic(ix,u,"school","Mill Lane");
  expect(()=>fund({...t,land:undefined})).toThrow(/land grant/);
  expect(()=>fund({...t,gold:349})).toThrow(/1 more gold/);
  expect(()=>fund({...t,materials:{}})).toThrow(/plank/i);
  const u=fund(t);
  expect(t.land?.civic).toBeUndefined();
  expect(()=>fundCivic(ix,u,"baths","Mill Lane")).toThrow(/land grant/);
  u.land!.population=20;
  const v=grantLand(ix,u,"River Bank");
  expect(()=>fund(v)).toThrow(/Already funded/);
  expect(()=>fundCivic(ix,v,"baths","Mill Lane")).toThrow(/plot/);
  v.land!.civic!.push("school");
  expect(()=>reload(v)).toThrow(/civic/);
});

it("credits two lessons only when the teacher works",()=>{
  const t=start();
  const [mentor,pupil]=t.folk.residents!;
  mentor!.preferred="field:farm";
  mentor!.shifts=5;
  const staff=setFolkJob(ix,t,"field:farm",1);
  const u=teach(ix,staff,pupil!.hero.id,mentor!.hero.id);
  const v=fundCivic(ix,u,"school","Mill Lane");

  v.damaged.push("farm");
  residentDay(ix,v);
  expect(v.folk.residents![1]!.lessons).toBeUndefined();
  v.damaged=[];
  residentDay(ix,v);
  expect(v.folk.residents![1]!.lessons?.["field:farm"]).toBe(2);
  const w=reload(v);
  residentDay(ix,w);
  expect(w.folk.residents![1]!.training).toBeUndefined();
  expect(w.folk.residents![1]!.lessons?.["field:farm"]).toBe(4);
});

it("adds hospital care to injury forecasts and actual healing",()=>{
  const t=start();
  const h=t.roster[0]!;
  h.injuries=[{id:ix.lib.injuries[0]!.id,days:10}];
  const v=fundCivic(ix,t,"hospital","Mill Lane");
  expect(healingNights(ix,v,10)).toBeLessThan(healingNights(ix,t,10));
  dayInTown(ix,t,h);
  dayInTown(ix,v,v.roster[0]!);
  expect(v.roster[0]!.injuries[0]!.days).toBe(h.injuries[0]!.days-0.5);
});

it.each([349,350])("only hosts a performance every seventh evening, day %i",day=>{
  const t=start();
  t.day=day;
  const [home,away]=t.roster;
  home!.morale=away!.morale=50;
  const v=fundCivic(ix,t,"theatre","Mill Lane");
  for(const u of [t,v])endOfDay(ix,u,new Set([away!.id]));
  expect(v.roster[0]!.morale-home!.morale).toBe(day===350?3:0);
  expect(v.roster[1]!.morale).toBe(away!.morale);
});

it("irrigates only working plots",()=>{
  const t=setFolkJob(ix,start(),"field:farm",2);
  const v=fundCivic(ix,t,"aqueduct","Mill Lane");
  expect(supplies(ix,v).grown-supplies(ix,t).grown).toBe(2);
  for(const u of [t,v])u.damaged.push("farm");
  expect(supplies(ix,v).grown).toBe(supplies(ix,t).grown);
});

it("quotes and charges the reduced bath tariff once per day",()=>{
  const t=start();
  const h=t.roster[0]!;
  h.fatigue=50;
  const v=fundCivic(ix,t,"baths","Mill Lane");
  expect(recoveryQuote(ix,v,"bath",h.id).price).toBe(10);
  const u=buyCare(ix,v,"bath",h.id);
  expect(u.gold).toBe(v.gold-10);
  expect(()=>buyCare(ix,u,"bath",h.id)).toThrow(/Already used/);
});
