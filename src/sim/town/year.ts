// Day one starts the first year. Birth dates can predate the camp.
// Fixed month lengths keep dates independent of time zones and leap years.
export const DAYS_PER_YEAR=365;
const months=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const lengths=[31,28,31,30,31,30,31,31,30,31,30,31];
export function calendarDate(day:number){
  const years=Math.floor((day-1)/DAYS_PER_YEAR);
  return {year:1+years,ordinal:day-years*DAYS_PER_YEAR};
}
/** Same date in the next month, clamped to its final day. */
export function daysToNextMonth(day:number){
  let {ordinal}=calendarDate(day);
  for(const [i,length] of lengths.entries()){
    if(ordinal<=length)return length-ordinal+Math.min(ordinal,lengths[(i+1)%lengths.length]!);
    ordinal-=length;
  }
  throw new RangeError("Invalid campaign day");
}
export function dateLabel(day:number){
  const {year,ordinal}=calendarDate(day);
  let remaining=ordinal;
  for(const [i,length] of lengths.entries()){
    if(remaining<=length)return remaining+" "+months[i]+" · Year "+year;
    remaining-=length;
  }
  throw new RangeError("Invalid campaign day");
}
export const datedDay=(day:number)=>"Day "+day+" · "+dateLabel(day);
export const yearsSince=(first:number,day:number)=>Math.floor((day-first)/DAYS_PER_YEAR);
export function nextOccurrence(first:number,day:number){
  return first+Math.max(0,Math.ceil((day-first)/DAYS_PER_YEAR))*DAYS_PER_YEAR;
}
export const nextBirthday=(born:number,from:number)=>nextOccurrence(born+DAYS_PER_YEAR,from);
