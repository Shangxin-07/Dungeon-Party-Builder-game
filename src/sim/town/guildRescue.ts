import type {Index} from "../library";
import {applyMorale} from "../morale";
import {dispatchJourney,journeyPlan,rescueArrival} from "./cage";
import {guildFeels} from "./days";
import {partners,saveFriend,tie,type Charter} from "./guildTies";
import {returnHero,tidySearch} from "./homecoming";
import {edit} from "./internal";
import {resolveLoss} from "./lossReport";
import {rememberMaster} from "./loyalty";
import {cancelRescue} from "./parties";
import {findHero,maxHp} from "./read";
import {TownError,type TownState} from "./state";

// A visiting medic has one litter and must be able to get back today.
// An unconfirmed loss or a search already in progress stays private.
export function guildRescuePlan(ix:Index,t:TownState,siteId:string){
  const site=t.sites.find(s=>s.id===siteId);
  if(t.camp||t.closed||!site||site.unknown||site.outing||site.visitor||!site.trapped.length||
    t.outings.some(o=>o.result.orders.rescue===siteId))return;
  const providers=(["rescue","profit","research"] as const).flatMap(id=>{
    const link=tie(t,id);
    return link.aid&&link.score>=2?[partners(t.regionSeed,id)]:[];
  });
  if(!providers.length)return;
  const trapped=t.sites.flatMap(s=>s.trapped);
  const targets=site.trapped.filter(({until,hero:h})=>until>=t.day&&h.condition!=="dead"&&
    !findHero(t,h.id)&&!t.memorial.some(m=>m.heroId===h.id&&m.fate==="dead")&&
    !t.bodies.some(b=>b.hero.id===h.id)&&!t.risen.some(r=>r.body.hero.id===h.id)&&
    !t.sites.some(s=>s.bodies.some(b=>b.hero.id===h.id))&&
    trapped.filter(x=>x.hero.id===h.id).length===1).map(x=>x.hero);
  if(!targets.length)return;
  const ride=journeyPlan(ix,t,site.floor,site.floor===1);
  const cost=ride.lift?ride.cost:0;
  const block=rescueArrival(ix,t,site.floor)>t.day?
    "A visiting medic can only reach a floor within today’s rescue range. Prepare a search for a longer trip.":undefined;
  return {providers,targets,cost,lift:ride.lift,transfer:ride.transfer,block};
}

export function callMedic(ix:Index,town:TownState,siteId:string,heroId:string,id:Charter){
  const plan=guildRescuePlan(ix,town,siteId);
  const provider=plan?.providers.find(p=>p.guild.id===id);
  if(!plan||!provider||plan.block||!plan.targets.some(h=>h.id===heroId))
    throw new TownError(plan?.block??"No rescue favour is available for that survivor.");
  const t=edit(town);
  const site=t.sites.find(s=>s.id===siteId)!;
  if(plan.lift)dispatchJourney(ix,t,site.floor);
  const {hero}=site.trapped.splice(site.trapped.findIndex(x=>x.hero.id===heroId),1)[0]!;
  if(!site.trapped.length&&!site.items.length&&!site.bodies.length)t.sites=t.sites.filter(s=>s!==site);
  tidySearch(ix,t);
  if(!site.trapped.length&&t.orders.rescue===site.id&&t.orders.mission==="rescue")
    t.orders=cancelRescue(ix,t).orders;

  // Preserve the actual trapped hero, including their own equipment. Loose
  // items and bodies still need a recovery party. Nobody in town earns a kill,
  // rescue bond or distinction for another guild's work.
  hero.condition="ok";
  hero.hp=Math.max(1,Math.round(maxHp(ix,hero)*ix.lib.rescue.rescuedHpPercent/100));
  hero.mana=0;
  resolveLoss(t,heroId,"Rescued by "+provider.medic+" of "+provider.guild.name);
  returnHero(t,hero);
  const home=findHero(t,heroId)!;
  applyMorale(ix,home,{wasTrapped:1},t.day);
  guildFeels(ix,t,{rescuedComrades:1},new Set([heroId]));
  rememberMaster(t,heroId,3,"Called in a rescue favour from "+provider.guild.name);
  saveFriend(t,id,home,site.floor);
  return t;
}
