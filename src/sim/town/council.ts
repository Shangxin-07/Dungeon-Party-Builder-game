import {currentTerm,minuteLimit,termNights,titles,type Choice,type CouncilMinute} from "./bylaws";
import {councilVoices} from "./councilVoices";
import {edit,news} from "./internal";
import {councilAssignments} from "./localWork";
import {TownError,type TownState} from "./state";

export function councilQuote(t:TownState){
  const index=t.council?.count??0;
  const assignments=councilAssignments(t);
  return {day:t.day,until:t.day+termNights,index,voices:councilVoices(t,index,assignments),assignments};
}

export function vote(town:TownState,choice:Choice,quote:ReturnType<typeof councilQuote>){
  if(town.camp||town.closed||!town.afterStone?.finish)
    throw new TownError("Finish the chapter to meet the town council.");
  if(currentTerm(town))throw new TownError("This hearing has already closed.");
  if(typeof choice!=="string"||!Object.hasOwn(titles,choice))throw new TownError("Choose a proposal or decline all.");
  const current=councilQuote(town);
  if(JSON.stringify(current)!==JSON.stringify(quote))
    throw new TownError("The council hearing has changed. Review the affected households.");
  const t=edit(town);
  const {day,until,index,voices}=current;
  const entry:CouncilMinute={day,until,index,voices,choice,shifts:[]};
  const council=t.council??={count:0,minutes:[]};
  council.count++;
  council.minutes=[entry,...council.minutes].slice(0,minuteLimit);
  if(choice!=="decline")news(t,"Town council · "+titles[choice]+" applies to completed household shifts through day "+(until-1)+".","story");
  return t;
}

// One notice after the final payroll. Ignoring the council or declining a
// motion leaves the daily news alone.
export function councilMorning(t:TownState){
  const term=t.council?.minutes[0];
  if(!term||term.until!==t.day||term.choice==="decline")return;
  const n=term.shifts.length;
  const purpose={worker:"extra tips",home:"extra household savings",market:"shared supplies"}[term.choice];
  news(t,"Town council · "+titles[term.choice]+" ended. "+n+" gold went to "+purpose+
    ". Ordinary rates resume tonight. Review the minutes in Accounts.","story");
}
