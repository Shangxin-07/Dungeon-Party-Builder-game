import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {autoStart,awaySet,cantLaunch,launch,newTown,rest,type TownState} from "./town";
import {currentDecision,decide,type Proposal} from "./town/commission";
import {commission} from "./town/commissionBoard";
import {regionV1} from "./town/region";
import {planJourney,roadNetwork} from "./town/roads";
import {quit} from "./town/days";
import {dispatchOverland,previewOverland,roadMorning,type Order,type RoadBook} from "./town/overland";

const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
function guild(day=1,score=0){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.day=day;
  t.gold=1500;
  t.leadership={score,history:[]};
  Object.assign(t.buildings,{gate:4,palisade:5});
  return t;
}
function proposal(t:TownState,mode:Proposal["mode"]="bid",discount:Proposal["discount"]=0):Order{
  const {week,job,destination}=commission(t.regionSeed,t.day);
  return {job,destination,avoidFords:false,commission:{week,mode,discount}};
}
function advance(t:TownState,to:number){
  while(t.day<to)t=rest(ix,reload(t),heroNames);
  return reload(t);
}

it("explains a tied bid, preserves the crew and keeps other work open",()=>{
  const t=guild(1,-5);
  t.party=[t.party[0]!,t.party[2]!];
  const offer=proposal(t);
  const before=structuredClone(t);
  const {decision}=previewOverland(ix,t,offer);
  expect(decision?.result).toBe("lost");
  expect(decision?.message).toContain("The Brass Scales won on a tie");
  expect(decision?.message).toContain("46 (60 skill − 10 reputation + 0 discount − 4 travel)");
  const lost=dispatchOverland(ix,t,offer);
  expect(t).toEqual(before);
  expect({...lost,news:t.news,overland:t.overland}).toEqual(t);
  const u=reload(lost);
  expect(currentDecision(u)).toEqual(decision);
  expect(awaySet(u).size).toBe(0);
  expect(()=>dispatchOverland(ix,u,proposal(u,"bid",20))).toThrow(/already bid/);
  expect(cantLaunch(ix,u)).toBeFalsy();
  expect(launch(ix,u,heroNames).outings).toHaveLength(1);
  const plain=dispatchOverland(ix,u,{...offer,commission:undefined});
  expect(plain.overland!.active[0]!.fee).toBe(40);
  expect(plain.overland!.visits).toEqual([]);
  expect(currentDecision(advance(u,8))).toBeUndefined();
});

it("lets a lone hero share after a loss, even on the last day, and pays once across weeks",()=>{
  const t=guild(7,-5);
  t.party=[t.party[0]!,t.party[2]!];
  const u=reload(dispatchOverland(ix,t,proposal(t)));
  u.party=u.party.slice(0,1);
  const shared=proposal(u,"share");
  expect(()=>dispatchOverland(ix,u,{...shared,commission:undefined})).toThrow(/two heroes/);
  const {trip,shares}=previewOverland(ix,u,shared);
  expect(trip.fee).toBe(32);
  const v=reload(dispatchOverland(ix,u,shared));
  expect(v.overland!.decisions?.map(d=>d.result)).toEqual(["shared","lost"]);
  expect(v.gold).toBe(u.gold-trip.expenses);
  expect(()=>dispatchOverland(ix,v,shared)).toThrow(/already assigned/);
  const next=advance(v,8);
  expect(currentDecision(next)).toBeUndefined();
  expect(()=>dispatchOverland(ix,next,shared)).toThrow(/commission/);
  next.party=next.roster.filter(h=>!awaySet(next).has(h.id)).map(h=>h.id);
  expect(previewOverland(ix,next,proposal(next,"share")).block).toBeUndefined();
  const back=advance(next,trip.back+1);
  expect(back.overland!.reports).toEqual([{...trip,shares}]);
  expect(back.ledger.filter(x=>x.kind==="roadFees").map(x=>x.amount)).toEqual([32+trip.allowance!]);
  expect(back.records[trip.crew[0]!]!.diary?.some(n=>n.words.includes("The Brass Scales"))).toBe(true);
});

it("accepts a lower quote and settles only the frozen fee and real cargo",()=>{
  const t=guild(8,-3);
  const bid=proposal(t,"bid",10);
  expect(previewOverland(ix,t,proposal(t)).decision?.result).toBe("lost");
  const {decision,trip,shares}=previewOverland(ix,t,bid);
  expect(decision?.result).toBe("won");
  expect(trip.fee).toBe(46);
  expect(trip.reimbursement).toBe(ix.item("bandages").value);
  const sent=dispatchOverland(ix,t,bid);
  expect(sent.stash.length).toBe(t.stash.length-1);
  sent.leadership!.score=-10;
  const back=advance(sent,trip.back);
  expect(back.day).toBeLessThanOrEqual(14);
  expect(back.ledger.find(x=>x.kind==="roadFees")!.amount).toBe(46+trip.reimbursement+trip.allowance!);
  expect(back.ledger.find(x=>x.kind==="shares")!.amount).toBe(-shares);
  expect(currentDecision(back)).toEqual(decision);
  expect(()=>dispatchOverland(ix,back,proposal(back,"share"))).toThrow(/already assigned/);
});

