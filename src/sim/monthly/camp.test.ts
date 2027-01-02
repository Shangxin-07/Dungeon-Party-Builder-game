import {expect,it} from "vitest";
import {ix} from "../../ui/game";
import {savings} from "../town/settlement";
import {newMining,setPlan,staffSite,type Team} from "./camp";
import type {Mission} from "./diggings";
import {familyFollowup} from "./miners";
import {decodeMonth,encodeMonth} from "./save";
import {answerMonth,assign,nextMonth,planMonth,quote,resumeMonth,scene,stocks,type Duty,type MonthlyGame} from "./turn";

const reload=(game:MonthlyGame)=>decodeMonth(ix,encodeMonth(game));
const reply=(g:MonthlyGame,allow=true)=>resumeMonth(ix,answerMonth(ix,g,allow));
function close(g:MonthlyGame,allow=true){
  const next=nextMonth(ix,g);
  return planMonth(next.pending?reply(next,allow):next);
}
function order(g:MonthlyGame,job:Duty,...index:number[]){
  for(const i of index)g=assign(g,g.town.roster[i]!.id,job);
  return g;
}
function send(g:MonthlyGame,team:Team,mission:Mission,i:number){
  return order(setPlan(g,team,{mission}),team,i,i+1);
}
function may(allow=true){
  const jan=staffSite(newMining(ix,4));
  const march=close(close(jan),allow);
  return close(close(staffSite(march)));
}

it("pauses construction without charging a second time, and delays opening until both projects are staffed",()=>{
  const game=newMining(ix,4);
  expect(quote(game).build).toMatchObject({workers:0,gold:0,timber:0});
  const a=order(game,"build",1);
  expect(quote(a).build).toMatchObject({workers:1,gold:80,timber:4});
  expect(quote(order(a,"build",0,3)).block).toMatch(/two miners/);
  expect(()=>assign(a,a.town.roster[0]!.id,"first")).toThrow();
  const feb=reload(close(a));
  expect(feb.mine?.progress).toBe(1);
  expect(feb.town.gold).toBe(40);
  const march=reload(close(order(feb,"timber",1),false));
  expect(march.mine?.progress).toBe(1);
  const april=reload(close(staffSite(march)));
  expect(april.town.gold).toBe(40);
  expect(april.mine?.progress).toBe(3);
  const fifth=reload(close(april));
  expect(fifth.town.buildings.palisade).toBe(1);
  expect(fifth.town.camp).toBeTruthy();
  expect(quote(staffSite(fifth)).build).toMatchObject({workers:2,gold:0,timber:6});
  expect(fifth.mine?.progress).toBe(0);
  expect(game.town.gold).toBe(120);
});

it.each([true,false])("carries the family choice (%s) through training and waits to deliver the letter until the miner is home",allow=>{
  const start=staffSite(newMining(ix,4));
  const before=nextMonth(ix,close(start));
  const family=start.mine!.family;
  const paused=reload(before);
  expect(paused.pending!.incident.kind).toBe("family");
  expect(scene(paused).words).toContain(family.name);
  const answer=reload(answerMonth(ix,paused,allow));
  expect(answer.town.gold).toBe(allow?36:40);
  expect(answer.mine!.accepted).toBe(allow);
  expect(()=>answerMonth(ix,answer,!allow)).toThrow();
  const march=planMonth(reload(resumeMonth(ix,answer)));
  const hall=reload(close(reload(close(staffSite(march)))));
  expect(encodeMonth(hall)).toEqual(encodeMonth(may(allow)));
  expect(hall.town.guildOpened).toBe(120);
  expect(hall.town.roster).toHaveLength(6);
  expect(hall.reports.every(r=>!r.wages&&Object.keys(r.orders).length===4)).toBe(true);
  const who=hall.town.roster.findIndex(h=>h.id===family.who);
  expect(who).toBe(3);
  const june=reload(close(send(hall,"first","negotiate",2)));
  expect(june.mine!.followed).toBeUndefined();
  const july=reload(close(june));
  expect(july.mine!.followed).toBeUndefined();
  const august=reload(close(july));
  expect(august.mine!.followed).toBe(212);
  const words=familyFollowup(august.town,family,allow);
  expect(words).toContain(family.name);
  const diary=close(august).town.records[family.who]!.diary!;
  expect(diary.filter(e=>e.words===words)).toHaveLength(1);
  expect(diary.some(e=>e.words===answer.pending!.answer!.words)).toBe(true);
});

