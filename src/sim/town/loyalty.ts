import {note} from "../chronicle";
import type { Hero } from "../hero";
import type { Bond } from "./companions";
import type { TownState } from "./state";
import { book, edit, news } from "./internal";
import { voice } from "./voice";

export type Offence="leave"|"promise"|"orders"|"resurrection"|"loss";
export type Opinion = {
  leavingOn?:number;
  minimum?:number;
  maximum?:number;
  lastBetrayal?:Partial<Record<Offence,{day:number;reason:string;reconciled?:boolean}>>;
  lows?:Partial<Record<Offence,number>>;
  kindness?:Record<string,number>;
  heard?:{day:number;words:string;title:string};
  defended?:number;
  advance?:boolean;
  paidDepth?:number;
  homeOn?:number;
  safeReturns?:number;
  lastCredit?:number;
  lastMiss?:number;
  score:number;
  breaches:number;
  overlooked:number;
  history:{day:number; amount:number; reason:string}[];
};
export type ExitCard = {
  banner?:import("./rivalService").Banner;
  letter?: "rival"|"filed"|"return"|"rejoined"|"closed";
  day:number; hero:Hero; reason:string; words:string; gear:string[];
  affected:string[]; closest?:string; joined?:number; trips:number;
};
export type Farewell = {day:number; who:string; friend:string; text:string};

export function opinion(t:TownState,id:string):Opinion {
  return t.companions.master?.[id] ?? {score:0,breaches:0,overlooked:0,history:[]};
}
export function opinionOfMaster(t:TownState,id:string) {
  const opinions=t.companions.master??={};
  return opinions[id]??=opinion(t,id);
}
/** Older saves retain only recent deltas. Reconstruct the known peak once. */
export function peakTrust(m:Opinion) {
  if(m.maximum!==undefined)return Math.max(m.score,m.maximum);
  let score=m.score,peak=Math.max(0,score);
  for(const e of m.history){score-=e.amount;peak=Math.max(peak,score);}
  return Math.min(10,peak);
}
export function rememberMaster(t:TownState,id:string,amount:number,reason:string) {
  const m=opinionOfMaster(t,id);
  const before=m.score,peak=peakTrust(m);
  m.score=Math.max(-30,Math.min(10,before+amount));
  if(m.score>-15)delete m.leavingOn;
  m.maximum=Math.max(peak,m.score);
  m.minimum=Math.min(m.minimum??0,before,m.score);
  if(m.score!==before)note(t,id,"Trust "+(m.score>before?"+":"")+(m.score-before)+" · "+reason,false);
  m.history=[{day:t.day,amount:m.score-before,reason},...m.history].slice(0,12);
  return m;
}

export function consequence(m:Opinion,kind:Offence,cost:number) {
  const same=m.lows?.[kind]??(kind==="promise"&&m.breaches?(m.minimum??m.score):undefined);
  const related=kind==="orders"?m.lows?.resurrection:kind==="resurrection"?m.lows?.orders:undefined;
  let base=m.score;
  if(kind==="loss"||kind==="leave"&&cost>=8)base=Math.min(base,m.minimum??base);
  else if(same!==undefined)base=Math.min(base,same);
  else if(related!==undefined)base=Math.min(base,Math.floor((base+related)/2));
  return Math.max(-30,base-cost);
}

export function betray(t:TownState,id:string,kind:Offence,cost:number,reason:string) {
  const m=opinionOfMaster(t,id);
  const again=m.lows?.[kind]!==undefined||kind==="promise"&&m.breaches>0;
  const score=consequence(m,kind,cost);
  const reopened=score<m.score-cost;
  const last=m.lastBetrayal?.[kind];
  (m.lastBetrayal??={})[kind]={day:t.day,reason};
  rememberMaster(t,id,score-m.score,reason+(reopened?" · reopened an old wound"+(last?" from day "+last.day:""):""));
  (m.lows??={})[kind]=score;
  m.heard={day:t.day,title:again?"You did it again":"A breach of trust",
    words:(again?"I let myself believe things would change. I should have known better.":
      kind==="promise"?"You gave me your word. I thought that meant something.":"I was counting on you to look after us.")+
      " Trust "+score+(reopened&&last?". I remember day "+last.day+".":".")};
  return m;
}

