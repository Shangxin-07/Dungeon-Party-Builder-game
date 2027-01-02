import {expect,it} from "vitest";
import {ix} from "../../ui/game";
import {newMining,staffSite} from "./camp";
import {adults,casualty,deploy,leave,posts} from "./community";
import {forecast,newSettlement,tickSettlement,validateSettlement,type Settlement} from "./diggings";
import {growth,provisions,volunteers} from "./recovery";
import {decodeMonth,encodeMonth} from "./save";
import {answerMonth,nextMonth,planMonth,resumeMonth,type MonthlyGame} from "./turn";

function advance(s:Settlement,months:number){
  for(let i=0;i<months;i++){
    tickSettlement(s);
    validateSettlement(s,4);
  }
}

function turn(g:MonthlyGame){
  const next=nextMonth(ix,g);
  return planMonth(next.pending?resumeMonth(ix,answerMonth(ix,next,false)):next);
}

function cut(s:Settlement,route:"track"|"tunnel"){
  s.community.routes[route].holder="guild";
  s.blocked[route]=4;
}

it("feeds an unchecked floor for 200 years without overflowing a bed or issuing IDs at capacity",()=>{
  const s=newSettlement(4);
  expect(provisions(s)).toEqual({local:1,delivery:2,mouths:2});
  advance(s,12);
  expect(s.recovery).toMatchObject({beds:32,births:1,migrants:2,reinforcements:0,departed:0});
  expect(s.population).toBe(31);
  const child=s.recovery.children[0]!;
  expect(child).toEqual({id:30,grown:156});
  advance(s,35);
  expect(s.population).toBeLessThan(40);
  advance(s,1);
  expect(provisions(s)).toEqual({local:1,delivery:3,mouths:3});
  expect(s.recovery).toMatchObject({beds:40,births:4,migrants:8});
  expect(s.population).toBe(40);
  const built=structuredClone(s);
  advance(s,107);
  expect(s.recovery.children[0]).toEqual(child);
  advance(s,1);
  expect(s.recovery.children).not.toContainEqual(child);
  expect(s.community.residents).toContain(child.id);
  advance(s,2400-156);
  expect(s.recovery.children).toHaveLength(0);
  expect(s.population).toBe(40);
  expect(s.community.issued).toBe(built.community.issued);
});

it("keeps a young civilian out of every company and out of hunger departures",()=>{
  const s=newSettlement(4);
  advance(s,12);
  const id=s.recovery.children[0]!.id;
  // Put the child at the end, where an adult would normally be called up.
  s.community.residents=s.community.residents.filter(n=>n!==id).concat(id);
  for(const role of posts){
    casualty(s,role,s.community.groups[role].members[0]!);
    deploy(s,role,s[role]+1);
    expect(s.community.groups[role].members).not.toContain(id);
  }
  const before=adults(s);
  leave(s);
  validateSettlement(s,4);
  expect(adults(s)).toBe(before-1);
  expect(s.community.residents.at(-1)).toBe(id);
  expect(s.community.issued).toBe(31);
});

it("distinguishes a trained resident from a tunnel reinforcement and stops arrivals during a cut",()=>{
  const open=newSettlement(4);
  for(const id of [...open.community.groups.scouts.members])casualty(open,"scouts",id);
  const closed=structuredClone(open);
  cut(closed,"tunnel");
  for(const s of [open,closed]){
    advance(s,1);
    expect(s.scouts).toBe(0);
    expect(s.recovery.drill).toBe(1);
    advance(s,1);
    expect(s.scouts).toBe(1);
    expect(s.community.groups.scouts.members[0]).toBeLessThanOrEqual(28);
    expect(s.population).toBe(26);
  }
  advance(open,1);
  expect(open.community.groups.scouts.members[1]).toBe(29);
  expect(open.recovery.reinforcements).toBe(1);
  expect(open.population).toBe(27);
  advance(closed,2);
  expect(closed.community.groups.scouts.members).toHaveLength(2);
  expect(closed.recovery.reinforcements).toBe(0);
  expect(closed.population).toBe(26);
  expect(closed.recovery.welcome).toBe(0);
  advance(closed,6);
  expect(closed.recovery.migrants).toBe(1);
  expect(closed.recovery.reinforcements).toBe(0);
});

