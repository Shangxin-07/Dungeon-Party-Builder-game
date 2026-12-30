import type {Index} from "../library";
import {civicProjects,hasCivic,type CivicId} from "./civic";
import {grants} from "./expansion";
import {book,edit,news,useMaterials} from "./internal";
import {materialsShort} from "./read";
import {TownError,type TownState} from "./state";

export function civicPlan(ix:Index,t:TownState,id:CivicId){
  const project=civicProjects.find(p=>p.id===id);
  if(!project)throw new TownError("Unknown civic project.");
  const slot=t.land?.civic?.length??0;
  const place=slot<(t.land?.grants??0)?grants[slot]?.name:undefined;
  const needs:string[]=[];
  if(!t.afterStone?.finish||t.closed||t.camp)needs.push("Requires an open guild after either chapter");
  if(hasCivic(t,id))needs.push("Already funded");
  if(!place)needs.push("Open another land grant");
  if(t.gold<project.gold)needs.push((project.gold-t.gold)+" more gold");
  const short=materialsShort(ix,t,project.materials);
  if(short)needs.push(short);
  return {project,place,needs};
}

export function fundCivic(ix:Index,town:TownState,id:CivicId,expectedPlace:string){
  const {project,place,needs}=civicPlan(ix,town,id);
  if(needs.length)throw new TownError(needs.join(" · "));
  if(place!==expectedPlace)throw new TownError("Review the new civic plot.");
  const t=edit(town);
  (t.land!.civic??=[]).push(id);
  book(t,"built",-project.gold);
  useMaterials(t,project.materials);
  news(t,project.name+" opened at "+place+". "+project.effect,"good");
  return t;
}