export function compensation(h:Hero,gold:number,breaches:number) {
  if (h.motivation==="comrades" || (breaches>=2 && h.motivation!=="gold")) return null;
  const base=20+10*(h.level-1)+15*(breaches-1);
  return base+Math.floor(Math.max(0,gold)/100)*(h.motivation==="gold"?15:10);
}

/** What two heroes have been through together: trips home, rescues, a revival. */
export const ordeals=(b:Bond)=>b.returns+3*b.rescues+(b.revived?3:0);

/** What a hero says on leaving over a broken promise. */
export const resignWords=(h:Hero)=>
  voice(h,"I gave you every chance. I can’t stay.","We had a deal. I’m done.","Find someone else to take your orders.");

export function farewell(t:TownState,leaver:Hero,dismissed=false) {
  const notices=t.companions.farewells??=[];
  let voice:Farewell|undefined;
  let strongest=0;
  const affected:string[]=[];
  for(const h of t.roster) {
    const b=t.companions.bonds[h.id]?.find(x=>x.id===leaver.id);
    if(!b || (b.returns<3 && !b.rescues && !b.revived)) continue;
    affected.push(h.name);
    const memory=b.revived ? leaver.name+" got me back on my feet on floor "+b.revived.floor+"." :
      b.rescues ? leaver.name+" helped bring me home." :
      "I came back through that gate with "+leaver.name+" "+b.returns+" times.";
    const response=dismissed ? "You sent them away. Am I next?" :
      h.alignment==="evil" ? "That was someone I could use. You let them walk." :
      h.alignment==="good" ? "I wish you’d found a way to keep them here." :
      "If they can walk away from this guild, so can I.";
    rememberMaster(t,h.id,-1,leaver.name+(dismissed?" was dismissed":" quit the guild"));
    const strength=ordeals(b);
    if(strength>strongest){
      strongest=strength;
      voice={day:t.day,who:h.id,friend:leaver.id,text:memory+" "+response};
    }
  }
  if(!dismissed) {
    const broken=t.companions.requests.find(q=>q.who===leaver.id && q.state==="expired" && q.answered===t.day && q.mayLeave);
    const service=t.records[leaver.id];
    const words=broken ? resignWords(leaver) : "I’ve got nothing left to give this place.";
    const card:ExitCard={day:t.day,hero:structuredClone(leaver),words,
      reason:broken?"Broken promise to travel with "+broken.name+(broken.target?" to floor "+broken.target+" or deeper":""):"Morale reached zero",
      gear:Object.values(leaver.equipment).filter((x):x is string=>!!x),affected,
      closest:voice && t.roster.find(h=>h.id===voice.who)?.name,joined:service?.joined,trips:service?.trips??0};
    // Never evict an unanswered invitation or a crew still due back.
    const exits=[...(t.companions.exits??[]),card];
    t.companions.exits=exits.filter((e,i)=>i>=exits.length-16||e.letter!=="closed"&&e.letter!=="rejoined");
  }
  if(voice) t.companions.farewells=[...notices,voice].slice(-16);
}

