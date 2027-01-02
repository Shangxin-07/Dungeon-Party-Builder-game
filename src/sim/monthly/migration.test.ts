import {expect,it} from "vitest";
import {ix} from "../../ui/game";
import {exportSave} from "../save";
import {newMining,setPlan,staffSite} from "./camp";
import {decodeMonth,encodeMonth} from "./save";
import {answerMonth,assign,newMonthly,nextMonth,planMonth,resumeMonth,type MonthlyGame} from "./turn";

// Generate the previous shape from playable orders, without keeping player files.
function v2(game:MonthlyGame){
  const file=JSON.parse(encodeMonth(game));
  file.version=2;
  if(file.turn.mine.settlement)delete file.turn.mine.settlement.community;
  for(const bill of [file.turn.pending,...file.turn.reports])if(bill){
    delete bill.toll;
    delete bill.breachRisk;
  }
  return file;
}

function migrate(file:unknown){
  const old=JSON.stringify(file);
  const game=decodeMonth(ix,old),raw=encodeMonth(game);
  expect(encodeMonth(decodeMonth(ix,raw))).toBe(raw);
  const saved=JSON.parse(raw);
  expect(saved.version).toBe(3);
  // Only the census and version may change. This also checks the random stream,
  // household, ledger, active orders, crew rewards and any unanswered decision.
  saved.version=2;
  if(saved.turn.mine.settlement)delete saved.turn.mine.settlement.community;
  expect(JSON.stringify(saved)).toBe(old);
  return game;
}

function may(){
  const feb=planMonth(nextMonth(ix,staffSite(newMining(ix,4))));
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

it("keeps a v2 camp under construction through both sides of a family decision",()=>{
  const feb=migrate(v2(planMonth(nextMonth(ix,staffSite(newMining(ix,4))))));
  const ask=migrate(v2(nextMonth(ix,feb)));
  const reply=migrate(v2(answerMonth(ix,ask,true)));
  expect(reply.mine!.settlement).toBeUndefined();
  expect(reply.pending!.incident.kind).toBe("family");
  expect(()=>answerMonth(ix,reply,false)).toThrow();
  expect(resumeMonth(ix,reply).reports[0]).toMatchObject({cover:4,closing:{gold:36}});
});

it("counts the living v2 groups without inventing prior losses or a toll on a pending raid",()=>{
  const june=planMonth(nextMonth(ix,may()));
  const raid=nextMonth(ix,june);
  const ask=migrate(v2(raid));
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

it("rejects mixed trial versions, missing records and impossible v2 deployments",()=>{
  const raid=nextMonth(ix,planMonth(nextMonth(ix,may())));
  const reject=(file:unknown)=>expect(()=>decodeMonth(ix,JSON.stringify(file))).toThrow();
  const current=JSON.parse(encodeMonth(raid)),old=v2(raid);
  reject({...current,version:2});
  reject({...old,version:3});
  reject({...old,version:1});
  reject({...current,version:4});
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
