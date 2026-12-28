// Day one starts the first year. Birth dates can predate the camp.
export const DAYS_PER_YEAR=365;
export function calendarDate(day:number){
  return {year:1+Math.floor((day-1)/DAYS_PER_YEAR),ordinal:1+(day-1)%DAYS_PER_YEAR};
}
export function nextOccurrence(first:number,day:number){
  return first+Math.max(0,Math.ceil((day-first)/DAYS_PER_YEAR))*DAYS_PER_YEAR;
}
