import {readFileSync} from "node:fs";
import {join} from "node:path";
import {expect,it} from "vitest";
import {library} from "../content";
import {indexLibrary} from "./library";
import {ARCHIVE_LIMIT,archiveTrip,unpackTrip} from "./replayArchive";
import {exportSave,importSave} from "./save";
import {keepTrip} from "./town/homecoming";
import {edit} from "./town/internal";
import {TRIP_HISTORY} from "./town";

const ix=indexLibrary(library);
const raw=readFileSync(join(import.meta.dirname,"fixtures/saves/v53.json"),"utf8");
const load=()=>importSave(ix,raw);
const epoch=new Date(0);

it("keeps the latest report once, without altering the in-memory town",()=>{
  const town=load();
  const before=JSON.stringify(town);
  const saved=exportSave(town,epoch);
  const file=JSON.parse(saved);
  expect(file.town.lastTrip).toBeUndefined();
  expect(file.town.lastTripIndex).toBe(0);
  expect(saved.length).toBeLessThan(raw.length/2);
  expect(JSON.stringify(town)).toBe(before);
  const restored=importSave(ix,saved);
  expect(restored.lastTrip).toBe(restored.trips[0]);
  expect(restored).toEqual(town);
  expect(exportSave(restored,epoch)).toBe(saved);
});

it("preserves a divergent legacy report even when seeds match",()=>{
  const file=JSON.parse(raw);
  file.town.lastTrip.goldEarned+=5;
  const town=importSave(ix,JSON.stringify(file));
  const restored=importSave(ix,exportSave(town,epoch));
  expect(restored.lastTrip!.goldEarned).toBe(restored.trips[0]!.goldEarned+5);
});

it("rotates only reports and leaves pending letters, replies and diaries alone",()=>{
  const town=load();
  const hero=town.roster[0]!;
  const record=town.records[hero.id]!;
  record.diary=[{day:1,words:"I promised to come home.",milestone:true}];
  record.letters=[{due:30,words:"Remember the fair."}];
  town.advisor={seed:4,journal:[],dismissed:{},archive:[
    {id:"letter",day:1,name:hero.name,senderId:hero.id,title:"At home",text:"We missed you.",reply:"I'll be there."}]};
  const initial=town.lastTrip!;
  for(let seed=1;seed<=12;seed++)keepTrip(town,{...initial,seed,name:"Éowyn · "+seed});
  const copy=edit(town);
  keepTrip(copy,{...initial,seed:13});
  expect(town.trips.at(-1)!.seed).toBe(12);
  const back=importSave(ix,exportSave(town,epoch));
  expect(back.trips).toHaveLength(TRIP_HISTORY);
  expect(back.replayArchive).toHaveLength(ARCHIVE_LIMIT);
  expect(back.replayArchive!.map(a=>unpackTrip(a.report).seed)).toEqual([3,4,5,6,7,8]);
  expect(back.trips.map(t=>t.seed)).toEqual([9,10,11,12]);
  expect(back.records).toEqual(town.records);
  expect(back.advisor).toEqual(town.advisor);
  expect(unpackTrip(back.replayArchive![0]!.report).name).toBe("Éowyn · 3");
});

it("keeps a witness account separate from the later complete replay",()=>{
  const t=load().lastTrip!;
  const witness=archiveTrip({...t,account:{by:"Fenn",room:2,floor:1},
    result:{...t.result,log:t.result.log.slice(0,3)}});
  expect(witness.key).not.toBe(archiveTrip(t).key);
  expect(unpackTrip(witness.report).result.log).toHaveLength(3);
  expect(unpackTrip(archiveTrip(t).report)).toEqual(t);
});

it("rejects broken references, corrupted streams and oversized decode requests",()=>{
  const file=JSON.parse(exportSave(load(),epoch));
  file.town.lastTripIndex=5;
  expect(()=>importSave(ix,JSON.stringify(file))).toThrow(/reference/);
  file.town.lastTripIndex=0;
  const packed=file.town.trips[0];
  packed.data=packed.data.slice(0,-8)+"AAAAAAAA";
  expect(()=>importSave(ix,JSON.stringify(file))).toThrow(/damaged/);
  packed.bytes=2**34;
  expect(()=>importSave(ix,JSON.stringify(file))).toThrow(/damaged/);
});

it("opens the guild with a damaged older replay but rejects an unsafe archive index",()=>{
  const town=load();
  town.replayArchive=[archiveTrip(town.lastTrip!)];
  const file=JSON.parse(exportSave(town,epoch));
  const archived=file.town.replayArchive[0];
  archived.report.data="broken";
  const restored=importSave(ix,JSON.stringify(file));
  expect(restored.lastTrip).toEqual(town.lastTrip);
  expect(()=>unpackTrip(restored.replayArchive![0]!.report)).toThrow(/damaged/);
  archived.heroes=null;
  expect(()=>importSave(ix,JSON.stringify(file))).toThrow(/archive index/);
});
