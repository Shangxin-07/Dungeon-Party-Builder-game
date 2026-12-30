import type {Index} from "../library";
import {builtSite,project,type DistrictJob} from "./districts";
import {folkIdle,setFolkJob} from "./folk";
import {grants} from "./expansion";
import {book,news,useMaterials} from "./internal";
import {materialsShort,standing} from "./read";
import {TownError,type TownState} from "./state";

export function sitePlan(ix:Index,t:TownState,job:DistrictJob){
  const p=project(job);
  if(!p)throw new TownError("Unknown district project.");
  const needs:string[]=[];
  const slot=t.land?.sites?.length??0;
  if(t.closed||t.camp||!t.afterStone?.finish)needs.push("Requires an open guild after either chapter");
  if(builtSite(t,job))needs.push("Already built");
  if(slot>=(t.land?.grants??0))needs.push("Open another land grant");
  if(!standing(t,p.building))needs.push("Working "+ix.building(p.building).name);
  if(folkIdle(t)<1)needs.push("One free Cottage settler");
  if(t.gold<p.gold)needs.push((p.gold-t.gold)+" more gold");
  const short=materialsShort(ix,t,p.materials);
  if(short)needs.push(short);
  return {needs,slot,place:grants[slot]?.name};
}

export function buildSite(ix:Index,town:TownState,job:DistrictJob,expectedSlot:number){
  const {needs,slot,place}=sitePlan(ix,town,job);
  if(slot!==expectedSlot)throw new TownError("Review the new site location.");
  if(needs.length)throw new TownError(needs.join(" · "));
  const p=project(job)!;
  // setFolkJob takes the private copy and assigns a named, idle settler.
  const land=town.land!;
  const t=setFolkJob(ix,{...town,land:{...land,sites:[...land.sites??[],job]}},job,1);
  book(t,"built",-p.gold);
  useMaterials(t,p.materials);
  news(t,p.name+" opened at "+place+".","good");
  return t;
}
