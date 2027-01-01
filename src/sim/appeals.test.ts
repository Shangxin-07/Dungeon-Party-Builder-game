import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import {timeFixture} from "../../scripts/timeFixture";
import {campaignNames} from "../content/names";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {rest,type TownState} from "./town";
import {appealMorning,appealQuote,respond,sceneKey} from "./town/appeals";
import type {Response} from "./town/appealStories";
import {weeklyEconomy} from "./town/economy";
import {localTie} from "./town/localTies";
import {dispatchOverland} from "./town/overland";

const base=timeFixture("mended");
const save=(t:TownState)=>exportSave(t,new Date(0));
const reload=(t:TownState)=>importSave(ix,save(t));
const answer=(t:TownState,c:Response)=>respond(ix,t,c,appealQuote(ix,t)!);
const next=(t:TownState)=>reload(rest(ix,t,campaignNames));
function until(t:TownState,day:number){
  while(t.day<day)t=next(t);
  return t;
}

it("offers one optional request per fortnight after the chapter, without spending a story on previews or skips",()=>{
  const before=save(base);
  const q=appealQuote(ix,base)!;
  expect(q).toMatchObject({day:292,opened:292,closes:306,village:"Highwick",contact:"Una",kind:"famine",index:0});
  expect(appealQuote(ix,{...base,afterStone:undefined})).toBeUndefined();
  expect(appealQuote(ix,{...base,closed:"retired"})).toBeUndefined();
  expect(appealQuote(ix,base)).toEqual(q);
  expect(save(base)).toBe(before);
  const later=until(base,348);
  expect(appealQuote(ix,later)).toMatchObject({title:q.title,kind:q.kind,index:0});
  expect(later.appeals).toBeUndefined();
  expect(()=>respond(ix,later,"fund",q)).toThrow(/changed/);
});

it("uses only real speakers at home and preserves who held each view after a change of alignment",()=>{
  const t=structuredClone(base);
  t.roster[1]!.alignment="neutral";
  const q=appealQuote(ix,t)!;
  expect(q.voices.map(v=>[v.name,v.backs])).toEqual([["Tavish","fund"],["Wren","share"],["Kerensa","decline"]]);
  t.roster[0]!.condition="downed";
  expect(()=>respond(ix,t,"fund",q)).toThrow(/changed/);
  const sent=answer(t,"fund");
  expect(sent.appeals![0]!.voices[0]!.name).toBe("Ragnhild");
  sent.roster[1]!.alignment="good";
  const restored=reload(sent);
  expect(restored.appeals![0]!.voices[1]).toEqual(q.voices[1]);
  expect(restored.records[q.voices[1]!.hero]!.diary![0]!.words).toContain(q.voices[1]!.line);
  const away=dispatchOverland(ix,base,{job:"escort",destination:q.id,avoidFords:false});
  expect(appealQuote(ix,away)!.voices).toEqual([]);
  expect(reload(answer(away,"decline")).overland).toEqual(away.overland);
});

it("guards resources and stale prices, flags payroll and food risk, and leaves a free way out",()=>{
  const t=structuredClone(base);
  t.gold=30;
  const q=appealQuote(ix,t)!;
  expect(q.plans.fund.block).toMatch(/2 more gold/);
  expect(q.plans.share.block).toMatch(/8 more food/);
  expect(()=>answer(t,"fund")).toThrow(/gold/);
  expect(()=>answer(t,"share")).toThrow(/food/);
  expect(()=>answer(t,"toString" as Response)).toThrow(/changed/);
  t.gold=32;
  expect(appealQuote(ix,t)!.plans.fund.warning).toMatch(/full pay/);
  expect(()=>respond(ix,t,"fund",q)).toThrow(/changed/);
  t.folk.food=8;
  t.folk.count=3;
  expect(appealQuote(ix,t)!.plans.share.warning).toMatch(/shortage/);
  expect(answer(t,"decline").gold).toBe(t.gold);
  expect(t.appeals).toBeUndefined();
});

