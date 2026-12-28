import {buyCare,recoveryQuote} from "./recovery";
import {reconstruction,startRepairs} from "./buildings";
import type {Index} from "../library";
import {gearId,stateFor} from "../equipment";
import {repairPlan} from "./forge";
import {book,addMaterials,edit,news,useMaterials} from "./internal";
import {standing,retainerBill,owedTotal} from "./read";
import {fieldHistory,learnMonster,researchTopics} from "./research";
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
function stockFor(ix:Index,week:number,rotate=true){
  const stock=[
    {name:"Abbey armourer",base:"silvered-mace",rune:"precision",price:780,finish:"swift",premium:250,floor:3,material:"votive-silver",quantity:2,cost:240,use:"Channelled weapons or Medic’s accessories"},
    {name:"Shield caravan",base:"scale-mail",rune:"renewal",price:960,finish:"riveted",premium:380,floor:2,material:"fang-steel",quantity:1,cost:195,use:"Weighted weapons"},
    {name:"Rune cutter",base:"iron-staff",rune:"haste",price:880,finish:"channelled",premium:440,floor:5,material:"deep-silver",quantity:1,cost:340,use:"Grounded armour, Channelled weapons or gate upgrades"}
  ][week%3]!;
  // A trader returns every three weeks. Rebuild the original offer for old receipts.
  const visit=rotate?Math.max(0,Math.floor(week/3)-1):0;
  const variants=[
    ["silvered-mace","silver-sword","iron-sword"],
    ["scale-mail","bone-mail","chainmail"],
    ["iron-staff","mace","staff"]
  ][week%3]!;
  stock.base=variants[visit%variants.length]!;
  const runes=week%3===1?["renewal","winter","antidote","ward"]:
    week%3===0?["precision","haste","embers","thirst"]:["haste","embers","thirst","precision"];
  stock.rune=runes[visit%runes.length]!;
  const item=gearId({...stateFor(ix.item(stock.base)),quality:3,rune:stock.rune});
  return {...stock,item,week};
}

export function payrollReserve(ix:Index,t:TownState){
  return 7*retainerBill(ix,{...t,outings:[]})+owedTotal(t);
}

// A quiet week assumes every hero is home, no income and one round of repairs.
export function quietWeek(ix:Index,t:TownState){
  const wages=7*retainerBill(ix,{...t,outings:[]});
  const arrears=owedTotal(t), maintenance=7*upkeep(t), repairs=repairPlan(ix,t).cost;
  return {wages,arrears,maintenance,repairs,total:wages+arrears+maintenance+repairs};
}

export function spendingNote(ix:Index,t:TownState,price:number){
  const w=quietWeek(ix,t),left=t.gold-price;
  const short=w.wages+w.arrears-left;
  if(short>0)return "Payroll warning · "+short+" gold short of seven nights with everyone home, including arrears.";
  if(left<w.total)return "Payroll covered · "+(w.total-left)+" gold short for a quiet week including upkeep and repairs.";
  return "After seven nights of full payroll, arrears, upkeep and repairs · "+(left-w.total)+" gold spare.";
}

type SpecialKind=NonNullable<TownState["specialOrder"]>["kind"];
function consignment(ix:Index,week:number,kind:SpecialKind,rotate=true){
  const shop=stockFor(ix,week,rotate);
  const item=kind==="fitted"?gearId({...stateFor(ix.item(shop.item)),material:shop.finish}):undefined;
  const label=item?ix.item(item).name:shop.quantity+" × "+ix.item(shop.material).name;
  return {shop,item,label,price:item?shop.price+shop.premium:shop.cost};
}

export function tradeOffer(ix:Index,t:TownState,kind:SpecialKind){
  const week=specialist(ix,t).week;
  const deal=consignment(ix,week,kind);
  const depth=Math.max(0,...Object.entries(fieldHistory(t).returns).filter(([,n])=>n>0).map(([f])=>Number(f)));
  const blocked=t.closed||t.camp||!standing(t,"market")?"Needs a working Market":
    t.day<22?"First caravan arrives on day 22":
    t.services?.purchase===week?"Already used":
    t.specialOrder?"Wait for delivery on day "+t.specialOrder.due:
    depth<deal.shop.floor?"Return from floor "+deal.shop.floor+" or deeper first":
    t.gold<deal.price?"Short by "+(deal.price-t.gold)+" gold":undefined;
  return {...deal,blocked,due:t.day+3};
}

export function placeTrade(ix:Index,town:TownState,kind:SpecialKind,week:number){
  const q=tradeOffer(ix,town,kind);
  if(q.blocked)throw new TownError(q.blocked);
  if(q.shop.week!==week)throw new TownError("The trader changed. Check the new offer.");
  const t=edit(town);
  book(t,"trade",-q.price);
  (t.services??={}).purchase=week;
  t.specialOrder={rotation:1,week,kind,due:q.due,paid:q.price};
  news(t,q.shop.name+" · "+q.label+" ordered for "+q.price+" gold. Due day "+q.due+".","story");
  return t;
}

export function pendingTrade(ix:Index,t:TownState){
  const r=t.specialOrder;
  if(r)return {...consignment(ix,r.week,r.kind,r.rotation===1),...r};
}

function deliverTrade(ix:Index,t:TownState){
  const order=pendingTrade(ix,t);
  if(!order||order.due>t.day)return;
  if(order.item)t.stash.push(order.item);
  else addMaterials(t,{[order.shop.material]:order.shop.quantity});
  delete t.specialOrder;
  news(t,order.shop.name+" delivered "+order.label+" to stores. Paid in full.","good");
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
  t.reservation={rotation:1,week:shop.week,deposit,until};
  news(t,ix.item(shop.item).name+" reserved. Pay "+(shop.price-deposit)+" gold by day "+until+".","story");
  return t;
}
export function heldItem(ix:Index,t:TownState){
  const r=t.reservation;
  if(!r)return;
  const shop=stockFor(ix,r.week,r.rotation===1);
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
  deliverTrade(ix,t);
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
  if(kind==="inn"||kind==="prayer"){
    const {price,blocked}=recoveryQuote(ix,t,kind,id);
    return {price,blocked,shop};
  }
  const [building,price]=({lesson:["library",125],purchase:["market",shop.price]} as const)[kind];
  const stale=t.services?.[kind]===(kind==="purchase"?shop.week:t.day);
  const topic=kind==="lesson"?researchTopics(ix,t).find(x=>x.id==="monster:"+id&&!x.done):undefined;
  const blocked=t.closed||t.camp||!standing(t,building)?"Needs a working "+ix.building(building).name
    :stale?"Already used":t.gold<price?"Short of gold"
    :kind==="purchase"&&t.day<22?"First caravan arrives on day 22"
    :kind==="lesson"&&!topic?"Choose an unfinished study"
    :undefined;
  return {price,blocked,shop};
}
export function commission(ix:Index,town:TownState,kind:Order,id=""){
  if(kind==="inn"||kind==="prayer")return buyCare(ix,town,kind,id);
  const {price,blocked,shop}=quote(ix,town,kind,id);
  if(blocked)throw new TownError(blocked);
  const t=edit(town);
  (t.services??={})[kind]=kind==="purchase"?shop.week:t.day;
  book(t,kind==="purchase"?"trade":"services",-price);
  if(kind==="purchase")t.stash.push(shop.item);
  if(kind==="lesson")learnMonster(ix,t,id,35);
  const detail=kind==="lesson"?"Research · "+ix.monster(id).name+" +35":
    ix.item(shop.item).name+" delivered to the store room";
  news(t,detail+" · "+price+" gold.","good");
  return t;
}
