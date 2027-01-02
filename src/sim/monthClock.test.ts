import {expect,it} from "vitest";
import {tripClock,tripMoment} from "./expedition/clock";
import {eventTime,monthClock,shiftMonth,turnMinute} from "./town/monthClock";
import {campaignDay,datedDay,daysToNextMonth,monthDate,nextBirthday,yearsSince} from "./town/year";
import {conditions} from "./town/weather";

it("distinguishes 500 elapsed monthly turns from the 500th daily morning",()=>{
  const first=monthClock();
  expect(first).toMatchObject({monthIndex:0,year:1,name:"January",season:"Winter",from:1,through:31});
  expect(shiftMonth(first,12)).toMatchObject({year:2,month:1,from:366});
  expect(shiftMonth(first,120)).toMatchObject({year:11,month:1,from:3651});
  expect(shiftMonth(first,500)).toMatchObject({year:42,name:"September",dayOfMonth:1,from:15209});
  const daily=monthClock(500);
  expect(daily).toMatchObject({monthIndex:16,year:2,name:"May",dayOfMonth:15,firstDay:486,from:500,through:516});
  expect(datedDay(daily.from)).toBe("Day 500 · 15 May · Year 2");
  expect(shiftMonth(daily,0)).toEqual(daily);
  expect(shiftMonth(daily)).toMatchObject({name:"June",from:517,through:546});
});

it("partitions 200 campaign years into 2,400 contiguous months with reversible dates",()=>{
  let clock=monthClock();
  let day=1;
  for(let i=0;i<2400;i++){
    expect(clock.from).toBe(day);
    expect(clock.monthIndex).toBe(i);
    expect(clock.length).toBe([31,28,31,30,31,30,31,31,30,31,30,31][i%12]);
    for(;day<=clock.through;day++){
      const date=monthDate(day);
      if(date.monthIndex!==i||campaignDay(i,date.dayOfMonth)!==day)
        throw new Error("Broken date at day "+day);
    }
    clock=shiftMonth(clock);
  }
  expect(day).toBe(73001);
  expect(clock).toEqual(shiftMonth(monthClock(),2400));
});

it("keeps a partial January separate from the daily same-date shortcut",()=>{
  const jan=monthClock(31);
  expect(jan.from).toBe(jan.through);
  const feb=shiftMonth(jan);
  expect(feb).toMatchObject({from:32,through:59,length:28});
  expect(shiftMonth(feb).from).toBe(60);
  expect(31+daysToNextMonth(31)).toBe(59);
  expect(59+daysToNextMonth(59)).toBe(87);
  expect(365+daysToNextMonth(365)).toBe(396);
});

it.each([[60,"Spring"],[152,"Summer"],[244,"Autumn"],[335,"Winter"]] as const)(
  "matches trade and weather on day %i at the start of %s",(day,season)=>{
    const prior=monthClock(day-1);
    expect(prior.season).not.toBe(season);
    expect(shiftMonth(prior)).toMatchObject({from:day,dayOfMonth:1,season});
    expect(conditions(day).fair?.season).toBe(season);
    expect(shiftMonth(prior,13)).toMatchObject({from:day+365,season});
  });

it("keeps pre-founding birth dates and a birthday on the year boundary",()=>{
  for(const day of [-6204,-365,-364,-1,0,1]){
    const {monthIndex,dayOfMonth}=monthDate(day);
    expect(campaignDay(monthIndex,dayOfMonth)).toBe(day);
  }
  expect(monthDate(0)).toMatchObject({year:0,name:"December",dayOfMonth:31,monthIndex:-1});
  expect(yearsSince(-6204,365)).toBe(17);
  expect(nextBirthday(-6204,365)).toBe(366);
  expect(yearsSince(-6204,366)).toBe(18);
});

it("maps event minutes from a partial turn without transferring a deadline to another month",()=>{
  const clock=monthClock(500);
  expect(turnMinute(clock,499,1439)).toBeUndefined();
  expect(turnMinute(clock,500)).toBe(0);
  expect(turnMinute(clock,501,8*60)).toBe(1920);
  expect(eventTime(clock,1920)).toEqual({day:501,minuteOfDay:480});
  const last=17*1440-1;
  expect(turnMinute(clock,516,1439)).toBe(last);
  expect(eventTime(clock,last)).toEqual({day:516,minuteOfDay:1439});
  expect(turnMinute(clock,517)).toBeUndefined();
  expect(turnMinute(shiftMonth(clock),517)).toBe(0);
  expect(()=>eventTime(clock,last+1)).toThrow(RangeError);
});

it("places expedition events across midnight in the same months as the replay",()=>{
  const jan=monthClock(31),feb=shiftMonth(jan);
  const late=tripMoment(31,8,15.9),midnight=tripMoment(31,8,16);
  expect(tripClock(8,15.9)).toEqual({day:1,time:"23:54"});
  expect(turnMinute(jan,late.day,late.minuteOfDay)).toBe(1434);
  expect(turnMinute(jan,midnight.day,midnight.minuteOfDay)).toBeUndefined();
  expect(turnMinute(feb,midnight.day,midnight.minuteOfDay)).toBe(0);
  expect(eventTime(feb,0)).toEqual(midnight);
});

it("rejects impossible dates and fractional turns instead of rolling them forward",()=>{
  for(const [index,day] of [[1,29],[3,31],[1,0],[0,1.1],[0.5,7],[NaN,1]] as const)
    expect(()=>campaignDay(index,day)).toThrow(RangeError);
  expect(()=>monthClock(Infinity)).toThrow(RangeError);
  expect(()=>shiftMonth(monthClock(),.5)).toThrow(RangeError);
  expect(()=>turnMinute(monthClock(),1,1440)).toThrow(RangeError);
  expect(()=>eventTime(monthClock(),-1)).toThrow(RangeError);
});
