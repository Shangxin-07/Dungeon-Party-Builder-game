import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {addParty,autoStart,awaySet,cantLaunch,launch,newTown,rest,type TownState} from "./town";
import {dispatchOverland,previewOverland,roadStatus,type Order} from "./town/overland";
import {filedAway,removeParty,toggleParty} from "./town/parties";
import {dismiss} from "./town/roster";
import {retainerBill} from "./town/read";
import {options} from "../ui/town/advance";

function guild(day=152){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.day=day;
  t.gold=1500;
  t.materials.timber=20;
  t.materials.planks=20;
  t.folk.food=30;
  t.buildings.gate=4;
  t.buildings.palisade=5;
  return t;
}
const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
const escort:Order={job:"escort",destination:"village-1",avoidFords:false};

it.each(["escort","survey","medicine","delivery"] as const)("sends, reloads and pays a %s crew once",job=>{
  const t=addParty(ix,guild());
  const order={...escort,job,destination:job==="survey"?"forest-1":"village-1"};
  const {trip:a,shares,block}=previewOverland(ix,t,order);
  expect(block).toBeUndefined();
  const before=exportSave(t,new Date(0));
  let u=dispatchOverland(ix,t,order);
  expect(exportSave(t,new Date(0))).toBe(before);
  expect(u.gold).toBe(t.gold-a.expenses);
  expect(u.overland!.visits).toEqual([]);
  expect(u.stash.length).toBe(t.stash.length-Number(job==="medicine"));
  expect(u.materials.timber).toBe(job==="delivery"?14:20);
  expect(u.party).toEqual([]);
  expect(u.orders).toEqual(t.orders);
  expect(u.seed).toBe(t.seed);
  expect(retainerBill(ix,u)).toBe(0);
  expect(filedAway(u,0)).toBe(true);
  expect(options(u).find(o=>o.label==="Next return")!.days).toBeGreaterThan(0);
  expect(()=>removeParty(ix,u,0)).toThrow(/overland/);
  expect(()=>dismiss(ix,u,a.crew[0]!)).toThrow(/overland/);
  expect(()=>toggleParty(ix,u,a.crew[0]!)).toThrow(/overland/);
  expect(cantLaunch(ix,{...u,party:a.crew})).toMatch(/overland/);
  expect(roadStatus(a,a.arrival)).toContain("At destination");
  expect(roadStatus(a,a.returning)).toContain("Homeward");
  while(u.day<a.back){
    u=reload(u);
    expect(awaySet(u)).toEqual(new Set(a.crew));
    expect(u.overland!.reports).toHaveLength(0);
    u=rest(ix,u,heroNames);
  }
  expect(u.overland!.active).toEqual([]);
  expect(u.overland!.reports).toEqual([{...a,shares}]);
  expect(u.overland!.visits).toEqual([{job,destination:a.destination,back:a.back}]);
  expect(u.ledger.find(l=>l.kind==="roadFees")?.amount).toBe(a.fee+a.reimbursement);
  expect(u.ledger.find(l=>l.kind==="shares"&&l.day===u.day)?.amount).toBe(-shares);
  for(const h of u.roster){
    expect(h.fatigue).toBe(a.fatigue);
    expect(u.records[h.id]!.diary?.some(d=>d.words.includes(a.place))).toBe(true);
  }
  const next=rest(ix,reload(u),heroNames);
  expect(next.overland!.reports).toHaveLength(1);
  expect(next.ledger.filter(l=>l.kind==="roadFees")).toHaveLength(1);
});

it("uses arrival-season cargo, checks homeward closures and charges waits",()=>{
  const t=guild(59);
  const delivery={...escort,job:"delivery"} as const;
  expect(previewOverland(ix,t,delivery).trip.cargo).toBe("8 planks");
  const sent=dispatchOverland(ix,t,delivery);
  expect(sent.materials.planks).toBe(12);
  expect(sent.folk.food).toBe(30);
  const winter=dispatchOverland(ix,guild(1),delivery);
  expect(winter.folk.food).toBe(14);
  const survey={job:"survey",destination:"mountains-2",avoidFords:true} as const;
  const {trip,wait}=previewOverland(ix,guild(332),survey);
  expect(wait).toBe(89);
  expect(trip.arrival).toBe(335);
  expect(trip.inward).toContain("Winter snow");
  expect(trip.back).toBe(428);
  expect(trip.expenses).toBe(96*trip.crew.length);
});

it("rejects invalid jobs, short supplies, double booking and unfit parties",()=>{
  const t=guild();
  expect(()=>dispatchOverland(ix,{...t,gold:0},escort)).toThrow(/gold/);
  expect(()=>dispatchOverland(ix,t,{...escort,destination:"home"})).toThrow(/destination/);
  expect(()=>dispatchOverland(ix,{...t,stash:[]},{...escort,job:"medicine"})).toThrow(/bandages/);
  expect(()=>dispatchOverland(ix,{...t,party:t.party.slice(0,1)},escort)).toThrow(/two heroes/);
  const sent=dispatchOverland(ix,t,escort);
  expect(()=>dispatchOverland(ix,{...sent,party:t.party},escort)).toThrow(/already/);
  expect(()=>dispatchOverland(ix,{...sent,party:t.party},{...escort,destination:"village-2"})).toThrow(/home/);
  t.roster[0]!.fatigue=95;
  expect(()=>dispatchOverland(ix,t,escort)).toThrow(/rested/);
});

it("keeps disjoint dungeon and road parties independent and rejects corrupt saves",()=>{
  const t=guild(),ids=t.party.splice(2);
  const sent=dispatchOverland(ix,t,escort);
  const both=launch(ix,{...sent,party:ids},heroNames);
  expect(awaySet(reload(both)).size).toBe(4);
  const a=both.overland!.active[0]!;
  for(const change of [{back:a.back+1},{fee:5000},{crew:ids},{crew:[a.crew[0],a.crew[0]]},{destination:"river-1"}]){
    const raw=JSON.parse(exportSave(both,new Date(0)));
    Object.assign(raw.town.overland.active[0],change);
    expect(()=>importSave(ix,JSON.stringify(raw))).toThrow(/overland/);
  }
});

it("restores survey notes from v69 and rejects duplicate, impossible or future visits",()=>{
  const file=readFileSync(new URL("./fixtures/saves/v69.json",import.meta.url),"utf8");
  const t=reload(importSave(ix,file));
  const visit={job:"survey",destination:"forest-1",back:12};
  expect(t.overland!.visits).toEqual([visit]);
  for(const visits of [[],[visit,visit],[{...visit,job:"escort"}],[{...visit,back:13}]]){
    const raw=JSON.parse(exportSave(t,new Date(0)));
    raw.town.overland.visits=visits;
    expect(()=>importSave(ix,JSON.stringify(raw))).toThrow(/overland/);
  }
});

it("keeps a survey through report rollover and updates the latest repeat visit",()=>{
  let t=guild();
  const crew=[...t.party];
  for(let i=0;i<13;i++){
    t=dispatchOverland(ix,t,i?escort:{...escort,job:"survey",destination:"forest-1"});
    while(t.overland!.active.length)t=rest(ix,t,heroNames);
    for(const id of crew)t=toggleParty(ix,t,id);
    if(i<12)t=rest(ix,t,heroNames);
  }
  const log=reload(t).overland!;
  expect(log.reports).toHaveLength(12);
  expect(log.reports.every(r=>r.job==="escort")).toBe(true);
  expect(log.visits).toEqual([
    expect.objectContaining({destination:"forest-1",job:"survey"}),
    {destination:escort.destination,job:"escort",back:t.day}
  ]);
});
