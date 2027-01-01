import {expect,it} from "vitest";
import {regionV1} from "./town/region";
import {addWork,newWorks,validWorks,worksLevel,worksReport,workTotal} from "./town/villageWorks";
import {villages} from "./town/villages";

const places=villages(regionV1(4));

it("shows three distinct projects per livelihood without claiming unfinished work",()=>{
  const rows=places.flatMap(v=>{
    const jobs=worksReport(v);
    expect(jobs.map(j=>j.goal)).toEqual([6,18,36]);
    expect(jobs.every(j=>j.day===undefined&&j.by===undefined)).toBe(true);
    return jobs;
  });
  expect(new Set(rows.map(j=>j.title)).size).toBe(15);
  expect(new Set(rows.map(j=>j.description)).size).toBe(15);
  expect(worksLevel(undefined,100)).toBe(0);
});

it("credits the finishing contribution and preserves each departure date across reload",()=>{
  const w=newWorks();
  addWork(w,1,"rescue",3);
  addWork(w,2,"player",2);
  expect(w.built).toEqual([]);
  addWork(w,30,"local",1);
  for(const day of [31,45,60,72])addWork(w,day,"profit",3);
  for(const day of [80,96,112,128,144])addWork(w,day,"research",3);
  addWork(w,145,"player",2);
  addWork(w,146,"player",2,"Bram led the cart through the ford.");
  const saved=JSON.parse(JSON.stringify(w));
  expect(validWorks(saved,1,146)).toBe(true);
  expect([29,30,71,72,145,146].map(day=>worksLevel(saved,day))).toEqual([0,1,1,2,2,3]);
  expect(worksReport(places[0]!,saved)).toMatchObject([
    {goal:6,day:30,by:"local"},{goal:18,day:72,by:"profit"},{goal:36,day:146,by:"player",detail:"Bram led the cart through the ford."}
  ]);
  const before=structuredClone(w.built);
  // Imported records cannot replace the authored project text or threshold.
  Object.assign(saved.built[0],{title:{},goal:-1});
  expect(worksReport(places[0]!,saved)[0]).toMatchObject(worksReport(places[0]!)[0]!);
  expect(workTotal(w)).toBe(37);
  addWork(w,146,"rescue",4,"An unrelated later return.");
  expect(workTotal(w)).toBe(41);
  expect(w.built).toEqual(before);
});

it("rejects broken accounts, unsupported claims and out-of-order project dates",()=>{
  const w=newWorks();
  for(let day=1;day<=6;day++)addWork(w,day,"profit",3);
  expect(validWorks(w,1,6)).toBe(true);
  expect(validWorks(w,3,6)).toBe(false);
  expect(validWorks(w,1,5)).toBe(false);
  for(const changes of [
    {guilds:{caravan:18}},{guilds:[]},{guilds:{profit:-1}},{player:0.5},
    {local:Number.MAX_SAFE_INTEGER},{built:[]},{built:[...w.built].reverse()},
    {built:[{day:2,by:"profit",detail:"  "},w.built[1]]},{built:[{day:2,by:["profit"]},w.built[1]]},
    {built:[null,w.built[1]]},{built:[{day:2,by:"local"},w.built[1]]},
    {built:[{day:2,by:"rescue"},w.built[1]]},{built:[{day:2,by:"constructor"},w.built[1]]}
  ])expect(validWorks({...w,...changes} as typeof w,1,6)).toBe(false);
});
