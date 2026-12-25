import { heroNames } from "../../content";
import { addParty, autoStart, newTown, queueJob } from "../../sim/town";
import { ix } from "../game";

export const tasks=[
  {name:"Crew",prompt:"Open the saved Dawn patrol for review. Keep everyone in town.",goal:"#filed-0"},
  {name:"Workshop",prompt:"Find the bench where iron bands are waiting for a worker.",goal:"#bench-blacksmith"},
  {name:"Rescue",prompt:"Find the search options for the survivor trapped on floor 1.",goal:"#site-practice"},
] as const;

export function sampleTown(task=0){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  const crew=t.roster.slice(0,3);
  crew.forEach((h,i)=>{h.alignment=["neutral","evil","good"][i]!;});
  t.party=crew.map(h=>h.id);
  const town=addParty(ix,t,"Dawn patrol");
  if(task===1){
    town.buildings.blacksmith=1;
    town.materials["iron-ore"]=2;
    return queueJob(ix,town,"blacksmith","iron-bands");
  }
  if(task===2){
    const hero=town.roster.pop()!;
    town.party=town.party.filter(id=>id!==hero.id);
    town.sites.push({id:"practice",floor:1,day:town.day,room:1,items:[],bodies:[],
      trapped:[{hero,until:town.day+1}]});
  }
  return town;
}

export type Result={
  task:string;
  seconds:number|null;
  firstActionSeconds:number|null;
  skipped:boolean;
  actions:number;
  otherJumps:string[];
  returned?:boolean;
  interrupted:boolean;
  mistakes?:string;
  lost?:string;
};
