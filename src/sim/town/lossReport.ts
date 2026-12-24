import { note } from "../chronicle";
import type { Hero } from "../hero";
import type { Outing, TownState } from "./state";

export type LossReport = {
  id:string; day:number; party:string; account:string; read?:boolean;
  people:(Pick<Hero,"id"|"name"|"classId"|"alignment"> & {resolved?:string;state:"missing"|"dead"|"trapped"})[];
};

// Called when news reaches town. A silent expedition has no public combat log.
export function recordLoss(t:TownState,o:Outing,people:LossReport["people"],floor?:number) {
  if (!people.length) return;
  let account="No witnesses yet. Their orders were for floor "+o.result.orders.targetFloor+".";
  if (floor !== undefined) {
    const log=o.result.log;
    const offset=[...log].reverse().findIndex(e=>e.combat?.hp?.hp===0 && people.some(h=>h.id===e.combat?.hp?.uid));
    const last=offset===-1?-1:log.length-1-offset;
    const seen=last<0?log:log.slice(0,last+1);
    const fight=[...seen].reverse().find(e=>e.monsters?.length);
    const at=seen.at(-1)?.floor || floor;
    const retreat=[...seen].reverse().find(e=>e.kind==="retreat");
    account=(seen.some(e=>e.floor>at)?"On the way back · ":"")+"Floor "+at+
      (fight?.floor===at?" · Last opposition: "+fight.monsters!.map(m=>m.name).join(", "):"")+
      ". "+(retreat?retreat.text+" ":"")+(last>=0?log[last]!.text:[...seen].reverse().find(e=>e.kind==="wipe"||e.kind==="trap")?.text??"");
  }
  const reports=(t.lossReports??[]).filter(r=>r.id!==o.id);
  reports.unshift({id:o.id,day:t.day,party:o.name,people,account});
  t.lossReports=reports.filter((r,i)=>i<10||!r.read);
  const dead=people.filter(p=>p.state==="dead");
  for(const p of dead) note(t,p.id,"Fell with "+o.name+". "+account);
  if(dead.length<2)return;
  for(const h of t.roster){
    const friends=dead.filter(p=>t.companions.bonds[h.id]?.some(b=>b.id===p.id &&
      (b.connection||b.returns>=3||b.relationship==="friends")));
    if(friends.length) note(t,h.id,"We read out "+dead.length+" names from "+o.name+
      ". I kept listening for "+friends.map(f=>f.name).join(" and ")+" to answer.");
  }
}

/** Retain the original report and resolve each person separately. */
export function resolveLoss(t:TownState,id:string,what:string){
  for(const report of t.lossReports??[]){
    const p=report.people.find(x=>x.id===id&&!x.resolved);
    if(!p)continue;
    p.resolved=what+" on day "+t.day;
    if(report.people.every(x=>x.resolved))report.read=true;
  }
}
