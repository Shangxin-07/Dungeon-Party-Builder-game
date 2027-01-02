import {expect,it} from "vitest";
import {ix} from "../../ui/game";
import {ageing} from "../town/ageing";
import {newMining,setPlan,staffSite} from "./camp";
import {decodeMonth,encodeMonth} from "./save";
import {answerMonth,assign,nextMonth,newMonthly,planMonth,resumeMonth,type Duty,type MonthlyGame} from "./turn";

const reload=(g:MonthlyGame)=>decodeMonth(ix,encodeMonth(g));
function order(g:MonthlyGame,job:Duty,...positions:number[]){
  for(const i of positions)g=assign(g,g.town.roster[i]!.id,job);
  return g;
}
// Grant leave, let raids through and keep standing orders.
function advance(g:MonthlyGame){
  const next=nextMonth(ix,g);
  return planMonth(next.pending?resumeMonth(ix,answerMonth(ix,next,next.pending.incident.kind!=="raid")):next);
}
function may(seed:number){
  let g=newMining(ix,seed);
  for(let site=0;site<2;site++)g=advance(advance(staffSite(g)));
  return g;
}

it("keeps Livia’s two memories of Bran beyond the latest twelve diary entries and reports",()=>{
  // Keep gathering so that the stores are still worth defending after ten years.
  let g=order(may(30),"forage",5);
  const family=g.mine!.family;
  const life=g.town.people![family.personId]!.life;
  const founder=g.town.roster.find(h=>h.id===family.who)!;
  const age=ageing(g.town,founder,1)!.age;
  for(let month=4;month<120;month++)g=advance(g);
  const {town,mine,reports}=reload(g);
  expect(town.day).toBe(3651);
  expect(mine!.family).toEqual(family);
  expect(town.people![family.personId]).toMatchObject({name:"Bran",role:"brother",life});
  const miner=town.roster.find(h=>h.id===family.who)!;
  expect(miner.name).toBe("Livia");
  expect(ageing(town,miner)!.age).toBe(age+10);
  const diary=town.records[miner.id]!.diary!;
  const memories=diary.filter(e=>e.words.includes("Bran"));
  expect(memories.map(e=>e.day)).toEqual([151,41]);
  expect(diary.indexOf(memories[0]!)).toBeGreaterThanOrEqual(12);
  expect(reports.at(-1)!.from).toBeGreaterThan(151);
});

it("reports a raid between the last departure rations and the harvest without stopping the returning crew",()=>{
  let g=may(4);
  for(let month=5;month<=8;month++)g=advance(g);
  const september=order(setPlan(g,"first",{mission:"supply"}),"first",0,1);
  const october=order(order(advance(september),"second",2,3),"forage",5);
  expect(october.mine!.settlement!.raidIn).toBe(1);
  const end=nextMonth(ix,reload(october));
  expect(end.pending).toBeUndefined();
  const report=reload(end).reports[0]!;
  expect(report.events.filter(e=>e.text.includes("empty stores"))).toHaveLength(1);
  // June's breach costs 18 in July and August, then 12 in September.
  // Cutting the track in September lifts the charge for October.
  expect(end.reports.slice(1,4).map(r=>r.toll)).toEqual([12,18,18]);
  expect(report.toll).toBeUndefined();
  expect(report).toMatchObject({opening:{food:4},rations:4,harvest:4,lost:0,brace:0,
    wages:8,haul:20,shares:4,closing:{gold:170,food:4,timber:10}});
  expect(end.mine!.trips.map(t=>t.job)).toEqual(["second"]);
  // One measure of grain survives the two cuts and the raid.
  expect(end.mine!.settlement).toMatchObject({raiders:0,food:1,raidIn:6});
  expect(encodeMonth(end)).toBe(encodeMonth(nextMonth(ix,october)));

  const guarded=nextMonth(ix,order(october,"guard",4));
  expect(guarded.mine!.settlement).toEqual(end.mine!.settlement);
  const lines=guarded.reports[0]!.events.map(e=>e.text).join(" ");
  expect(lines).toContain("Cedric turned the goblin raiders away");
  expect(lines).not.toContain("empty stores");
});

it("keeps the staffed Hall’s original empty-store raid decision on reload",()=>{
  const march=advance(advance(order(newMonthly(ix,1),"escort",2,3)));
  expect(march.town.folk.food).toBe(0);
  const raid=reload(nextMonth(ix,march));
  expect(raid.pending!.incident.kind).toBe("raid");
  expect(resumeMonth(ix,answerMonth(ix,raid,false)).reports[0]!.lost).toBe(0);
});
