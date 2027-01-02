// Day one starts the first year. Birth dates can predate the camp.
// Fixed month lengths keep dates independent of time zones and leap years.
const months=[
  "January","February","March","April","May","June",
  "July","August","September","October","November","December",
] as const;
const lengths=[31,28,31,30,31,30,31,31,30,31,30,31];
export const MONTHS_PER_YEAR=months.length;
export const DAYS_PER_YEAR=365;
const starts=lengths.map((_,i)=>1+lengths.slice(0,i).reduce((a,b)=>a+b,0));

export function calendarDate(day:number){
  const years=Math.floor((day-1)/DAYS_PER_YEAR);
  return {year:1+years,ordinal:day-years*DAYS_PER_YEAR};
}

// The calendar is one-based. Only the elapsed month index starts at zero.
export function monthDate(day:number){
  if(!Number.isSafeInteger(day))throw new RangeError("Invalid campaign day");
  const {year,ordinal}=calendarDate(day);
  let i=0;
  while(i+1<MONTHS_PER_YEAR&&starts[i+1]!<=ordinal)i++;
  const dayOfMonth=ordinal-starts[i]!+1;
  return {year,month:i+1,monthIndex:(year-1)*MONTHS_PER_YEAR+i,name:months[i]!,
    length:lengths[i]!,dayOfMonth,firstDay:day-dayOfMonth+1};
}

/** Exact inverse of monthDate, including dates before the camp. Never clamp history. */
export function campaignDay(monthIndex:number,dayOfMonth=1){
  const years=Math.floor(monthIndex/MONTHS_PER_YEAR);
  const i=monthIndex-years*MONTHS_PER_YEAR;
  if(!Number.isSafeInteger(monthIndex)||!Number.isInteger(dayOfMonth)||dayOfMonth<1||dayOfMonth>lengths[i]!)
    throw new RangeError("Invalid campaign date");
  const day=years*DAYS_PER_YEAR+starts[i]!+dayOfMonth-1;
  if(!Number.isSafeInteger(day))throw new RangeError("Invalid campaign day");
  return day;
}

/** Daily Advance time retains its same-date shortcut, clamped to the next month's end. */
export function daysToNextMonth(day:number){
  const {month,length,dayOfMonth}=monthDate(day);
  return length-dayOfMonth+Math.min(dayOfMonth,lengths[month%MONTHS_PER_YEAR]!);
}
export function dateLabel(day:number){
  const {year,name,dayOfMonth}=monthDate(day);
  return dayOfMonth+" "+name.slice(0,3)+" · Year "+year;
}
export const datedDay=(day:number)=>"Day "+day+" · "+dateLabel(day);
export const yearsSince=(first:number,day:number)=>Math.floor((day-first)/DAYS_PER_YEAR);
export function nextOccurrence(first:number,day:number){
  return first+Math.max(0,Math.ceil((day-first)/DAYS_PER_YEAR))*DAYS_PER_YEAR;
}
export const nextBirthday=(born:number,from:number)=>nextOccurrence(born+DAYS_PER_YEAR,from);
