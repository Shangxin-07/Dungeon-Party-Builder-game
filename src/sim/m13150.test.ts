import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown,launch,type TownState} from "./town";
import {calendarMorning,setCustom,upcoming} from "./town/calendar";
import {calendarDate,nextOccurrence} from "./town/year";
import {details} from "./town/civilians";
import {exportSave,importSave} from "./save";
import {townHistory} from "../ui/town/remembrance";

const ix=indexLibrary(library);
const guild=()=>autoStart(ix,newTown(ix,heroNames,4));
const load=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
function morning(t:TownState,day:number){t.day=day;calendarMorning(t);}

it("keeps existing birthdays, campaign dates and opening anniversaries distinct",()=>{
  const t=guild();
  t.guildOpened=12;
  t.day=365;
  expect(calendarDate(365)).toEqual({year:1,ordinal:365});
  expect(calendarDate(366)).toEqual({year:2,ordinal:1});
  expect(nextOccurrence(46,411)).toBe(411);
  expect(upcoming(t)[0]).toEqual({day:377,title:"Founding Day"});
  const child={born:12-17*365,home:"home",trade:"baker"};
  expect(details(t,child,376).work).toBe("apprentice baker");
  expect(details(t,child,377).work).toBe("baker");
});

it("preserves the first shift and earlier traditions when a guild changes its custom",()=>{
  const t=guild();
  t.firstShift=[{name:"Una",id:"past"}];
  const u=load(setCustom(t,"roll"));
  expect(t.calendar).toBeUndefined();
  morning(u,366);
  const v=load(setCustom(u,"lamp"));
  morning(v,366);
  morning(v,731);
  const dates=townHistory(v).filter(e=>e.text.includes("Founding Day"));
  expect(dates).toHaveLength(2);
  expect(dates[0]?.text).toContain("No crew was below");
  expect(dates[1]?.text).toContain("Una");
});

it("never gives a crew below a speaking part and honours service once on return",()=>{
  const t=guild();
  t.day=365;
  const out=launch(ix,t,heroNames);
  const h=out.roster.find(x=>out.outings[0]!.heroes.includes(x.id))!;
  out.records[h.id]!.joined=1;
  morning(out,366);
  expect(out.records[h.id]?.serviceYear).toBeUndefined();
  expect(out.calendar!.entries.some(e=>e.text.includes(h.name))).toBe(false);
  out.outings=[];
  morning(out,368);
  const v=load(out);
  morning(v,369);
  expect(v.records[h.id]?.serviceYear).toBe(1);
  expect(v.records[h.id]?.diary?.filter(e=>e.words.includes("since I joined"))).toHaveLength(1);
});

it("holds a quiet vigil and defers a festival during grief without repeating it",()=>{
  const t=guild();
  t.guildOpened=46;
  t.memorial.push({day:410,name:"Ed",floor:5,fate:"dead",classId:"mage",record:t.records[t.roster[0]!.id]!});
  morning(t,411);
  expect(t.calendar!.entries[0]?.text).toContain("quiet watch");
  morning(t,413);
  expect(t.calendar!.entries).toHaveLength(1);
  morning(t,414);
  morning(t,415);
  expect(t.calendar!.entries.filter(e=>e.title==="Seed Fair")).toMatchObject([{day:414,due:411}]);
});

it("runs a thousand calendar days without rerolls, duplicated festivals or gold costs",()=>{
  let t=guild();
  const {seed,gold}=t;
  for(let day=1;day<=1000;day++){
    morning(t,day);
    if(day===137)t=load(t);
    calendarMorning(t);
  }
  expect(t.calendar!.entries.filter(e=>e.who)).toHaveLength(11);
  expect(t.calendar!.entries.filter(e=>e.custom)).toHaveLength(2);
  expect(t.gold).toBe(gold);
  expect(t.seed).toBe(seed);
  for(let day=1001;day<2000;day++)morning(t,day);
  // The 24 guild events have their own allowance alongside recent birthdays.
  expect(t.calendar!.entries.filter(e=>e.title!=="Birthdays")).toHaveLength(24);
  expect(t.calendar!.entries.filter(e=>e.title==="Birthdays").every(e=>t.day-e.day<7)).toBe(true);
});

it("lights the window for a named expedition even when every adventurer is away",()=>{
  const t=setCustom(guild(),"lamp");
  t.day=365;
  const u=launch(ix,t,heroNames);
  morning(u,366);
  expect(u.calendar!.entries[0]?.text).toContain(u.outings[0]!.name);
});

it("uses the same local companion, then respects a disappearance",()=>{
  const t=guild(),h=t.roster[0]!;
  t.people={friend:{id:"friend",name:"Thistle",role:"friend",life:{born:-9000,home:"cottage",trade:"baker"}}};
  t.homes={cottage:{address:"8 Lamp Row",local:true}};
  t.personal={away:[],next:100,serial:1,visits:{},bereaved:{},care:0,events:[],requests:{
    [h.id]:[{day:71,kind:"pastime",scene:0,plan:{key:"recipes",step:0},personId:"friend",outcome:"granted",returned:72}]
  }};
  const other=structuredClone(t);
  morning(t,137);
  expect(t.calendar?.entries[0]?.text).toContain("Thistle");
  other.people!.friend!.absence={state:"missing",day:110};
  morning(other,137);
  expect(other.calendar?.entries[0]?.text).not.toContain("Thistle");
});
