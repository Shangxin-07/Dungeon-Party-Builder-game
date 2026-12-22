import {reconstruction,startRepairs} from "./buildings";
import type {Index} from "../library";
import {gearId,stateFor} from "../equipment";
import {book,edit,news,useMaterials} from "./internal";
import {awaySet,standing,retainerBill,owedTotal,maxHp} from "./read";
import {learnMonster,researchTopics} from "./research";
import {TownError,type TownState} from "./state";

export interface Services { inn?:number; prayer?:number; lesson?:number; purchase?:number }
const tariffs:Record<string,number>={blacksmith:5,library:4,tavern:3,temple:4,watchtower:2,apothecary:3,"guild-hall":4};
export const weeklyIncrease=(id:string)=>7*(tariffs[id]??0);
export function upkeep(t:TownState){
  return Object.entries(tariffs).reduce((sum,[id,price])=>sum+
    (standing(t,id)?price*Math.max(0,(t.buildings[id]??0)-1):0),0);
}
export function operations(ix:Index,t:TownState){
  if(t.camp||t.closed||t.day%7!==0)return;
  const due=upkeep(t)*7;
  if(!due)return;
  const reserve=owedTotal(t)+7*retainerBill(ix,{...t,outings:[]});
  const paid=Math.min(due,Math.max(0,t.gold-reserve));
  book(t,"operations",-paid);
  news(t,"Weekly upkeep · "+paid+" gold."+(paid<due?" The guild waived "+(due-paid)+" to protect a week of wages.":""),"story");
}

export function prepare(town:TownState,kind:"brace"|"patrol"){
  const m=town.dungeon.pressure?.pending;
  if(!m||town.camp||town.closed||town.precautions?.kind===kind||town.precautions?.kind==="both")throw new TownError("No open call for preparations.");
  const t=edit(town);
  if(kind==="brace")useMaterials(t,{timber:3});
  else if(kind==="patrol"){
    if(t.gold<40)throw new TownError("Need 40 gold for the watch.");
    book(t,"defending",-40);
  }else throw new TownError("Unknown preparation.");
  t.precautions={due:m.due,kind:t.precautions?"both":kind};
  return t;
}

export function fieldRepair(ix:Index,town:TownState,id:string){
  if(!town.damaged.includes(id)||town.closed)throw new TownError("No repair needed.");
  const t=edit(town);
  const {timber,ore,days}=reconstruction(t,id);
  useMaterials(t,{timber,"iron-ore":ore});
  startRepairs(t,id);
  news(t,(days?"Work started on ":"Rebuilt ")+ix.building(id).name+" using materials from stores.","good");
  return t;
}

export function specialist(ix:Index,t:TownState){
  return stockFor(ix,Math.floor((t.day-1)/7));
}
function stockFor(ix:Index,week:number){
  const stock=[
    {name:"Abbey armourer",base:"silvered-mace",rune:"precision",price:780},
    {name:"Shield caravan",base:"scale-mail",rune:"renewal",price:960},
    {name:"Rune cutter",base:"iron-staff",rune:"haste",price:880}
  ][week%3]!;
  const item=gearId({...stateFor(ix.item(stock.base)),quality:3,rune:stock.rune});
  return {...stock,item,week};
}

