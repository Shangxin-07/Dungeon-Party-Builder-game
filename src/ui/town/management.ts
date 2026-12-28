import {fatigueTier,heroTitle,type Hero} from "../../sim/hero";
import {awaySet,type TownState} from "../../sim/town";
import {ix} from "../game";

export const clearRoster={query:"",status:"",alignment:"",crew:"",compact:false};
export function matchingHeroes(t:TownState,filters:typeof clearRoster){
  const {status,alignment,crew}=filters;
  const query=filters.query.trim().toLowerCase();
  const away=awaySet(t);
  const member=(h:Hero,p:TownState["parties"][number])=>p.heroes.includes(h.id)||p.porters.includes(h.id);
  return t.roster.filter(h=>{
    if(alignment&&alignment!==h.alignment)return false;
    if(crew==="none"?t.parties.some(p=>member(h,p)):crew&&!t.parties.some((p,i)=>String(i)===crew&&member(h,p)))return false;
    if(query&&![h.name+" "+(h.surname??""),heroTitle(ix,h),h.porter?"porter":"",h.untrained?"untrained":""]
      .some(value=>value.toLowerCase().includes(query)))return false;
    switch(status){
      case "away":return away.has(h.id);
      case "home":return !away.has(h.id);
      case "train":return !away.has(h.id)&&h.levelUps.length>0;
      case "recover":return !away.has(h.id)&&(h.injuries.length>0||h.condition!=="ok"||!!fatigueTier(ix,h));
      case "porter":return h.porter;
      default:return true;
    }
  });
}
