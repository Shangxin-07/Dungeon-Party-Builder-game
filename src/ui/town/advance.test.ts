import {readFileSync} from "node:fs";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {expect,it} from "vitest";
import {campaignNames} from "../../content/names";
import {autoStart,launch,newTown,rest} from "../../sim/town";
import {exportSave,importSave} from "../../sim/save";
import {ix} from "../game";
import {preserveMail} from "../tutorial/mail";
import {grant,pendingLeave} from "../../sim/town/leave";
import {daysToNextMonth} from "../../sim/town/year";
import {RoadLog} from "./Overland";
import {reviewRequests} from "./administration";
import {options,pause,step,summary,recordDay,type Week} from "./advance";

function guild(){
  return autoStart(ix,newTown(ix,campaignNames,4));
}

it("runs the same mornings and archives as Next day past an ignored offer",()=>{
  const start=guild();
  start.buildings.gate=4;
  let manual=start,fast=start;
  expect(pause(start)).toBeUndefined();
  for(let i=1;i<=7;i++){
    manual=preserveMail(ix,manual,rest(ix,manual,campaignNames));
    const next=step(fast);
    fast=next.town;
    expect(next.reason).toBeUndefined();
    if(i===7)expect(pause({...fast,administration:{offers:true}},start)).toMatch(/Due today/);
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
  expect(options(t)).toHaveLength(4);
  t.afterStone.way="mended";
  t.afterStone.legacy="school";
  expect(options(t).slice(4).map(o=>o.days)).toEqual([17,365]);
  t.day=335;
  expect(options(t)[4]!.days).toBe(90);
});

it("pauses before the undefended night, even without a watchtower",()=>{
  let t=guild();
  while(t.day<6)t=step(t).town;
  expect(pause(t)).toMatch(/household safety/);
});

it("clips month ends and crosses the year boundary without changing the day clock",()=>{
  expect([1,31,59,365,396].map(daysToNextMonth)).toEqual([31,28,28,31,28]);
  const t=guild();
  expect(options(t).find(x=>x.label==="One month")?.days).toBe(31);
  expect(step(t).town.day-t.day).toBe(1);
});

it("notifies once per pay request, keeps the normal refusal and reports it quietly",()=>{
  const start=guild(),t=structuredClone(start);
  const h=t.roster[0]!;
  h.raiseAsk={amount:1,day:t.day,waited:0};
  expect(pause(t,start)).toBeUndefined();
  const active={...t,administration:{pay:true}};
  expect(pause(active,start)).toMatch(/pay/);
  let town:typeof t=active,weeks:Week[]=[];
  for(let i=0;i<ix.lib.town.raises.patienceDays;i++){
    const next=step(town);
    expect(next.reason).toBeUndefined();
    weeks=recordDay(weeks,town,next.town,next.notes);
    town=next.town;
  }
  expect(town.roster[0]!.raiseAsk).toBeUndefined();
  expect(town.roster[0]!.pay).toBe(h.pay);
  expect(weeks[0]?.missed).toBe(1);
});

it("treats routine leave reminders as news, grants opted-in leave and never decides emergencies",()=>{
  const t=guild(),id=t.roster[0]!.id;
  t.personal={away:[],next:20,serial:0,visits:{},bereaved:{},care:0,events:[],
    need:{kind:"friend",id,scene:0,due:t.day+1,next:t.day,later:0}};
  expect(pause(t,guild())).toMatch(/Time away/);
  const last=step(t);
  expect(last.reason).toBeUndefined();
  expect(step(last.town).reason).toBeUndefined();
  const automatic={...t,administration:{grantLeave:true}};
  expect(pause(automatic,guild())).toBeUndefined();
  const next=step(automatic);
  expect(next.town.personal?.away[0]?.id).toBe(id);
  expect(next.town.advisor?.archive?.some(l=>l.reply?.includes("Leave granted"))).toBe(true);
  expect(t.personal.away).toHaveLength(0);
  const family=structuredClone(automatic);
  family.personal!.need!.kind="family";
  family.personal!.need!.relative="mother";
  expect(reviewRequests(family).handled.size).toBe(0);
  expect(pause(family)).toMatch(/Family emergency/);
});

it.each(["daily","share"])("settles a %s raise before sending the same hero on leave",kind=>{
  const t=guild(),h=t.roster[0]!;
  t.gold=10000;
  t.administration={grantLeave:true,raisePay:true,raiseShares:true};
  h.raiseAsk=kind==="share"?{kind:"share",amount:0.5,day:t.day,waited:0}:{amount:1,day:t.day,waited:0};
  t.personal={away:[],next:20,serial:0,visits:{},bereaved:{},care:0,events:[],
    need:{kind:"friend",id:h.id,scene:0,due:t.day,next:t.day,later:0}};
  expect(pause(t)).toBeUndefined();
  expect(reviewRequests(t).handled.size).toBe(2);
  const {town,notes}=step(t);
  expect(notes).toHaveLength(2);
  expect(town.personal?.away[0]?.id).toBe(h.id);
  const worker=town.roster.find(x=>x.id===h.id)!;
  expect(worker.raiseAsk).toBeUndefined();
  expect(worker.pay).toBe(h.pay+(kind==="share"?0:1));
  expect(worker.cut??0).toBe((h.cut??0)+(kind==="share"?0.5:0));
  expect(town.advisor?.archive?.some(l=>l.reply?.startsWith("Granted "))).toBe(true);
  expect(town.advisor?.archive?.some(l=>l.reply?.startsWith("Leave granted"))).toBe(true);
  expect(t.personal.away).toHaveLength(0);
  expect(h.raiseAsk).toBeDefined();
});

it("checks gold and separates permanent shares from daily raises, even across a reload",()=>{
  const t=guild(),h=t.roster[0]!;
  t.administration={raisePay:true};
  h.raiseAsk={amount:1,day:t.day,waited:0};
  t.gold=10000;
  const u=importSave(ix,exportSave(t,new Date(0)));
  const next=step(u);
  expect(next.town.roster[0]!.pay).toBe(h.pay+1);
  expect(next.town.advisor?.archive?.some(l=>l.reply?.includes("Granted"))).toBe(true);
  expect(pause({...u,gold:30})).toMatch(/reserve/);
  h.raiseAsk={amount:0.5,day:t.day,waited:0,kind:"share"};
  expect(reviewRequests(t).handled.size).toBe(0);
  expect(reviewRequests({...t,administration:{raiseShares:true}}).town.roster[0]!.cut).toBe((h.cut??0)+0.5);
  const raw=exportSave(t,new Date(0)).replace('"raisePay":true','"raisePay":"false"');
  expect(()=>importSave(ix,raw)).toThrow(/advisor/);
});

it("only automates explicitly enrolled training plans and keeps manual perks",()=>{
  const t=guild(),[a,b]=t.roster;
  for(const h of [a!,b!]){
    h.level=5;
    h.classes={[h.classId]:4};
    h.levelUps=[{level:5,offers:[],freeStat:false}];
  }
  t.trainingPlans={[a!.id]:"class"};
  expect(step(t).town.roster[0]!.levelUps[0]?.classId).toBeUndefined();
  const next=step({...t,administration:{train:true}});
  expect(next.town.roster[0]!.levelUps[0]?.classId).toBe(a!.classId);
  expect(next.town.roster[1]!.levelUps[0]?.classId).toBeUndefined();
  expect(next.notes).toHaveLength(1);
});

function fixture(version:number){
  return importSave(ix,readFileSync("src/sim/fixtures/saves/v"+version+".json","utf8"));
}
it("clears old reports from the desk without deleting regional history",()=>{
  const t=fixture(74);
  const desk=(morning:boolean)=>renderToStaticMarkup(createElement(RoadLog,{town:t,morning}));
  expect(desk(false)).toMatch(/Overland reports/);
  expect(desk(false)).toMatch(/Commission decisions/);
  t.day+=7;
  expect(desk(true)).not.toMatch(/Overland reports|Commission decisions/);
  t.day=t.overland!.reports[0]!.back;
  expect(desk(true)).toMatch(/Overland reports/);
});

it("keeps a long peace run deterministic across a mid-season reload and rotating histories",()=>{
  const start=fixture(78);
  start.gold=100000;
  start.administration={grantLeave:true,raisePay:true,raiseShares:true};
  for(const h of start.roster){start.records[h.id]!.trips=8;h.level=5;}
  const run=(reload:boolean)=>{
    let t=start,weeks:Week[]=[],stops=0;
    for(let i=0;i<100;i++){
      if(i===45&&reload)t=importSave(ix,exportSave(t,new Date(0)));
      if(pause(t)){
        for(const q of pendingLeave(t))if(q.kind==="family")t=grant(t,q.id,q.kind);
        expect(pause(t)).toBeUndefined();
      }
      const next=step(t);
      if(next.reason)stops++;
      weeks=recordDay(weeks,t,next.town,next.notes);
      t=next.town;
    }
    expect(stops).toBeLessThan(12);
    expect(weeks).toHaveLength(15);
    expect(weeks.reduce((sum,w)=>sum+w.gold,0)).toBe(t.gold-start.gold);
    expect(weeks.flatMap(w=>w.notes).length).toBeGreaterThan(4);
    return {town:JSON.parse(exportSave(t,new Date(0))),weeks,stops};
  };
  expect(run(true)).toEqual(run(false));
},30000);

it("respects invitation, workshop and birthday choices without repeating an invitation at expiry",()=>{
  const before=guild(),t=structuredClone(before);
  t.day++;
  t.evenings={last:1,recent:[],speakers:[],log:[],pending:{
    day:t.day,kind:"invite",who:t.roster[0]!.id,title:"Someone I know",text:"Come and meet a friend.",
    roll:1,choices:["Yes","No"]
  }};
  t.calendar={entries:[{day:t.day,due:t.day,title:"Birthdays",text:"A birthday."}]};
  expect(pause(t,before)).toBeUndefined();
  expect(pause({...t,administration:{personal:true}},before)).toMatch(/Someone I know/);
  expect(pause({...t,day:t.day+2,administration:{personal:true}},t)).toBeUndefined();
  expect(pause({...t,administration:{birthdays:true}},before)).toMatch(/Birthdays/);
  const working=structuredClone(before);
  working.workshops.blacksmith={workers:[],queue:[{id:"j1",recipe:"bandages",done:0}]};
  expect(pause({...t,administration:{workshops:true}},working)).toMatch(/Workshop/);
});

it("protects commitments even with routine offers and ordinary returns muted",()=>{
  const t=guild();
  t.administration={offers:false,returns:false};
  const def=ix.lib.offers.find(o=>o.kind==="contract")!.id;
  t.offers=[{id:"contract",def,day:t.day,until:t.day,taken:true}];
  expect(pause(t)).toMatch(/Contract delivery/);
  const road=fixture(75);
  road.administration={returns:false};
  expect(pause(road,{...road,day:road.day-1},true)).toMatch(/Overland return/);
  expect(pause(road,{...road,day:road.day-1})).not.toBe("Overland return · "+road.overland!.reports[0]!.place);
});

it("does not announce the same pending level again when a hero returns from leave",()=>{
  const t=guild(),h=t.roster[0]!;
  h.level=5;
  h.classes={[h.classId]:4};
  h.levelUps=[{level:5,offers:[],freeStat:false}];
  const away=grant(t,h.id,"pastime");
  expect(away.personal?.away).toHaveLength(1);
  const back=step(away);
  expect(back.town.personal?.away).toHaveLength(0);
  expect(back.reason).toBeUndefined();
  const prior=structuredClone(away);
  prior.roster[0]!.levelUps=[];
  expect(pause(back.town,prior)).toMatch(/Choose level upgrades/);
});

it("announces a newly settled alignment question only once across absences",()=>{
  const t=guild(),h=t.roster[0]!;
  t.records[h.id]!.reflection={toward:"good",reasons:[1,2,3].map(day=>({day,why:"Witnessed a kindness"}))};
  t.day=4;
  const away=grant(t,h.id,"pastime");
  expect(away.personal?.away).toHaveLength(1);
  const back=step(away);
  expect(back.reason).toBeUndefined();
  const prior=structuredClone(away);
  prior.records[h.id]!.reflection!.reasons.pop();
  expect(pause(back.town,prior)).toMatch(/Reconsider alignment/);
});

it("continues through routine foothold rest without skipping an actual emergency",()=>{
  const t=guild(),before=structuredClone(t);
  t.news.push({day:t.day,text:"A worker is resting on floor 5.",tone:"bad",routine:"reminder"});
  expect(pause(t,before)).toBeUndefined();
  t.news.push({day:t.day,text:"Floor 5 foothold suspended.",tone:"bad"});
  expect(pause(t,before)).toBe("Floor 5 foothold suspended.");
});
