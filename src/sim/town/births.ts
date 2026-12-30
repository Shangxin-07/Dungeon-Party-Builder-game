import {note} from "../chronicle";
import {inherit,validIdentity,type Identity} from "../identity";
import {hashText} from "../rng";
import {birthDay} from "./ageing";
import {absence} from "./childCare";
import {housePerson} from "./civilians";
import {edit,news} from "./internal";
import {reservedNames} from "./names";
import {newPerson} from "./people";
import {families,latest,type Relationship} from "./relationships";
import type {TownState} from "./state";
import {yearsSince} from "./year";

export type FamilyPlan={
  ids:[string,string];kind:"birth"|"adoption";started:number;due:number;
  origins?:[Identity,Identity];arrived?:number;
  carrying?:string;children?:string[];cancelled?:number;
};
export const pendingPlan=(p:FamilyPlan)=>!p.children&&!p.cancelled;
const duration={birth:280,adoption:90};

function adult(t:TownState,id:string){
  const h=t.roster.find(h=>h.id===id)??t.settlement?.retired.find(x=>x.hero.id===id)?.hero;
  const p=t.people?.[id];
  if(absence(t,id)||(!h&&p?.joined))return;
  const born=h?birthDay(t,h):p?.life?.born;
  const identity=h?.identity??p?.identity;
  if(!identity||born===undefined||yearsSince(born,t.day)<18)return;
  return {age:yearsSince(born,t.day),identity};
}

export function familyOptions(t:TownState,r:Relationship){
  if(t.camp||t.closed||r.strained||latest(r).stage!=="married"||t.day-latest(r).day<90)return;
  const [a,b]=r.ids;
  if(t.familyPlans?.some(p=>p.ids.some(id=>r.ids.includes(id))&&
    (pendingPlan(p)||(!p.cancelled&&t.day-(p.arrived??p.due)<730))))return;
  const x=adult(t,a),y=adult(t,b);
  if(!x||!y)return;
  const heroes=new Map(t.roster.map(h=>[h.id,h]));
  for(const row of t.settlement?.retired??[])heroes.set(row.hero.id,row.hero);
  if(families(t,heroes)(a,b))return;
  const female=x.identity.sex==="female"?x:y;
  const male=female===x?y:x;
  const carrying=x.identity.sex!==y.identity.sex&&female.age<=45&&male.age<=65?
    (female===x?a:b):undefined;
  return {carrying,first:x.identity,second:y.identity};
}

function tell(t:TownState,r:Relationship,line:string){
  news(t,line,"story");
  for(const id of r.ids)note(t,id,line);
}

export function startFamily(town:TownState,ids:[string,string],kind:FamilyPlan["kind"]){
  const r=town.relationships?.find(x=>x.ids[0]===ids[0]&&x.ids[1]===ids[1]);
  if(!r||!(kind==="birth"||kind==="adoption"))return town;
  const options=familyOptions(town,r);
  if(!options||(kind==="birth"&&!options.carrying))return town;
  const t=edit(town);
  const plan:FamilyPlan={ids:[...r.ids],kind,started:t.day,due:t.day+duration[kind]};
  if(kind==="birth"){
    plan.carrying=options.carrying;
    plan.origins=[{...options.first},{...options.second}];
  }
  (t.familyPlans??=[]).push(plan);
  tell(t,r,plan.carrying?r.names[r.ids.indexOf(plan.carrying)]+" is expecting a baby around day "+plan.due+".":
    r.names.join(" and ")+" have applied to adopt. They expect news on day "+plan.due+".");
  return t;
}

