import {handoverLine} from "../../sim/town/guildMaster";
import {campaignMilestones} from "./earnedEndings";
import {recoveryDetails,shardHonours} from "./casualties";
import { sealHistory } from "../../sim/town/story";
import type { Memorial, TownState } from "../../sim/town/state";
import { household } from "../../sim/town/origins";

export function memorialCounts(t:TownState) {
  const buried=t.memorial.filter(m=>m.fate==="dead" && m.buried!=null).length;
  const missing=t.memorial.filter(m=>m.fate==="lost").length;
  const fallen=t.memorial.length-missing;
  const summary=[fallen && fallen+" fallen",buried && buried+" buried",missing && missing+" missing"]
    .filter(Boolean).join(" · ") || "No names on the roll";
  return {buried,missing,fallen,summary};
}

// Never match by a reused name or peek at the results of a silent expedition.
export function knownName(t:TownState,id:string){
  return t.roster.find(h=>h.id===id)?.name ?? t.memorial.find(m=>m.heroId===id)?.name ??
    t.settlement?.retired.find(r=>r.hero.id===id)?.hero.name ??
    t.companions.exits?.find(e=>e.hero.id===id)?.hero.name ?? t.firstShift?.find(h=>h.id===id)?.name;
}

function lossEvent(m:Memorial){
  if(m.fate==="lost")return "Last record · floor "+m.floor;
  return m.cause==="raid"?"Died defending the town":"Died on floor "+m.floor;
}

export function remembrance(t:TownState,m:Memorial){
  const id=m.heroId;
  const body=id?t.bodies.find(b=>b.hero.id===id):undefined;
  const report=id && !m.cause ? t.lossReports?.find(r=>r.day>=m.day &&
    r.people.some(p=>p.id===id && (m.fate==="lost"?p.state==="missing":p.state==="dead"))) : undefined;
  const alignment=m.alignment ?? body?.hero.alignment ?? report?.people.find(p=>p.id===id)?.alignment;
  const surname=m.surname ?? body?.hero.surname;
  const record=(id && t.records[id]) || m.record;
  const family=id?household(t,id):undefined;
  const first=!!id && t.firstShift?.some(h=>h.id===id);
  const close=id?t.roster.flatMap(h=>{
    const bond=t.companions.bonds[h.id]?.find(b=>b.id===id);
    const tie=family?.members.includes(h.id)?"Sibling":bond?.connection??bond?.relationship;
    return tie||bond?.returns ? [{hero:h,tie,returns:bond?.returns??0}] : [];
  }).sort((a,b)=>Number(!!b.tie)-Number(!!a.tie)||b.returns-a.returns):[];
  const tributes=id && m.fate==="dead"?t.stories?.tributes?.filter(v=>v.fallen===id && v.day>=m.day)??[]:[];
  const status=m.fate==="lost"?"Missing":m.buried!=null?"Buried · day "+m.buried:
    body?"Brought home":m.risen?"Risen":"Fallen";
  const event=lossEvent(m);
  return {status,event,body,alignment,surname,record,first,close,tributes,report,party:m.party??report?.party};
}

export function townHistory(t:TownState){
  const events:{day:number;text:string;heroId?:string}[]=campaignMilestones(t);
  t.masters?.forEach((m,i)=>events.push({day:m.day,text:handoverLine(t.masters?.[i-1],m)}));
  for(const e of t.calendar?.entries??[])events.push({day:e.day,text:e.title+" · "+e.text,heroId:e.who});
  if(t.guildOpened!=null)events.push({day:t.guildOpened,text:"The Guild Hall opened."});
  for(const honour of recoveryDetails(Object.keys(t.shards))){
    const find=t.shards[honour.id]!;
    if(find.recoveredBy && find.found!=null)
      events.push({day:find.found,text:find.recoveredBy+" · "+honour.title+" · "+honour.detail});
  }
  // Older saves only know the crew while its report is still on file.
  for(const trip of t.trips){
    for(const honour of shardHonours(trip))if(!t.shards[honour.id]?.recoveredBy)events.push({day:trip.back??trip.day,text:(trip.name??"The crew")+" · "+honour.title+" · "+honour.detail});
  }
  for(const {floor,seal} of sealHistory(t)){
    events.push({day:seal.day,text:"Floor "+floor+" sealed by "+(seal.by??"the guild")+
      (seal.crew?.length?" · "+seal.crew.join(", "):"")});
  }
  for(const m of t.memorial){
    const event=lossEvent(m);
    events.push({day:m.day,text:[m.name,m.fate==="lost"?"Missing":event,m.party].filter(Boolean).join(" · "),heroId:m.heroId});
    if(m.fate==="dead" && m.buried!=null)
      events.push({day:m.buried,text:m.name+" was laid to rest.",heroId:m.heroId});
  }
  for(const r of t.settlement?.retired??[]){
    const first=r.changes?.[0]?.from??r.role;
    events.push({day:r.day,text:r.hero.name+" retired after "+(t.records[r.hero.id]?.trips??0)+" trips"+(first==="At home"?".":" and became "+first+".")});
    for(const c of r.changes??[])events.push({day:c.day,text:r.hero.name+(c.to==="At home"?" stepped down as "+c.from:" became "+c.to)+"."});
  }
  for(const [id,record] of Object.entries(t.records)){
    const dismissed=record.dismissedHero;
    if(dismissed?.day!=null)events.push({day:dismissed.day,text:dismissed.name+" was dismissed from the guild."});
    for(const r of record.returnsFromDeath??[]){
      const name=r.name??knownName(t,id)??"A former guild member";
      events.push({day:r.day,text:name+" returned from the Temple after falling on day "+r.died+(r.party?" with "+r.party:"")+"."});
    }
  }
  for(const v of t.stories?.tributes??[]){
    if(!v.remembrance || v.anniversary==null)continue;
    const heroId=t.memorial.find(m=>m.heroId===v.fallen && m.day<=v.day)?.heroId;
    events.push({day:v.anniversary,text:v.remembrance.name+" remembered "+v.name+".",heroId});
  }
  for(const loss of t.civilianLosses??[]){
    events.push({day:loss.day,text:loss.person.name+" was "+loss.fate+" in the raid · "+loss.address+" · "+loss.person.relation});
    if(loss.rescued) events.push({day:loss.rescued.day,text:loss.rescued.by+" brought "+loss.person.name+" home."});
  }
  return events.sort((a,b)=>b.day-a.day);
}

// A diary is a record of the hero's life. Tributes belong to this death only.
export function funeralReadings(t:TownState,m:Memorial){
  if(!m.heroId||m.fate!=="dead"||m.buried!=null)return [];
  const {tributes,record}=remembrance(t,m);
  const diary=(record.diary??[]).filter(d=>d.day<=m.day)
    .sort((a,b)=>Number(b.milestone)-Number(a.milestone)||b.day-a.day);
  const readings=[
    ...tributes.filter(v=>v.day<=t.day).map(v=>({
      source:(v.who&&knownName(t,v.who))||"The guild",day:v.day,words:v.words,
    })),
    ...diary.map(d=>({source:m.name+"’s diary",day:d.day,words:d.words})),
  ];
  const seen=new Set<string>();
  return readings.filter(r=>{
    // Ignore recurring date stamps and typographical differences in the picker only.
    const key=r.words.normalize("NFKC").toLowerCase().trim().replace(/^day \d+\s*[·:–-]\s*/,"")
      .replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/\s+/g," ").replace(/[.!…]+$/,"");
    if(!key||seen.has(key))return false;
    seen.add(key);
    return true;
  });
}