it("holds a repair through a blockade, then finishes one section per two working months",()=>{
  const s=newSettlement(4);
  s.defences=0;
  s.community.alert=2;
  expect(volunteers(s)).toBe(0);
  advance(s,2);
  expect(s.recovery.repair).toBe(0);
  advance(s,1);
  expect(s.recovery.repair).toBe(1);
  cut(s,"track");
  advance(s,4);
  expect(s.defences).toBe(0);
  expect(s.recovery.repair).toBe(1);
  while(s.defences===0&&s.recovery.month<24)advance(s,1);
  expect(s.defences).toBe(1);
  advance(s,3);
  expect(s.defences).toBe(2);
  advance(s,1);
  expect(s.defences).toBe(3);
  expect(s.recovery.repair).toBe(0);
});

it("keeps stored grain useful, then forces a choice between feeding the watch and keeping residents",()=>{
  const s=newSettlement(4);
  for(const id of [...s.community.groups.scouts.members])casualty(s,"scouts",id);
  cut(s,"track");
  s.food=3;
  advance(s,1);
  expect(s.food).toBe(2);
  expect(forecast(s,"assault","track")).toMatch(/3 archers.*captain/);
  expect(forecast(s,"assault","tunnel")).not.toContain("you strike first");
  expect(volunteers(s)).toBe(0);
  expect(tickSettlement(s).raid).toBe(true);
  expect(forecast(s,"assault","track")).toMatch(/including an archer.*captain/);
  advance(s,1);
  expect(s.population).toBe(26);
  advance(s,1);
  expect(s.population).toBe(25);
  expect(s.recovery).toMatchObject({departed:1,drill:0,births:0,welcome:0});
  expect(s.community.groups.scouts.lost).toBe(2);
  expect(s.community.issued).toBe(28);
});

it("resumes births at the recorded month without replaying the household news",()=>{
  let g=newMining(ix,4);
  for(let i=0;i<4;i++)g=turn(i%2?g:staffSite(g));
  for(let i=0;i<11;i++)g=turn(g);
  const raw=encodeMonth(g);
  const born=turn(decodeMonth(ix,raw));
  expect(encodeMonth(born)).toBe(encodeMonth(turn(g)));
  expect(born.reports[0]!.events.filter(e=>e.text.includes("A child was born"))).toHaveLength(1);
  const after=turn(decodeMonth(ix,encodeMonth(born)));
  expect(after.mine!.settlement!.recovery.births).toBe(1);
  expect(after.reports[0]!.events.some(e=>e.text.includes("A child was born"))).toBe(false);
  const bad=JSON.parse(encodeMonth(born));
  bad.turn.mine.settlement.recovery.month++;
  expect(()=>decodeMonth(ix,JSON.stringify(bad))).toThrow();
});

it("rejects forged census counts, early maturity, fighting children and impossible work",()=>{
  const s=newSettlement(4);
  advance(s,12);
  function bad(change:(c:Settlement)=>void){
    const copy=structuredClone(s);
    change(copy);
    expect(()=>validateSettlement(copy,4)).toThrow(/Diggings/);
  }
  bad(c=>c.recovery.children[0]!.id=c.community.groups.guards.members[0]!);
  bad(c=>c.recovery.children[0]!.grown--);
  bad(c=>c.recovery.children=[]);
  bad(c=>c.recovery.departed++);
  bad(c=>c.recovery.births++);
  bad(c=>c.recovery.beds=30);
  bad(c=>c.recovery.drill=growth.drill);
  bad(c=>c.recovery.repair=1);
  bad(c=>c.recovery.month=-1);
});
