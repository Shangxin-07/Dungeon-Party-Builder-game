import {connect,revisit,pageant,type Visit,type Connection} from "./people";
import {household,markKin,syncFamilies} from "./origins";
import { preoccupied } from "./mood";
import {episodes,line,request,draw,origins} from "./episodes";
import {note} from "../chronicle";
import type {Hero} from "../hero";
import type {Index} from "../library";
import {nudgeMorale} from "../morale";
import {temperament} from "../temperament";
import {tidyWork} from "./leaving";
import {edit,news,roll} from "./internal";
import {awaySet,readyAtHome,rosterSize} from "./read";
import {betray,opinion,peakTrust,rememberMaster,type ExitCard} from "./loyalty";
import type {TownState} from "./state";
import {voice} from "./voice";
import {wordSpreads} from "./leadership";

export const trips={
  family:{name:"Visit home",days:3},
  pastime:{name:"Personal day",days:1},
  friend:{name:"Help a friend",days:2},
  exam:{name:"Sit an exam",days:4}
};
export type Purpose=keyof typeof trips;
export type Need=Connection & {id:string;kind:Purpose;scene?:number;phrasing?:number;due:number;later:number;next:number;relative?:string};
export type Leave=Connection & {id:string;kind:Purpose;scene?:number;back:number;asked:boolean;returns?:boolean;chance?:number;relative?:string};
export type Personal={
  away:Leave[];need?:Need;next:number;serial:number;
  lastEmergency?:number;nextFamilySlot?:number;
  requests?:Record<string,Visit[]>;
  visits:Record<string,Partial<Record<Purpose,number>>>;
  goodbyes?: Record<string,string[]>;
  bereaved:Record<string,string[]>;
  care:number;
  events:{id:string;day:number;title:string;words:string;major:boolean}[];
};
function ledger(t:TownState):Personal {
  return t.personal??={away:[],next:t.day,serial:0,visits:{},bereaved:{},care:0,events:[]};
}
// A separate calendar avoids moving the expedition random stream.
function nextRequest(t:TownState){
  const intervals=[3,4,5,6,7,9,10,11,13,16];
  return t.day+intervals[draw(t,"request-spacing",intervals.length)]!;
}
function closeRequest(p:Personal,id:string,outcome:"granted"|"missed"|"left"){
  const entry=p.requests?.[id]?.at(-1);
  if(entry&&!entry.outcome)entry.outcome=outcome;
}
function speak(t:TownState,h:Hero,title:string,words:string,major=false) {
  const p=ledger(t);
  note(t,h.id,words,major);
  p.events=[{id:h.id,day:t.day,title,words,major},...p.events].slice(0,32);
  news(t,h.name+" · "+words,major?"bad":"story");
}
export function culture(t:TownState){
  const score=(t.personal?.care??0)+(t.leadership?.score??0);
  return score>=3?"Look after our own":score<=-3?"Orders above all":"Finding our feet";
}
export function needWords(h:Hero,q:Need) {
  const ask=line(q,0)+" "+(q.kind==="family"?voice(h,"Please find someone to take my watch.","I need to leave as soon as I can.","Don’t make me bloody beg."):request(h,q.phrasing??(q.scene??0)%5));
  return (q.later?"I’ve asked before. ":"")+ask+" Leave by day "+q.due+
    (q.kind==="family"?" or I’ll miss my last goodbye.":" or I’ll miss my chance.")+
    " Away "+trips[q.kind].days+(trips[q.kind].days===1?" day.":" days.");
}
export function blocked(t:TownState,h:Hero,kind:Purpose){
  if(t.camp||h.untrained||!readyAtHome(h,awaySet(t)))return "Needs to be fit and home";
  const q=t.personal?.need;
  if(q?.id===h.id)return q.kind===kind?undefined:"Answer the current request first";
  if(kind==="exam"&&fullyQualified(t,h))return "All qualifications earned";
  const last=t.personal?.visits[h.id]?.[kind];
  const wait=kind==="family"?60:24;
  if(last!==undefined&&t.day-last<wait)return "Available day "+(last+wait);
  if(t.companions.requests.some(r=>r.who===h.id&&r.state==="apart"&&!r.answered))return "Resolve the broken promise first";
}
export function grant(town:TownState,id:string,kind:Purpose){
  const h=town.roster.find(x=>x.id===id);
  if(!h||blocked(town,h,kind))return town;
  const t=edit(town),p=ledger(t),q=p.need?.id===id?p.need:undefined;
  const back=t.day+trips[kind].days;
  const scene=q?q.scene??0:nextScene(t,h,kind);
  const visit:Leave={id,kind,back,asked:!!q,relative:q?.relative,scene,person:q?.person,parentName:q?.parentName,encore:q?.encore};
  connect(t,id,visit);
  p.away.push(visit);
  (p.visits[id]??={})[kind]=t.day;
  if(q){closeRequest(p,id,"granted");delete p.need;p.next=nextRequest(t);}
  t.party=t.party.filter(x=>x!==id);
  if(t.leader===id)delete t.leader;
  news(t,h.name+" · "+trips[kind].name+". Back on day "+back+".","story");
  return t;
}
export function defer(town:TownState,id:string) {
  const q=town.personal?.need;
  if(!q||q.id!==id||q.next>town.day||q.due<=town.day)return town;
  const t=edit(town),r=t.personal!.need!;
  r.next=t.day+1;
  r.later++;
  const entry=t.personal!.requests?.[id]?.at(-1);
  if(entry&&!entry.outcome)entry.deferred=r.later;
  news(t,"Asked "+t.roster.find(x=>x.id===id)?.name+" to wait. Last day to leave · "+r.due+".","bad");
  return t;
}

