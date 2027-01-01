import {note} from "../chronicle";
import type {Hero} from "../hero";
import {edit,news} from "./internal";
import {awaySet,readyAtHome,stillMissing} from "./read";
import type {TownState} from "./state";
import type {Bequest} from "./generations";

type PersonRef={id:string;name:string};
export type Will={day:number;primary:PersonRef;alternate?:PersonRef};
export type Transfer={day:number;from:PersonRef;to:PersonRef};
export type Receipt=Bequest&{chain:Transfer[]};
export type Source="bequest"|"received";
const ref=(h:Hero)=>({id:h.id,name:h.name});
const trained=(h:Hero)=>!h.untrained&&!h.porter;

export function writeWill(town:TownState,id:string,primary?:string,alternate?:string){
  const owner=town.roster.find(h=>h.id===id);
  if(town.closed||town.camp||!owner||!town.records[id]||!trained(owner)||!readyAtHome(owner,awaySet(town)))return town;
  const choose=(key?:string)=>town.roster.find(h=>h.id===key&&h.id!==id&&trained(h));
  const first=choose(primary),second=choose(alternate);
  const old=town.records[id].will;
  if(primary&&!first||alternate&&(!first||!second||alternate===primary)||
    (old?.primary.id===primary&&old?.alternate?.id===alternate))return town;
  const t=edit(town),record=t.records[id]!;
  if(first){
    record.will={day:t.day,primary:ref(first),alternate:second&&ref(second)};
    note(t,id,"I left my brooches and named kit to "+first.name+(second?", with "+second.name+" next in line":"")+".");
  }else{
    delete record.will;
    note(t,id,"I withdrew my will.");
  }
  return t;
}

// Away heroes retain priority. Retirement, death or departure opens the
// alternate's claim. A full brooch slot only affects brooch succession.
export function beneficiary(t:TownState,source:string,brooch=false){
  const will=t.records[source]?.will;
  if(!will)return;
  for(const who of [will.primary,will.alternate]){
    if(!who)continue;
    const h=t.roster.find(x=>x.id===who.id);
    if(h&&trained(h)&&(!brooch||!h.inherited))return who;
    if(stillMissing(t,who.id))return who;
  }
}

export function estate(t:TownState,id:string){
  if(t.roster.some(x=>x.id===id)||stillMissing(t,id))return;
  const retired=t.settlement?.retired.find(x=>x.hero.id===id)?.hero;
  if(retired)return ref(retired);
  const m=t.memorial.find(m=>m.heroId===id&&m.fate==="dead");
  return m?{id,name:m.name}:undefined;
}

export function offer(t:TownState,h:Hero,id:string,kind:Source){
  if(t.closed||t.camp||h.inherited||!t.records[h.id]||!trained(h)||id===h.id||!readyAtHome(h,awaySet(t)))return;
  const record=t.records[id];
  if(!record||record[kind]?.heir)return;
  const source=estate(t,id);
  if(!source)return;
  const chosen=beneficiary(t,id,true);
  if(chosen?chosen.id!==h.id:h.roots?.sponsor!==id&&!t.people?.[h.id]?.parents?.includes(id))return;
  const owner=t.settlement?.retired.find(x=>x.hero.id===id)?.hero??t.bodies.find(x=>x.hero.id===id)?.hero;
  const relic=(kind==="bequest"?owner?.legacy?.relic:owner?.inherited)??record[kind]?.relic;
  if(relic)return {source,kind,relic};
}

export function offersFor(t:TownState,h:Hero){
  const ids=new Set([h.roots?.sponsor,...(t.people?.[h.id]?.parents??[])]);
  for(const [id,r] of Object.entries(t.records))if(r.will&&beneficiary(t,id,true)?.id===h.id)ids.add(id);
  return [...ids].flatMap(id=>id?(["bequest","received"] as const).flatMap(kind=>{
    const gift=offer(t,h,id,kind);
    return gift?[gift]:[];
  }):[]);
}

export function claimBrooch(town:TownState,id:string,source:string,kind:Source){
  const heir=town.roster.find(h=>h.id===id);
  const gift=heir&&offer(town,heir,source,kind);
  if(!gift)return town;
  const t=edit(town),h=t.roster.find(x=>x.id===id)!;
  const from=t.records[source]!;
  const chain=kind==="received"?from.received?.chain??[]:[];
  const receipt={relic:{...gift.relic},heir:id,heirName:h.name,day:t.day};
  if(kind==="bequest")from.bequest=receipt;
  else from.received={...receipt,chain};
  h.inherited={...gift.relic};
  t.records[id]!.received={relic:{...gift.relic},chain:[...chain,{day:t.day,from:gift.source,to:ref(h)}]};
  for(const x of [...t.bodies,...(t.settlement?.retired??[])])if(x.hero.id===source){
    if(kind==="received")delete x.hero.inherited;
    else if(x.hero.legacy)delete x.hero.legacy.relic;
  }
  note(t,id,"I fastened "+gift.source.name+"’s brooch to my coat. "+gift.relic.name+".");
  const line=h.name+" inherited "+gift.relic.name+" from "+gift.source.name+".";
  note(t,source,line);
  news(t,line,"story");
  return t;
}

export function validWills(t:TownState){
  const day=(n:number)=>Number.isSafeInteger(n)&&n>0&&n<=t.day;
  const known=(p:PersonRef)=>p&&typeof p.name==="string"&&p.name.trim()&&typeof p.id==="string"&&Object.hasOwn(t.records,p.id);
  const holders=new Set<string>();
  for(const [id,r] of Object.entries(t.records)){
    const w=r.will;
    if(w!==undefined&&(!w||!day(w.day)||!known(w.primary)||w.primary.id===id||
      (w.alternate!==undefined&&(!known(w.alternate)||[id,w.primary.id].includes(w.alternate.id)))))return false;
    const v=r.received;
    if(v===undefined)continue;
    if(!v||!v.relic||typeof v.relic.name!=="string"||!v.relic.name.trim()||!Array.isArray(v.chain)||!v.chain.length||
      (v.relic.bonus!==undefined&&!["attack","accuracy","initiative","evasion","resist"].includes(v.relic.bonus))||
      ![v.relic.trips,v.relic.kills].every(n=>Number.isSafeInteger(n)&&n>=0))return false;
    let prev:Transfer|undefined;
    for(const step of v.chain){
      if(!step||!day(step.day)||!known(step.from)||!known(step.to)||step.to.id===step.from.id||
        (prev&&(step.day<prev.day||step.from.id!==prev.to.id)))return false;
      prev=step;
    }
    if(!v.heir){
      const origin=v.chain[0]!.from.id;
      if(holders.has(origin))return false;
      holders.add(origin);
    }
    if(prev?.to.id!==id||v.heir!==undefined&&(!day(v.day!)||v.day!<prev.day||!Object.hasOwn(t.records,v.heir)||id===v.heir))return false;
  }
  return true;
}
