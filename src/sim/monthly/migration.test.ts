import {expect,it} from "vitest";
import {ix} from "../../ui/game";
import {exportSave} from "../save";
import {newMining,setPlan,staffSite} from "./camp";
import {decodeMonth,encodeMonth} from "./save";
import {answerMonth,assign,newMonthly,nextMonth,planMonth,quote,resumeMonth,type MonthlyGame} from "./turn";

// Generate the previous shapes from playable orders, without keeping player files.
function v3(game:MonthlyGame){
  const file=JSON.parse(encodeMonth(game));
  file.version=3;
  if(file.turn.mine.settlement)delete file.turn.mine.settlement.recovery;
  return file;
}

function v2(game:MonthlyGame){
  const file=v3(game);
  file.version=2;
  if(file.turn.mine.settlement)delete file.turn.mine.settlement.community;
  for(const bill of [file.turn.pending,...file.turn.reports])if(bill){
    delete bill.toll;
    delete bill.breachRisk;
  }
  return file;
}

function migrate(file:{version:number}){
  const old=JSON.stringify(file);
  const game=decodeMonth(ix,old),raw=encodeMonth(game);
  expect(encodeMonth(decodeMonth(ix,raw))).toBe(raw);
  const saved=JSON.parse(raw);
  expect(saved.version).toBe(4);
  // Only new records and the version may change. Preserve the random stream,
  // household, ledger, active orders, crew rewards and any unanswered decision.
  saved.version=file.version;
  const s=saved.turn.mine.settlement;
  if(s){
    expect(s.recovery).toMatchObject({month:0,founding:s.community.issued,
      births:0,migrants:0,reinforcements:0,departed:0,children:[]});
    delete s.recovery;
    if(file.version===2)delete s.community;
  }
  expect(JSON.stringify(saved)).toBe(old);
  return game;
}

function may(seed=4){
  const feb=planMonth(nextMonth(ix,staffSite(newMining(ix,seed))));
  const march=planMonth(resumeMonth(ix,answerMonth(ix,nextMonth(ix,feb),true)));
  const april=planMonth(nextMonth(ix,staffSite(march)));
  return planMonth(nextMonth(ix,april));
}

it("keeps the staffed Hall v1 envelope and daily format 80 exactly",()=>{
  const game=nextMonth(ix,newMonthly(ix,4));
  const {town,...turn}=game;
  const guild=JSON.parse(exportSave(town,new Date(0)));
  expect(guild.version).toBe(80);
  const raw=JSON.stringify({game:"dungeon-party-builder-monthly",version:1,turn,guild});
  expect(encodeMonth(game)).toBe(raw);
  expect(encodeMonth(decodeMonth(ix,raw))).toBe(raw);
});

it.each([v2,v3])("keeps a legacy camp under construction through both sides of a family decision (%s)",legacy=>{
  const feb=migrate(legacy(planMonth(nextMonth(ix,staffSite(newMining(ix,4))))));
  const ask=migrate(legacy(nextMonth(ix,feb)));
  const reply=migrate(legacy(answerMonth(ix,ask,true)));
  expect(reply.mine!.settlement).toBeUndefined();
  expect(reply.pending!.incident.kind).toBe("family");
  expect(()=>answerMonth(ix,reply,false)).toThrow();
  expect(resumeMonth(ix,reply).reports[0]).toMatchObject({cover:4,closing:{gold:36}});
});

it("counts the living v2 groups without inventing prior losses or a toll on a pending raid",()=>{
  const june=planMonth(nextMonth(ix,may()));
  const raid=nextMonth(ix,june);
  const file=v2(raid);
  // The previous rules admitted one arrival per turn in May and June.
  file.turn.mine.settlement.population=file.guild.town.dungeon.floors[0].population=30;
  const ask=migrate(file);
  // Record the refusal under the original terms, without a new road event.
  const answered=migrate(v2(answerMonth(ix,ask,false)));
  expect(ask.pending!.incident.kind).toBe("raid");
  const settled=resumeMonth(ix,answerMonth(ix,ask,false));
  expect(encodeMonth(settled)).toBe(encodeMonth(resumeMonth(ix,answered)));
  expect(settled.reports[0]).toMatchObject({lost:4,closing:{gold:108,food:8}});
  const c=settled.mine!.settlement!.community;
  expect(c.routes).toMatchObject({track:{holder:"contested"},tunnel:{holder:"goblins"}});
  expect(c.issued).toBe(30);
  expect(c.groups.guards.members).toHaveLength(4);
  expect(c.groups.scouts.members).toHaveLength(2);
  expect(c.groups.raiders.members).toHaveLength(0);
  expect(c.residents).toHaveLength(23);
});

