import type {Index} from "../library";
import type {TownState} from "./state";
import {standing} from "./read";
import {economyDay} from "./economy";

export const projects=[
  {job:"district:market",name:"Commercial district",building:"market",gold:250,
    materials:{planks:4,timber:6},effect:"On market days each Cottage settler pays 1 extra gold."},
  {job:"district:industry",name:"Industrial district",building:"blacksmith",gold:400,
    materials:{planks:6,"iron-bands":2},effect:"Staffed workshops complete 25% more work per day."},
  {job:"district:grain",name:"Granary",building:"farm",gold:180,
    materials:{planks:4,timber:4},effect:"Stores 40 extra food even when vacant. A worker grows 2 extra food per day."},
  {job:"district:road",name:"Caravan stop",building:"market",gold:300,
    materials:{timber:8,"iron-bands":1},effect:"New caravans stay one extra day. Existing deadlines stay fixed."}
] as const;
export type DistrictJob=typeof projects[number]["job"];
export const project=(job:string)=>projects.find(p=>p.job===job);
export const builtSite=(t:TownState,job:string)=>t.land?.sites?.some(id=>id===job)??false;

export function operating(t:TownState,job:DistrictJob){
  return builtSite(t,job)&&t.folk.jobs[job]===1&&standing(t,project(job)!.building);
}

export function foodCapacity(ix:Index,t:TownState){
  return ix.lib.townsfolk.foodStore+(builtSite(t,"district:grain")?40:0);
}

export function receiveFood(ix:Index,t:TownState,amount:number,source:"donated"|"bought"="donated"){
  const row=economyDay(t);
  const total=t.folk.food+amount;
  row[source]+=amount;
  t.folk.food=Math.min(foodCapacity(ix,t),total);
  row.overflow+=total-t.folk.food;
}

export function validSites(t:TownState){
  const {sites=[]}=t.land??{};
  if(!Array.isArray(sites)||sites.length>(t.land?.grants??0)||new Set(sites).size!==sites.length||
      sites.some(id=>!project(id)))return false;
  for(const [job,n] of Object.entries(t.folk.jobs)){
    if(job.startsWith("district:")&&(!builtSite(t,job)||n!==1))return false;
  }
  const workers=new Set<string>();
  for(const r of t.folk.residents??[]){
    if(!r.job?.startsWith("district:"))continue;
    if(r.training||workers.has(r.job)||t.folk.jobs[r.job]!==1)return false;
    workers.add(r.job);
  }
  return sites.every(job=>!t.folk.jobs[job]||workers.has(job));
}
