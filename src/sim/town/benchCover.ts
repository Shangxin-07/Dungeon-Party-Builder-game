import type {Index} from "../library";
import {edit} from "./internal";
import {qualified} from "./professions";
import {residents,settleResidents} from "./residents";
import {TownError,type TownState} from "./state";
import {stalledWorkshops} from "./workshops";

export type Cover = {shop:string; order:string; worker:string; name:string};

// Prefer trained hands, then learners in their preferred trade. Allocate
// specialists first so a general vacancy cannot take another shop's expert.
export function coverPlan(ix:Index,t:TownState,shops?:readonly string[]):Cover[]{
  if(t.camp||t.closed||!t.folk.count)return [];
  const waiting=stalledWorkshops(ix,t).filter(id=>!shops||shops.includes(id));
  if(!waiting.length)return [];
  const locals=residents(ix,t);
  const free=locals.filter(r=>!r.job&&!r.training&&!locals.some(x=>x.training?.mentor===r.hero.id));
  const result:Cover[]=[];
  for(const rank of [0,1,2])for(const shop of waiting){
    if(result.some(x=>x.shop===shop))continue;
    const job="workshop:"+shop;
    const i=free.findIndex(r=>rank===0?qualified(r,job):rank===1?r.preferred===job:true);
    if(i<0)continue;
    const {hero}=free.splice(i,1)[0]!;
    result.push({shop,order:t.workshops[shop]!.queue[0]!.id,worker:hero.id,name:hero.name});
  }
  return result;
}

export function coverWords(ix:Index,c:Cover){
  return c.name+" → "+ix.building(c.shop).name;
}

// Called with a fresh plan on the mutable morning state.
export function assignCover(ix:Index,t:TownState,plan:Cover[]){
  if(!plan.length)return;
  settleResidents(ix,t);
  for(const c of plan){
    const r=t.folk.residents!.find(x=>x.hero.id===c.worker)!;
    r.job="workshop:"+c.shop;
    r.queueCover=true;
    t.folk.jobs[r.job]=(t.folk.jobs[r.job]??0)+1;
  }
}

export function coverOnce(ix:Index,town:TownState,shops:string[],quote:Cover[]){
  const plan=coverPlan(ix,town,shops);
  if(!plan.length||JSON.stringify(plan)!==JSON.stringify(quote))
    throw new TownError("Staff or queues changed. Review the assignments again.");
  const t=edit(town);
  assignCover(ix,t,plan);
  return t;
}