function returnFromLeave(ix:Index,t:TownState,h:Hero,r:Leave){
  const p=ledger(t);
  const record=t.records[h.id];
  const quiet=r.kind==="family"&&!r.relative;
  const words=quiet?"For three mornings I woke up to the smell of bread instead of lamp oil.":line(r,1);
  const entry=r.asked?p.requests?.[h.id]?.at(-1):undefined;
  if(entry){entry.returned=t.day;entry.report=words;}
  if(record&&!quiet){
    if(r.kind==="exam"&&!record.qualifications?.includes(r.scene??0))
      (record.qualifications??=[]).push(r.scene??0);
    (record.letters??=[]).push({due:t.day+6,words:line(r,3),requestDay:entry?.day});
  }
  nudgeMorale(ix,h,4,trips[r.kind].name,t.day);
  if(!r.asked)rememberMaster(t,h.id,1,"Gave me time without being asked · "+trips[r.kind].name);
  p.care=Math.min(6,p.care+1);
  speak(t,h,"Back from leave",words+(r.asked?"":" +1 trust."));
}

function miss(ix:Index,t:TownState,h:Hero,q:Need) {
  const p=ledger(t),death=q.kind==="family";
  closeRequest(p,h.id,"missed");
  const cost=death?8:3;
  const reason=death?"Missed my "+q.relative+"’s last days":q.kind==="friend"?"Let my friend down":q.kind==="pastime"?"Missed my day out":"Missed the examination";
  const m=betray(t,h.id,"leave",cost,reason);
  delete m.heard;
  p.care=Math.max(-6,p.care-(death?3:1));
  (t.sceneCounts??={})["rest/"+h.id]=t.day;
  if(death)(p.visits[h.id]??={}).family=t.day;
  if(death)markKin(t,h.id,q.relative!,"deceased");
  if(death)(p.bereaved[h.id]??=[]).push(q.relative!);
  const words=death?voice(h,
    "Look, I know it’s not your fault. I just… wish there’d been some way to sit with my "+q.relative+" one last time.",
    "My "+q.relative+" died yesterday. I kept telling them I’d be there. I believed you’d let me go.",
    "You piece of shit. I even asked nicely. My "+q.relative+" died while you kept me here. I didn’t get to say goodbye."):
    line(q,2);
  const entry=p.requests?.[h.id]?.at(-1);
  if(entry)entry.report=words;
  nudgeMorale(ix,h,death?-10:-4,reason,t.day);
  wordSpreads(t,h.id,death?-2:-1,h.name+" · "+reason);
  speak(t,h,death?"A letter edged in black":"Too late",words+" Trust in you "+m.score+".",true);
  delete p.need;
  p.next=nextRequest(t);
}

