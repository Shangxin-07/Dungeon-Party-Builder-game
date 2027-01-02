import {expect,it} from "vitest";
import {ix} from "../ui/game";
import {decodeMonth,encodeMonth} from "./monthly/save";
import {
  answerMonth,assign,type MonthlyGame,newMonthly,nextMonth,planMonth,quote,resumeMonth,scene,stocks,
} from "./monthly/turn";

const guild=()=>newMonthly(ix,4);
const reload=(g:MonthlyGame)=>decodeMonth(ix,encodeMonth(g));
const resolve=(g:MonthlyGame,yes=true)=>resumeMonth(ix,answerMonth(ix,g,yes));

it("keeps an incomplete escort as an editable draft without committing supplies, pay or random draws",()=>{
  const start=guild(),[a,b]=start.town.roster.slice(-2);
  const before=structuredClone(start);
  const one=reload(assign(start,a!.id,"escort"));
  const draft=structuredClone(one);
  expect(quote(one).block).toMatch(/two heroes/);
  expect(()=>nextMonth(ix,one)).toThrow(/two heroes/);
  const two=reload(assign(one,b!.id,"escort"));
  expect(quote(two)).toMatchObject({crew:[a!.id,b!.id],rations:4,wages:8,block:undefined});
  two.town.folk.food=3;
  expect(()=>nextMonth(ix,two)).toThrow(/provisions/);
  expect(start).toEqual(before);
  expect(one).toEqual(draft);
});

it("reserves pay before offering cover and excludes the month-end balance from available cash",()=>{
  const g=guild();
  g.town.gold=5;
  expect(quote(g)).toMatchObject({advance:10,balance:10,wages:16,spare:-1});
  expect(()=>nextMonth(ix,g)).toThrow(/wages/);
  g.town.gold=9;
  const short=nextMonth(ix,g);
  expect(short.town.gold).toBe(19);
  expect(scene(short).block).toMatch(/wages/);
  expect(()=>answerMonth(ix,short,true)).toThrow(/wages/);
  const refused=answerMonth(ix,short,false);
  const answer=refused.pending!.answer!;
  expect(answer.cover).toBe(0);
  expect(answer.morale).toBeLessThan(0);
  expect(scene(refused).hero.morale).toBe(scene(short).hero.morale+answer.morale);
  expect(resumeMonth(ix,refused).town.gold).toBe(13);
  g.town.gold=10;
  const exact=nextMonth(ix,g);
  expect(scene(exact).block).toBeUndefined();
  const paid=answerMonth(ix,exact,true);
  expect(paid.town.gold).toBe(16);
  expect(resumeMonth(ix,paid).town.gold).toBe(10);
});

it("records one answer on the incident date and one settlement regardless of retries",()=>{
  const start=guild(),before=structuredClone(start);
  const paused=nextMonth(ix,start),unanswered=structuredClone(paused);
  const {incident}=paused.pending!;
  const {hero,accepted}=scene(paused);
  expect(incident).toMatchObject({kind:"personal",day:paused.town.day,who:hero.id});
  expect(stocks(paused.town)).toEqual({gold:110,food:8,timber:4});
  expect(()=>assign(paused,hero.id,"guard")).toThrow();
  expect(()=>nextMonth(ix,paused)).toThrow();
  expect(()=>resumeMonth(ix,paused)).toThrow();
  const answered=answerMonth(ix,paused,true),saved=structuredClone(answered);
  expect(answered.pending!.answer).toMatchObject({words:accepted,cover:4,morale:4});
  expect(answered.town.day).toBe(incident.day);
  expect(()=>answerMonth(ix,answered,false)).toThrow();
  expect(()=>nextMonth(ix,answered)).toThrow();
  const end=resumeMonth(ix,answered);
  expect(end.town.day).toBe(32);
  expect(end.town.seed).toBe(paused.town.seed);
  expect(end.town.records[hero.id]!.diary!.filter(e=>e.day===incident.day&&e.words===accepted)).toHaveLength(1);
  expect(end.reports).toHaveLength(1);
  expect(end.reports[0]).toMatchObject({
    from:1,through:31,opening:stocks(start.town),advance:10,balance:10,wages:16,cover:4,
    closing:{gold:100,food:12,timber:6},
  });
  expect(()=>resumeMonth(ix,end)).toThrow();
  expect(()=>nextMonth(ix,end)).toThrow();
  expect(()=>planMonth(planMonth(end))).toThrow();
  expect(start).toEqual(before);
  expect(paused).toEqual(unanswered);
  expect(answered).toEqual(saved);
});

