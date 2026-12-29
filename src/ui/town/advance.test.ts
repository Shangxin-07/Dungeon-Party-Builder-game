import {expect,it} from "vitest";
import {campaignNames} from "../../content/names";
import {autoStart,launch,newTown,rest} from "../../sim/town";
import {exportSave} from "../../sim/save";
import {ix} from "../game";
import {preserveMail} from "../tutorial/mail";
import {options,pause,step,summary} from "./advance";

function guild(){
  return autoStart(ix,newTown(ix,campaignNames,4));
}

it("runs the same mornings and archives as Next day up to a deadline",()=>{
  const start=guild();
  start.buildings.gate=4;
  let manual=start,fast=start;
  expect(pause(start)).toBeUndefined();
  for(let i=1;i<=7;i++){
    manual=preserveMail(ix,manual,rest(ix,manual,campaignNames));
    const next=step(fast);
    fast=next.town;
    if(i<7)expect(next.reason).toBeUndefined();
    else expect(next.reason).toMatch(/Due today/);
  }
  expect(exportSave(fast,new Date(0))).toEqual(exportSave(manual,new Date(0)));
  expect(start.day).toBe(1);
  expect(summary(start,fast)).toMatch(/Days 1–8.*gold/);
});

it("checks danger, reservations and wages before the first night",()=>{
  const t=guild();
  t.dungeon.pressure={charge:0,waves:2,pending:{floor:1,due:3,siege:true}};
  expect(pause(t)).toMatch(/Raid/);
  delete t.dungeon.pressure;
  t.reservation={week:1,deposit:1,until:t.day};
  expect(pause(t)).toMatch(/reserved/);
  delete t.reservation;
  t.gold=0;
  expect(pause(t)).toMatch(/pay/);
});

it("stops for an actionable family emergency before its deadline",()=>{
  const t=guild(),id=t.roster[0]!.id;
  t.personal={away:[],next:2,serial:0,visits:{},bereaved:{},care:0,events:[],
    need:{kind:"family",relative:"father",id,personId:"kin",scene:0,due:t.day+4,next:t.day,later:0}};
  t.people={kin:{id:"kin",name:"Tom",role:"father",life:{born:-100,trade:"smith",home:"g"}}};
  expect(pause(t)).toMatch(/Family emergency/);
});

it("enables a return with a crew out and stops when it comes back",()=>{
  const t=guild();
  expect(options(t)[1]!.days).toBe(0);
  let away=launch(ix,t,campaignNames,"First shift");
  expect(options(away)[1]!.days).toBeGreaterThan(0);
  while(away.outings.length&&away.day<12){
    const next=step(away);
    if(!next.town.outings.length)expect(next.reason).toBeTruthy();
    away=next.town;
  }
  expect(away.outings).toHaveLength(0);
});

it("guards all three chapter windows and reserves long spans for settled Mend",()=>{
  const t=guild();
  t.afterStone={way:"bound",start:1,secure:0,watches:[],visits:[],pensions:[],entries:[]};
  for(const day of [14,28,42]){
    t.day=day;
    expect(pause(t)).toMatch(/watch/);
  }
  t.day=43;
  t.afterStone.finish=43;
  expect(pause(t)).toMatch(/legacy/);
  t.afterStone.legacy="drills";
  expect(options(t)).toHaveLength(3);
  t.afterStone.way="mended";
  t.afterStone.legacy="school";
  expect(options(t).slice(3).map(o=>o.days)).toEqual([17,365]);
  t.day=335;
  expect(options(t)[3]!.days).toBe(90);
});

it("pauses before the undefended night, even without a watchtower",()=>{
  let t=guild();
  while(t.day<6)t=step(t).town;
  expect(pause(t)).toMatch(/household safety/);
});
