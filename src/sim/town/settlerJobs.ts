import {builtSite,project} from "./districts";
import {dutyFor,dutyBuilt,stationRoute,availableSupply} from "./stationDuties";
import type {Index} from "../library";
import type {Folk,TownState} from "./state";
import {standing,awaySet,postWorkers,openPosts} from "./read";
import {waitingOnParts,availableBenches} from "./workshops";

export const garden="field:farm";
export const gardenBeds=(t:TownState)=>standing(t,"farm")?t.buildings.farm??0:0;

/** An assignment reserves a place. Only a staffed, supplied shift earns experience. */
export function productiveSlots(ix:Index,t:TownState,job:string){
  if(job===garden)return gardenBeds(t);
  const site=project(job);
  if(site)return builtSite(t,job)&&standing(t,site.building)?1:0;
  const duty=dutyFor(job);
  if(duty)return stationRoute(ix,t).active && (duty==="watch"?availableSupply(t,"planks")>0:t.foothold?.facilities?.[duty]?.enabled)?1:0;
  if(job.startsWith("workshop:")){
    const first=t.workshops[job.slice(9)]?.queue[0];
    if(!first||waitingOnParts(ix,first))return 0;
  }
  return folkRoom(ix,t,job);
}
export function activeHands(ix:Index,t:TownState,locals:NonNullable<Folk["residents"]>){
  const left=new Map<string,number>();
  const working=new Set<string>();
  for(const r of locals)if(r.job){
    const n=left.get(r.job)??productiveSlots(ix,t,r.job);
    if(n>0)working.add(r.hero.id);
    left.set(r.job,n-1);
  }
  return working;
}

/** Room left for settlers on a job today, after the heroes. 0 if they can't work it. */
export function folkRoom(ix: Index, town: TownState, job: string): number {
  const [kind, id] = job.split(":") as [string, string];
  if(job===garden)return gardenBeds(town);
  if(project(job))return builtSite(town,job)?1:0;
  const duty=dutyFor(job);
  if(duty)return dutyBuilt(town,duty)&&!town.foothold?.homes?.[duty]?1:0;
  if (kind === "post") {
    const post = openPosts(ix, town).find((p) => p.id === id);
    if (!post?.settlers) return 0;
    return Math.max(0, post.slots - postWorkers(ix, town, id, awaySet(town)).length);
  }
  if (kind === "workshop") {
    return availableBenches(ix, town, id);
  }
  return 0;
}