export function returnChance(t:TownState,id:string){
  return Math.min(95,50+5*peakTrust(opinion(t,id)));
}
function leaveWithoutAsking(t:TownState,h:Hero,q:Need) {
  const p=ledger(t);
  const back=t.day+trips.family.days;
  closeRequest(p,h.id,"left");
  const chance=returnChance(t,h.id);
  p.away.push({id:h.id,kind:"family",person:q.person,back,asked:true,scene:q.scene,relative:q.relative,chance,returns:roll(t,rng=>rng.next()*100<chance)});
  t.party=t.party.filter(id=>id!==h.id);
  if(t.leader===h.id)delete t.leader;
  (p.visits[h.id]??={}).family=t.day;
  delete p.need;
  p.next=nextRequest(t);
  speak(t,h,"An empty bunk",voice(h,"Please forgive me. I couldn’t risk being told to wait.",
    "I’ve gone home. I wasn’t going to ask permission this time.","I know what your word is worth. Don’t follow me.")+
    " My "+q.relative+" is dying. · Expect word by day "+back+". Chance of returning · "+returnChance(t,h.id)+"% based on peak trust.",true);
}

function relatives(t:TownState,h:Hero){
  const f=household(t,h.id)!;
  return Object.keys(f.kin).filter(role=>f.kin[role]!.state==="alive"&&
    (f.members.length===1||!["brother","sister"].includes(role)));
}

const fullyQualified=(t:TownState,h:Hero)=>(t.records[h.id]?.qualifications?.length??0)>=episodes.exam.length;
function nextScene(t:TownState,h:Hero,kind:Purpose){
  const size=episodes[kind].length;
  const done=t.records[h.id]?.qualifications??[];
  const counts=t.sceneCounts??={};
  if(kind==="pastime"){
    const at=origins.indexOf(h.backstory);
    if(at>=0&&!counts["origin-day/"+at]){
      counts["origin-day/"+at]=1;
      return at;
    }
    const shared=origins.length+draw(t,"leave-pastime",size-origins.length);
    if(shared===pageant&&t.personal?.requests?.[h.id]?.some(v=>v.kind==="pastime"&&v.scene===pageant))return shared+1;
    return shared;
  }
  const index=draw(t,"leave-"+kind,size);
  if(kind!=="exam")return index;
  for(let i=0;i<size;i++)if(!done.includes((index+i)%size))return (index+i)%size;
  return index;
}

