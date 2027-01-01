import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {autoStart,newTown,rest,type TownState} from "./town";
import {commission} from "./town/commissionBoard";
import {fieldPosting} from "./town/fieldBoard";
import {callMedic} from "./town/guildRescue";
import {relationship,tie} from "./town/guildTies";
import {dispatchOverland,jobTitle,previewOverland,roadStatus,type Order} from "./town/overland";

const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
function start(seed=4){
  const t=autoStart(ix,newTown(ix,heroNames,seed));
  t.gold=3000;
  Object.assign(t.buildings,{gate:4,palisade:5});
  return t;
}
function advance(t:TownState,day:number){
  while(t.day<day)t=rest(ix,t,heroNames);
  return reload(t);
}
function bid(t:TownState,mode:"share"|"bid"="bid"):Order{
  const {week,job,destination}=commission(t.regionSeed,t.day);
  return {job,destination,commission:{week,mode,discount:0},avoidFords:false};
}
function field(t:TownState):Order{
  const {week,guild,job,destination}=fieldPosting(t.regionSeed,t.day);
  return {job,destination,field:{week,guild:guild.id},avoidFords:false};
}

it("turns repeated competition into a rivalry, freezes the quote and lets sharing repair it",()=>{
  let t=start();
  const ids=t.party.slice(0,2);
  for(const day of [1,22]){
    t=advance(t,day);
    t.party=ids;
    const u=dispatchOverland(ix,t,bid(t));
    expect(u.overland!.decisions![0]!.result).toBe("won");
    expect(tie(u,"profit")).toEqual(tie(t,"profit"));
    t=advance(reload(u),u.overland!.active[0]!.back);
  }
  const rivals=tie(t,"profit");
  expect(relationship(rivals.score)).toBe("Rival");
  expect(rivals.history.map(h=>h.kind)).toEqual(["outbid","outbid"]);
  expect(tie(t,"research").score).toBe(0);
  t=advance(t,43);
  t.party=ids;
  t.leadership={score:2,history:[]};
  const order=bid(t);
  const normal=previewOverland(ix,{...t,guildTies:undefined},order);
  expect(normal.decision?.result).toBe("won");
  expect(normal.decision?.rank).toBe(1);
  const funded=dispatchOverland(ix,{...t,guildTies:undefined},order);
  expect(reload(funded).overland!.active[0]!.allowance).toBeGreaterThan(0);
  const changed=structuredClone(funded);
  delete changed.overland!.active[0]!.allowance;
  expect(()=>reload(changed)).toThrow(/overland/);
  delete funded.overland!.decisions![0]!.rank;
  expect(()=>reload(funded)).toThrow(/overland/);
  const lost=reload(dispatchOverland(ix,t,order));
  const receipt=lost.overland!.decisions![0]!;
  expect(receipt).toMatchObject({result:"lost",rivalry:true});
  expect(receipt.message).toContain("+ 5 rivalry");
  expect(tie(lost,"profit")).toEqual(rivals);
  const shared=dispatchOverland(ix,lost,bid(lost,"share"));
  const back=advance(shared,shared.overland!.active[0]!.back);
  expect(tie(back,"profit").score).toBe(-1);
  expect(back.overland!.decisions![1]).toEqual(receipt);
});

it("waits for the named scout, covers the whole stay and credits the travelling heroes once",()=>{
  let t=start(42);
  const first=t.party.splice(0,2);
  const second=[...t.party];
  const leave=dispatchOverland(ix,{...t,party:first},field(t));
  expect(tie(leave,"profit").aid).toBe(false);
  expect(()=>dispatchOverland(ix,{...leave,party:second},field(t))).toThrow(/assigned/);
  t=advance(leave,8);
  expect(tie(t,"profit")).toMatchObject({score:2,aid:true,history:[{kind:"rescue",crew:first}]});
  expect(jobTitle(t.overland!.visits[0]!)).toBe("Scout rescue");
  t.party=second;
  const {trip}=previewOverland(ix,t,field(t));
  expect(trip.team).toMatchObject({scout:"Kit Hawthorn",partnerArrival:16,partnerBack:25});
  expect(trip).toMatchObject({arrival:14,returning:17,expenses:30,back:23});
  expect(roadStatus(trip,15)).toContain("Waiting for Kit Hawthorn");
  const u=dispatchOverland(ix,t,field(t));
  const back=advance(reload(u),24);
  const record=tie(back,"profit");
  expect(record.field?.back).toBe(25);
  expect(record.history.map(h=>h.crew)).toEqual([second,first]);
  expect(record.history[0]!.text).toContain("Kit Hawthorn");
  expect(record.score).toBe(3);
  expect(back.ledger.filter(l=>l.kind==="roadFees").map(l=>l.amount).sort()).toEqual(back.overland!.reports.map(a=>a.fee+a.allowance!).sort());
  expect(tie(advance(back,27),"profit")).toEqual(record);
});

