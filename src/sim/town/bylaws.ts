import type {CouncilVoices} from "./councilVoices";
import type {Sector} from "./demand";
import type {TownState} from "./state";

export const titles={
  worker:"Workers’ share",home:"Household reserve",market:"Shared supplies",decline:"Decline all"
};
export type Choice=keyof typeof titles;
export const termNights=7;
export const minuteLimit=6;

export type Shift={
  day:number;home:string;hero:string;worker:string;owner:string;job:string;sector:Sector;
  /** Guild fee before the law's cut. */
  fee:number;
};
export type CouncilMinute={
  day:number;until:number;index:number;voices:CouncilVoices;choice:Choice;shifts:Shift[];
};
export type Council={count:number;minutes:CouncilMinute[]};

// A refusal closes the same hearing for seven nights, at ordinary rates.
// Both actual pay and the private forecast look up the law on each evening.
export function currentTerm(t:TownState){
  const term=t.council?.minutes[0];
  if(term&&term.day<=t.day&&t.day<term.until)return term;
}

export function rates(choice?:Choice){
  const supplies=choice==="market"?1:0;
  return {
    cut:choice==="worker"||choice==="home"?1:0,
    tip:choice==="worker"?2:1,
    savings:choice==="home"?3:2-supplies,
    demand:2-supplies,supplies
  };
}
