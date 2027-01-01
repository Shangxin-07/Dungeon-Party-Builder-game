import {expect,it} from "vitest";
import {timeFixture} from "../../scripts/timeFixture";
import {councilSceneCount,councilVoices} from "./town/councilVoices";
import {businesses,localOrder} from "./town/localWork";
import {regionV1} from "./town/region";
import {villages} from "./town/villages";

const base=timeFixture("mended");

it("hears all twelve debates and invites all five village contacts without drawing on the town",()=>{
  const before=structuredClone(base);
  const hearings=Array.from({length:councilSceneCount},(_,i)=>councilVoices(base,i));
  expect(new Set(hearings.map(h=>h.topic)).size).toBe(12);
  for(const seat of ["worker","home","market"] as const){
    expect(new Set(hearings.map(h=>h[seat].line)).size).toBe(12);
    expect(councilVoices(base,councilSceneCount)[seat].line).toBe(hearings[0]![seat].line);
  }
  expect(hearings[0]!.worker.name).not.toBe(hearings[1]!.worker.name);
  expect(hearings[0]!.home.name).not.toBe(hearings[1]!.home.name);
  const visitors=villages(regionV1(base.regionSeed));
  expect(hearings.slice(0,5).map(h=>h.market.name)).toEqual(visitors.map(v=>v.contact));
  expect(hearings[5]!.market).toMatchObject({name:visitors[0]!.contact,role:expect.stringContaining(visitors[0]!.site.name)});
  expect(councilVoices(base,0)).toEqual(hearings[0]);
  expect(base).toEqual(before);
});

it("rotates over the actual staffed households, leaving unavailable heroes out",()=>{
  const [school,watch]=businesses(base);
  const [guard,teacher]=base.roster;
  let t=localOrder(base,school!.shop.home,teacher!.id,3);
  t=localOrder(t,watch!.shop.home,guard!.id,0);
  const first=councilVoices(t,0);
  expect(first.worker).toMatchObject({name:teacher!.name,role:"Teaching"});
  expect(first.home.name).toBe(school!.owner!.name);
  const second=councilVoices(t,1);
  expect(second.worker).toMatchObject({name:guard!.name,role:"Guarding"});
  expect(second.home.name).toBe(watch!.owner!.name);
  t.roster[1]!.condition="downed";
  expect(councilVoices(t,0).worker.name).toBe(guard!.name);
  expect(first.worker.name).toBe(teacher!.name);
});

it("falls back to petitions when neither seat has someone to speak",()=>{
  const t=structuredClone(base);
  for(const h of t.roster)h.condition="downed";
  for(const home of Object.values(t.homes!))home.local=false;
  const panel=councilVoices(t,0);
  expect(panel.worker.role).toBe("Read by the clerk");
  expect(panel.home.role).toBe("Read by the clerk");
  expect(panel.market.name).toBe(councilVoices(base,0).market.name);
});
