import {createElement as el} from "react";
import {renderToStaticMarkup as render} from "react-dom/server";
import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {Calendar} from "../ui/town/GuildRecord";
import {cageStatus} from "../ui/town/cageStatus";
import {exportSave,importSave} from "./save";
import {autoStart,launch,newTown,type TownState} from "./town";
import {calendarMorning} from "./town/calendar";
import {departureRisks} from "./town/career";
import {cagePlan,setCage} from "./town/cage";
import {buyFood,foodOrder} from "./town/folk";
import {conditions,tradeDates} from "./town/weather";

const guild=()=>autoStart(ix,newTown(ix,heroNames,4));
const encode=(t:TownState)=>exportSave(t,new Date(0));
const load=(t:TownState)=>importSave(ix,encode(t));

it("crosses seasons and years on the fixed calendar without using the town random stream",()=>{
  const t=guild();
  t.day=365;
  const before=encode(t);
  expect([59,60,151,152,243,244,334,335,365,366].map(d=>conditions(d).season)).toEqual([
    "Winter","Spring","Spring","Summer","Summer","Autumn","Autumn","Winter","Winter","Winter"]);
  expect(tradeDates(365).map(e=>e.day)).toEqual([425,517,609,700]);
  const calendar=render(el(Calendar,{town:t,act:()=>{}}));
  expect(calendar).toContain("Day 371 · 6 Jan · Year 2");
  expect(calendar).toContain("Drovers’ Fair");
  expect(encode(t)).toBe(before);
  const preview=conditions(t.day+1);
  const u=load(t);
  u.seed++;
  expect(conditions(u.day+1)).toEqual(preview);
});

it("keeps trade open on Founding Day and announces it once per year across reloads",()=>{
  const t=guild();
  t.guildOpened=60;
  t.day=425;
  calendarMorning(t);
  const u=load(t);
  calendarMorning(u);
  expect(u.calendar!.entries.some(e=>e.title==="Founding Day · 1")).toBe(true);
  expect(u.news.filter(n=>n.text.startsWith("Drovers’ Fair"))).toHaveLength(1);
  u.day+=365;
  calendarMorning(u);
  expect(u.news.filter(n=>n.text.startsWith("Drovers’ Fair")).map(n=>n.day)).toEqual([425,790]);
});

it.each([[4,38],[7,46],[55,42],[60,32],[244,32]])("quotes and books one rounded food order on day %i", (day,price)=>{
  const t=guild();
  t.day=day;
  t.buildings.market=1;
  t.folk={count:7,food:2,jobs:{}};
  t.gold=price-1;
  expect(()=>buyFood(ix,t)).toThrow(/1 more gold/);
  t.gold++;
  expect(foodOrder(ix,t)).toMatchObject({price,base:42,amount:21});
  const u=buyFood(ix,t);
  expect(u.gold).toBe(0);
  expect(u.folk.food).toBe(23);
  expect(u.ledger.at(-1)).toMatchObject({kind:"bought",amount:-price});
});

it("shows Winch Day before launch, pays once and leaves free walking and emergency rounding intact",()=>{
  const t=guild();
  t.day=152;
  t.buildings["mine-cage"]=1;
  t.gold=100;
  expect(cageStatus(t)?.fares).toEqual([3]);
  expect(cagePlan(setCage(t,"emergency")).cost).toBe(6);
  expect(departureRisks(ix,t).join(" ")).toMatch(/Winch Day.*3 gold return/);
  expect(departureRisks(ix,t,true).join(" ")).not.toContain("Winch Day");
  expect(launch(ix,t,heroNames,undefined,true).gold).toBe(100);
  const out=load(launch(ix,t,heroNames));
  expect(out.gold).toBe(97);
  expect(out.ledger.filter(l=>l.kind==="passage").map(l=>l.amount)).toEqual([-3]);
  expect(out.news.at(-1)?.text).toContain("Winch Day");
  out.day++;
  expect(cagePlan(out).cost).toBe(5);
});
