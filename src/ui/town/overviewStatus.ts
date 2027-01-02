import {businesses} from "../../sim/town/localWork";
import {ordersFor} from "../../sim/town/delegation";
import {spendingForecast} from "../../sim/town/spending";
import {ix} from "../game";
import type { Hero } from "../../sim/hero";
import type { Index } from "../../sim/library";
import { awaySet, openPosts, postFolk, postWorkers, rescueSite, type TownState } from "../../sim/town";
import { rescueArrival } from "../../sim/town/cage";
import { gatewaysNow } from "../../sim/town/gateways";
import { maxHp } from "../../sim/town/read";
import { readyForRotation } from "../../sim/town/parties";
import { benchActivity } from "./map/activity";
import {canStaffWithSettler} from "../../sim/town/folk";
import { openWorkshops, reliefWorker } from "../../sim/town/workshops";

export function formationRisk(heroes:readonly Hero[],rescue=false){
  if(!heroes.length)return "";
  return [heroes.length===1?(rescue?"Solo rescue":"Solo trip")+" · nobody can help if "+heroes[0]!.name+" falls":"",
    heroes.some(h=>h.row==="front")?"":"No front row"].filter(Boolean).join(" · ");
}

export function crewReadiness(ix:Index,t:TownState,slot:number,heroes:Hero[]){
  const p=t.parties[slot]!;
  const missing=p.heroes.filter(id=>!heroes.some(h=>h.id===id));
  const fallen=missing.filter(id=>t.bodies.some(b=>b.hero.id===id)||t.memorial.some(m=>m.heroId===id&&m.fate!=="lost")).length;
  const vacant=missing.length-fallen+(p.former?.filter(x=>!x.replacement&&!missing.includes(x.id)).length??0);
  const ready=heroes.filter(h=>readyForRotation(ix,t,h)&&h.hp>=maxHp(ix,h)).length;
  return [ready+"/"+heroes.length+" rested at full HP",fallen&&fallen+" fallen",vacant&&vacant+" absent or vacant"].filter(Boolean).join(" · ");
}

// Never read a hidden site to predict an overdue party's fate.
export function rescueTiming(t:TownState,site=rescueSite(t)){
  if(!site||site.unknown||site.outing||!site.trapped.length)return;
  const arrival=rescueArrival(ix,t,site.floor);
  const first=Math.min(...site.trapped.map(x=>x.until));
  const names=site.trapped.filter(x=>x.until===first).map(x=>x.hero.name);
  return {first,late:arrival>first,text:names.join(", ")+" · supplies through day "+first+
    " · estimated arrival day "+arrival+(arrival>first?" · likely too late":arrival===first?" · last day of supplies":"")};
}

export function gateWatch(ix:Index,t:TownState){
  const rank=["Breached","Urgent","At risk","Watch","Holding","Open"];
  return gatewaysNow(ix,t).sort((a,b)=>rank.indexOf(a.alert)-rank.indexOf(b.alert)||a.days-b.days||b.percent-a.percent);
}

export function staffedPosts(ix:Index,t:TownState,away=awaySet(t)){
  return openPosts(ix,t).map(p=>{
    const folk=postFolk(ix,t,p.id,away);
    const workers=postWorkers(ix,t,p.id,away);
    return {id:p.id,name:p.name,working:workers.length+folk,slots:p.slots,
      names:[...workers.map(h=>h.name),...(folk?[folk+" townsfolk"]:[])].join(", ")};
  });
}

export function staffing(ix:Index,t:TownState){
  const away=awaySet(t);
  const posts=staffedPosts(ix,t,away);
  const shops=openWorkshops(ix,t).map(id=>{
    const a=benchActivity(ix,t,id,away)!;
    const paused=a.needsWorker||a.waiting;
    const spare=a.needsWorker?(canStaffWithSettler(ix,t,id)?"Idle settler":reliefWorker(ix,t,id)?.spare.name):undefined;
    return {id,name:ix.building(id).name,paused,job:a.job,
      status:a.waiting?a.state:a.needsWorker?(spare?"Review cover · "+spare:"Review staffing"):
        a.day?a.percent+"% · est. day "+a.day:"No orders"};
  });
  return {posts,shops};
}

// Compare the same seven nights as Accounts. Later receipts cannot cancel
// an earlier missed wage, even when the week ends in surplus.
export function payrollNotice(t:TownState){
  if(!t.afterStone||t.closed)return;
  const nights=spendingForecast(ix,t,ordersFor(t));
  const first=nights.find(n=>n.short>0);
  const balance=nights.at(-1)!.balance;
  if(!first&&balance>=t.gold)return;
  const open=businesses(t).filter(b=>b.active&&!b.shop.order).length;
  if(first||open)return {first,balance,open};
}
