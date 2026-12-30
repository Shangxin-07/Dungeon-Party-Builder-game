import {expect,it} from "vitest";
import {timeFixture} from "../../scripts/timeFixture";
import {campaignNames} from "../content/names";
import {ix} from "../ui/game";
import {assignDesk,autoStart,newTown,rest,type TownState} from "./town";
import {exportSave,importSave} from "./save";
import {businesses,localOrder,workDay} from "./town/localWork";
import {credit,personalEvening,retire,retireAt,savings} from "./town/settlement";
import {payDay,payShares} from "./town/pay";
import {weeklyEconomy} from "./town/economy";
import {studyDay} from "./town/research";

const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
const guild=()=>autoStart(ix,newTown(ix,campaignNames,5));
const evening=(t:TownState)=>personalEvening(t,t.roster[0]!,new Set());
const goals=(t:TownState)=>t.records[t.roster[0]!.id]!.ambitions!;
function start(way:"bound"|"mended"="mended"){
  const t=timeFixture(way);
  t.land={grants:1,population:4};
  t.damaged=[];
  delete t.buildings["training-yard"];
  delete t.economy;
  const h=t.roster[0]!;
  credit(t,h,80-savings(t,h));
  return t;
}

it.each(["bound","mended"] as const)("pays for one room from private savings after %s",way=>{
  const t=start(way);
  const gold=t.gold;
  evening(t);
  evening(t);
  expect(goals(t).goals.home?.amount).toBe(5);
  expect(weeklyEconomy(t)).toMatchObject({housing:5,reconciled:true});
  const u=reload(t);
  for(let i=0;i<12;i++){u.day++;evening(u);}
  expect(goals(u).goals.home?.done).toBe(t.day+11);
  expect(savings(u,u.roster[0]!)).toBe(20);
  expect(u.gold).toBe(gold);
  expect(u.land).toEqual(t.land);
  expect(weeklyEconomy(u)?.reconciled).toBe(true);
});

it("keeps a deposit across partial back pay, a reload and another unpaid share",()=>{
  const t=start();
  evening(t);
  const h=t.roster[0]!;
  t.gold=0;
  payShares(ix,t,[h],1000);
  const owed=h.owed!;
  expect(owed).toBeGreaterThan(3);
  expect(goals(t).current).toBe("debt");
  t.gold=3;
  payDay(ix,t);
  expect(goals(t).goals.debt?.amount).toBe(3);
  const u=reload(t);
  u.day++;
  evening(u);
  expect(goals(u).goals.home?.amount).toBe(5);
  u.gold=50000;
  payDay(ix,u);
  evening(u);
  expect(goals(u).goals.debt).toMatchObject({amount:owed,done:u.day});
  expect(goals(u).goals.home?.amount).toBe(10);
  expect(goals(u).current).toBe("home");
  u.gold=0;
  payShares(ix,u,[u.roster[0]!],1000);
  expect(goals(reload(u)).goals.debt).toMatchObject({amount:owed});
  expect(goals(u).goals.debt?.done).toBeUndefined();
});

it("resumes lessons after injury, absence and repairs and recognises a new school",()=>{
  const t=start();
  const h=t.roster[0]!;
  h.motivation="knowledge";
  t.buildings["training-yard"]=1;
  evening(t);
  expect(goals(t).goals.education?.amount).toBe(1);
  t.day++;
  personalEvening(t,h,new Set([h.id]));
  h.injuries=[{id:ix.lib.injuries[0]!.id,days:1}];
  evening(t);
  expect(goals(t).goals.education?.amount).toBe(1);
  h.injuries=[];
  t.damaged.push("training-yard");
  evening(t);
  expect(goals(t).current).toBe("home");
  t.land!.civic=["school"];
  for(let i=0;i<4;i++){t.day++;evening(t);}
  expect(goals(t).goals.education).toMatchObject({amount:8,done:t.day});
  expect(goals(t).goals.home?.amount).toBe(5);
});

it("counts paid orders across shops and ignores an idle posting",()=>{
  const t=start();
  const [a,b]=businesses(t);
  const h=t.roster[0]!;
  let u=localOrder(t,a!.shop.home,h.id,0);
  u.posts.lookout=[h.id];
  workDay(u);
  expect(u.records[h.id]?.ambitions?.goals.business).toBeUndefined();
  u.posts.lookout=[];
  workDay(u);
  u=localOrder(localOrder(u,a!.shop.home),b!.shop.home,h.id,0);
  for(let i=0;i<5;i++){u.day++;workDay(u);}
  expect(goals(reload(u)).goals.business).toMatchObject({amount:6,done:u.day});
});

it("credits only productive research days and records a single publication",()=>{
  const t=guild();
  t.buildings.library=1;
  const id=t.roster[0]!.id;
  t.records[id]!.seen=["goblin","cave-troll"];
  const u=assignDesk(ix,t,id);
  studyDay(ix,u,new Set([id]));
  expect(u.records[id]?.ambitions).toBeUndefined();
  for(let i=0;i<8;i++){u.day++;studyDay(ix,u,new Set());}
  expect(goals(u).goals.scholarship?.amount).toBe(5);
  expect(u.records[id]!.diary!.filter(d=>d.words.includes("Publish my field notes"))).toHaveLength(1);
});

it("leaves service voluntary and preserves unfinished aims in the retirement record",()=>{
  const t=guild();
  const h=t.roster[0]!;
  t.buildings.blacksmith=1;
  t.buildings["training-yard"]=1;
  evening(t);
  t.records[h.id]!.trips=retireAt(t,h);
  t.day++;
  evening(t);
  expect(goals(t).current).toBe("retirement");
  expect(t.roster).toContain(h);
  t.day++;
  evening(t);
  expect(goals(t).current).toBe("education");
  const u=reload(retire(t,h.id,"Blacksmith"));
  expect(u.records[h.id]!.ambitions!.goals.retirement?.done).toBe(t.day);
  expect(u.records[h.id]!.ambitions!.goals.education?.amount).toBe(2);
});

it("advances on rest, preserves the source and rejects corrupt instalments",()=>{
  const t=start();
  const u=rest(ix,t,campaignNames);
  expect(goals(u).goals.home?.amount).toBe(5);
  expect(goals(t)).toBeUndefined();
  goals(u).goals.home!.amount=62;
  expect(()=>reload(u)).toThrow(/ambitions/);
});
