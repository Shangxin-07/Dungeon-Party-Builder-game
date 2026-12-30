import type {Index} from "../library";
import {residents} from "./civilians";
import {lastBreach,supplies} from "./folk";
import {book,edit,news} from "./internal";
import {standing} from "./read";
import {TownError,type TownState} from "./state";

const ranks=[
  {name:"Camp",min:0},{name:"Hamlet",min:25},{name:"Village",min:75},
  {name:"Town",min:200},{name:"Large town",min:500},{name:"City",min:1000}
] as const;

// Capacity is cumulative. Cottage settlers and named families already have homes.
export const grants=[
  {name:"Mill Lane",capacity:25,level:1,cost:100},
  {name:"River Bank",capacity:75,level:1,cost:250},
  {name:"East Fields",capacity:200,level:2,cost:600},
  {name:"High Road",capacity:500,level:2,cost:1200},
  {name:"Outer Ward",capacity:1000,level:3,cost:2400}
] as const;
export const housingTiers=[
  {name:"Basic",doors:2,cost:0},
  {name:"Comfortable",doors:4,cost:120},
  {name:"Spacious",doors:6,cost:240}
] as const;
export type Land={
  grants:number;
  population:number;
  quality?:number[];
  sites?:import("./districts").DistrictJob[];
  civic?:import("./civic").CivicId[];
};

export function validLand(t:TownState){
  const land=t.land;
  if(land===undefined)return true;
  if(land?.quality!==undefined&&(!Array.isArray(land.quality)||land.quality.length>land.grants||
    !land.quality.every(q=>Number.isInteger(q)&&q>=0&&q<housingTiers.length)))return false;
  return !!land&&!!t.afterStone?.finish&&Number.isInteger(land.grants)&&
    land.grants>=1&&land.grants<=grants.length&&Number.isInteger(land.population)&&
    land.population>=0&&land.population<=grants[land.grants-1]!.capacity;
}

export function rankFor(total:number){
  const i=ranks.findIndex(r=>r.min>total);
  return {rank:ranks[i<0?ranks.length-1:i-1]!,next:i<0?undefined:ranks[i]};
}

export function localPeople(t:TownState){
  const excluded=new Set(t.roster.map(h=>h.id));
  for(const r of t.folk.residents??[])excluded.add(r.hero.id);
  const locals=new Map<string,{name:string;home:string}>();
  for(const {id,name,life,status} of residents(t)){
    const p=t.people?.[id];
    if((status==="alive"||status==="dying")&&t.homes?.[life.home]?.local&&
      !excluded.has(id)&&!p?.absence&&!p?.joined)locals.set(id,{name,home:life.home});
  }
  return locals;
}

export function census(t:TownState){
  const named=localPeople(t).size,settlers=t.folk.count,outer=t.land?.population??0;
  const total=named+settlers+outer;
  return {named,settlers,outer,total,...rankFor(total)};
}

export function landPlan(ix:Index,t:TownState){
  const n=t.land?.grants??0, population=t.land?.population??0;
  const capacity=grants[n-1]?.capacity??0, offer=grants[n];
  const needs:string[]=[];
  const breach=lastBreach(t);
  const safe=breach===undefined?0:breach+ix.lib.townsfolk.safeDays;
  const shortage=(supplies(ix,t).shortage??Infinity)<=t.day;
  const trouble=!standing(t,"cottages")?"Restore the Cottages":
    !standing(t,"farm")?"Restore the Farm":shortage?"Provide food for tonight":
    safe>t.day?"Wait for quiet until day "+safe:undefined;
  if(!t.afterStone?.finish||t.camp||t.closed)needs.push("Requires an open guild after either chapter");
  if(offer){
    for(const [id,name] of [["cottages","Cottages"],["farm","Farm"]] as const){
      if(!standing(t,id)||(t.buildings[id]??0)<offer.level)needs.push("Working "+name+" level "+offer.level);
    }
    if(shortage)needs.push("Provide food for tonight");
    if(safe>t.day)needs.push("Wait for quiet until day "+safe);
    const threshold=Math.ceil(capacity*0.8);
    if(population<threshold)needs.push((threshold-population)+" more outer residents to reach "+threshold);
    if(t.gold<offer.cost)needs.push((offer.cost-t.gold)+" more gold");
  }
  const arrivals=n+(t.land?.quality??[]).reduce((sum,q)=>sum+q,0);
  const change=trouble?-Math.min(population,n):Math.min(capacity-population,arrivals);
  return {capacity,offer,needs,change,trouble};
}

export function grantLand(ix:Index,town:TownState,name:string){
  const {offer,needs}=landPlan(ix,town);
  if(!offer||offer.name!==name)throw new TownError("Review the current land offer.");
  if(needs.length)throw new TownError(needs.join(" · "));
  const t=edit(town);
  book(t,"built",-offer.cost);
  const land=t.land??={grants:0,population:0};
  land.grants++;
  news(t,offer.name+" opened for settlement. Outer capacity is now "+offer.capacity+".","good");
  return t;
}

// The wider population provides its own housing and provisions. Never create
// synthetic heroes, draw from the expedition RNG or pay passive taxes here.
export function landNight(ix:Index,t:TownState){
  if(!t.land||t.closed||t.camp)return;
  const {change}=landPlan(ix,t);
  t.land.population+=change;
}

export function rankNews(before:TownState,t:TownState){
  if(!before.afterStone?.finish||t.closed)return;
  const old=census(before),now=census(t);
  if(old.rank!==now.rank)news(t,"Settlement · "+old.rank.name+" → "+now.rank.name+
    " · "+now.total+" residents.",now.total<old.total?"bad":"good");
}