export function leaveDay(ix:Index,t:TownState,quit:(h:Hero)=>void){
  if(t.camp||t.closed)return;
  syncFamilies(ix,t);
  const p=ledger(t);
  for(const r of p.away.filter(x=>x.back<=t.day)){
    const h=t.roster.find(x=>x.id===r.id);
    if(!h)continue;
    (t.sceneCounts??={})["rest/"+h.id]=t.day;
    if(r.relative)markKin(t,h.id,r.relative,"farewell");
    if(r.relative) ((p.goodbyes??={})[h.id]??=[]).push(r.relative);
    if(r.returns!==undefined){
      const entry=p.requests?.[r.id]?.at(-1);
      if(entry){entry.report=r.returns?"Came back on my own terms.":"Stayed with family.";if(r.returns)entry.returned=t.day;}
    }
    if(r.returns===false){
      quit(h);
      tidyWork(t);
      const card=t.companions.exits?.at(-1);
      if(card&&card.hero.id===h.id){
        card.reason="Stayed with family after leaving without notice";
        card.words=voice(h,"My family needs me here. Please give my love to the others.",
          "I’m staying home. You can give my bunk to someone else.","I’m done waiting for permission to live my own life.");
        card.letter="closed";
        news(t,h.name+" · "+card.words,"story");
      }
    }else if(r.returns===true){
      speak(t,h,"Back on my own terms",voice(h,"I’m glad I went. I came back for the others.",
        "I made it in time. Next time I won’t ask either.","I’m here for the crew. You and I are still squarely at odds."));
    }else returnFromLeave(ix,t,h,r);
  }
  p.away=p.away.filter(x=>x.back>t.day);
  const away=awaySet(t);
  for(const h of t.roster){
    const letters=t.records[h.id]?.letters;
    if(letters?.length&&letters[0]!.due<=t.day&&readyAtHome(h,away)&&!preoccupied(t,h))
    {
      const letter=letters.shift()!;
      const entry=p.requests?.[h.id]?.find(v=>v.day===letter.requestDay);
      if(entry)entry.letter=letter.words;
      speak(t,h,"A few days later",letter.words);
    }
  }
  const q=p.need;
  if(q){
    const h=t.roster.find(x=>x.id===q.id);
    if(!h){
      const entry=p.requests?.[q.id]?.at(-1);
      if(entry&&!entry.outcome)entry.outcome="cancelled";
      if(q.relative)markKin(t,q.id,q.relative,"farewell");
      delete p.need;p.next=t.day+5;
    }
    else if(h.injuries.length||h.condition!=="ok")q.due++;
    else if(t.day>q.due)miss(ix,t,h,q);
    else if(q.due===t.day)news(t,h.name+" · Last day for leave. "+needWords(h,q),"bad");
  }
  if(!p.need&&t.day>=p.next){
    // Store the opening choice across mornings with no eligible speaker.
    const opening = ["family","friend","exam","friend","pastime"] as const;
    // Store a future opportunity, so waiting a day or reloading cannot reroll it.
    if(p.serial>0)p.nextFamilySlot??=Math.max(5,p.serial)+draw(t,"family-window",9);
    const ordinary = ["friend","exam","pastime"] as const;
    const lastEmergency=Math.max(p.lastEmergency??-100,...(t.families??[]).flatMap(f=>
      Object.values(f.kin).map(k=>k.state==="alive"||k.state==="missing"?-100:k.day??-100)));
    const recent=(id:string)=>p.requests?.[id]?.at(-1)?.day??-100;
    const debut=p.serial===0&&t.day<25?ordinary[(t.sceneCounts??={})["opening-kind"]??=draw(t,"opening",ordinary.length)]:undefined;
    const first=debut??opening[p.serial]??(p.serial>=p.nextFamilySlot!?"family":"friend");
    const start=p.serial>4&&first!=="family" ? (t.sceneCounts?.["ordinary-next"]??0) : -1;
    const order:Purpose[]=start<0 ? [first,...ordinary.filter(k=>k!==first)] :
      ordinary.map((_,i)=>ordinary[(start+i)%ordinary.length]!);
    for(const kind of order){
      if(kind==="family" && (t.day<25||t.day-lastEmergency<45))continue;
      const eligible=t.roster.filter(h=>readyAtHome(h,away)&&!h.untrained&&!h.porter&&!preoccupied(t,h)&&
        t.day-(t.sceneCounts?.["rest/"+h.id]??-12)>=12&&t.day-(p.visits[h.id]?.[kind]??-100)>=(kind==="family"?60:24)&&(t.records[h.id]?.trips??0)>=3&&
        (kind!=="exam"||!fullyQualified(t,h))&&(kind!=="family"||(relatives(t,h).length>0&&household(t,h.id)!.members.every(id=>
          t.day-(p.visits[id]?.family??-100)>=90&&t.day-(t.sceneCounts?.["quiet/"+id]??-100)>=90))));
      const oldest=Math.min(...eligible.map(h=>recent(h.id)));
      const waiting=eligible.filter(h=>recent(h.id)===oldest);
      const h=waiting.length?waiting[p.serial%waiting.length]:undefined;
      if(h){
        const kin=relatives(t,h);
        const relative=kind==="family"?kin[p.serial%kin.length]:undefined;
        if(relative){p.lastEmergency=t.day;markKin(t,h.id,relative,"dying");}
        const history=(p.requests??={})[h.id]??=[];
        const follow=kind==="pastime"?revisit(history,t.day):undefined;
        p.need={id:h.id,kind,scene:follow?pageant:nextScene(t,h,kind),...follow,
          phrasing:kind==="family"?undefined:draw(t,"leave-words/"+h.alignment,5),relative,due:t.day+4,next:t.day,later:0};
        connect(t,h.id,p.need);
        const {person,parentName,encore,scene}=p.need;
        history.push({day:t.day,kind,scene:scene!,relative,person,parentName,encore});
        if(kind!=="family")
          (t.sceneCounts??={})["ordinary-next"]=(ordinary.indexOf(kind)+1+draw(t,"ordinary-order",6)%2)%ordinary.length;
        if(first==="family"||p.serial===0)p.nextFamilySlot=p.serial+5+draw(t,"family-window",9);
        p.serial=p.serial===0&&kind!=="family"?5:p.serial+1;
        if(kind!=="family"||opinion(t,h.id).score> -5)news(t,h.name+" · "+needWords(h,p.need),"story");
        break;
      }
    }
  }
  if(p.need?.kind==="family") {
    const h=t.roster.find(x=>x.id===p.need!.id);
    if(h&&readyAtHome(h,away)&&opinion(t,h.id).score<=-5)leaveWithoutAsking(t,h,p.need);
  }
  for(const card of t.companions.exits??[]){
    if(card.letter||t.day-card.day<7||t.roster.some(x=>x.id===card.hero.id))continue;
    card.letter=culture(t)==="Orders above all"?"rival":"return";
    news(t,"A letter from "+card.hero.name+" · "+letterWords(card),"story");
  }
  for(const h of t.roster){
    if(p.away.some(r=>r.id===h.id)||away.has(h.id))continue;
    reconcileTrust(t,h);
    const m=opinion(t,h.id),last=m.history[0];
    if(!last||last.day!==t.day-2||Math.abs(m.score)<3)continue;
    if(p.need?.id===h.id||preoccupied(t,h))continue;
    const key="trust/"+h.id;
    if(t.day-(t.sceneCounts?.[key]??-20)<14)continue;
    (t.sceneCounts??={})[key]=t.day;
    const i=draw(t,"trust/"+h.alignment+(m.score>0?"+":"-"),5);
    const words=m.score>=3?voice(h,
      ["You made time for me. I’d like to do the same for someone else.","I’ll take the next hard watch.","A new hand was scared. I told them about you.","You listen even when I stumble over the words.","I’m glad I chose this place."][i]!,
      ["I tell new hands they can count on you.","Your word’s worth a signed contract.","I’ve stopped checking the roster twice.","I put your name down as a reference.","I’d renew my contract today."][i]!,
      ["I’ve worked for worse. I’d follow you down there.","Damn it. I actually trust you.","Nobody gets to slag you off while I’m here.","I turned down better pay. Don’t get smug.","You’ve earned a favour. One."][i]!):
      voice(h,["I still want to believe you mean well.","I wish you’d ask us first.","You’re making it hard to reassure the others.","I used to feel safe here.","Please give me a reason to stay."][i]!,
        ["I want our agreements in writing.","I keep my own tally now.","I’ve stopped unpacking.","I’m making other arrangements.","I’ll check with the crew first."][i]!,
        ["I take your gold. Don’t mistake that for loyalty.","Keep your bloody promises.","Try that again and I walk.","My patience is worth more than this.","You’re running out of chances."][i]!);
    speak(t,h,"What I think of you",words);
  }
}

