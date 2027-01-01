import type {Landmark} from "./region";
import {guildDecision,guildInterval,valueOfOffer,type RegionalGuild} from "./regionalGuilds";
import type {Road} from "./roads";

type Charter=RegionalGuild["id"];
export type HallCareer={
  jobs:number;people:number;net:number;evidence:number;
  ranks:number[];next:number;
};

const paths={
  rescue:{unit:"people brought home",goals:[12,45,120],
    titles:["Search party","Rescue company","District wardens","Keepers of the roads"]},
  profit:{unit:"gold after provisions",goals:[100,350,900],
    titles:["Pack train","Caravan company","Bonded carriers","Merchant league"]},
  research:{unit:"records filed",goals:[14,42,108],
    titles:["Field scribes","Survey company","Regional archive","College of maps"]}
} as const;

export function careerTitle(id:Charter,c:HallCareer,rank=c.ranks.length){
  return paths[id].titles[rank]!;
}

export function careerProgress(id:Charter,c:HallCareer){
  const {goals,unit}=paths[id];
  const goal=goals[c.ranks.length];
  return valueOfOffer(id,c)+" "+unit+(goal?" · "+goal+" for "+careerTitle(id,c,c.ranks.length+1):" · Highest rank");
}

// A crew may return on the next muster morning. The new orders cannot
// finish before tomorrow. Check the orders in force yesterday.
function roundFor(day:number,interval:number){
  return Math.max(0,Math.floor((day-2)/interval));
}

function due(g:RegionalGuild,roads:Road[],sites:Landmark[],day:number){
  const round=roundFor(day,g.interval);
  const {order}=guildDecision(g,roads,sites,round);
  const next=order.back>day?order.back:guildDecision(g,roads,sites,round+1).order.back;
  return {today:order.back===day?order:undefined,next};
}

// Start observing the existing schedule, including a return due this morning.
// Never run historical jobs to populate an old save or fill a skipped interval.
export function startCareer(g:RegionalGuild,roads:Road[],sites:Landmark[],day:number):HallCareer{
  const {today,next}=due(g,roads,sites,day);
  return {jobs:0,people:0,net:0,evidence:0,ranks:[],next:today?.back??next};
}

export function advanceCareer(g:RegionalGuild,roads:Road[],sites:Landmark[],day:number,c:HallCareer){
  if(day<c.next)return;
  const {today,next}=due(g,roads,sites,day);
  c.next=next;
  if(!today)return;
  c.jobs++;
  c.people+=today.people;
  c.net+=today.net;
  c.evidence+=today.evidence;
  const goal=paths[g.id].goals[c.ranks.length];
  if(goal&&valueOfOffer(g.id,c)>=goal)c.ranks.push(day);
  return today;
}

// A return is possible once per muster, even for the fallback local call.
// Only the three promotion dates survive, regardless of campaign length.
export function validCareer(id:Charter,c:HallCareer,since:number,through:number){
  if(!c||!Object.hasOwn(paths,id)||!Array.isArray(c.ranks)||c.ranks.length>3||
    ![since,through,c.jobs,c.people,c.net,c.evidence,c.next].every(Number.isSafeInteger)||
    since<1||through<since||c.next<=through)return false;
  const interval=guildInterval(id);
  const first=roundFor(since,interval);
  const count=through<2?0:roundFor(through,interval)-first+1;
  const next=roundFor(c.next,interval)-first;
  if(c.jobs<0||c.jobs>next||next>count)return false;
  if(id==="rescue"?c.people<c.jobs*2||c.people>c.jobs*8:c.people!==0)return false;
  if(id==="research"?c.evidence<c.jobs*3||c.evidence>c.jobs*9:c.evidence!==0)return false;
  const minFee=id==="profit"?48:4,maxFee=id==="profit"?70:14;
  if(c.net<c.jobs*(minFee-2*interval)||c.net>c.jobs*(maxFee-2))return false;
  const {goals}=paths[id];
  if(c.ranks.length!==goals.filter(goal=>valueOfOffer(id,c)>=goal).length)return false;
  const maxResult=valueOfOffer(id,{people:8,net:maxFee-2,evidence:9});
  return c.ranks.every((day,i)=>Number.isSafeInteger(day)&&day>=since&&day<=through&&
    (roundFor(day,interval)-first+1)*maxResult>=goals[i]!&&
    (!i||roundFor(day,interval)>roundFor(c.ranks[i-1]!,interval)));
}
