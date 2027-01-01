import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {autoStart,newTown,rest,type TownState} from "./town";
import {dispatchOverland,previewOverland,type Order} from "./town/overland";
import {regionV1} from "./town/region";
import {regionalMorning,type RegionLife} from "./town/regionLife";
import {villageReport,villages} from "./town/villages";
import {workTotal} from "./town/villageWorks";

const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
const escort:Order={job:"escort",destination:"village-1",avoidFords:false};
function observe(day:number){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  while(t.day<day){
    t.day++;
    regionalMorning(t);
  }
  return t;
}

it("runs a year without opening the map, rolling town dice or spending town supplies",()=>{
  const t=observe(366);
  const {regionLife,...town}=t;
  const start=autoStart(ix,newTown(ix,heroNames,4));
  expect(town).toEqual({...start,day:366});
  expect(regionLife?.halls).toMatchObject({
    rescue:{jobs:30,people:180,ranks:[20,102,246]},
    profit:{jobs:26,net:1254,ranks:[38,110,258]},
    research:{jobs:23,evidence:166,ranks:[44,112,244]}
  });
  const works=Object.values(regionLife!.villages);
  expect(works.every(w=>w.player===0&&w.local===12)).toBe(true);
  expect(works.reduce((n,w)=>n+w.built.length,0)).toBe(11);
  const saved=reload(t);
  regionalMorning(saved);
  expect(saved.regionLife).toEqual(regionLife);
  const order={...escort,destination:"forest-1",job:"survey"} as const;
  expect(previewOverland(ix,t,order).support).toMatchObject({work:1,relief:0});
  expect(previewOverland(ix,t,escort).support.relief).toBe(6);
});

it("keeps the quoted fatigue when a new yard opens mid-trip and credits the escort once",()=>{
  const t=observe(42);
  const {trip,support}=previewOverland(ix,t,escort);
  expect(support).toEqual({village:"Briarmere",work:1,relief:0});
  expect(trip).toMatchObject({fatigue:14,back:47});
  let u=dispatchOverland(ix,t,escort);
  while(u.day<trip.back){
    expect(u.regionLife!.villages["village-1"]!.player).toBe(0);
    u=reload(rest(ix,u,heroNames));
    if(u.day===44){
      expect(u.overland!.active[0]).toEqual(trip);
      expect(u.regionLife!.villages["village-1"]!.built).toMatchObject([{by:"research",day:44}]);
      const bad=structuredClone(u);
      bad.overland!.active[0]!.fatigue-=2;
      expect(()=>reload(bad)).toThrow(/overland assignment/);
    }
  }
  expect(u.overland!.reports[0]!.fatigue).toBe(14);
  expect(u.regionLife!.villages["village-1"]!.player).toBe(1);
  expect(t.regionLife!.villages["village-1"]!.built).toEqual([]);
  const place=villages(regionV1(t.regionSeed)).find(v=>v.site.id===escort.destination)!;
  const before=villageReport(place,u.day,t),after=villageReport(place,u.day,u);
  expect(after).toMatchObject({...before,level:1,surplus:before.surplus+1});
  const fresh=previewOverland(ix,{...u,party:trip.crew},escort);
  expect(fresh.block).toBeUndefined();
  expect(fresh.support.relief).toBe(2);
  expect(fresh.trip.fatigue).toBe(12);
  regionalMorning(u);
  expect(rest(ix,u,heroNames).regionLife!.villages["village-1"]!.player).toBe(1);
});

it("names the returning crew that brought Alderwick's first project forward",()=>{
  const order:Order={...escort,job:"medicine",destination:"village-5"};
  const t=observe(22);
  const {trip,support}=previewOverland(ix,t,order);
  expect(support).toEqual({village:"Alderwick",work:2,relief:0});
  let u=dispatchOverland(ix,t,order);
  while(u.day<trip.back)u=rest(ix,u,heroNames);
  const w=reload(u).regionLife!.villages[order.destination]!;
  expect(workTotal(w)).toBe(6);
  expect(w.built).toEqual([{day:27,by:"player",detail:trip.names.join(", ")+" · Alderwick"}]);
  const quiet=observe(31);
  expect(quiet.regionLife!.villages[order.destination]!.built).toMatchObject([{day:31,by:"local"}]);
});

it("keeps a v73 escort and rescue favour without inventing work for past trips",()=>{
  const raw=readFileSync(new URL("./fixtures/saves/v73.json",import.meta.url),"utf8");
  const old=JSON.parse(raw).town;
  let t=reload(importSave(ix,raw));
  expect(t.regionLife).toBeUndefined();
  expect(t.overland).toEqual(old.overland);
  expect(t.guildTies?.profit?.aid).toBe(true);
  const trip=t.overland!.active[0]!;
  while(t.day<trip.back)t=reload(rest(ix,t,heroNames));
  expect(t.regionLife!.since).toBe(old.day+1);
  expect(t.guildTies).toEqual(old.guildTies);
  expect(t.overland!.reports[0]).toMatchObject(trip);
  expect(Object.values(t.regionLife!.villages).reduce((n,v)=>n+v.player,0)).toBe(1);
});

it("rejects damaged regional records before using them for journey terms",()=>{
  const t=observe(47);
  const changes:((r:RegionLife)=>void)[]=[
    r=>r.seed++,r=>r.through++,r=>r.halls.rescue.ranks.push(45),
    r=>delete r.villages["village-4"],r=>r.villages["village-1"]!.player--,
    r=>r.villages["village-1"]!.built[0]!.day=48,
    r=>r.villages["village-2"]!.guilds.rescue=50
  ];
  for(const change of changes){
    const bad=structuredClone(t);
    change(bad.regionLife!);
    expect(()=>reload(bad)).toThrow(/regional guild career or village project/);
  }
});
