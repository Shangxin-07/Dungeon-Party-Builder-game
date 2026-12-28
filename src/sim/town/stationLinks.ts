import type {Index} from "../library";
import type {MaterialCost} from "../../content/types";
import {availableSupply,stationRoute} from "./stationDuties";
import {edit,news} from "./internal";
import {TownError,type TownState,type LostSite} from "./state";

export const links=["signal","lowerCage"] as const;
export type Link=typeof links[number];
export const linkProjects:Record<Link,{name:string;gold:number;days:number;materials:MaterialCost;benefit:string}>={
  signal:{name:"Signal line",gold:950,days:3,materials:{"iron-bands":2,"deep-silver":1,planks:3},
    benefit:"Relay messages between the foothold and town. Send emergency supplies to known survivors below floor 5."},
  lowerCage:{name:"Second Mine Cage",gold:4200,days:8,materials:{"iron-bands":8,"deep-silver":4,planks:10},
    benefit:"Change cages at floor 5. Bypass secured floors 6 and 7 for 40 extra gold per round trip. Starts switched off."},
};

export function message(t:TownState,text:string){
  const f=t.foothold;
  if(f?.signal)f.messages=[{day:t.day,text},...f.messages??[]].slice(0,8);
}

export function contactable(t:TownState,s:LostSite){
  return !s.unknown&&!s.outing&&!s.visitor&&s.floor>5&&s.trapped.some(x=>x.until>=t.day);
}

export function checkSignals(ix:Index,t:TownState){
  if(!t.foothold?.signal||!stationRoute(ix,t).active)return;
  for(const s of t.sites){
    if(s.signalled||!contactable(t,s))continue;
    s.signalled=true;
    const text="Floor "+s.floor+" · "+s.trapped.map(x=>x.hero.name).join(", ")+" calling for help. Send supplies from Pit → Foothold before launching a search.";
    message(t,text);
    news(t,text,"bad");
  }
}

export function reliefBlock(ix:Index,t:TownState,s:LostSite){
  if(!t.foothold?.signal||!stationRoute(ix,t).active)return "Needs a working signal line.";
  if(!contactable(t,s))return "No contact with survivors awaiting a search.";
  if(s.relieved)return "Supplies already sent.";
  if(availableSupply(t,"glowcap")<2)return "Needs two spare glowcaps on floor 5.";
}

// The search takes a snapshot of deadlines at launch. Never change a booked rescue.
export function sendRelief(ix:Index,town:TownState,id:string){
  const t=edit(town);
  const s=t.sites.find(site=>site.id===id);
  const block=s&&reliefBlock(ix,t,s);
  if(!s||block)throw new TownError(block??"Site no longer available.");
  t.foothold!.stock!.glowcap! -= 2;
  s.relieved=s.signalled=true;
  const received=s.trapped.filter(x=>x.until>=t.day);
  for(const x of received)x.until+=2;
  const text="Floor "+s.floor+" · Two glowcaps delivered. "+received.map(x=>x.hero.name+" supplied through day "+x.until).join(", ")+". A rescue is still needed.";
  message(t,text);
  news(t,text,"good");
  return t;
}
