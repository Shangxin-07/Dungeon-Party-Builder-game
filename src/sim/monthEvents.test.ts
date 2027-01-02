import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {autoStart,launch,newTown,type TownState} from "./town";
import {calendarMorning} from "./town/calendar";
import {monthClock,shiftMonth} from "./town/monthClock";
import {monthEvents} from "./town/monthEvents";
import {dispatchOverland} from "./town/overland";

const guild=()=>autoStart(ix,newTown(ix,heroNames,4));
const save=(t:TownState)=>exportSave(t,new Date(0));

it("does not invent a founding date before the Hall opens",()=>{
  const t=newTown(ix,heroNames,4,{camp:true});
  const jan=shiftMonth(monthClock(t.day),12);
  expect(monthEvents(t,jan).some(e=>e.kind==="founding")).toBe(false);
});

it("keeps coincident birthdays, service and founding dates across years without advancing the guild",()=>{
  const t=guild(),hero=t.roster[0]!;
  t.day=365;
  t.guildOpened=1;
  const life={born:-6204,home:"cottage",trade:"baker"};
  const child={name:"Nell",id:"child",role:"daughter",owner:hero.id,life};
  t.people={...t.people,child,
    friend:{...child,id:"friend",name:"Ivo"},
    lost:{...child,id:"lost",name:"Missing",absence:{state:"missing",day:300}},
    dead:{...child,id:"dead",name:"Fallen",absence:{state:"deceased",day:300}},
  };
  const before=save(t),dec=monthClock(t.day),jan=shiftMonth(dec);
  expect(monthEvents(t,dec).every(e=>e.day===365)).toBe(true);
  const next=monthEvents(t,jan);
  expect(next).toContainEqual({day:366,kind:"founding",text:"Founding Day"});
  expect(next).toContainEqual({day:366,kind:"service",text:hero.name+" · 1 year of service"});
  expect(next.filter(e=>e.kind==="birthday"&&e.day===366).map(e=>e.text)).toEqual(["Nell turns 18","Ivo turns 18"]);
  const following=monthEvents(t,shiftMonth(jan,12));
  expect(following).toContainEqual({day:731,kind:"birthday",text:"Nell turns 19"});
  expect(following).toContainEqual({day:731,kind:"service",text:hero.name+" · 2 years of service"});
  expect(following).toContainEqual({day:731,kind:"founding",text:"Founding Day"});
  expect(monthEvents(t,shiftMonth(jan,1))).toContainEqual({day:411,kind:"festival",text:"Seed Fair"});
  expect(monthEvents(t,jan)).toEqual(next);
  expect(save(t)).toBe(before);
});

it("keeps a trade day and an open request usable after today's observances and reload",()=>{
  const t=guild(),hero=t.roster[0]!;
  t.day=425;
  t.guildOpened=60;
  hero.civilian={born:60-25*365,home:"cottage",trade:"smith"};
  t.records[hero.id]!.joined=60;
  t.personal={away:[],next:440,visits:{},serial:1,bereaved:{},care:0,events:[],
    need:{kind:"exam",id:hero.id,next:421,due:425,later:0}};
  const clock=monthClock(t.day);
  const today=(s:TownState)=>monthEvents(s,clock).filter(e=>e.day===s.day).map(e=>e.kind);
  expect(today(t)).toEqual(["founding","birthday","service","trade","deadline"]);
  calendarMorning(t);
  const loaded=importSave(ix,save(t));
  expect(today(loaded)).toEqual(["trade","deadline"]);
  expect(monthEvents(loaded,shiftMonth(clock,12))).toContainEqual({day:790,kind:"trade",text:"Drovers’ Fair · Market food 25% off"});
  loaded.roster[0]!.condition="downed";
  expect(today(loaded)).toEqual(["trade"]);
});

it("converts the announced dungeon night to a town deadline and respects both ends of a short month",()=>{
  const t=guild();
  t.day=58;
  t.dungeon.days=13;
  t.dungeon.pressure={charge:0,waves:1,pending:{floor:2,due:14,siege:true}};
  t.reservation={week:7,deposit:100,until:58};
  t.offers=[
    {id:"old",def:"contract",day:51,until:57,taken:true},
    {id:"next",def:"contract",day:58,until:60,taken:true},
    {id:"open",def:"contract",day:58,until:59},
  ];
  const feb=monthClock(t.day);
  expect(monthEvents(t,feb).filter(e=>e.kind==="deadline")).toEqual([
    {day:58,kind:"deadline",text:"Collect reserved gear"},
    {day:59,kind:"deadline",text:"Prepare for the siege from floor 2"},
  ]);
  expect(monthEvents(t,shiftMonth(feb)).filter(e=>e.kind==="deadline")).toEqual([
    {day:60,kind:"deadline",text:"Deliver the contract goods"},
  ]);
});

it("shows only the public estimate for crews below and keeps the quoted overland return",()=>{
  const t=guild(),clock=monthClock(t.day);
  const below=launch(ix,t,heroNames,"First watch"),o=below.outings[0]!;
  const expected=monthEvents(below,clock);
  expect(expected).toContainEqual({kind:"return",day:o.expected,text:"First watch · Estimated return from the dungeon"});
  o.fell=t.day;
  o.result.days+=9;
  expect(monthEvents(below,clock)).toEqual(expected);
  below.day=o.expected+1;
  expect(monthEvents(below,monthClock(below.day)).some(e=>e.kind==="return")).toBe(false);
  const road=dispatchOverland(ix,t,{job:"escort",destination:"village-1",avoidFords:false});
  const trip=road.overland!.active[0]!;
  expect(monthEvents(road,clock)).toContainEqual({day:trip.back,kind:"return",text:"Crew back from "+trip.place});
});

it("does not disclose a leave outcome or count a promise while either hero is away",()=>{
  const t=guild(),a=t.roster[0]!,b=t.roster[1]!,clock=monthClock(t.day);
  t.companions.requests.push({id:"promise",who:a.id,friend:b.id,name:b.name,day:1,reason:"",state:"apart",deadline:3});
  expect(monthEvents(t,clock).some(e=>e.kind==="deadline"&&e.day===3)).toBe(true);
  t.personal={away:[{kind:"family",id:b.id,back:4,asked:true,returns:false}],
    next:10,visits:{},serial:1,bereaved:{},care:0,events:[]};
  const events=monthEvents(t,clock);
  expect(events.some(e=>e.kind==="deadline")).toBe(false);
  expect(events).toContainEqual({day:4,kind:"return",text:b.name+" · Expect word"});
  t.personal.away[0]!.returns=true;
  expect(monthEvents(t,clock)).toEqual(events);
});
