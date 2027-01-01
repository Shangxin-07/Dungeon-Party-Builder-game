import {note} from "../chronicle";
import type {Hero} from "../hero";
import {commission,weeklyPosting} from "./commissionBoard";
import {fieldCharter,fieldPosting,partners} from "./fieldBoard";
import {listWords,news} from "./internal";
import type {Dispatch} from "./overland";
import type {RegionalGuild} from "./regionalGuilds";
import {TownError,type TownState} from "./state";

export {partners};
export type Charter=RegionalGuild["id"];
export type FieldOrder={week:number;guild:Charter};
export type Team={kind:"rescue"|"joint";scout:string;partnerArrival:number;partnerBack:number};
const change={shared:1,outbid:-1,rescue:2,joint:1,saved:0};
type Event=keyof typeof change;
type Standing={score:number;aid:boolean};
type Memory=Standing&{day:number;kind:Event;crew:string[];names:string[];text:string;survivor?:{id:string;name:string}};
type Tie=Standing&{history:Memory[];field?:{week:number;back:number}};
export type GuildTies=Partial<Record<Charter,Tie>>;

export function tie(t:Pick<TownState,"guildTies">,id:Charter):Tie{
  return t.guildTies?.[id]??{score:0,aid:false,history:[]};
}
export function relationship(score:number){
  return score>=2?"Friend":score<=-2?"Rival":score>0?"Warm":score<0?"Cool":"Neutral";
}
export function standing(before:Standing,kind:Event){
  const score=Math.max(-3,Math.min(3,before.score+change[kind]));
  return {score,aid:kind==="rescue"||kind!=="saved"&&before.aid};
}

function tripEvent(a:Dispatch){
  if(a.field&&a.team)return {id:a.field.guild,kind:a.team.kind};
  if(a.commission)return {id:weeklyPosting(a.commission.week).charter,
    kind:a.commission.mode==="share"?"shared" as const:"outbid" as const};
}

// Forecast only. Eligibility and today's bid still use earned standing.
export function guildPreview(t:TownState,trip:Dispatch,earlier:Dispatch[]){
  const event=tripEvent(trip);
  if(!event)return;
  let prior:Standing=tie(t,event.id),pending=0;
  for(const a of earlier){
    const other=tripEvent(a);
    if(other?.id!==event.id)continue;
    prior=standing(prior,other.kind);
    pending++;
  }
  return {pending,after:standing(prior,event.kind)};
}

function remember(t:TownState,id:Charter,kind:Event,crew:string[],names:string[],text:string,survivor?:Hero){
  const old=tie(t,id);
  const next=standing(old,kind);
  const entry={day:t.day,kind,crew:[...crew],names:[...names],text,...next,
    ...(survivor?{survivor:{id:survivor.id,name:survivor.name}}:{})};
  (t.guildTies??={})[id]={...old,...next,history:[entry,...old.history].slice(0,12)};
  if(relationship(old.score)!==relationship(next.score)||next.aid!==old.aid){
    const {guild}=partners(t.regionSeed,id);
    news(t,guild.name+" · "+relationship(next.score)+" ("+next.score+"). "+text+
      (next.aid&&next.score>=2?" A rescue favour is available.":""),"story");
  }
}

export function earnFavour(t:TownState,id:Charter,crew:string[],names:string[],place:string){
  const {scout}=partners(t.regionSeed,id);
  remember(t,id,"rescue",crew,names,listWords(names)+" brought "+scout+" back from "+place+".");
}

export function saveFriend(t:TownState,id:Charter,hero:Hero,floor:number){
  const {aid,score}=tie(t,id);
  if(!aid||score<2)throw new TownError("No rescue favour available.");
  const {medic,guild}=partners(t.regionSeed,id);
  const text=medic+" of "+guild.name+" brought "+hero.name+" home from floor "+floor+".";
  remember(t,id,"saved",[],[],text,hero);
  note(t,hero.id,text);
}

// Only completed trips change standing. The people on the road get the credit,
// even if someone else is selected in the expedition draft by their return.
export function creditTrip(t:TownState,a:Dispatch){
  const event=tripEvent(a);
  if(!event)return;
  const {id,kind}=event;
  if(a.team){
    if(kind==="rescue")earnFavour(t,id,a.crew,a.names,a.place);
    else remember(t,id,kind,a.crew,a.names,listWords(a.names)+" worked with "+a.team.scout+" at "+a.place+".");
  }else if(a.commission){
    const {rival,title}=commission(t.regionSeed,a.left);
    const shared=kind==="shared";
    remember(t,id,kind,a.crew,a.names,
      listWords(a.names)+(shared?" shared “":" won “")+title+"” at "+a.place+(shared?" with ":" ahead of ")+rival.name+".");
  }
}

export function fieldBlock(t:TownState,p:ReturnType<typeof fieldPosting>){
  const {score,field}=tie(t,p.guild.id);
  if(field?.week===p.week)return "This week’s expedition is already assigned.";
  if(field&&field.back>t.day)return p.scout+" is committed until day "+field.back+".";
  if(p.kind==="joint"&&score<1)return "Joint expeditions need standing +1. Share a commission or rescue their scout first.";
}

export function reserveField(t:TownState,a:Dispatch){
  if(!a.field||!a.team)return;
  const {guild,week}=a.field;
  const back=Math.max(a.back,a.team.partnerBack);
  (t.guildTies??={})[guild]={...tie(t,guild),field:{week,back}};
}

export function validGuildTies(t:TownState){
  const ties=t.guildTies;
  if(ties===undefined)return true;
  if(!ties||typeof ties!=="object"||Array.isArray(ties))return false;
  for(const [id,r] of Object.entries(ties)){
    if(!["rescue","profit","research"].includes(id)||!r||!Array.isArray(r.history)||r.history.length>12)return false;
    const f=r.field;
    if(f!==undefined&&(!Number.isSafeInteger(f?.week)||f.week<1||f.week>Math.ceil(t.day/7)||
      !Number.isSafeInteger(f.back)||f.back<=f.week*7-6||f.back>f.week*7+365||
      fieldCharter(f.week)!==id))return false;
    let last:Standing|undefined=r.history.length===12?undefined:{score:0,aid:false};
    let day=0;
    for(const h of r.history.slice().reverse()){
      if(!h||!Number.isSafeInteger(h.day)||h.day<1||h.day<day||h.day>t.day||!Object.hasOwn(change,h.kind)||
        !Number.isInteger(h.score)||Math.abs(h.score)>3||typeof h.aid!=="boolean"||
        !Array.isArray(h.crew)||!Array.isArray(h.names)||h.crew.length!==h.names.length||
        new Set(h.crew).size!==h.crew.length||![...h.crew,...h.names,h.text].every(s=>typeof s==="string"&&s.trim()))return false;
      if(h.kind==="saved"){
        if(h.crew.length||typeof h.survivor?.id!=="string"||!h.survivor.id||
          typeof h.survivor.name!=="string"||!h.survivor.name||h.aid||h.score<2)return false;
      }else if(!h.crew.length||h.survivor!==undefined||h.kind==="rescue"&&!h.aid)return false;
      if(last){
        if(h.kind==="saved"&&(!last.aid||last.score<2))return false;
        const expected=standing(last,h.kind);
        if(h.score!==expected.score||h.aid!==expected.aid)return false;
      }
      last=h;
      day=h.day;
    }
    if(r.score!==last?.score||r.aid!==last?.aid)return false;
  }
  return true;
}
