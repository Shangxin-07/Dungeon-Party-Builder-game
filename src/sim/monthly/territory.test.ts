import {expect,it} from "vitest";
import {ix} from "../../ui/game";
import {newMining,setPlan,staffSite,type Team} from "./camp";
import {posts} from "./community";
import {forecast,newSettlement,tickSettlement,validateSettlement,type Mission,type Settlement} from "./diggings";
import {decodeMonth,encodeMonth} from "./save";
import {answerMonth,assign,nextMonth,planMonth,quote,resumeMonth,type MonthlyGame} from "./turn";

const reload=(g:MonthlyGame)=>decodeMonth(ix,encodeMonth(g));
function advance(g:MonthlyGame,accept=true){
  const next=nextMonth(ix,g);
  return planMonth(next.pending?resumeMonth(ix,answerMonth(ix,next,accept)):next);
}
function may(seed=4){
  let g=newMining(ix,seed);
  for(let i=0;i<2;i++)g=advance(advance(staffSite(g)));
  return g;
}
function send(g:MonthlyGame,mission:Mission,team:Team="first"){
  g=setPlan(g,team,{mission,route:"track"});
  const i=team==="first"?0:2;
  for(const h of g.town.roster.slice(i,i+2))g=assign(g,h.id,team);
  return g;
}
const settlement=(game:MonthlyGame)=>game.mine!.settlement!;
function living(s:Settlement){
  const {leaderId,residents,groups}=s.community;
  return [leaderId,...residents,...posts.flatMap(role=>groups[role].members)];
}

it("moves four residents into the ruined gate, with the original scouts still able to fight",()=>{
  const opening=may(42),original=settlement(opening).community;
  const june=reload(advance(send(opening,"assault")));
  const s=settlement(june),{groups,residents,alert}=s.community;
  expect(s).toMatchObject({leader:"Kett Nine-Nails",population:24,defences:0,guards:4,scouts:2,raiders:2});
  expect(alert).toBe(2);
  expect(groups.scouts).toEqual(original.groups.scouts);
  expect(groups.raiders).toEqual(original.groups.raiders);
  expect(groups.guards.lost).toBe(4);
  expect(groups.guards.members.every(n=>original.residents.includes(n))).toBe(true);
  expect(residents).toHaveLength(15);
  for(const n of original.groups.guards.members)expect(living(s)).not.toContain(n);
  expect(forecast(s,"assault","track")).toContain("4 guards and 2 scouts");
  const retry=send(june,"assault","second");
  const failed=nextMonth(ix,retry);
  expect(failed.pending?.incident.kind).toBe("raid");
  expect(failed.pending?.breachRisk).toBe(true);
  expect(settlement(failed).status).toBe("hostile");
  expect(encodeMonth(reload(failed))).toBe(encodeMonth(nextMonth(ix,reload(retry))));
  const prepared=advance(send(opening,"supply"));
  expect(prepared.town.seed).toBe(june.town.seed);
  expect(settlement(prepared).scouts).toBe(0);
  // The intact gate still has grain in June. On this seed the
  // archers repel the second pair even after both scouts are killed.
  expect(forecast(settlement(prepared),"assault","track")).toContain("3 archers");
  const repelled=advance(send(prepared,"assault","second"));
  expect(settlement(repelled)).toMatchObject({status:"hostile",population:25,guards:3,scouts:0,defences:0});
  expect(settlement(repelled).community.alert).toBe(0);
  const victory=advance(send(may(),"assault"));
  expect(settlement(victory).status).toBe("taken");
  expect(settlement(victory).community.residents.length+1).toBe(settlement(victory).population);
  expect(settlement(advance(advance(june))).community.alert).toBe(0);
});

it("honours the quoted price through breach, recovery, answering and reload",()=>{
  const june=advance(may()),raid=reload(nextMonth(ix,june));
  expect(raid.pending).toMatchObject({breachRisk:true,balance:30,wages:24});
  const refused=reload(answerMonth(ix,raid,false));
  const july=planMonth(resumeMonth(ix,refused));
  const defended=advance(june);
  expect(quote(defended).toll).toBeUndefined();
  expect(july.town.gold).toBe(defended.town.gold);
  expect(quote(july)).toMatchObject({advance:30,toll:18,balance:12,wages:24});
  const recovery=send(july,"patrol");
  expect(quote(recovery)).toMatchObject({advance:20,toll:12,balance:8,wages:16});
  const august=advance(reload(recovery));
  expect(august.reports[0]).toMatchObject({balance:8,toll:12});
  expect(settlement(august).community.routes.track).toEqual({holder:"guild",intel:1});
  expect(quote(reload(august)).toll).toBeUndefined();
  const corrupt=JSON.parse(encodeMonth(august));
  corrupt.turn.reports[0].toll=3;
  expect(()=>decodeMonth(ix,JSON.stringify(corrupt))).toThrow();
});