it("spends timber, loses provisions or deters the same February raid with a guard",()=>{
  const feb=planMonth(resolve(nextMonth(ix,guild())));
  const raid=nextMonth(ix,feb);
  expect(raid.pending!.incident.kind).toBe("raid");
  const braced=answerMonth(ix,raid,true);
  expect(stocks(braced.town)).toMatchObject({food:12,timber:4});
  expect(resumeMonth(ix,braced).reports[0]).toMatchObject({brace:2,lost:0,closing:{food:16,timber:6}});
  expect(resolve(raid,false).reports[0]).toMatchObject({brace:0,lost:4,closing:{food:12,timber:8}});
  const guard=feb.town.roster[0]!;
  const protectedTown=nextMonth(ix,assign(feb,guard.id,"guard"));
  expect(protectedTown.pending).toBeUndefined();
  expect(protectedTown.town.sceneCounts).toEqual(feb.town.sceneCounts);
  expect(protectedTown.reports[0]).toMatchObject({brace:0,lost:0,closing:{food:16,timber:8}});
  expect(protectedTown.reports[0]!.events.some(e=>e.text.includes(guard.name)&&e.text.includes("goblin"))).toBe(true);
});

it("cannot brace from future timber or lose more than the provisions on hand",()=>{
  let g=guild();
  g.town.materials.timber=1;
  g.town.folk.food=2;
  for(const h of g.town.roster)g=assign(g,h.id,"work");
  g=planMonth(resolve(nextMonth(ix,g)));
  g=assign(g,g.town.roster[0]!.id,"timber");
  g=assign(g,g.town.roster[1]!.id,"forage");
  const raid=nextMonth(ix,g);
  expect(scene(raid).block).toMatch(/timber/);
  expect(()=>answerMonth(ix,raid,true)).toThrow(/timber/);
  const taken=reload(answerMonth(ix,raid,false));
  expect(taken.town.folk.food).toBe(0);
  expect(resumeMonth(ix,taken).reports[0]).toMatchObject({lost:2,closing:{food:4,timber:3}});
});

it("locks two escorts, takes rations only on departure and pays shares only on return",()=>{
  let g=guild();
  const ids=g.town.roster.map(h=>h.id),crew=ids.slice(-2);
  for(const id of crew)g=assign(g,id,"escort");
  const first=nextMonth(ix,g);
  expect(first.road).toEqual({left:1,back:59,crew,fee:48});
  expect(crew).not.toContain(scene(first).hero.id);
  expect(first.town.folk.food).toBe(4);
  const feb=reload(planMonth(resolve(first)));
  expect(feb.reports[0]).toMatchObject({rations:4,wages:8,fee:0,shares:0,closing:{gold:108}});
  for(const id of crew){
    expect(()=>assign(feb,id,"work")).toThrow();
    expect(feb.town.settlement?.wallets[id]??0).toBe(0);
  }
  expect(()=>assign(feb,ids[0]!,"escort")).toThrow();
  expect(quote(feb).rations).toBe(0);
  const second=nextMonth(ix,feb);
  expect(crew).not.toContain(scene(second).hero.id);
  expect(second.road).toEqual(first.road);
  const march=reload(planMonth(resolve(second)));
  expect(march.road).toBeUndefined();
  expect(march.reports[0]).toMatchObject({through:59,rations:0,wages:8,fee:48,shares:10,closing:{gold:158,food:4}});
  for(const id of ids){
    expect(march.town.settlement!.wallets[id]).toBe(crew.includes(id)?5:8);
    expect(march.reports[0]!.orders[id]).toBe(crew.includes(id)?"escort":"work");
    expect(march.orders[id]).toBe("work");
  }
  const next=nextMonth(ix,march);
  const end=next.pending?resolve(next):next;
  expect(end.reports[0]).toMatchObject({fee:0,shares:0,wages:16});
});

