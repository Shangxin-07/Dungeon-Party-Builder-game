import { branches, choicesFor } from "../../../sim/town/specialisations";
import type { Index } from "../../../sim/library";
import { awaySet, builderHands, materialsShort, needsRenown, nextLevel, repairCost,
  underConstruction, willDeal, type Construction, type TownState } from "../../../sim/town";
import { advanceConstruction, refitBlock, dependency, reconstruction } from "../../../sim/town/buildings";
import { benches, queueDays, waitingOnParts, workingHands } from "../../../sim/town/workshops";
import { costWords } from "./cost";

/** The queue may have a worker but still be blocked by a component order. */
export function benchActivity(ix:Index,t:TownState,id:string,away:ReadonlySet<string>=awaySet(t)) {
  if (!benches(ix,t,id)) return;
  const queue=t.workshops[id]?.queue ?? [];
  const first=queue[0];
  const recipe=first && ix.recipe(first.recipe);
  const count=workingHands(ix,t,id,away).length;
  const waiting=!!first && waitingOnParts(ix,first);
  const needsWorker=!!first && !waiting && !count;
  const state=!first?"Idle":waiting?"Awaiting parts":needsWorker?"Needs a worker":"Working";
  const day=state==="Working" ? t.day+Math.ceil(queueDays(ix,t,id,away)[0]!) : undefined;
  const percent=first && recipe ? Math.min(99,Math.round(100*first.done/recipe.work)) : 0;
  const text=[state,recipe?.name,recipe && percent+"%",day && "est. day "+day,
    queue.length>1 && "+"+(queue.length-1)+" queued"].filter(Boolean).join(" · ");
  return {state,text,count,needsWorker,waiting,day,percent,output:recipe?.makes,job:recipe?.name};
}

const peacefulDefence=(t:TownState,id:string)=>
  t.dungeon.hearts.emberstone?.way?.id==="mended"&&["palisade","gate","watchtower"].includes(id);

// A damaged gate can still be rebuilt for civilian work. Keep it in Buildings
// without suggesting the guild spend its payroll on a wall during the peace.
export function pendingRepairs(t:TownState) {
  return t.damaged.filter(id=>!peacefulDefence(t,id)&&!underConstruction(t,id)?.repair);
}

export function buildingPlan(ix:Index,t:TownState,id:string) {
  const work=underConstruction(t,id);
  const damaged=t.damaged.includes(id);
  const job=reconstruction(t,id);
  const fix=damaged ? repairCost(ix,t,id) : 0;
  const rebuild=(t.materials.timber??0)>=job.timber && (t.materials["iron-ore"]??0)>=job.ore;
  const peaceful=peacefulDefence(t,id);
  const next=peaceful?undefined:nextLevel(ix,t,id);
  const short=next && materialsShort(ix,t,next.materials);
  const fame=dependency(t,id)??needsRenown(ix,t,next);
  const affordable=!!next && t.gold>=next.cost && !short && !fame;
  const current=t.specialisations?.[id];
  const options=!peaceful&&!current && (t.buildings[id]??0)>=2 ? choicesFor(id) : [];
  const ready=options.some(key=>!refitBlock(ix,t,key));
  const canAct=damaged ? !work?.repair && (t.gold>=fix || rebuild) : !work && (affordable || ready);
  const level=t.buildings[id]??0;
  const closed=level>0 && !willDeal(ix,t,id);
  const duration=next && estimateDays(ix,t,next.days,t.construction);
  const finish=work && t.day+daysToFinish(ix,t,work);

  const status=work?.repair ? "Repairing · offline" : damaged ? "Damaged · offline" :
    work?.specialisation ? "Installing "+branches[work.specialisation].name :
    work ? (level?"Upgrading to level ":"Building level ")+work.level : closed ? "Shut" : "Open";
  const block=fame || (short && "Short of "+short) || (next && t.gold<next.cost && "Short of "+(next.cost-t.gold)+" gold");
  const detail=work?.repair || (work && !damaged) ? work.daysLeft+" workday"+(work.daysLeft===1?"":"s")+" left · est. day "+finish :
    damaged ? fix+" gold or "+job.timber+" timber + "+job.ore+" iron ore · "+(job.days?job.days+" builder days":"instant") :
    closed ? "Requires "+ix.building(id).dealsWith!.map(a=>ix.alignment(a).name).join(" or ")+" heroes" :
    peaceful?"No further raids after the mending" :
    ready && !affordable ? "Specialisation available" :
    next ? "Level "+(level+1)+" · "+(block || costWords(next.cost,next.materials)+(duration?" · ~"+duration+"d":"")) : current ? branches[current].name : options.length ? "Compare specialisations" : "Fully upgraded";
  return {peaceful,duration,work,damaged,job,fix,rebuild,next,short,fame,canAct,level,closed,status,detail,finish};
}

/** Days until a job is done, counting the help from heroes at home (oldest job only). */
export function daysToFinish(ix: Index, town: TownState, work: Construction): number {
  return estimateDays(ix,town,work.daysLeft,town.construction.slice(0,Math.max(0,town.construction.indexOf(work))),work.helped);
}

// Each job gets a day. Only the first job still needing work gets the helpers.
export function estimateDays(ix:Index,t:TownState,days:number,prior:Construction[],helped=0){
  const help=builderHands(ix,t).work;
  const target={daysLeft:days,helped};
  const jobs=[...prior.map(job=>({...job})),target];
  let n=0;
  while(target.daysLeft>0){
    advanceConstruction(jobs,help);
    n++;
  }
  return n;
}

export function constructionSummary(jobs: Construction[]) {
  const repairs=jobs.filter(j=>j.repair).length;
  const building=jobs.length-repairs;
  return [building ? building+" going up" : "", repairs ? repairs+" under repair" : ""];
}