// A deposit buys this week's stock. The next trader is independent.
export function reservationOffer(ix:Index,t:TownState){
  const shop=specialist(ix,t);
  const deposit=Math.ceil(shop.price/5);
  const blocked=t.camp||t.closed||!standing(t,"market")||t.day<22?"Requires a visiting trader":
    t.services?.purchase===shop.week?"Already used":
    t.reservation?"One reservation at a time":t.gold<deposit?"Short of gold":undefined;
  return {shop,deposit,until:(shop.week+2)*7,blocked};
}
export function reserveItem(ix:Index,town:TownState){
  const {shop,deposit,until,blocked}=reservationOffer(ix,town);
  if(blocked)throw new TownError(blocked);
  const t=edit(town);
  book(t,"trade",-deposit);
  (t.services??={}).purchase=shop.week;
  t.reservation={week:shop.week,deposit,until};
  news(t,ix.item(shop.item).name+" reserved. Pay "+(shop.price-deposit)+" gold by day "+until+".","story");
  return t;
}
export function heldItem(ix:Index,t:TownState){
  const r=t.reservation;
  if(!r)return;
  const shop=stockFor(ix,r.week);
  const balance=shop.price-r.deposit;
  const blocked=t.closed||t.camp||!standing(t,"market")?"Needs a working Market":
    t.day>r.until?"Expired":t.gold<balance?"Short of gold":undefined;
  return {shop,balance,until:r.until,blocked};
}
export function collectItem(ix:Index,town:TownState){
  const deal=heldItem(ix,town);
  if(!deal||deal.blocked)throw new TownError(deal?.blocked??"No item reserved.");
  const t=edit(town);
  book(t,"trade",-deal.balance);
  t.stash.push(deal.shop.item);
  delete t.reservation;
  news(t,ix.item(deal.shop.item).name+" collected from the Market.","good");
  return t;
}
export function reservationMorning(ix:Index,t:TownState){
  const deal=heldItem(ix,t);
  if(!deal)return;
  if(t.day>deal.until){
    news(t,ix.item(deal.shop.item).name+" returned to the trader. Deposit lost.","bad");
    delete t.reservation;
  }else if(t.day===deal.until||t.day===deal.until-2)
    news(t,"Pay "+deal.balance+" gold at Town services by day "+deal.until+" or lose the deposit on "+ix.item(deal.shop.item).name+".","bad");
}

export type Order="inn"|"prayer"|"lesson"|"purchase";
export function quote(ix:Index,t:TownState,kind:Order,id=""){
  const shop=specialist(ix,t);
  const [building,price]=({inn:["tavern",65],prayer:["temple",110],lesson:["library",125],purchase:["market",shop.price]} as const)[kind];
  const stale=t.services?.[kind]===(kind==="purchase"?shop.week:t.day);
  const hero=t.roster.find(h=>h.id===id&&!awaySet(t).has(id));
  const topic=kind==="lesson"?researchTopics(ix,t).find(x=>x.id==="monster:"+id&&!x.done):undefined;
  const blocked=t.closed||t.camp||!standing(t,building)?"Needs a working "+ix.building(building).name
    :stale?"Already used":t.gold<price?"Short of gold"
    :kind==="purchase"&&t.day<22?"First caravan arrives on day 22"
    :kind==="lesson"&&!topic?"Choose an unfinished study"
    :kind==="prayer"&&(!hero||(!hero.injuries.length&&hero.hp>=maxHp(ix,hero)))?"Choose a wounded hero at home"
    :kind==="inn"&&!t.roster.some(h=>!awaySet(t).has(h.id)&&h.fatigue>0)?"No tired guests":undefined;
  return {price,blocked,shop};
}
export function commission(ix:Index,town:TownState,kind:Order,id=""){
  const {price,blocked,shop}=quote(ix,town,kind,id);
  if(blocked)throw new TownError(blocked);
  const t=edit(town);
  (t.services??={})[kind]=kind==="purchase"?shop.week:t.day;
  book(t,kind==="purchase"?"trade":"services",-price);
  if(kind==="purchase")t.stash.push(shop.item);
  if(kind==="lesson")learnMonster(ix,t,id,35);
  if(kind==="inn"){
    const away=awaySet(t);
    for(const h of t.roster)if(!away.has(h.id))h.fatigue=Math.max(0,h.fatigue-15);
  }
  if(kind==="prayer"){
    const h=t.roster.find(h=>h.id===id)!;
    h.hp=maxHp(ix,h);
    h.injuries=h.injuries.filter(i=>--i.days>0);
  }
  const detail=kind==="lesson"?"Research · "+ix.monster(id).name+" +35":
    kind==="purchase"?ix.item(shop.item).name+" delivered to the store room":
    kind==="inn"?"Hot baths and private rooms for the home crew":"The Temple tended "+t.roster.find(h=>h.id===id)?.name;
  news(t,detail+" · "+price+" gold.","good");
  return t;
}
