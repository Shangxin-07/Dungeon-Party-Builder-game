// Project the permanent records on demand. An active outing's rolled
// result, the current party and a matching surname are never evidence.
import {adventures,collectionTitle,finalFind} from "../../sim/town/adventures";
import {sites} from "../../sim/town/archaeology";
import {stages} from "../../sim/town/relationships";
import type {TownState} from "../../sim/town/state";
import {knownName,townHistory} from "./remembrance";

export function register(t:TownState){
  const names=new Map<string,string>();
  for(const p of Object.values(t.people??{}))names.set(p.id,p.name);
  for(const [id,r] of Object.entries(t.records)){
    const name=knownName(t,id)??r.dismissedHero?.name??t.families?.find(f=>f.members.includes(id))?.names?.[id];
    if(name)names.set(id,name);
  }
  return names;
}

export function collection(t:TownState){
  const finds=Object.values(t.excavations??{}).flatMap(f=>{
    const site=sites[f.floor];
    return site&&f.day<=t.day?[{f,site}]:[];
  });
  const journeys=(t.overland?.discoveries??[]).flatMap(d=>{
    const story=adventures.find(s=>s.id===d.id);
    return story&&d.back<=t.day?[{d,story}]:[];
  });
  // The last receipt contains the whole chain. Earlier receipts would
  // duplicate the first handover for each succeeding generation.
  const brooches=Object.values(t.records).flatMap(r=>r.received&&!r.received.heir?[r.received]:[]);
  const weapons=Object.entries(t.itemHistories??{});
  return {finds,journeys,brooches,weapons};
}

export const sources=["Town history","Service","Families","Museum"] as const;
type Entry={day:number;source:typeof sources[number];text:string};
export function chronicle(t:TownState){
  const rows:Entry[]=townHistory(t).map(({day,text})=>({day,text,source:"Town history"}));
  const names=register(t);
  for(const [id,r] of Object.entries(t.records)){
    const name=names.get(id);
    if(name)rows.push({day:r.joined,source:"Service",text:name+" · Joined the guild"});
  }
  for(const r of t.relationships??[])for(const e of r.events){
    rows.push({day:e.day,source:"Families",text:r.names.join(" and ")+" · "+stages[e.stage]+" · "+e.text});
  }
  for(const p of t.familyPlans??[]){
    if(!p.arrived||!p.children)continue;
    const couple=t.relationships?.find(r=>r.ids[0]===p.ids[0]&&r.ids[1]===p.ids[1]);
    const children=p.children.map(id=>names.get(id));
    if(couple&&children.every(Boolean))rows.push({day:p.arrived,source:"Families",
      text:couple.names.join(" and ")+(p.kind==="birth"?" welcomed ":" adopted ")+children.join(" and ")+"."});
  }
  for(const p of Object.values(t.people??{})){
    for(const e of p.care??[])rows.push({day:e.day,source:"Families",text:p.name+" · "+e.text});
    if(p.school?.qualified)rows.push({day:p.school.qualified,source:"Families",text:p.name+" · Qualified in "+p.school.subject});
  }
  const {finds,journeys,brooches,weapons}=collection(t);
  for(const {f,site} of finds)rows.push({day:f.day,source:"Museum",text:site.title+" · "+f.name+" · Floor "+f.floor});
  for(const {d,story} of journeys)rows.push({day:d.back,source:"Museum",text:story.find+" · "+d.place+" · "+d.names.join(", ")});
  const last=finalFind(t.overland?.discoveries);
  if(last)rows.push({day:last.back,source:"Museum",text:collectionTitle+" · "+last.names.join(", ")});
  for(const r of brooches)for(const e of r.chain)
    rows.push({day:e.day,source:"Museum",text:r.relic.name+" · "+e.from.name+" → "+e.to.name});
  for(const [,w] of weapons){
    rows.push({day:w.day,source:"Museum",text:w.name+" · "+w.origin});
    for(const e of w.transfers??[])rows.push({day:e.day,source:"Museum",text:w.name+" · "+e.from.name+" → "+e.to.name});
  }
  return rows.filter(r=>r.day>0&&r.day<=t.day).sort((a,b)=>b.day-a.day);
}