it("protects a cut through the raid on its last turn, even if the stores are breached",()=>{
  const june=advance(send(may(),"supply"));
  const s=settlement(june);
  s.blocked.track=1;
  const pause=reload(nextMonth(ix,june));
  expect(settlement(pause).blocked.track).toBe(0);
  expect(pause.pending!.breachRisk).toBeUndefined();
  const end=resumeMonth(ix,answerMonth(ix,pause,false));
  expect(end.reports[0]!.lost).toBe(4);
  expect(settlement(end).community.routes.track.holder).toBe("contested");
  expect(quote(planMonth(end)).toll).toBeUndefined();
});

it("warns that intercepting a raid on a cut road does not extend the cut",()=>{
  const july=advance(advance(may()));
  const august=advance(send(july,"supply"));
  const october=advance(advance(august));
  expect(settlement(october)).toMatchObject({raidIn:1,blocked:{track:1}});
  expect(forecast(settlement(october),"patrol","track")).toMatch(/Stop this raid.*contested at the end of this month/);
  const november=advance(send(october,"patrol"));
  expect(settlement(november).community.routes.track.holder).toBe("contested");
  const report=november.reports[0]!.events.map(e=>e.text).join(" ");
  expect(report).toMatch(/never reached the stores.*Patrolling won’t extend the cut.*reopened/);
  expect(report).not.toContain("The guild holds the cart track");
});

it("bypasses a lone scout on a familiar approach unless an alarm is raised",()=>{
  const s=newSettlement(42);
  expect(forecast(s,"assault","track")).toMatch(/4 guards and 1 scout.*bypass the scout/);
  s.community.routes.track.intel=s.intelligence=1;
  expect(forecast(s,"assault","track")).not.toMatch(/and 1 scout|you strike first/);
  expect(forecast(s,"assault","tunnel")).toContain("and 1 scout");
  s.community.routes.track.intel=s.intelligence=2;
  expect(forecast(s,"assault","track")).toContain("you strike first");
  s.community.alert=2;
  expect(forecast(s,"assault","track")).toContain("and 2 scouts");
  s.community.routes.track.holder="guild";
  expect(forecast(s,"assault","track")).not.toContain("and 2 scouts");
});

it("lets raiders take an open road even when the pantry is empty, with a last chance to guard",()=>{
  let g=may();
  for(let month=5;month<=9;month++){
    if(month%2)for(const h of g.town.roster.slice(0,2))g=assign(g,h.id,"escort");
    g=assign(g,g.town.roster[5]!.id,month===6?"guard":"work");
    g=advance(g);
  }
  expect(g.town.folk.food).toBe(0);
  const unattended=nextMonth(ix,g);
  expect(unattended.pending).toBeUndefined();
  expect(unattended.reports[0]).toMatchObject({breachRisk:true,lost:0,brace:0});
  expect(quote(planMonth(reload(unattended))).toll).toBe(18);
  const guarded=advance(assign(g,g.town.roster[5]!.id,"guard"));
  expect(settlement(guarded).community.routes.track.holder).toBe("contested");
  expect(quote(guarded).toll).toBeUndefined();
});

it("returns the same raiders and lets scouts challenge an open tunnel without erasing knowledge",()=>{
  const s=newSettlement(4),c=s.community,party=c.groups.raiders.members.slice();
  s.intelligence=2;
  c.routes.tunnel={holder:"guild",intel:2};
  tickSettlement(s);
  const closed=structuredClone(s);
  closed.blocked.tunnel=1;
  expect(tickSettlement(s).raid).toBe(true);
  expect(c.routes.tunnel).toEqual({holder:"goblins",intel:2});
  expect(c.residents).toEqual(expect.arrayContaining(party));
  expect(c.groups.raiders.members).toHaveLength(0);
  expect(new Set(living(s)).size).toBe(s.population);
  expect(forecast(s,"assault","tunnel")).toContain("you strike first");
  tickSettlement(closed);
  expect(closed.community.routes.tunnel.holder).toBe("contested");
});

it("rejects duplicate IDs, invented groups, losses, knowledge and impossible control",()=>{
  function bad(change:(s:Settlement)=>void){
    const s=newSettlement(4);
    change(s);
    expect(()=>validateSettlement(s,4)).toThrow(/Diggings/);
  }
  bad(s=>s.community.residents[0]=s.community.leaderId);
  bad(s=>s.community.groups.guards.members[0]=s.community.groups.scouts.members[1]!);
  bad(s=>s.community.groups.raiders.lost++);
  bad(s=>s.community.groups.guards.name="Rogue guards");
  bad(s=>s.community.routes.tunnel.intel=1);
  bad(s=>s.community.routes.track.holder="shared");
  bad(s=>s.blocked.track=2);
  bad(s=>s.community.alert=7);
});
