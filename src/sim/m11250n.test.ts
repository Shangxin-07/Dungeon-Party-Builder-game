import { heartReport, casualties } from "../ui/town/casualties";
import { shardSummary, shardProgress } from "./town/shards";
import { addNewFloors } from "./dungeon";
import type { TripReport } from "./town";
import { expect, it } from "vitest";
import { heroNames, library } from "../content";
import { indexLibrary } from "./library";
import { exportSave, importSave } from "./save";
import { autoStart, newTown, rest, type TownState } from "./town";
import { hirePorter } from "./town/roster";
import { assignBench, canWork, queueJob, stalledWorkshops, workshopDay, workRate } from "./town/workshops";
import { grant } from "./town/leave";
import { saveParty, toggleParty, pickAvailable } from "./town/parties";
import { newBody, resurrect } from "./town/bodies";
import { tributeDay } from "./town/legacy";
import { openVisit } from "./town/visitHistory";
import { line } from "./town/episodes";
import { knownMonsters } from "./research";

const ix=indexLibrary(library);
const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
const guild=()=>saveParty(ix,autoStart(ix,newTown(ix,heroNames,14)),0);

it("starts the skipped guild with defences and free class choices",()=>{
  const t=newTown(ix,heroNames,14,{skipOpening:true});
  expect(t.buildings).toMatchObject({palisade:1,gate:1});
  expect(t.materials.timber).toBeGreaterThanOrEqual(4);
  expect(t.freeHires).toBeGreaterThan(0);
  expect(autoStart(ix,t).party.length).toBeGreaterThan(0);
});

it("spots an empty smithy before settlement and lets a fit porter finish two bands",()=>{
  let t=newTown(ix,heroNames,14);
  const id=t.recruits[0]!.id;
  expect(canWork(t.recruits[0]!,new Set())).toBe(false);
  t=hirePorter(ix,t,id);
  t.buildings.blacksmith=1;
  t.materials["iron-ore"]=2;
  t=queueJob(ix,t,"blacksmith","iron-bands");
  expect(stalledWorkshops(ix,t)).toContain("blacksmith");
  t=reload(assignBench(ix,t,id,"blacksmith"));
  const h=t.roster[0]!, recipe=ix.recipe("iron-bands");
  expect(workRate(ix,h,recipe)).toBeCloseTo(workRate(ix,{...h,porter:undefined},recipe)/2);
  expect(stalledWorkshops(ix,t)).toEqual([]);
  expect(canWork(h,new Set([id]))).toBe(false);
  for(let i=0;i<4;i++) workshopDay(ix,t,new Set());
  expect(t.materials["iron-bands"]).toBe(2);
});

it("restores leave on the return morning across saves and honours a manual edit",()=>{
  const t=guild(), id=t.party[0]!;
  let u=reload(grant(t,id,"friend"));
  expect(u.party).not.toContain(id);
  let v=toggleParty(ix,u,u.party[0]!);
  const back=u.personal!.away[0]!.back;
  while(u.day<back){u=rest(ix,u,heroNames);v=rest(ix,v,heroNames);}
  expect(u.party).toEqual(t.party);
  expect(v.party).not.toContain(id);
});

it("restores a recovered saved member without rewriting the file",()=>{
  const t=guild(),h=t.roster[0]!;
  h.hp=0;
  const u=pickAvailable(ix,t,0);
  expect(u.party).not.toContain(h.id);
  u.roster[0]!.hp=10;
  expect(rest(ix,u,heroNames).party).toEqual(t.party);
});

it("remembers the resurrection when the same hero dies again",()=>{
  const t=guild(),h=t.roster.shift()!;
  t.party=t.party.filter(id=>id!==h.id);
  t.buildings.temple=1;t.gold=5000;t.materials["bone-dust"]=50;
  const body=newBody(t,{...h,condition:"dead",hp:0},1,2);
  t.bodies.push(body);
  const u=resurrect(ix,pickAvailable(ix,t,0),body.id);
  expect(u.party).toContain(h.id);
  const v=reload(u);
  v.day+=10;
  v.roster=v.roster.filter(x=>x.id!==h.id);
  v.memorial.push({heroId:h.id,day:v.day,floor:5,fate:"dead",name:h.name,classId:h.classId,record:v.records[h.id]!});
  tributeDay(ix,v,u);
  expect(v.stories?.tributes?.at(-1)?.words).toContain(h.name+" came back to us on day "+u.day);
});

it("deals all six dye exams across campaigns and preserves the letter after reload",()=>{
  const letters=new Set<string>();
  for(let seed=1;seed<=12;seed++){
    const t=autoStart(ix,newTown(ix,heroNames,seed));
    const p=t.personal??={away:[],care:0,events:[],next:1,serial:0,visits:{},bereaved:{}};
    const id=t.roster[0]!.id;
    const q=openVisit(t,p,{kind:"exam",scene:6,id,due:5,next:1,later:0});
    const u=reload(t);
    expect(line(u.personal!.requests![id]![0]!,3,u)).toEqual(line(q,3,t));
    letters.add(line(q,3,t));
  }
  expect(letters.size).toBe(6);
});

it("distinguishes a field report from a sighting",()=>{
  const t=guild();
  t.fieldwork={returns:{},reports:["ghast"]};
  expect(knownMonsters(t).has("ghast")).toBe(true);
  expect(knownMonsters(t,false).has("ghast")).toBe(false);
});

it("keeps the original fifteen separate once new stairs appear",()=>{
  const t=guild();
  const first=library.hearts[0]!;
  for(const s of library.shards.filter(s=>s.floor<5))
    for(const q of s.shards)t.shards[q.id]={found:1};
  const initial=shardSummary(shardProgress(ix,t));
  expect(initial).toBe("Hearthstone · 15 of 15 shards found");
  t.dungeon.hearts[first.id]={reached:1,shut:{day:100,by:"A"}};
  addNewFloors(ix,t.dungeon);
  expect(shardSummary(shardProgress(ix,t))).toContain(initial+" · Coalstone · 0 of ");
});

it("keeps the heart result beside losses and out of partial reports",()=>{
  const t=guild(), h=t.roster[0]!;
  const trip={result:{orders:{core:true,targetFloor:5},core:{heart:"hearthstone",shut:true},
    party:[{...h,condition:"dead"}]}} as unknown as TripReport;
  expect(heartReport(trip)).toContain("Hearthstone shut off");
  expect(casualties(trip)).toContain(h.name);
  expect(heartReport({...trip,account:{by:"A",floor:2,room:1}})).toBe("");
});
