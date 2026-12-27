import {note} from "../chronicle";
import {distinctions, type Distinction} from "../distinctions";
import type {ExpeditionResult} from "../expedition";
import type {Hero} from "../hero";
import {news} from "./internal";
import type {TownState} from "./state";

/** Called only for crew members back on the roster after a trip. */
export function recogniseReturn(t:TownState, crew:Hero[], result:ExpeditionResult, civilian?:string){
  const rescued=result.rescued.map(h=>h.name);
  if(civilian)rescued.push(civilian);
  for(const h of crew){
    if(h.condition==="dead" || h.porter)continue;
    function award(id:Distinction["id"],deed:string){
      if(h.distinctions?.some(d=>d.id===id))return;
      (h.distinctions??=[]).push({id,day:t.day,deed});
      const {name,bonus}=distinctions[id];
      note(t,h.id,name+" · "+deed);
      news(t,h.name+" earned "+name+" · "+bonus+". "+deed,"good");
    }
    const down=result.log.find(e=>e.combat?.kind==="downed" && e.combat.target===h.id);
    if(down)award("survivor","Went down on floor "+down.floor+" and made it home.");
    if(rescued.length)award("rescue","Helped bring "+rescued.join(", ")+" home.");
    const kill=result.log.find(e=>e.combat?.kind==="killed" && e.combat.actor===h.id && e.combat.undeadSlain);
    if(kill)award("undead","Put down "+kill.combat!.undeadSlain+" on floor "+kill.floor+".");
  }
}