it("keeps the two crews distinct through the last-day raid, returning share, injury and recovery",()=>{
  const hall=may();
  expect(()=>order(hall,"second",2,3)).toThrow();
  const june=reload(close(send(hall,"first","supply",0)));
  expect(june.mine!.settlement?.raidIn).toBe(1);
  expect(june.mine!.trips).toHaveLength(1);
  expect(()=>order(june,"guard",0)).toThrow();
  expect(()=>setPlan(june,"first",{mission:"patrol"})).toThrow();
  const ready=send(june,"second","supply",2);
  expect(quote(ready)).toMatchObject({rations:4,wages:8});
  expect(quote(order(ready,"escort",4,5)).block).toMatch(/at least two people/);
  const now=reload(nextMonth(ix,ready));
  expect(now.mine!.trips).toHaveLength(2);
  expect(now.pending!.incident).toMatchObject({kind:"raid",day:181});
  expect(now.mine!.trips.flatMap(t=>t.crew)).not.toContain(scene(now).hero.id);
  expect(now.town.gold).toBe(70);
  const answer=reload(answerMonth(ix,now,true));
  const july=reload(planMonth(resumeMonth(ix,answer)));
  expect(encodeMonth(july)).toEqual(encodeMonth(close(ready)));
  expect(july.reports[0]).toMatchObject({fee:20,shares:4,brace:2,wages:8,closing:{gold:88,food:4,timber:8}});
  expect(july.mine!.trips.map(trip=>trip.job)).toEqual(["second"]);
  expect(july.town.roster.map(h=>savings(july.town,h))).toEqual([2,2,4,4,8,8]);
  expect(july.town.roster[0]!.injuries).toEqual([{id:"twisted-ankle",days:31}]);
  expect(()=>order(july,"guard",0)).toThrow(/recovering/);
  const august=reload(close(july));
  expect(august.mine!.trips).toHaveLength(0);
  expect(august.town.roster[0]!.injuries).toHaveLength(0);
  expect(stocks(august.town)).toEqual({gold:128,food:4,timber:8});
  expect(quote(order(august,"guard",0)).block).toBeUndefined();
  const breached=reload(close(ready,false));
  expect(breached.town.folk.food).toBe(0);
  expect(breached.mine!.settlement!.food).toBe(july.mine!.settlement!.food+1);
  expect(breached.reports[0]!.lost).toBe(4);
});

it("settles a caravan and a descent leaving together, each taking supplies and paying its own crew once",()=>{
  const ready=order(send(may(),"first","patrol",0),"escort",2,3);
  expect(quote(ready)).toMatchObject({wages:8,rations:8});
  const june=reload(close(ready));
  expect(june.town.folk.food).toBe(4);
  expect(quote(june)).toMatchObject({wages:8,rations:0});
  const july=reload(close(june));
  expect(july.road).toBeUndefined();
  expect(july.mine!.trips).toHaveLength(0);
  expect(july.reports[0]).toMatchObject({haul:16,fee:64,shares:13,wages:8});
  expect(july.town.roster.map(h=>savings(july.town,h))).toEqual([2,1,5,5,8,8]);
  expect(reload(close(july)).reports[0]).toMatchObject({fee:0,shares:0,wages:24});
});

it("rejects broken construction, household, deployment and settlement checkpoints",()=>{
  function reject(g:MonthlyGame,corrupt:(m:NonNullable<MonthlyGame["mine"]>)=>void){
    const raw=JSON.parse(encodeMonth(g));
    corrupt(raw.turn.mine);
    expect(()=>decodeMonth(ix,JSON.stringify(raw))).toThrow();
  }
  const feb=close(staffSite(newMining(ix,4)));
  reject(feb,m=>m.progress=0);
  reject(feb,m=>m.family.name="Nobody");
  const june=close(send(may(),"first","patrol",0));
  reject(june,m=>m.trips=[]);
  reject(june,m=>m.trips[0]!.back++);
  reject(june,m=>m.trips[0]!.reward++);
  reject(june,m=>{delete m.followed;});
  reject(june,m=>m.trips[0]!.crew.reverse());
  reject(june,m=>m.settlement!.population++);
  reject(june,m=>m.settlement!.leader="Nobody");
});