export function letterWords(card:ExitCard){
  return card.letter==="rival"?voice(card.hero,"The guild across the river gave me a bed. I hope the others are well.",
    "I signed on across the river. They keep their word here.","Your rivals just hired me. Thanks for the introduction."):
    voice(card.hero,"I miss the people at our table. Would you save me a seat?",
      "I’d consider coming back. We’d have to rebuild trust.","My new captain is worse than you. Still got my bunk?");
}
export function answerLetter(ix:Index,town:TownState,id:string,day:number,invite:boolean){
  const t=edit(town),card=t.companions.exits?.find(x=>x.hero.id===id&&x.day===day);
  if(!card||card.letter!=="return"&&card.letter!=="rival")return town;
  if(!invite){card.letter="closed";return t;}
  if(card.letter!=="return"||t.roster.length>=rosterSize(ix,t)||t.roster.some(x=>x.id===id))return town;
  const h=structuredClone(card.hero);
  h.pack=[]; // These supplies went back to stores on resignation.
  h.morale=Math.max(40,h.morale);
  t.roster.push(h);
  card.letter="rejoined";
  note(t,h.id,"I came back to the guild.");
  news(t,h.name+" returned to the guild. Their memories and trust remain.","story");
  return t;
}

export function thoughts(t:TownState,h:Hero) {
  const m=opinion(t,h.id),relative=t.personal?.bereaved[h.id]?.at(-1);
  if(relative&&m.score<0)return voice(h,
    "I still think about that last letter from my "+relative+". I wish you’d let me go.",
    "When you say ‘tomorrow’, I remember my "+relative+". We ran out of tomorrows.",
    "My "+relative+" is dead. Don’t ask me to smile when you walk in.");
  if(m.score<=-5)return voice(h,"I’d go to the others before I came to you now.",
    "I won’t risk asking you if something happens at home.","If my family needs me, I’m going. Try and stop me.");
  if(m.score<0)return voice(h,"I want to trust you again. Give me a reason.",
    "I check the orders twice when you give your word.","Save the speech. I know what your promises cost.");
  if(m.score>=3)return voice(h,"You gave me a reason to stay. I tell the new hands that.",
    "When you say you’ll look after us, I believe you.","Anyone gives you trouble, send them my way.");
  if((m.minimum??0)<0)return voice(h,"I’m glad we’re talking again. Let’s take it slowly.",
    "We’re square. I still remember how we got here.","I’ll give you another chance. One.");
  return voice(h,"I’m hoping we can do some good here.","I’m still getting the measure of you.",
    "Keep me paid and we’ll get along.");
}

export function reconcileTrust(t:TownState,h:Hero){
  const m=opinion(t,h.id);
  if(!m.lows||m.score<3||!m.history.length||m.history[0]!.amount<=0)return;
  const days=temperament(h).name==="Cautious"?7:temperament(h).name==="Sociable"?2:4;
  for(const key of Object.keys(m.lows) as (keyof typeof m.lows)[]){
    const hurt=m.lastBetrayal?.[key];
    if(!hurt||t.day-hurt.day<days||hurt.reconciled||m.history[0]!.day<=hurt.day)continue;
    hurt.reconciled=true;
    m.lows[key]=Math.min(0,m.lows[key]!+1);
    speak(t,h,"A second chance",voice(h,"It took time, but I’m glad I stayed.",
      "I remember day "+hurt.day+". I remember what you’ve done since then, too.",
      "I’m giving you one more chance. Don’t waste it.")+" That wound has eased by one.");
    break;
  }
}
