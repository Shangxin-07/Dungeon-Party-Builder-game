import type {Index} from "../library";
import {nudgeMorale} from "../morale";
import {book,edit,news} from "./internal";
import {awaySet} from "./read";
import {credit} from "./settlement";
import {opinion,rememberMaster} from "./loyalty";
import type {TownState} from "./state";

export const gestures=[
  {key:"letter",name:"Send a letter home",price:6,line:"You paid for a messenger all the way home? They’ll know I’m alive."},
  {key:"boots",name:"Have boots fitted",price:12,line:"First pair I’ve owned that didn’t belong to someone else first."},
  {key:"supper",name:"Bring a favourite supper",price:8,line:"How did you remember what I like?"},
  {key:"purse",name:"Give a personal bonus",price:20,line:"Extra for my own purse? I hadn’t even asked."},
  {key:"portrait",name:"Commission a portrait",price:15,line:"I thought we only painted people after they were gone."}
];

export function gestureBlock(t:TownState,id:string,g:typeof gestures[number]) {
  const h=t.roster.find(x=>x.id===id);
  if(t.camp||!h||awaySet(t).has(id)||h.condition==="dead")return "Only available at home";
  const m=opinion(t,id);
  if(t.companions.requests.some(q=>q.who===id&&q.state==="apart"&&!q.answered))return "Resolve the broken promise first";
  if(g.key==="purse"&&h.raiseAsk)return "Answer the pay request first";
  if(Object.values(m.kindness??{}).includes(t.day))return "Already helped today";
  const last=m.kindness?.[g.key];
  if(last!==undefined&&t.day-last<15)return "Available day "+(last+15);
  if(t.gold<g.price)return "Need "+g.price+" gold";
}

export function kindness(ix:Index,town:TownState,id:string,key:string) {
  const g=gestures.find(x=>x.key===key);
  if(!g||gestureBlock(town,id,g))return town;
  const t=edit(town),h=t.roster.find(x=>x.id===id)!;
  book(t,"bought",-g.price,g.key==="purse"?"personal":undefined);
  if(g.key==="purse")credit(t,h,g.price);
  nudgeMorale(ix,h,2,g.name,t.day);
  const m=rememberMaster(t,id,1,g.name);
  (m.kindness??={})[key]=t.day;
  const words=g.line+(m.score===0&&m.minimum!==undefined&&m.minimum<0?" I’m ready to give you another chance.":"");
  m.heard={day:t.day,title:"You remembered",words};
  news(t,h.name+" · "+words+" Trust in you "+m.score+".","story");
  return t;
}
