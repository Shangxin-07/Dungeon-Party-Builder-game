import type {Person} from "./people";
import type {TownState} from "./state";
import {DAYS_PER_YEAR,yearsSince} from "./year";
import {hashText} from "../rng";
import {note} from "../chronicle";
import {news} from "./internal";
import {stillMissing} from "./read";

const kinds=["guardian","returned","adopted","setback","scholarship"] as const;
export type CareEntry={day:number;kind:typeof kinds[number];carer?:string;text:string};
export const child=(p:Person)=>p.role==="daughter"||p.role==="son"||p.role==="friend’s child";
export const adopted=(p:Person)=>p.placement==="adoption"||!!p.care?.some(e=>e.kind==="adopted");
export const relation=(p:Person)=>adopted(p)?"adopted child":p.role==="daughter"?"daughter":p.role==="son"?"son":"godchild";
const adult=(t:TownState,p:Person)=>!!p.life&&yearsSince(p.life.born,t.day)>=18;
const parent=(p:Person)=>adopted(p)?p.owner:p.parent;
export const relativeName=(t:TownState,id:string)=>t.people?.[id]?.name??t.roster.find(h=>h.id===id)?.name??
  t.settlement?.retired.find(r=>r.hero.id===id)?.hero.name??t.families?.find(f=>f.members.includes(id))?.names?.[id]??
  t.memorial.find(m=>m.heroId===id)?.name??"a relative";

export function absence(t:TownState,id:string){
  const m=t.memorial.find(m=>m.heroId===id);
  if(m?.fate==="dead")return "deceased";
  if(stillMissing(t,id))return "missing";
  const person=t.people?.[id];
  if(person?.absence)return person.absence.state;
  if(person&&!person.owner)for(const f of t.families??[]){
    const k=Object.values(f.kin).find(k=>k.personId===id);
    if(k&&k.state!=="alive")return k.state;
  }
  return undefined;
}

function oldEnough(t:TownState,id:string){
  const p=t.people?.[id];
  if(p&&!adult(t,p))return false;
  return !!p||!!t.records[id];
}

// Keep the original parent and sponsor IDs. A change of care is neither a
// change of identity nor a move to another address.
export function relatives(t:TownState,p:Person){
  const family=t.families?.find(f=>f.members.includes(p.owner!));
  const rows=new Map<string,string>();
  if(p.parent)rows.set(p.parent,"parent");
  if(p.owner&&p.owner!==p.parent)rows.set(p.owner,adopted(p)?"adoptive parent":"godparent");
  if(p.parents)for(const id of p.parents)rows.set(id,adopted(p)?"adoptive parent":"parent");
  if(family&&(p.role==="daughter"||p.role==="son"||adopted(p))){
    for(const r of t.relationships??[]){
      if(!r.ids.includes(p.owner!))continue;
      const last=r.events.at(-1)!;
      const spouse=r.ids.find(id=>id!==p.owner)!;
      if(!p.parents?.includes(spouse)&&(last.stage==="married"||
        (last.stage==="loss"&&r.events.at(-2)?.stage==="married")))rows.set(spouse,"stepparent");
    }
    for(const id of family.members)if(id!==p.owner)rows.set(id,"parent’s sibling");
    for(const [key,k] of Object.entries(family.kin)){
      if(!k.personId)continue;
      if(family.members.length>1&&["sister","brother"].includes(key))continue;
      const role:Record<string,string>={mother:"grandmother",father:"grandfather",sister:"aunt",brother:"uncle"};
      if(role[key])rows.set(k.personId,role[key]!);
    }
  }
  return [...rows].map(([id,role])=>({id,role,name:relativeName(t,id),status:absence(t,id)}));
}

export function carer(t:TownState,p:Person){
  if(!child(p)||!p.life||p.absence||adult(t,p))return;
  const primary=p.parents?.find(id=>!absence(t,id)&&oldEnough(t,id))??parent(p);
  if(primary&&primary!==p.id&&oldEnough(t,primary)&&!absence(t,primary))
    return {id:primary,name:relativeName(t,primary),role:adopted(p)?"adoptive parent":"parent"};
  const options=relatives(t,p).filter(r=>r.id!==p.id&&!r.status&&oldEnough(t,r.id));
  const previous=p.care?.slice().reverse().find(e=>e.kind==="guardian"||e.kind==="returned");
  return options.find(r=>r.id===previous?.carer)??options[0];
}

export function careLine(t:TownState,p:Person){
  if(!child(p)||!p.life||p.absence||adult(t,p))return "";
  const c=carer(t,p);
  if(!c)return "The town school is arranging care.";
  return (c.id===parent(p)||p.parents?.includes(c.id)?"In the care of ":"Guardian · ")+c.name+" ("+c.role+").";
}

export function childLetter(t:TownState,p:Person,words:string){
  if(p.absence)return;
  const context=careLine(t,p);
  return "From "+p.name+", my "+relation(p)+". "+words+(context?" "+context:"");
}

