import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown,rest,cantLaunch,assignPost} from "./town";
import {awaySet,retainerBill} from "./town/read";
import {quit} from "./town/days";
import {grant,leaveDay,defer,answerLetter,culture,returnChance,reconcileTrust} from "./town/leave";
import {opinion,rememberMaster,peakTrust,betray} from "./town/loyalty";
import {exportSave,importSave} from "./save";
import {conversations} from "../ui/tutorial/conversations";
const ix=indexLibrary(library);
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.gold=1000;
  t.day=25;
  t.roster[0]!.backstory="farmhand";
  t.party=t.roster.slice(0,3).map(x=>x.id);
  const id=t.party[0]!;
  t.records[id]!.trips=3;
  return t;
}
const tick=(t:ReturnType<typeof guild>)=>leaveDay(ix,t,h=>quit(ix,t,h));
const copy=(t:ReturnType<typeof guild>)=>importSave(ix,exportSave(t,new Date()));

it.each(["friend","exam","family"] as const)("paid voluntary leave for %s costs staff time",kind=>{
  const original=guild(),id=original.party[0]!;
  let t=grant(original,id,kind);
  expect(t.gold).toBe(original.gold);
  expect(retainerBill(ix,t)).toBe(retainerBill(ix,original));
  expect(awaySet(t).has(id)).toBe(true);
  expect(t.party).not.toContain(id);
  expect(cantLaunch(ix,{...t,party:[id]})).toContain("on leave");
  expect(()=>assignPost(ix,t,id,"salvage")).toThrow(/leave/);
  const back=t.personal!.away[0]!.back;
  t=copy(t);
  while(t.day<back)t=rest(ix,t,heroNames);
  expect(awaySet(t).has(id)).toBe(false);
  expect(opinion(t,id).score).toBe(1);
  expect(grant(t,id,kind)).toBe(t);
});
it.each([["good","one last time"],["neutral","died yesterday"],["evil","piece of shit"]] as const)("remembers a missed goodbye for %s", (alignment,words)=>{
  let t=guild();
  const id=t.party[0]!;
  t.roster[0]!.alignment=alignment;
  tick(t);
  const due=t.personal!.need!.due;
  while(t.day<due){
    t=defer(t,id);
    expect(defer(t,id)).toBe(t);
    t.day++;tick(t);
  }
  expect(conversations(ix,t)[0]?.title).toBe("Last day to leave");
  const ok=grant(t,id,"family");
  expect(ok.personal!.need).toBeUndefined();
  expect(opinion(ok,id).score).toBe(0);
  t.day++;tick(t);
  expect(opinion(t,id).score).toBe(-8);
  expect(t.personal!.bereaved[id]).toEqual(["mother"]);
  expect(conversations(ix,t)[0]?.text.toLowerCase()).toContain(words);
  expect(culture(t)).toBe("Orders above all");
});
it("uses peak trust after a collapse and reconstructs older histories",()=>{
  const t=guild(),id=t.party[0]!;
  expect(returnChance(t,id)).toBe(50);
  const m=rememberMaster(t,id,6,"Earned");
  rememberMaster(t,id,-12,"Lost");
  expect(returnChance(copy(t),id)).toBe(80);
  delete m.maximum;
  expect(peakTrust(m)).toBe(6);
  rememberMaster(t,id,20,"Restored");
  expect(returnChance(t,id)).toBe(95);
});
it("rolls once on leaving, survives reload and resolves both outcomes",()=>{
  const outcomes=new Set<boolean>();
  for(let i=0;i<40&&outcomes.size<2;i++){
    const t=guild(),id=t.party[0]!;
    t.seed+=i*97;
    rememberMaster(t,id,-5,"Betrayed");
    tick(t);
    const leave=t.personal!.away[0]!;
    expect(t.personal!.need).toBeUndefined();
    expect(leave.chance).toBe(50);
    expect(awaySet(t).has(id)).toBe(true);
    const loaded=copy(t);
    expect(loaded.personal!.away[0]!.returns).toBe(leave.returns);
    outcomes.add(leave.returns!);
    loaded.day=leave.back;tick(loaded);
    expect(loaded.roster.some(x=>x.id===id)).toBe(leave.returns);
    expect(loaded.personal!.away).toHaveLength(0);
  }
  expect(outcomes.size).toBe(2);
});
it("allows a single return by letter without duplicating stored supplies",()=>{
  const t=guild(),h=t.roster[0]!;
  quit(ix,t,h);
  t.day+=7;tick(t);
  const card=t.companions.exits!.at(-1)!;
  const u=answerLetter(ix,t,h.id,card.day,true);
  expect(u.roster.at(-1)?.id).toBe(h.id);
  expect(u.roster.at(-1)?.pack).toEqual([]);
  expect(answerLetter(ix,u,h.id,card.day,true)).toBe(u);
});
it("softens a remembered wound once while keeping the minimum",()=>{
  const t=guild(),h=t.roster[0]!;
  const m=betray(t,h.id,"promise",5,"Promise");
  t.day+=8;
  rememberMaster(t,h.id,5,"Rebuilt");
  reconcileTrust(t,h);
  expect(m.lows?.promise).toBe(-5);
  rememberMaster(t,h.id,3,"Above and beyond");
  reconcileTrust(t,h);reconcileTrust(t,h);
  expect(m.minimum).toBe(-5);
  expect(m.lows?.promise).toBe(-4);
});

it("locks the peak-adjusted chance when leaving and gives no advance answer in the inbox",()=>{
  const t=guild(),id=t.party[0]!;
  rememberMaster(t,id,6,"High point");
  rememberMaster(t,id,-11,"Lost faith");
  tick(t);
  expect(t.personal!.away[0]?.chance).toBe(80);
  expect(conversations(ix,t).find(x=>x.title==="An empty bunk")?.text).toContain("80%");
  expect(conversations(ix,t).some(x=>x.leave)).toBe(false);
  rememberMaster(t,id,14,"Changed while away");
  expect(copy(t).personal!.away[0]?.chance).toBe(80);
});