it("the partner supplies medicine without consuming or repaying guild stock",()=>{
  const t=guild(8);
  t.stash=[];
  expect(()=>dispatchOverland(ix,t,proposal(t))).toThrow(/bandages/);
  const u=reload(dispatchOverland(ix,t,proposal(t,"share")));
  expect(u.stash).toEqual([]);
  const a=u.overland!.active[0]!;
  expect(a).toMatchObject({fee:28,cargo:"",reimbursement:0});
  const v=advance(u,a.back);
  expect(v.ledger.find(x=>x.kind==="roadFees")!.amount).toBe(28+a.allowance!);
});

it("shares a survey in one day without diverting a former member from their first assignment",()=>{
  let t=guild(1,-2);
  const hero=t.roster[0]!;
  hero.motivation="knowledge";
  quit(ix,t,hero);
  t=advance(t,15);
  const banner=t.companions.exits![0]!.banner!;
  expect(banner).toMatchObject({id:"research",left:17,back:30});
  t.party=[t.roster[0]!.id];
  const a=previewOverland(ix,t,proposal(t)).trip;
  expect(a.returning-a.arrival).toBe(2);
  const u=dispatchOverland(ix,t,proposal(t,"share"));
  const b=u.overland!.active[0]!;
  expect(b.returning-b.arrival).toBe(1);
  expect(b.outcome).toContain("The Ink Society");
  const back=advance(u,banner.back);
  expect(back.companions.exits![0]!.banner).toMatchObject(banner);
  expect(back.companions.exits![0]!.banner!.report).toBeTruthy();
});

it("rejects forged postings, changed awards and duplicate decisions",()=>{
  const t=guild();
  const order=proposal(t);
  for(const wrong of [{...order,destination:"village-1"},{...order,job:"medicine"},
    proposal(t,"share",10),{...order,commission:{...order.commission,discount:-10}}]){
    expect(()=>dispatchOverland(ix,t,wrong as Order)).toThrow(/commission/);
  }
  const sent=dispatchOverland(ix,t,order);
  const changes:((log:RoadBook)=>void)[]=[
    log=>log.active[0]!.fee++,
    log=>log.active[0]!.commission!.week++,
    log=>log.decisions![0]!.result="lost",
    log=>log.decisions!.push(log.decisions![0]!),
    log=>delete log.decisions
  ];
  for(const corrupt of changes){
    const u=structuredClone(sent);
    corrupt(u.overland!);
    expect(()=>reload(u)).toThrow(/overland|commission/);
  }
});

it("upgrades a v71 escort in flight without claiming or repricing a commission",()=>{
  const raw=readFileSync(new URL("./fixtures/saves/v71.json",import.meta.url),"utf8");
  const t=reload(importSave(ix,raw));
  expect(t.overland).toEqual(JSON.parse(raw).town.overland);
  expect(currentDecision(t)).toBeUndefined();
  const a=t.overland!.active[0]!;
  expect(advance(t,a.back).overland!.reports[0]!.fee).toBe(a.fee);
});

it("keeps an older award through a long wait, then trims the log when the crew returns",()=>{
  const t=guild(15);
  const sent=dispatchOverland(ix,t,{...proposal(t,"share"),avoidFords:true});
  const trip=sent.overland!.active[0]!;
  expect(trip.back).toBe(73);
  // Fill the history independently of the crew on the long route.
  const roads=roadNetwork(regionV1(t.regionSeed));
  for(let day=22;day<=57;day+=7){
    const p=commission(t.regionSeed,day);
    const {arrival}=planJourney(roads,"home",p.destination,day)!;
    for(const mode of ["bid","share"] as const){
      const d=decide(p,{week:p.week,mode,discount:0},day,0,-10,false,arrival);
      expect(d.result).toBe(mode==="bid"?"lost":"shared");
      sent.overland!.decisions!.unshift(d);
    }
  }
  sent.day=trip.back-1;
  const u=reload(sent);
  expect(u.overland!.decisions).toHaveLength(13);
  u.day++;
  roadMorning(ix,u);
  expect(reload(u).overland!.decisions).toHaveLength(12);
});

it("pays travel once, honours old quotes, and rejects an inflated travel grant",()=>{
  const t=guild(),order=proposal(t,"share");
  const {trip,shares}=previewOverland(ix,t,order);
  expect(trip.allowance).toBeGreaterThan(trip.expenses);
  const sent=dispatchOverland(ix,t,order);
  const changed=structuredClone(sent);
  changed.overland!.active[0]!.allowance!++;
  expect(()=>reload(changed)).toThrow(/overland/);
  const legacy=structuredClone(sent);
  delete legacy.overland!.active[0]!.allowance;
  const back=advance(sent,trip.back),old=advance(legacy,trip.back);
  expect(back.overland!.reports[0]?.shares).toBe(shares);
  expect(back.gold-old.gold).toBe(trip.allowance);
  expect(advance(back,trip.back+1).ledger.filter(l=>l.kind==="roadFees")).toHaveLength(1);
});