export function onTownDuty(t:TownState,h:Hero){
  return Object.values(t.posts).some(ids=>ids.includes(h.id))||
    t.research.desks.some(d=>d.hero===h.id)||Object.values(t.workshops).some(w=>w.workers.includes(h.id));
}
export function passedOver(t:TownState,h:Hero) {
  const m=opinionOfMaster(t,h.id);
  const duty=onTownDuty(t,h);
  if(duty){
    m.overlooked=0;
    const key="duty/"+h.id;
    if(t.day-(t.sceneCounts?.[key]??-30)>=20){
      (t.sceneCounts??={})[key]=t.day;
      news(t,h.name+" · "+(h.motivation==="glory"?"I’ll cover this shift. Save me a place on the next big push.":
        h.motivation==="knowledge"?"I can learn plenty up here. Bring me a sample next time.":"I’ve got work here. You get them back safe."),"story");
    }
    return;
  }
  if (++m.overlooked!==5) return;
  rememberMaster(t,h.id,-1,"Passed over for five expeditions while fit");
  news(t,h.name+" feels overlooked after five expeditions at home. Trust in you fell by one.","bad");
}

// Only count a real opportunity for a fit hero left in town.
export function opportunity(t:TownState,h:Hero){
  const m=opinion(t,h.id), need=t.stories?.need;
  const o=t.orders;
  // Older campaigns can still show recent service in the public reports.
  const home=m.homeOn??t.trips.slice().reverse().find(r=>!r.account && r.back!==undefined &&
    r.party.some(member=>member.id===h.id))?.back;
  return !h.untrained && h.hp>0 && !o.mission && !o.objective && !o.rescue &&
    !(need?.who===h.id && need.kind==="rest") &&
    ![t.personal?.need,t.personal?.following].some(q=>q?.id===h.id) &&
    !(m.score<=-3 && o.targetFloor>=3) && m.lastMiss!==t.day &&
    t.day-(home??t.records[h.id]?.joined??0)>=10;
}

export function recordService(t:TownState,id:string,safe:boolean,depth:number){
  const m=opinionOfMaster(t,id);
  m.homeOn=t.day;
  m.overlooked=0;
  if(!safe || depth<2)return;
  if(m.leavingOn&&m.score<=-15)rememberMaster(t,id,3,"Came back safely together after giving notice");
  m.safeReturns=Math.min(5,(m.safeReturns??0)+1);
  if(m.safeReturns===5 && t.day-(m.lastCredit??-20)>=20){
    m.safeReturns=0;
    m.lastCredit=t.day;
    if(m.score<3)rememberMaster(t,id,1,"Five safe expeditions beyond the Diggings");
  }
}

export function grievance(t:TownState,id:string){
  const h=t.roster.find(x=>x.id===id);
  return t.civilianLosses?.find(l=>l.fate==="taken"&&!l.rescued&&l.person.connections.includes(id)
    && t.day-l.day>=14 && (h?.alignment==="good"||h?.motivation==="comrades"));
}

export function deepOrder(t:TownState){
  return !t.orders.rescue && t.orders.mission!=="rescue" && t.orders.mission!=="recover" && t.orders.targetFloor>=3;
}
export function refuses(t:TownState,id:string){
  const m=opinion(t,id);
  return t.party.includes(id)&&deepOrder(t)&&m.score<=-3&&(!m.advance||(m.paidDepth??Infinity)<t.orders.targetFloor);
}
export function advancePrice(t:TownState,id:string){
  const h=t.roster.find(x=>x.id===id);
  const rate=h?.motivation==="gold"?20:h?.motivation==="comrades"?40:30;
  const m=opinion(t,id);
  if(m.advance && m.paidDepth!==undefined)return Math.max(0,t.orders.targetFloor-m.paidDepth)*25;
  return 25+Math.min(8,Math.max(0,-m.score-3))*rate+Math.max(0,t.orders.targetFloor-3)*25;
}
export function negotiate(town:TownState,id:string){
  const price=advancePrice(town,id);
  if(grievance(town,id)||!refuses(town,id)||town.gold<price)return town;
  const t=edit(town);
  book(t,"advances",-price);
  opinionOfMaster(t,id).advance=true;
  opinionOfMaster(t,id).paidDepth=t.orders.targetFloor;
  news(t,"Paid "+price+" gold for one deep trip with "+t.roster.find(h=>h.id===id)?.name+".","story");
  return t;
}
