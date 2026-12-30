import {yearsSince} from "./year";
import {birthDay} from "./ageing";
import {familyVariant,isFamilyVariant} from "../portrait";
import {hashText} from "../rng";
import {temperament,traits,type Temperament} from "../temperament";
import {absence,adopted,child,relativeName} from "./childCare";
import type {Person} from "./people";
import type {TownState} from "./state";

export type Resemblance={parent:string;name:string;variant:number;trait?:Temperament};

function knownHero(t:TownState,id:string){
  return t.roster.find(h=>h.id===id)??t.recruits.find(h=>h.id===id)??
    t.settlement?.retired.find(x=>x.hero.id===id)?.hero??t.companions.exits?.find(x=>x.hero.id===id)?.hero??
    t.bodies.find(x=>x.hero.id===id)?.hero??t.sites.flatMap(s=>s.trapped).find(x=>x.hero.id===id)?.hero;
}

// Freeze the original parent's features before a change of care or a later
// departure. A sponsor, guardian or spouse is never a fallback parent.
export function familyFeatures(t:TownState,p:Person):Resemblance|undefined{
  if(p.placement==="adoption"||!child(p)||!p.parent||p.parent===p.id)return;
  const id=p.parent;
  const m=t.memorial.find(x=>x.heroId===id);
  const hero=knownHero(t,id);
  const name=hero?.name??t.people?.[id]?.name??m?.name??t.families?.find(f=>f.members.includes(id))?.names?.[id];
  if(!name)return;
  const parent=hero??{id,name,portraitVariant:m?.portraitVariant,identity:t.people?.[id]?.identity??m?.identity};
  const variant=familyVariant(p,parent);
  const result:Resemblance={parent:id,name,variant};
  if(hashText("family-trait/"+id+"/"+p.id)<0x80000000)result.trait=temperament(parent).name;
  return result;
}

export function validFeatures(p:Person){
  const r=p.resemblance;
  return r===undefined||!!(r&&child(p)&&p.parent&&r.parent===p.parent&&r.parent!==p.id&&
    typeof r.name==="string"&&r.name.trim()&&isFamilyVariant(r.variant)&&
    (r.trait===undefined||traits.some(t=>t.name===r.trait)));
}

export function resemblanceLine(r:Resemblance){
  return "Shares "+r.name+"’s face shape"+(r.trait?" and "+r.trait.toLowerCase()+" temperament":"")+".";
}

export const branches=["Parents","Siblings and partners","Children","Other connections"] as const;
type Branch=typeof branches[number];

// Build reciprocal edges from recorded IDs. Never infer a family from a
// surname, an address or a visit. One hop per selection also bounds cycles.
export function familyTree(t:TownState,focus:string){
  const links=new Map<string,{branch:Branch;roles:Set<string>}>();
  function add(id:string,branch:Branch,role:string){
    if(id===focus)return;
    const row=links.get(id)??{branch,roles:new Set<string>()};
    row.roles.add(role);
    links.set(id,row);
  }
  function pair(a:string,b:string,branch:Branch,role:string,back:Branch=branch,reverse=role){
    if(a===focus)add(b,branch,role);
    if(b===focus)add(a,back,reverse);
  }
  for(const f of t.families??[]){
    for(const member of f.members){
      if(member===focus)for(const other of f.members)add(other,"Siblings and partners","sibling");
      for(const [role,k] of Object.entries(f.kin)){
        if(!k.personId)continue;
        if(role==="mother"||role==="father")pair(member,k.personId,"Parents",role,"Children","child");
        else if(role==="sister"||role==="brother"){
          if(f.members.length===1||k.state!=="alive")pair(member,k.personId,"Siblings and partners",role,"Siblings and partners","sibling");
        }else if(role==="temple guardian"||role==="foster parent")pair(member,k.personId,"Other connections",role,"Other connections","ward");
      }
    }
  }
  const spouses=new Map<string,string[]>();
  for(const r of t.relationships??[]){
    const [a,b]=r.ids;
    const stage=r.events.at(-1)?.stage;
    const married=stage==="married"||(stage==="loss"&&r.events.at(-2)?.stage==="married");
    if(married){
      pair(a,b,"Siblings and partners",stage==="loss"?"spouse before loss":"spouse");
      for(const [x,y] of [[a,b],[b,a]] as const)spouses.set(x,[...(spouses.get(x)??[]),y]);
    }else if(stage==="partners")pair(a,b,"Siblings and partners","partner");
  }
  for(const p of Object.values(t.people??{})){
    if(!child(p))continue;
    const adoption=adopted(p);
    if(p.parents){
      for(const id of p.parents)pair(p.id,id,"Parents",adoption?"adoptive parent":"parent","Children",adoption?"adopted child":p.role);
      const selected=t.people?.[focus];
      if(selected?.parents?.some(id=>p.parents!.includes(id)))add(p.id,"Siblings and partners","sibling");
    }else if(p.parent)pair(p.id,p.parent,"Parents",adoption?"birth parent":"parent","Children",p.role==="daughter"?"daughter":"child");
    if(!p.parents&&p.owner&&p.owner!==p.parent){
      if(adoption)pair(p.id,p.owner,"Parents","adoptive parent","Children","adopted child");
      else pair(p.id,p.owner,"Other connections","godparent","Other connections","godchild");
    }
    for(const id of new Set(p.parents??[p.parent,adoption?p.owner:undefined])){
      if(id)for(const spouse of spouses.get(id)??[])if(!p.parents?.includes(spouse)&&spouse!==p.owner&&spouse!==p.parent)
        pair(p.id,spouse,"Parents","stepparent","Children","stepchild");
    }
    for(const e of p.care??[])if(e.kind==="guardian"&&e.carer)
      pair(p.id,e.carer,"Other connections","guardian on day "+e.day,"Other connections","ward on day "+e.day);
  }
  function person(id:string){
    const hero=knownHero(t,id);
    const p=t.people?.[id];
    const status=absence(t,id)??(t.settlement?.retired.some(x=>x.hero.id===id)?"retired":undefined);
    const name=hero?.name??relativeName(t,id);
    const resemblance=hero?.roots?.resemblance??p?.resemblance;
    const memorial=t.memorial.find(x=>x.heroId===id);
    const portrait=hero??{id,name,identity:memorial?.identity??p?.identity,classId:memorial?.classId??"",portraitVariant:memorial?.portraitVariant??resemblance?.variant};
    const born=p?.life?.born??(hero?birthDay(t,hero):undefined);
    const age=memorial?.portraitAge??(born===undefined?undefined:yearsSince(born,memorial?.day??p?.absence?.day??t.day));
    return {id,name,status,resemblance,portrait,age};
  }
  return {focus:person(focus),links:[...links].map(([id,row])=>({...person(id),branch:row.branch,role:[...row.roles].join(" · ")}))};
}