function remember(t:TownState,p:Person,kind:CareEntry["kind"],text:string,carer?:string){
  (p.care??=[]).push({day:t.day,kind,text,carer});
  news(t,text,"story");
  for(const id of new Set([p.owner,carer]))if(id&&t.records[id])note(t,id,text);
}

export function updateCare(t:TownState,p:Person){
  if(!child(p)||!p.life||!p.owner||!p.parent||p.absence||adult(t,p))return;
  const c=carer(t,p);
  const last=p.care?.slice().reverse().find(e=>e.kind==="guardian"||e.kind==="returned"||e.kind==="adopted");
  if(c&&(c.id===parent(p)||p.parents?.includes(c.id))){
    if(last?.kind==="guardian")remember(t,p,"returned",c.name+" is caring for "+p.name+" again.",c.id);
  }else if(last?.kind!=="guardian"||last.carer!==c?.id){
    remember(t,p,"guardian",p.name+" · "+careLine(t,p),c?.id);
  }else if(c&&c.id===p.owner&&p.role==="friend’s child"&&!adopted(p)){
    // A missing parent can return. Only a confirmed civilian death starts
    // the waiting period, even after a long disappearance.
    const loss=t.people?.[p.parent]?.absence;
    const willing=(id:string)=>hashText([t.advisor?.seed,id,p.id,"adopt"].join("/"))%4!==0;
    if(loss?.state==="deceased"&&t.day-Math.max(last.day,loss.day)>=90&&willing(p.id)&&willing(c.id)){
      remember(t,p,"adopted",p.name+" asked "+c.name+" to adopt them. “I want both names in the book.” They signed together.",c.id);
    }
  }
  const birthday=t.day-p.life.born;
  if(birthday!==11*DAYS_PER_YEAR&&birthday!==16*DAYS_PER_YEAR)return;
  const story=hashText(p.id+"/school")%3;
  const [setback,callback]=[
    ["I lost my place reading aloud. Tomorrow I’m taking a ruler to hold the line.","I read the whole notice without my ruler."],
    ["My sums were right but I put the price in the column for onions. We owe the grocer thirty onions.","I checked the columns twice."],
    ["The teacher held my map upside down. It made more sense that way.","I drew you a map to the prizegiving. North is at the top this time."]
  ][story]!;
  if(birthday===11*DAYS_PER_YEAR&&!p.care?.some(e=>e.kind==="setback"))
    remember(t,p,"setback",p.name+" wrote, “"+setback+"”",c?.id);
  if(birthday===16*DAYS_PER_YEAR&&!p.care?.some(e=>e.kind==="scholarship")){
    const memory=p.care?.some(e=>e.kind==="setback")?callback+" ":"";
    remember(t,p,"scholarship",p.name+" wrote, “"+memory+"I won the scholarship! They’ll pay for my books until I finish training.”",c?.id);
  }
}

export function validCare(t:TownState){
  for(const p of Object.values(t.people??{})){
    if(p.care===undefined)continue;
    if(!child(p)||!p.life||!Number.isSafeInteger(p.life.born)||!p.parent||!p.owner||!Array.isArray(p.care))return false;
    const seen=new Set<string>();
    let day=0,guardian:CareEntry|undefined;
    for(const e of p.care){
      if(!e||!kinds.includes(e.kind)||!Number.isSafeInteger(e.day)||e.day<1||e.day<day||e.day>t.day||
        yearsSince(p.life.born,e.day)>=18||typeof e.text!=="string"||!e.text.trim())return false;
      day=e.day;
      if(e.carer!==undefined&&(typeof e.carer!=="string"||e.carer===p.id||
        (!Object.hasOwn(t.records,e.carer)&&!Object.hasOwn(t.people??{},e.carer))))return false;
      if(e.kind==="guardian"){
        if(e.carer===(seen.has("adopted")?p.owner:p.parent)||(e.carer&&p.parents?.includes(e.carer)))return false;
        const life=e.carer?t.people?.[e.carer]?.life:undefined;
        if(life&&yearsSince(life.born,day)<18)return false;
        guardian=e;
      }
      else if(e.kind==="returned"){
        if(!guardian||!e.carer||(!p.parents?.includes(e.carer)&&e.carer!==(seen.has("adopted")?p.owner:p.parent)))return false;
        guardian=undefined;
      }else{
        if(seen.has(e.kind))return false;
        if(e.kind==="setback"&&day-p.life.born!==11*DAYS_PER_YEAR)return false;
        if(e.kind==="scholarship"&&day-p.life.born!==16*DAYS_PER_YEAR)return false;
        if(e.kind==="adopted"){
          const loss=t.people?.[p.parent]?.absence;
          if(loss?.state!=="deceased"||day-loss.day<90||p.role!=="friend’s child"||!guardian||guardian.carer!==p.owner||e.carer!==p.owner||day-guardian.day<90)return false;
          guardian=undefined;
        }
        seen.add(e.kind);
      }
    }
  }
  return true;
}
