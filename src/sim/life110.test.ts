import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,launchAndWait,newTown} from "./town";
import {retire,retireAt} from "./town/settlement";
import {opinion} from "./town/loyalty";
import {grant} from "./town/leave";
import {exportSave,importSave} from "./save";
import {respond,investigateReturn,inheritTrail,openTrails,needsHeir,hearthPages,preferred} from "./town/investigations";

const ix=indexLibrary(library);
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,1));
  t.buildings["guild-hall"]=1;
  t.party=t.roster.slice(0,3).map(x=>x.id);
  const h=t.roster[0]!,x=t.roster[1]!;
  t.records[h.id]!.trips=retireAt(t,h);
  investigateReturn(t,h,new Set([1]));
  return {t,h,x};
}
const load=(t:ReturnType<typeof guild>["t"])=>importSave(ix,exportSave(t,new Date(0)));

it("one request per floor, scoped to its returning investigator and visited rooms",()=>{
  const {t,h,x}=guild();
  investigateReturn(t,x,new Set([1]));
  expect(t.investigations).toHaveLength(1);
  expect(respond(t,1,x.id,"accept")).toBe(t);
  expect(respond(t,1,h.id,"sell")).toBe(t);
  const u=load(respond(t,1,h.id,"accept"));
  expect(t.investigations![0]!.accepted).toBeUndefined();
  investigateReturn(u,x,new Set([1]));
  investigateReturn(u,h,new Set([2]));
  expect(u.investigations![0]!.found).toBeUndefined();
  const v=launchAndWait(ix,u,heroNames);
  expect(v.investigations![0]!.found).toBe(v.day);
  expect(v.records[h.id]!.diary?.some(e=>e.words.includes("fresh wick"))).toBe(true);
});

it.each(["good","neutral","evil"] as const)("resolves %s choices exactly once and allows dissent",alignment=>{
  const {t,h}=guild();
  h.alignment=alignment;
  const u=respond(t,1,h.id,"accept");
  investigateReturn(u,h,new Set([1]));
  for(const choice of ["share","sell","study"] as const){
    const v=load(respond(u,1,h.id,choice));
    expect(opinion(v,h.id).score).toBe(choice===preferred(h)?1:-1);
    expect(v.roster[0]!.stats.WIL).toBe(h.stats.WIL+Number(choice==="study"));
    expect(v.gold).toBe(u.gold+(choice==="sell"?18:0));
    expect(v.materials.timber??0).toBe((u.materials.timber??0)+(choice==="share"?2:0));
    expect(respond(v,1,h.id,"sell")).toBe(v);
    expect(hearthPages(v).at(-1)).toContain(h.name);
  }
});

it("does not take a lead from a missing or absent adventurer",()=>{
  const {t,h,x}=guild();
  const leave=grant(t,h.id,"friend");
  expect(respond(leave,1,h.id,"accept")).toBe(leave);
  expect(respond(leave,1,x.id,"inherit")).toBe(leave);
  t.roster.shift();
  t.memorial.push({heroId:h.id,name:h.name,classId:h.classId,record:t.records[h.id]!,day:t.day,floor:1,fate:"lost"});
  expect(needsHeir(t,t.investigations![0]!)).toBe(false);
  t.memorial[0]!.fate="dead";
  const u=load(respond(t,1,x.id,"inherit"));
  expect(u.investigations![0]!.owner).toBe(x.id);
  expect(u.investigations![0]!.origin).toBe(h.name);
  expect(respond(u,1,u.roster[1]!.id,"inherit")).toBe(u);
});

it("preserves a retired hero’s evidence and independent backstory progress",()=>{
  const {t,h,x}=guild();
  const u=respond(t,1,h.id,"accept");
  investigateReturn(u,h,new Set([1]));
  u.records[h.id]!.unfinishedTrail={name:h.name,stage:1,backstory:"miners-child"};
  const v=load(retire(u,h.id,"Advisor"));
  expect(openTrails(v)[0]?.canPass).toBe(true);
  const w=inheritTrail(respond(v,1,x.id,"inherit"),h.id,x.id);
  expect(w.investigations![0]?.found).toBe(t.day);
  const original=w.roster[0]!.backstory;
  investigateReturn(w,w.roster[0]!,new Set([5]));
  expect(w.records[h.id]!.unfinishedTrail!.stage).toBe(2);
  const y=load(w);
  investigateReturn(y,y.roster[0]!,new Set([5]));
  investigateReturn(y,y.roster[0]!,new Set([5]));
  expect(y.records[h.id]!.unfinishedTrail!.stage).toBe(3);
  expect(y.roster[0]!.backstory).toBe(original);
  expect(opinion(y,x.id).score).toBe(1);
});

it("keeps the ending hidden until the heart is actually stilled",()=>{
  const {t}=guild();
  expect(hearthPages(t)).toHaveLength(1);
  t.story["first-shard"]=2;
  expect(hearthPages(t).join(" ")).toContain("shard");
  expect(hearthPages(t).join(" ")).not.toContain("last bell");
  t.story["the-heart-stilled"]=20;
  expect(hearthPages(load(t)).join(" ")).toContain("last bell");
});