it("sends only available stock and never pays or credits a second time after loading",()=>{
  const t=structuredClone(base);
  t.folk.food=10;
  delete t.economy;
  const q=appealQuote(ix,t)!;
  const paid=reload(respond(ix,t,"share",q));
  expect(paid.folk.food).toBe(2);
  expect(weeklyEconomy(paid)).toMatchObject({sent:8,reconciled:true});
  expect(()=>respond(ix,paid,"fund",q)).toThrow(/closed/);
  expect(appealQuote(ix,paid)).toBeUndefined();
  const replied=until(paid,296);
  const work=replied.regionLife!.villages[q.id]!;
  expect(work.player).toBe(1);
  const before=save(replied);
  appealMorning(replied);
  expect(save(replied)).toBe(before);
  expect(replied.appeals![0]!.outcome).toContain("garden roots");
});

it("settles two overlapping replies in date order, even when the newer letter arrives first",()=>{
  const a=answer(until(base,305),"decline");
  expect(a.appeals![0]!.plan.due).toBe(312);
  const b=answer(next(a),"fund");
  expect(b.appeals!.map(r=>r.kind)).toEqual(["refugees","famine"]);
  const first=until(b,308);
  expect(first.appeals!.map(r=>!!r.outcome)).toEqual([true,false]);
  const last=until(first,312);
  expect(last.appeals!.map(r=>!!r.outcome)).toEqual([true,true]);
  expect(last.gold).toBe(until(base,312).gold-48);
});

it("keeps a same-day escort return separate from a pledge and preserves the extra-work pathway",()=>{
  const t=structuredClone(base);
  t.party.splice(2);
  const id=appealQuote(ix,t)!.id;
  const away=dispatchOverland(ix,t,{job:"escort",destination:id,avoidFords:false,local:{choice:"both",index:0}});
  const returned=until(away,away.overland!.active[0]!.back);
  const paid=reload(answer(returned,"fund"));
  const link=localTie(paid,id);
  expect(link.history.map(h=>h.kind)).toEqual(["aidGrant","both"]);
  expect(link).toMatchObject({trust:2,reputation:1,count:1});
  expect(link.lastChoice!.crew).toEqual(t.party);
  expect(paid.overland).toEqual(returned.overland);
});

it("upgrades v77 mid-dispute with no invented appeal or lost council work",()=>{
  const raw=readFileSync(new URL("./fixtures/saves/v77.json",import.meta.url),"utf8");
  const old=JSON.parse(raw).town;
  const t=reload(importSave(ix,raw));
  expect(t.council).toEqual(old.council);
  expect(t.trade).toEqual(old.trade);
  expect(t.appeals).toBeUndefined();
  expect(appealQuote(ix,t)).toMatchObject({day:295,opened:292,index:0});
  const restored=until(answer(t,"fund"),297);
  expect(restored.folk.food).toBe(8);
  expect(restored.trade!.active!.dispute!.missed).toBe(3);
  expect(restored.appeals![0]!.outcome).toBeTruthy();
  expect(weeklyEconomy(restored)?.reconciled).toBe(true);
});

it("rejects forged receipts, missing payments, counterfeit voices and impossible reports",()=>{
  const t=answer(base,"fund");
  const invalid=(change:(s:TownState)=>void)=>{
    const s=structuredClone(t);
    change(s);
    expect(()=>reload(s)).toThrow(/Damaged/);
  };
  invalid(s=>s.appeals![0]!.voices[0]!.line="Invented");
  invalid(s=>s.appeals![0]!.voices.reverse().push(s.appeals![0]!.voices[0]!));
  invalid(s=>s.appeals![0]!.plan.work++);
  invalid(s=>s.appeals![0]!.plan.due--);
  invalid(s=>s.appeals![0]!.plan.gold--);
  invalid(s=>s.appeals![0]!.outcome="Too soon");
  invalid(s=>s.appeals!.push(s.appeals![0]!));
  invalid(s=>s.ledger=s.ledger.filter(l=>l.kind!=="relief"));
  invalid(s=>delete s.localTies);
  invalid(s=>s.sceneCounts![sceneKey("famine")]=2);
});