it("exchanges a scout rescue for a medic’s help without inventing a guild search party",()=>{
  const t=start();
  t.party=t.party.slice(0,2);
  const u=advance(dispatchOverland(ix,t,field(t)),8);
  const hero=u.roster.pop()!;
  hero.condition="downed";
  hero.hp=0;
  const site={id:"s1",day:8,heard:8,floor:1,room:3,trapped:[{hero,until:8}],items:[],bodies:[]};
  u.sites.push(site);
  const back=reload(callMedic(ix,reload(u),site.id,hero.id,"profit"));
  const {history,aid}=tie(back,"profit");
  expect(history[0]!.text).toContain("Tobin Frost");
  expect(history[1]!.text).toContain("Nessa Clay");
  expect(aid).toBe(false);
  expect(back.roster.filter(h=>h.id===hero.id)).toHaveLength(1);
  expect(back.sites).toEqual([]);
  expect(back.trips).toEqual(u.trips);
  expect(()=>callMedic(ix,back,site.id,hero.id,"profit")).toThrow(/favour/);
});

it("refuses stale, mixed, unearned and double-booked field orders while ordinary work stays open",()=>{
  const t=start();
  const o=field(t);
  expect(()=>dispatchOverland(ix,t,{...o,commission:bid(t).commission})).toThrow();
  const neutral=advance(t,8);
  expect(()=>dispatchOverland(ix,neutral,o)).toThrow(/this week/);
  expect(()=>dispatchOverland(ix,neutral,field(neutral))).toThrow(/standing/);
  expect(previewOverland(ix,neutral,{...field(neutral),field:undefined}).block).toBeUndefined();
  const late=advance(t,7);
  const u=advance(dispatchOverland(ix,late,o),8);
  expect(()=>dispatchOverland(ix,u,field(u))).toThrow(/committed/);
  expect(tie(u,"profit").history).toEqual([]);
});

it("checks scout identity, dates, payment and favour records on load",()=>{
  const t=start();
  const spare=t.party.pop()!;
  const sent=dispatchOverland(ix,t,field(t));
  const changes:((t:TownState)=>void)[]=[
    u=>u.overland!.active[0]!.team!.scout="Somebody else",
    u=>u.overland!.active[0]!.team!.partnerBack++,
    u=>u.overland!.active[0]!.fee++,
    u=>u.overland!.active[0]!.crew[1]=spare,
    u=>u.overland!.active[0]!.field!.week++,
    u=>delete u.guildTies,
    u=>u.guildTies!.profit!.field!.back++,
    u=>u.guildTies!.profit!.aid=true
  ];
  for(const change of changes){
    const copy=structuredClone(sent);
    change(copy);
    expect(()=>reload(copy)).toThrow(/overland|relationships/);
  }
  const returned=advance(sent,8);
  returned.guildTies!.profit!.history[0]!.crew.push("invented");
  expect(()=>reload(returned)).toThrow(/relationships/);
});

it("keeps an in-flight v72 commission intact and starts its history on return",()=>{
  const raw=readFileSync(new URL("./fixtures/saves/v72.json",import.meta.url),"utf8");
  const t=reload(importSave(ix,raw));
  expect(t.overland).toEqual(JSON.parse(raw).town.overland);
  expect(t.guildTies).toBeUndefined();
  const trip=t.overland!.active[0]!;
  const u=advance(t,trip.back);
  expect(tie(u,"profit")).toMatchObject({score:1,aid:false,history:[{kind:"shared",crew:trip.crew}]});
  expect(u.overland!.reports[0]!.fee).toBe(trip.fee);
});
