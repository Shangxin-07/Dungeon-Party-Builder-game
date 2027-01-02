import {seasonAt} from "./weather";
import {campaignDay,monthDate} from "./year";

/** A turn includes every date from the planning morning through the last day
 * of that calendar month. A daily save opened mid-month has a short first turn.
 * The clock never advances a town or settles an order. */
export function monthClock(from=1){
  const date=monthDate(from);
  return {...date,season:seasonAt(from),from,through:date.firstDay+date.length-1} as const;
}
export type MonthClock=ReturnType<typeof monthClock>;

/** One step crosses a calendar boundary, even when today's date is the 31st. */
export function shiftMonth(clock:MonthClock,months=1):MonthClock{
  if(!Number.isSafeInteger(months))throw new RangeError("Expected whole months");
  return months===0?clock:monthClock(campaignDay(clock.monthIndex+months));
}

const minutesPerDay=24*60;

/** Offset from the opening midnight. An event outside the turn stays on its
 * own date, including an event at midnight on the first day of the next turn. */
export function turnMinute(clock:MonthClock,day:number,minuteOfDay=0){
  if(!Number.isSafeInteger(day)||!Number.isInteger(minuteOfDay)||minuteOfDay<0||minuteOfDay>=minutesPerDay)
    throw new RangeError("Invalid event time");
  if(day<clock.from||day>clock.through)return undefined;
  return (day-clock.from)*minutesPerDay+minuteOfDay;
}

export function eventTime(clock:MonthClock,minute:number){
  if(!Number.isInteger(minute)||minute<0||minute>=(clock.through-clock.from+1)*minutesPerDay)
    throw new RangeError("Event outside the turn");
  return {day:clock.from+Math.floor(minute/minutesPerDay),minuteOfDay:minute%minutesPerDay};
}