export function familyMorning(t:TownState){
  if(t.camp||t.closed)return;
  for(const plan of t.familyPlans??[]){
    if(!pendingPlan(plan))continue;
    const r=t.relationships!.find(x=>x.ids[0]===plan.ids[0]&&x.ids[1]===plan.ids[1])!;
    const birth=plan.kind==="birth";
    if((birth&&absence(t,plan.carrying!)==="deceased")||
      (!birth&&(latest(r).stage!=="married"||plan.ids.some(id=>absence(t,id)==="deceased")))){
      plan.cancelled=t.day;
      tell(t,r,"The family register for "+r.names.join(" and ")+" has been closed.");
      continue;
    }
    if(t.day<plan.due||(!birth&&plan.ids.some(id=>absence(t,id))))continue;
    const [a,b]=plan.ids;
    const key="family/"+a+"/"+b+"/"+plan.started;
    const count=birth&&hashText(key+"/twins")%32===0?2:1;
    const names=reservedNames(t);
    const home=t.families?.find(f=>f.members.includes(a))?.members[0]??a;
    const children=[];
    for(let n=0;n<count;n++){
      const id=key+"/"+n;
      const role=hashText(id+"/sex")<0x80000000?"daughter":"son";
      const p=newPerson(t,id,role,names,a,a);
      p.parents=[a,b];
      p.placement=plan.kind;
      housePerson(t,p,"family/"+home);
      if(birth){
        p.life!.born=plan.due;
        const [x,y]=plan.origins!;
        const first=hashText(id+"/shape")<0x80000000;
        p.identity=first?inherit(p.identity!,x,y):inherit(p.identity!,y,x);
        p.parent=first?a:b;
      }else p.life!.born=t.day-(2+hashText(id+"/age")%7)*365;
      children.push(p);
    }
    plan.arrived=t.day;
    plan.children=children.map(p=>p.id);
    tell(t,r,r.names.join(" and ")+(birth?count===2?" welcomed twins ":" welcomed ":" adopted ")+children.map(p=>p.name).join(" and ")+".");
  }
}

export function validPlans(t:TownState){
  const seen=new Set<string>(),busy=new Map<string,number>();
  if(t.familyPlans!==undefined&&!Array.isArray(t.familyPlans))return false;
  for(const p of t.familyPlans??[]){
    if(!p||!Array.isArray(p.ids)||p.ids.length!==2||!(p.kind==="birth"||p.kind==="adoption")||
       !Number.isSafeInteger(p.started)||p.started<1||p.started>t.day||p.due!==p.started+duration[p.kind])return false;
    const r=t.relationships?.find(x=>x.ids[0]===p.ids[0]&&x.ids[1]===p.ids[1]);
    if(!r||!r.events.some(e=>e.stage==="married"&&e.day+90<=p.started)||
       r.events.some(e=>["loss","separated"].includes(e.stage)&&e.day<p.started))return false;
    if(p.kind==="birth"){
      if(!Array.isArray(p.origins)||p.origins.length!==2||!p.carrying||!p.ids.includes(p.carrying))return false;
      for(const [i,id] of p.ids.entries()){
        const sex=id===p.carrying?"female":"male";
        const origin=p.origins[i];
        const current=t.roster.find(h=>h.id===id)?.identity??t.people?.[id]?.identity;
        if(!origin||!validIdentity(origin)||origin.sex!==sex||(current&&current.sex!==sex))return false;
      }
    }else if(p.carrying!==undefined||p.origins!==undefined)return false;
    if(p.children===undefined&&p.arrived!==undefined)return false;
    if(p.cancelled!==undefined&&(!Number.isSafeInteger(p.cancelled)||p.cancelled<p.started||p.cancelled>t.day||p.children))return false;
    for(const id of p.ids){
      if((busy.get(id)??0)>p.started)return false;
      busy.set(id,p.cancelled??(p.children?p.arrived!+730:Infinity));
    }
    if(p.children!==undefined){
      if(!Number.isSafeInteger(p.arrived)||p.arrived!<p.due||p.arrived!>t.day)return false;
      if(!Array.isArray(p.children)||!p.children.length||p.children.length>(p.kind==="birth"?2:1)||p.due>t.day)return false;
      for(const id of p.children){
        const child=t.people?.[id];
        if(!child?.life||seen.has(id)||p.ids.includes(id)||child.placement!==p.kind||child.owner!==p.ids[0]||
          !child.identity||child.identity.sex!==(child.role==="son"?"male":"female")||
          (p.kind==="adoption"&&(child.resemblance||child.life.born>=p.arrived!))||
          !Array.isArray(child.parents)||child.parents.length!==2||child.parents.some((x,i)=>x!==p.ids[i])||
          !child.parent||!p.ids.includes(child.parent)||(p.kind==="birth"&&child.life.born!==p.due))return false;
        seen.add(id);
      }
    }
  }
  return Object.values(t.people??{}).every(p=>(!p.parents&&!p.placement)||seen.has(p.id));
}
