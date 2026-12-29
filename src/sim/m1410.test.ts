import {createElement as el} from "react";
import {renderToStaticMarkup as render} from "react-dom/server";
import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {Calendar} from "../ui/town/GuildRecord";
import {HomeLine} from "../ui/town/Homes";
import {exportSave,importSave} from "./save";
import {autoStart,newTown,type TownState} from "./town";
import {birthdays,calendarMorning,personalDates} from "./town/calendar";
import {calendarDate,datedDay,nextBirthday,yearsSince} from "./town/year";

function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.day=365;
  t.guildOpened=12;
  const owner=t.roster[0]!.id;
  t.records[owner]!.joined=1;
  const life={born:366-18*365,home:"cottage",trade:"baker"};
  t.homes={...t.homes,cottage:{address:"8 Lamp Row",local:true}};
  t.people={...t.people,child:{id:"child",name:"Nell",role:"daughter",owner,life}};
  return t;
}
const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));

it("uses a fixed February and wraps pre-camp dates without changing elapsed years",()=>{
  expect(datedDay(1)).toBe("Day 1 · 1 Jan · Year 1");
  expect(datedDay(59)).toBe("Day 59 · 28 Feb · Year 1");
  expect(datedDay(60)).toBe("Day 60 · 1 Mar · Year 1");
  expect(datedDay(365)).toBe("Day 365 · 31 Dec · Year 1");
  expect(datedDay(366)).toBe("Day 366 · 1 Jan · Year 2");
  expect(datedDay(3*365+60)).toContain("1 Mar · Year 4");
  expect(calendarDate(0).ordinal).toBe(365);
  expect(calendarDate(-365).ordinal).toBe(365);
  expect(nextBirthday(-365,365)).toBe(365);
  expect(nextBirthday(-365,366)).toBe(730);
  expect(yearsSince(-365,365)).toBe(2);
});

it("keeps the hall, service and birthday clocks distinct and the preview read-only",()=>{
  const t=guild(),before=exportSave(t,new Date(0));
  expect(personalDates(t)).toContainEqual({day:366,text:"Nell turns 18"});
  expect(personalDates(t)).toContainEqual({day:366,text:t.roster[0]!.name+" · 1 year of service"});
  const html=render(el(Calendar,{town:t,act:()=>{}}));
  expect(html).toContain("Day 377 · Founding Day · 12 Jan · Year 2");
  expect(html).toContain("Day 366 · 1 Jan · Year 2 · Nell turns 18");
  expect(exportSave(t,new Date(0))).toBe(before);
});

it("records shared birthdays once, excludes absent people and preserves the festival history",()=>{
  const t=guild(),child=t.people!.child!;
  t.people!.other={...child,id:"other",name:"Ivo"};
  t.people!.lost={...child,id:"lost",name:"Missing",absence:{state:"missing",day:300}};
  t.people!.dead={...child,id:"dead",name:"Fallen",absence:{state:"deceased",day:301}};
  t.calendar={entries:Array.from({length:24},(_,i)=>({day:350-i,due:350-i,title:"Past",text:"Event"}))};
  t.day=366;
  t.records[t.roster[0]!.id]!.serviceYear=1;
  for(const h of t.roster)t.records[h.id]!.joined=12;
  calendarMorning(t);
  const u=reload(t);
  calendarMorning(u);
  const entries=u.calendar!.entries.filter(e=>e.title==="Birthdays");
  expect(entries).toHaveLength(1);
  expect(entries[0]!.text).toContain("Nell turned 18");
  expect(entries[0]!.text).toContain("Ivo turned 18");
  expect(entries[0]!.text).not.toMatch(/Missing|Fallen/);
  expect(u.news.some(n=>n.text.includes("Nell turned"))).toBe(false);
  u.day=373;
  calendarMorning(u);
  expect(u.calendar!.entries.filter(e=>e.title==="Past")).toHaveLength(24);
  expect(u.calendar!.entries.some(e=>e.day===366)).toBe(false);
  expect(birthdays(u,731,731)).toContainEqual({day:731,name:"Nell",age:19});
});

it("uses the current age after a return and freezes a last-known record",()=>{
  const town=guild(),life=town.people!.child!.life!;
  town.day=366;
  const current=render(el(HomeLine,{town,life,day:365}));
  expect(current).toContain("Age 18 · baker");
  expect(current).toContain("Birthday today");
  const former=render(el(HomeLine,{town,life,day:365,former:true}));
  expect(former).toContain("Last known · Age 17 · apprentice baker");
  expect(former).not.toContain("Birthday");
});
