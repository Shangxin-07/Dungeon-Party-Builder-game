import type { TownState } from "./state";
import type { Hero } from "../hero";

/** Read current circumstances. Historical losses stay in the diary after a revival. */
export function mourning(t:TownState,h:Hero) {
  const memory=h.memories;
  if(memory?.fallen && memory.recent.some(m=>t.day-m.day<=3&&m.words.includes(memory.fallen!)) &&
     !t.roster.some(x=>x.id===memory.fallenId))return memory.fallen;
  return undefined;
}
export function preoccupied(t:TownState,h:Hero) {
  const q=t.personal?.need;
  const family=t.families?.find(f=>f.members.includes(h.id));
  const related=(id:string)=>id===h.id||!!family?.members.includes(id);
  return (q?.kind==="family"&&related(q.id))||!!t.personal?.away.some(r=>r.relative&&related(r.id))||!!mourning(t,h)||
    t.day-(t.sceneCounts?.["quiet/"+h.id]??-10)<4;
}