it("matches uninterrupted play through ten years of checkpoint reloads and retains twelve ordered reports",()=>{
  let live=guild(),copy=reload(live);
  const variants={personal:[] as number[],raid:[] as number[]};
  for(let turn=1;turn<=120;turn++){
    live=nextMonth(ix,live);
    copy=reload(nextMonth(ix,copy));
    if(live.pending){
      const {kind,variant}=live.pending.incident;
      if(kind==="family")throw new Error("The staffed trial has no mining family.");
      variants[kind].push(variant);
      live=resolve(live);
      copy=resumeMonth(ix,reload(answerMonth(ix,copy,true)));
    }
    copy=reload(copy);
    expect(encodeMonth(copy)).toBe(encodeMonth(live));
    expect(copy.reports).toHaveLength(Math.min(12,turn));
    const report=copy.reports[0]!;
    expect(report.through).toBe(copy.town.day-1);
    expect(report.events.every((e,i,all)=>e.day>=(all[i-1]?.day??report.from)&&e.day<=report.through)).toBe(true);
    live=planMonth(live);
    copy=reload(planMonth(copy));
  }
  expect(copy.town.day).toBe(3651);
  expect(copy.reports.at(-1)!.from).toBe(3286);
  for(const path of Object.values(variants)){
    expect(path.length).toBeGreaterThanOrEqual(12);
    for(let i=0;i<path.length;i+=6){
      const group=path.slice(i,i+6);
      expect(new Set(group).size).toBe(group.length);
      if(i)expect(group[0]).not.toBe(path[i-1]);
    }
  }
  expect(stocks(copy.town)).toEqual({gold:100+4*120-4*variants.personal.length,
    food:8+4*120,timber:4+2*120-2*variants.raid.length});
  expect(Object.values(copy.town.settlement!.wallets)).toEqual([480,480,480,480]);
});

it("rejects inconsistent incident dates, costs, speakers, outcomes and report balances",()=>{
  const start=guild();
  const [first,second]=start.town.roster;
  const open=nextMonth(ix,assign(assign(start,first!.id,"escort"),second!.id,"escort"));
  const answered=answerMonth(ix,open,false);
  const report=resumeMonth(ix,answered);
  function reject(g:MonthlyGame,change:(copy:Omit<MonthlyGame,"town">)=>void){
    const file=JSON.parse(encodeMonth(g));
    change(file.turn);
    expect(()=>decodeMonth(ix,JSON.stringify(file))).toThrow();
  }
  reject(open,c=>c.pending!.incident.day++);
  reject(open,c=>c.pending!.wages--);
  reject(open,c=>c.pending!.incident.who=first!.id);
  reject(open,c=>c.pending!.incident.variant=6);
  reject(open,c=>c.road!.back--);
  reject(answered,c=>c.pending!.answer!.words="Different outcome");
  reject(answered,c=>{delete c.pending!.answer;});
  reject(report,c=>c.reports[0]!.closing.food++);
  reject(report,c=>c.reports[0]!.through++);
});

it("pauses before a same-day return, even on the final day of February",()=>{
  let game=newMonthly(ix,36);
  for(const hero of game.town.roster.slice(-2))game=assign(game,hero.id,"escort");
  const feb=planMonth(resolve(nextMonth(ix,game)));
  const paused=reload(nextMonth(ix,feb));
  expect(paused.pending?.incident).toMatchObject({kind:"raid",day:59});
  expect(paused.road?.back).toBe(59);
  expect(paused.town.gold).toBe(118);
  const answered=reload(answerMonth(ix,paused,true));
  expect(answered.town.gold).toBe(118);
  const report=reload(resumeMonth(ix,answered)).reports[0]!;
  expect(report.events.filter(e=>e.day===59).slice(-2).map(e=>e.text)).toEqual([
    scene(answered).hero.name+" · "+answered.pending!.answer!.words,
    expect.stringContaining("brought the caravan home"),
  ]);
  expect(report).toMatchObject({through:59,wages:8,fee:48,shares:10,closing:{gold:158}});
});