it("resumes a v2 interruption with two crews below and both supply routes cut",()=>{
  let g=setPlan(may(),"first",{mission:"supply"});
  for(const h of g.town.roster.slice(0,2))g=assign(g,h.id,"first");
  g=planMonth(nextMonth(ix,g));
  for(const h of g.town.roster.slice(2,4))g=assign(g,h.id,"second");
  const raid=migrate(v2(nextMonth(ix,g)));
  expect(raid.mine!.trips).toHaveLength(2);
  const c=raid.mine!.settlement!.community;
  expect(c.routes).toMatchObject({track:{holder:"guild"},tunnel:{holder:"guild"}});
  expect(c.groups.scouts).toMatchObject({members:[],lost:0});
  const report=migrate(v2(resumeMonth(ix,answerMonth(ix,raid,true))));
  expect(report.reports[0]).toMatchObject({haul:20,shares:4,brace:2,closing:{gold:88}});
  expect(report.mine!.trips.map(t=>t.job)).toEqual(["second"]);
});

it.each(["passage","taken"])("honours an existing v2 %s outcome without rolling the battle again",status=>{
  const file=v2(may()),s=file.turn.mine.settlement;
  Object.assign(s,{status,raidIn:0,raiders:0});
  if(status==="taken")Object.assign(s,{guards:0,scouts:0,defences:0});
  const game=migrate(file);
  const holder=status==="taken"?"guild":"shared";
  expect(game.mine!.settlement!.community.routes).toMatchObject({track:{holder},tunnel:{holder}});
  expect(nextMonth(ix,game).mine!.settlement!.raidIn).toBe(0);
});

it("preserves the v3 alarm, lost guards and their replacements across a withdrawal",()=>{
  let g=setPlan(may(42),"first",{mission:"assault"});
  for(const h of g.town.roster.slice(0,2))g=assign(g,h.id,"first");
  const report=nextMonth(ix,g);
  const s=report.mine!.settlement!;
  expect(s.community.alert).toBe(2);
  expect(s.community.groups.guards.lost).toBeGreaterThan(0);
  const resumed=migrate(v3(report));
  expect(resumed.mine!.settlement!.community).toEqual(s.community);
  expect(resumed.mine!.trips).toEqual(report.mine!.trips);
  expect(resumed.mine!.settlement!.population).toBe(s.population);
});

it("houses an existing full v3 settlement without confusing issued IDs with beds",()=>{
  const file=v3(may()),s=file.turn.mine.settlement,c=s.community;
  // Four dead guards and twelve net arrivals before the new census began.
  c.groups.guards.lost=4;
  c.groups.guards.members=[29,30,31,32];
  c.residents.push(...Array.from({length:12},(_,i)=>33+i));
  c.issued=44;
  s.population=file.guild.town.dungeon.floors[0].population=40;
  const game=migrate(file);
  expect(game.mine!.settlement!.recovery).toMatchObject({beds:40,founding:44});
  expect(nextMonth(ix,game).mine!.settlement!.population).toBe(40);
});

it("honours a v3 breach before or after a decision and charges its first toll once",()=>{
  const raid=nextMonth(ix,planMonth(nextMonth(ix,may())));
  const ask=migrate(v3(raid));
  expect(ask.pending?.breachRisk).toBe(true);
  const answered=migrate(v3(answerMonth(ix,raid,false)));
  expect(()=>answerMonth(ix,answered,true)).toThrow();
  const report=resumeMonth(ix,answered);
  expect(encodeMonth(report)).toBe(encodeMonth(resumeMonth(ix,answerMonth(ix,ask,false))));
  expect(report.reports[0]!.toll).toBeUndefined();
  const july=planMonth(report);
  expect(quote(july).toll).toBe(18);
  const turn=nextMonth(ix,july);
  const next=migrate(v3(turn.pending?resumeMonth(ix,answerMonth(ix,turn,true)):turn));
  expect(next.reports[0]).toMatchObject({toll:18,balance:12});
});

it("rejects mixed trial versions, missing records and impossible deployments",()=>{
  const raid=nextMonth(ix,planMonth(nextMonth(ix,may())));
  const reject=(file:unknown)=>expect(()=>decodeMonth(ix,JSON.stringify(file))).toThrow();
  const current=JSON.parse(encodeMonth(raid)),old=v2(raid);
  reject({...current,version:2});
  reject({...old,version:3});
  reject({...old,version:1});
  reject({...current,version:3});
  reject({...current,version:5});
  reject({...v3(raid),version:4});
  const missing=JSON.parse(encodeMonth(raid));
  missing.turn.mine.settlement.recovery=null;
  reject(missing);
  for(const key of ["toll","breachRisk"]){
    const bad=v2(raid);
    bad.turn.pending[key]=key==="toll"?3:true;
    reject(bad);
    delete bad.turn.pending[key];
    bad.turn.reports[0][key]=key==="toll"?3:true;
    reject(bad);
  }
  old.turn.mine.settlement.guards=100;
  reject(old);
  current.turn.mine.settlement.community=null;
  reject(current);
});
