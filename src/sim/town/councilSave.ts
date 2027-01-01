import {minuteLimit,rates,termNights,titles,type CouncilMinute} from "./bylaws";
import {jobs} from "./localWork";
import type {TownState} from "./state";

const words=(s:string)=>typeof s==="string"&&!!s.trim();
const whole=(n:number)=>Number.isSafeInteger(n)&&n>=0;

// Speakers can move away or leave the guild. Preserve their words and names
// as heard on the day, while checking shift identities against permanent IDs.
function validMinute(t:TownState,m:CouncilMinute,index:number,latest:number){
  if(!m||m.index!==index||!whole(m.day)||m.day<t.afterStone!.finish!+index*termNights||
    !whole(m.until)||m.until!==m.day+termNights||m.until>latest||m.day>t.day||
    typeof m.choice!=="string"||!Object.hasOwn(titles,m.choice)||!Array.isArray(m.shifts)||
    (m.choice==="decline"&&m.shifts.length)||!words(m.voices?.topic))return false;
  for(const seat of [m.voices.worker,m.voices.home,m.voices.market]){
    if(!seat||!words(seat.name)||!words(seat.role)||!words(seat.line))return false;
  }
  const homes=new Set<string>(),workers=new Set<string>();
  let day=m.day;
  for(const s of m.shifts){
    if(!s||!whole(s.day)||s.day<day||s.day>=t.day||s.day>=m.until||
      !words(s.owner)||!words(s.worker)||!words(s.hero)||!Object.hasOwn(t.records,s.hero)||
      !t.businesses?.some(b=>b.home===s.home)||!whole(s.fee)||s.fee<2||
      !jobs.some(j=>j.name===s.job&&j.demand===s.sector))return false;
    if(s.day!==day){
      day=s.day;
      homes.clear();
      workers.clear();
    }
    if(homes.has(s.home)||workers.has(s.hero))return false;
    homes.add(s.home);
    workers.add(s.hero);
  }
  return true;
}

export function validCouncil(t:TownState){
  const c=t.council;
  if(c===undefined)return !t.economy?.some(r=>r.supplies);
  if(!c||!t.afterStone?.finish||!whole(c.count)||!c.count||!Array.isArray(c.minutes)||
    c.minutes.length!==Math.min(c.count,minuteLimit))return false;
  let latest=t.day+termNights;
  for(const [i,m] of c.minutes.entries()){
    if(!validMinute(t,m,c.count-i-1,latest))return false;
    latest=m.day;
  }
  // The weekly ledger and the longer-lived minutes overlap for seven nights.
  for(const row of t.economy??[]){
    const m=c.minutes.find(m=>m.day<=row.day&&row.day<m.until);
    if(!m||m.choice==="decline"){
      if(row.supplies)return false;
      continue;
    }
    const shifts=m.shifts.filter(s=>s.day===row.day);
    const base=shifts.reduce((sum,s)=>sum+s.fee,0);
    const law=rates(m.choice);
    if(row.orders!==base+4*shifts.length||row.fees!==base-law.cut*shifts.length||
      row.tips!==law.tip*shifts.length||(row.supplies??0)!==law.supplies*shifts.length)return false;
  }
  return true;
}
