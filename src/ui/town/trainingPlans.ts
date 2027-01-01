import type {Hero} from "../../sim/hero";
import {badClass,levelIn} from "../../sim/levels";
import {awaySet,built,chooseLevelClass,chooseLevelUp,type TownState} from "../../sim/town";
import {ix} from "../game";

type Plan=NonNullable<TownState["trainingPlans"]>[string];

export function planChoice(t:TownState,h:Hero,plan?:Plan){
  const up=h.levelUps[0];
  if(!up||(plan!=="class"&&plan!=="preferred")||h.untrained||h.porter||awaySet(t).has(h.id))return;
  const cls=ix.cls(h.classId);
  if(!up.classId){
    if(badClass(ix,h,h.classId,built(t)))return;
    return {text:"Continue "+cls.name};
  }
  if(plan==="class"||up.classId!==cls.id||cls.milestones?.[levelIn(h,cls.id)])return;
  if(up.offers.length&&(!up.wants||!up.offers.includes(up.wants)))return;
  const stat=up.freeStat?cls.mainStats.find(s=>h.stats[s]<30):undefined;
  if(up.freeStat&&!stat)return;
  return {text:(up.wants?ix.perk(up.wants).name:"Finish level")+(stat?" · +1 "+stat:""),stat};
}

// One level per review. Never roll another class for an already allocated level.
export function trainOne(t:TownState,h:Hero,plan:Plan){
  if(!planChoice(t,h,plan))return t;
  const level=h.levelUps[0]!;
  const next=level.classId?t:chooseLevelClass(ix,t,h.id,h.classId);
  const current=next.roster.find(x=>x.id===h.id)!;
  const up=current.levelUps[0];
  if(!up?.classId||up.level!==level.level)return next;
  const choice=planChoice(next,current,plan);
  return choice?chooseLevelUp(ix,next,h.id,up.wants,choice.stat):next;
}

export function applyPlans(t:TownState,only?:ReadonlySet<string>){
  return t.roster.reduce((state,h)=>{
    if(only&&!only.has(h.id))return state;
    const plan=state.trainingPlans?.[h.id];
    return plan&&h.levelUps.length?trainOne(state,state.roster.find(x=>x.id===h.id)!,plan):state;
  },t);
}
