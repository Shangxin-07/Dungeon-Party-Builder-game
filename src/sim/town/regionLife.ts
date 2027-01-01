import type {Charter} from "./guildTies";
import {advanceCareer,startCareer,validCareer,type HallCareer} from "./hallCareer";
import type {Dispatch} from "./overland";
import {regionV1,type Landmark} from "./region";
import {regionalGuilds} from "./regionalGuilds";
import {roadNetwork} from "./roads";
import type {TownState} from "./state";
import {villages} from "./villages";
import {addWork,localInterval,newWorks,validWorks,type VillageWorks} from "./villageWorks";

export type RegionLife={
  seed:number;since:number;through:number;
  halls:Record<Charter,HallCareer>;
  villages:Record<string,VillageWorks>;
};

const charters=["rescue","profit","research"] as const;

// The nearest village benefits from a field party's route notes. At a
// village itself the distance is zero. Ties use the fixed chart order.
export function beneficiary(sites:Landmark[],target:Landmark){
  const distance=(s:Landmark)=>(target.x-s.x)**2+(target.y-s.y)**2;
  return sites.filter(s=>s.kind==="Village").reduce((best,s)=>distance(s)<distance(best)?s:best);
}

export function hallWork(c:HallCareer,since:number,day:number){
  return day-since<50?1+c.ranks.length:1;
}

export function playerWork(a:Pick<Dispatch,"field"|"commission"|"job">){
  return a.field||a.commission?.mode==="share"||a.job==="delivery"||a.job==="medicine"?2:1;
}

// The three regular crews pay their own way. Only look up routes on a
// scheduled return, never roll town dice or simulate intervening campaigns.
export function regionalMorning(t:TownState){
  const day=t.day,existing=t.regionLife;
  if(existing&&existing.through>=day)return;
  const local=((day-(existing?.since??day)+1)%localInterval)===0;
  const arrivals=t.overland?.active.filter(a=>a.back===day);
  if(existing&&!local&&!arrivals?.length&&charters.every(id=>existing.halls[id].next>day)){
    existing.through=day;
    return;
  }
  const region=regionV1(t.regionSeed);
  const places=villages(region);
  const guilds=regionalGuilds(t.regionSeed,places);
  const roads=roadNetwork(region);
  const life=t.regionLife??={
    seed:t.regionSeed,since:day,through:day,
    halls:Object.fromEntries(guilds.map(g=>[g.id,startCareer(g,roads,region.sites,day)])) as RegionLife["halls"],
    villages:Object.fromEntries(places.map(v=>[v.site.id,newWorks()]))
  };
  life.through=day;
  if(local)for(const v of places)addWork(life.villages[v.site.id]!,day,"local",1,v.contact+" and the village crew");
  for(const g of guilds){
    const c=life.halls[g.id];
    if(c.next>day)continue;
    const job=advanceCareer(g,roads,region.sites,day,c);
    if(!job)continue;
    const site=beneficiary(region.sites,job.target);
    // Early sponsorship gives small villages a start. Later each trip
    // contributes one shift, independent of the player's own deliveries.
    addWork(life.villages[site.id]!,day,g.id,hallWork(c,life.since,day),job.task+" · "+job.target.name);
  }
  // Read the actual manifest before roadMorning settles it and removes the
  // crew. Projects opened this morning affect only subsequent departures.
  for(const a of arrivals??[]){
    const target=region.sites.find(s=>s.id===a.destination)!;
    const site=beneficiary(region.sites,target);
    addWork(life.villages[site.id]!,day,"player",playerWork(a),a.names.join(", ")+" · "+a.place);
  }
}

export function validRegionLife(t:TownState){
  const life=t.regionLife;
  if(life===undefined)return true;
  if(!life||life.seed!==t.regionSeed||!Number.isSafeInteger(life.since)||!Number.isSafeInteger(life.through)||
    life.since<1||life.through<life.since||life.through>t.day||!life.halls||!life.villages||
    Object.keys(life.halls).length!==charters.length)return false;
  const ids=regionV1(t.regionSeed).sites.filter(s=>s.kind==="Village").map(s=>s.id);
  if(Object.keys(life.villages).length!==ids.length)return false;
  for(const id of ids){
    const w=life.villages[id];
    if(!w||!validWorks(w,life.since,life.through)||w.local>Math.floor((life.through-life.since+1)/localInterval))return false;
  }
  return charters.every(id=>{
    const hall=life.halls[id];
    if(!hall||!validCareer(id,hall,life.since,life.through))return false;
    const work=ids.reduce((sum,key)=>sum+(life.villages[key]!.guilds[id]??0),0);
    return work>=hall.jobs&&work<=hall.jobs*(1+hall.ranks.length);
  });
}
