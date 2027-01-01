import {finishService,returnBlock,rivalReason,rivalWords,signWithRival} from "./rivalService";
import {rememberGraduation} from "./generations";
import {child,childLetter,updateCare} from "./childCare";
import {seeCivilian} from "./social";
import {availableContact,planTitle,recordPlan} from "./lifePlans";
import { rememberLineup } from "./lineup";
import {aftermath,finishRecovery} from "./aftermath";
import {followRequest} from "./followUps";
import {active,closeRequest,openVisit} from "./visitHistory";
import {schedule,nextScene,fullyQualified} from "./leaveCalendar";
import type {Visit,Connection} from "./people";
import {rememberFamily} from "./familyLoss";
import {takeLine,takePath} from "./variation";
import {household,markKin,syncFamilies} from "./origins";
import { preoccupied } from "./mood";
import {line,request,draw} from "./episodes";
import {note} from "../chronicle";
import type {Hero} from "../hero";
import type {Index} from "../library";
import {nudgeMorale} from "../morale";
import {temperament} from "../temperament";
import {tidyWork} from "./leaving";
import {edit,news,roll} from "./internal";
import {awaySet,readyAtHome} from "./read";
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
export type Leave=Connection & {id:string;kind:Purpose;scene?:number;back:number;requestDay?:number;asked:boolean;returns?:boolean;chance?:number;relative?:string};
export type Personal={
  away:Leave[];need?:Need;following?:Need;lastFollow?:number;next:number;serial:number;
  lastEmergency?:number;nextFamilySlot?:number;
  requests?:Record<string,Visit[]>;
  visits:Record<string,Partial<Record<Purpose,number>>>;
  goodbyes?: Record<string,string[]>;
  bereaved:Record<string,string[]>;
  care:number;
  events:{id:string;day:number;title:string;words:string;major:boolean}[];
};
export function pendingLeave(t:TownState):Need[]{
  return [t.personal?.need,t.personal?.following].filter((q):q is Need=>!!q);
}
function clearNeed(t:TownState,p:Personal,q:Need,cancelled=false){
  if(p.following===q)delete p.following;
  else if(p.need===q){delete p.need;p.next=cancelled?t.day+5:nextRequest(t);}
}
function ledger(t:TownState):Personal {
  return t.personal??={away:[],next:t.day,serial:0,visits:{},bereaved:{},care:0,events:[]};
}
// A separate calendar avoids moving the expedition random stream.
function nextRequest(t:TownState){
  const intervals=t.day>90?[6,7,8,9,10,11,12,13,15,16]:[3,4,5,6,7,9,10,11,13,16];
  return t.day+intervals[draw(t,"request-spacing",intervals.length)]!;
}
function speak(t:TownState,h:Hero,title:string,words:string,major=false,permanent=major,routine?:"leave") {
  const p=ledger(t);
  note(t,h.id,words,permanent);
  p.events=[{id:h.id,day:t.day,title,words,major},...p.events].slice(0,32);
  news(t,h.name+" · "+words,major?"bad":"story",routine);
}
export function culture(t:TownState){
  const score=(t.personal?.care??0)+(t.leadership?.score??0);
  return score>=3?"Look after our own":score<=-3?"Orders above all":"Finding our feet";
}
export function leaveDays(t:TownState|undefined,q:Need){
  if(q.recovery)return 1;
  if(q.plan&&q.personId&&t){
    const home=t.people?.[q.personId]?.life?.home;
    return home&&t.homes?.[home]?.local===false?2:1;
  }
  const home=q.personId&&t?.people?.[q.personId]?.life?.home;
  if(home&&t?.homes?.[home]?.local&&(q.kind==="family"||q.kind==="friend"))return 1;
  return trips[q.kind].days;
}

export function needWords(h:Hero,q:Need,t?:TownState) {
  const days=leaveDays(t,q);
  if(q.recovery)return q.recovery.ask+" One day off. Leave by day "+q.due+".";
  const ask=line(q,0,t)+" "+(q.kind==="family"?voice(h,"Please find someone to take my watch.","I need to leave as soon as I can.","Don’t make me bloody beg."):request(h,q.phrasing??(q.scene??0)%5));
  return (q.later?"I’ve asked before. ":"")+ask+" Leave by day "+q.due+
    (q.kind==="family"?" or I’ll miss my last goodbye.":" or I’ll miss my chance.")+
    (days<trips[q.kind].days||q.plan&&days===1?" In town · one day off.":" Away "+days+(days===1?" day.":" days."));
}
export function blocked(t:TownState,h:Hero,kind:Purpose){
  const away=awaySet(t);
  if(t.camp||h.untrained||!readyAtHome(h,away))return "Needs to be fit and home";
  const q=pendingLeave(t).find(x=>x.id===h.id);
  if(q){
    if(q.kind!==kind)return "Answer the current request first";
    const person=q.personId?t.people?.[q.personId]:undefined;
    if(person?.joined&&child(person)&&away.has(person.id))return "Waiting for "+person.name+" to come home.";
    return;
  }
  if(kind==="exam"&&fullyQualified(t,h))return "All qualifications earned";
  const last=t.personal?.visits[h.id]?.[kind];
  const wait=kind==="family"?60:24;
  if(last!==undefined&&t.day-last<wait)return "Available day "+(last+wait);
  if(t.companions.requests.some(r=>r.who===h.id&&r.state==="apart"&&!r.answered))return "Resolve the broken promise first";
}
function depart(t:TownState,p:Personal,h:Hero,kind:Purpose,q?:Need,chance?:number){
  const id=h.id;
  const back=t.day+(q?leaveDays(t,q):trips[kind].days);
  const scene=q?q.scene??0:nextScene(t,h,kind);
  const visit:Leave={id,kind,back,plan:q?.plan,recovery:q?.recovery,asked:!!q,path:q?.path,reprise:q?.reprise,alternate:q?.alternate,relative:q?.relative,scene,storyId:q?.storyId,personId:q?.personId,encore:q?.encore,follow:q?.follow};
  if(!q)openVisit(t,p,visit,true);
  if(chance!==undefined){
    visit.chance=chance;
    visit.returns=roll(t,rng=>rng.next()*100<chance);
  }
  const entry=closeRequest(p,id,chance===undefined?"granted":"left");
  if(entry)visit.requestDay=entry.day;
  p.away.push(visit);
  (p.visits[id]??={})[kind]=t.day;
  if(q)clearNeed(t,p,q);
  if(t.party.includes(id)) rememberLineup(t);
  t.party=t.party.filter(x=>x!==id);
  if(t.restoreCrew) t.restoreCrew.selected=t.restoreCrew.selected.filter(x=>x!==id);
  if(t.leader===id)delete t.leader;
  if(t.deputy===id)delete t.deputy;
  return back;
}
export function grant(town:TownState,id:string,kind:Purpose){
  const h=town.roster.find(x=>x.id===id);
  if(!h||blocked(town,h,kind))return town;
  const t=edit(town),p=ledger(t),q=pendingLeave(t).find(x=>x.id===id);
  const back=depart(t,p,h,kind,q);
  news(t,h.name+" · "+trips[kind].name+". Back on day "+back+".","story");
  return t;
}
export function defer(town:TownState,id:string) {
  const q=pendingLeave(town).find(x=>x.id===id);
  if(!q||q.id!==id||q.next>town.day||q.due<=town.day)return town;
  const t=edit(town),r=pendingLeave(t).find(x=>x.id===id)!;
  r.next=t.day+1;
  r.later++;
  const entry=active(t.personal!,id);
  if(entry&&!entry.outcome)entry.deferred=r.later;
  news(t,"Asked "+t.roster.find(x=>x.id===id)?.name+" to wait. Last day to leave · "+r.due+".","bad");
  return t;
}

function returnFromLeave(ix:Index,t:TownState,h:Hero,r:Leave){
  const p=ledger(t);
  const record=t.records[h.id];
  const quiet=r.kind==="family"&&!r.relative;
  if(r.recovery)finishRecovery(t,h.id,r.recovery,true);
  let words=r.recovery?.home ?? (quiet?"For three mornings I woke up to the smell of bread instead of lamp oil.":line(r,1,t));
  const entry=r.requestDay!==undefined?p.requests?.[h.id]?.find(v=>v.day===r.requestDay):r.asked?active(p,h.id):undefined;
  if(entry){
    if(entry.deferred&&entry.storyId==="pageant-tree"){
      if(entry.follow?.event==="graduation")words+=" They kept a seat for me while I waited for leave.";
      else if(!entry.encore&&!entry.follow)words+=" The ticket was soft at the folds by the time you said yes.";
    }
    entry.returned=t.day;
    entry.report=words;
    rememberGraduation(t,entry);
  }
  if(record&&!quiet&&!r.recovery){
    if(r.kind==="exam"&&!record.qualifications?.includes(r.scene??0))
      (record.qualifications??=[]).push(r.scene??0);
    (record.letters??=[]).push({due:t.day+6,words:line(r,3,t),requestDay:entry?.day});
  }
  if(r.personId&&(r.plan||r.kind==="friend")&&availableContact(t,r.personId))
    seeCivilian(t,h,r.personId,r.plan?planTitle(r.plan):"helping a friend");
  if(r.plan&&r.personId){
    const person=t.people![r.personId]!;
    recordPlan(person,r.plan,t.day,true);
    rememberMaster(t,h.id,1,planTitle(r.plan)+" with "+person.name);
  }
  nudgeMorale(ix,h,4,trips[r.kind].name,t.day);
  if(!r.asked)rememberMaster(t,h.id,1,"Gave me time without being asked · "+trips[r.kind].name);
  p.care=Math.min(6,p.care+1);
  speak(t,h,"Back from leave",words+(r.asked?"":" +1 trust."),false,!!r.plan);
}

function miss(ix:Index,t:TownState,h:Hero,q:Need) {
  const p=ledger(t),death=q.kind==="family";
  const entry=closeRequest(p,h.id,"missed");
  if(q.recovery){
    finishRecovery(t,h.id,q.recovery,false);
    if(entry)entry.report=q.recovery.missed;
    speak(t,h,"A day I needed",q.recovery.missed,true,true,"leave");
    clearNeed(t,p,q);
    return;
  }
  if(q.plan&&q.personId){
    const person=t.people![q.personId]!;
    recordPlan(person,q.plan,t.day,false);
    const m=rememberMaster(t,h.id,-1,"Missed "+planTitle(q.plan)+" with "+person.name);
    const words=line(q,2,t);
    if(entry)entry.report=words;
    speak(t,h,"Too late",words+" Trust in you "+m.score+".",false,true,"leave");
    clearNeed(t,p,q);
    return;
  }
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
    line(q,2,t);
  if(entry)entry.report=words;
  rememberGraduation(t,entry);
  nudgeMorale(ix,h,death?-10:-4,reason,t.day);
  wordSpreads(t,h.id,death?-2:-1,h.name+" · "+reason);
  speak(t,h,death?"A letter edged in black":"Too late",words+" Trust in you "+m.score+".",true,true,death?undefined:"leave");
  clearNeed(t,p,q);
}

export function returnChance(t:TownState,id:string){
  return Math.min(95,50+5*peakTrust(opinion(t,id)));
}
function leaveWithoutAsking(t:TownState,h:Hero,q:Need) {
  const p=ledger(t);
  const back=depart(t,p,h,"family",q,returnChance(t,h.id));
  speak(t,h,"An empty bunk",voice(h,"Please forgive me. I couldn’t risk being told to wait.",
    "I’ve gone home. I wasn’t going to ask permission this time.","I know what your word is worth. Don’t follow me.")+
    " My "+q.relative+" is dying. · Expect word by day "+back+". Chance of returning · "+returnChance(t,h.id)+"% based on peak trust.",true);
}

export function leaveDay(ix:Index,t:TownState,quit:(h:Hero)=>void){
  if(t.camp||t.closed)return;
  const known=new Set(t.families?.flatMap(f=>f.members));
  if(t.roster.some(h=>!known.has(h.id)))syncFamilies(ix,t);
  const p=ledger(t);
  for(const r of p.away.filter(x=>x.back<=t.day)){
    const h=t.roster.find(x=>x.id===r.id);
    if(!h){
      const entry=active(p,r.id);
      if(entry&&entry.day===r.requestDay)entry.outcome="cancelled";
      if(r.relative)markKin(t,r.id,r.relative,"unconfirmed");
      continue;
    }
    (t.sceneCounts??={})["rest/"+h.id]=t.day;
    if(r.relative)markKin(t,h.id,r.relative,"farewell");
    if(r.relative) ((p.goodbyes??={})[h.id]??=[]).push(r.relative);
    if(r.returns!==undefined){
      const entry=active(p,r.id);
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
  aftermath(ix,t,p,away,speak);
  for(const h of t.roster){
    const letters=t.records[h.id]?.letters;
    if(letters?.length&&letters[0]!.due<=t.day&&readyAtHome(h,away)&&!preoccupied(t,h))
    {
      const letter=letters.shift()!;
      const entry=p.requests?.[h.id]?.find(v=>v.day===letter.requestDay);
      if(entry?.plan&&entry.personId&&!availableContact(t,entry.personId))continue;
      const person=entry?.personId?t.people?.[entry.personId]:undefined;
      if(person&&child(person)){
        if(person.joined&&!t.roster.some(x=>x.id===person.id))continue;
        updateCare(t,person);
        const words=childLetter(t,person,letter.words);
        if(!words)continue;
        letter.words=words;
      }
      if(entry){entry.letter=letter.words;entry.letterDay=t.day;}
      speak(t,h,"A few days later",letter.words);
    }
  }
  for(const q of pendingLeave(t)){
    const h=t.roster.find(x=>x.id===q.id);
    const person=q.personId?t.people?.[q.personId]:undefined;
    const unavailable=person&&child(person)&&(person.absence||(person.joined&&!t.roster.some(x=>x.id===person.id)));
    if(!h||unavailable||(q.plan&&q.personId&&!availableContact(t,q.personId))){
      closeRequest(p,q.id,"cancelled");
      if(q.relative)markKin(t,q.id,q.relative,"unconfirmed");
      clearNeed(t,p,q,true);
    }
    else if(h.injuries.length||h.condition!=="ok"||(person?.joined&&child(person)&&away.has(person.id)))q.due++;
    else if(t.day>q.due)miss(ix,t,h,q);
    else if(q.due===t.day)news(t,h.name+" · Last day for leave. "+needWords(h,q,t),"bad",q.kind==="family"?undefined:"reminder");
  }
  const follow=followRequest(t,p,away);
  if(follow)news(t,follow.h.name+" · "+needWords(follow.h,follow.q,t),"story");
  const request=schedule(t,p,away);
  if(request&&(request.q.kind!=="family"||opinion(t,request.h.id).score> -5))
    news(t,request.h.name+" · "+needWords(request.h,request.q,t),"story");
  if(p.need?.kind==="family") {
    const h=t.roster.find(x=>x.id===p.need!.id);
    if(h&&readyAtHome(h,away)&&opinion(t,h.id).score<=-5)leaveWithoutAsking(t,h,p.need);
  }
  for(const card of t.companions.exits??[]){
    if(card.letter==="rival"||card.letter==="filed"){
      finishService(t,card);
      continue;
    }
    if(card.letter||t.day-card.day<7||t.roster.some(x=>x.id===card.hero.id))continue;
    const reason=rivalReason(t,card,culture(t)==="Orders above all");
    if(reason)signWithRival(t,card,reason);
    else card.letter="return";
    news(t,"A letter from "+card.hero.name+" · "+letterWords(card),"story");
  }
  for(const h of t.roster){
    if(p.away.some(r=>r.id===h.id)||away.has(h.id))continue;
    const family=household(t,h.id);
    if(family&&readyAtHome(h,away)&&!preoccupied(t,h))rememberFamily(t,h.id,family);
    reconcileTrust(t,h);
    const m=opinion(t,h.id),last=m.history[0];
    if(!last||last.day!==t.day-2||Math.abs(m.score)<3)continue;
    if((p.need?.id===h.id||p.following?.id===h.id)||preoccupied(t,h))continue;
    const key="trust/"+h.id;
    if(t.day-(t.sceneCounts?.[key]??-20)<14)continue;
    (t.sceneCounts??={})[key]=t.day;
    const i=takePath(t,"trust/"+h.alignment+(m.score>0?"+":"-"));
    const words=m.score>=3?voice(h,
      ["You made time for me. I’d like to do the same for someone else.","I’ll take the next hard watch.","A new hand was scared. I told them about you.","You listen even when I stumble over the words.","I’m glad I chose this place.","I tell the others it’s all right to bring you bad news."][i]!,
      ["I tell new hands they can count on you.","Your word’s worth a signed contract.","I’ve stopped checking the roster twice.","I put your name down as a reference.","I’d renew my contract today.","You’ve got the only spare key to my kit box."][i]!,
      ["I’ve worked for worse. I’d follow you down there.","Damn it. I actually trust you.","Nobody gets to slag you off while I’m here.","I turned down better pay. Don’t get smug.","You’ve earned a favour. One.","I left my purse on your desk. Didn’t even count it afterwards."][i]!):
      voice(h,["I still want to believe you mean well.","I wish you’d ask us first.","You’re making it hard to reassure the others.","I used to feel safe here.","Please give me a reason to stay.","When someone asks if you’ll help, I don’t know what to say."][i]!,
        ["I want our agreements in writing.","I keep my own tally now.","I’ve stopped unpacking.","I’m making other arrangements.","I’ll check with the crew first.","I want a witness next time we shake on a deal."][i]!,
        ["I take your gold. Don’t mistake that for loyalty.","Keep your bloody promises.","Try that again and I walk.","My patience is worth more than this.","You’re running out of chances.","You can bloody well put the coin down first."][i]!);
    speak(t,h,"What I think of you",words);
  }
}

export function letterWords(card:ExitCard){
  if(card.banner&&(card.banner.reason!=="legacy"||card.banner.report))return rivalWords(card,card.banner);
  return card.letter==="rival"?voice(card.hero,"The guild across the river gave me a bed. I hope the others are well.",
    "I signed on across the river. They keep their word here.","Your rivals just hired me. Thanks for the introduction."):
    voice(card.hero,"I miss the people at our table. Would you save me a seat?",
      "I’d consider coming back. We’d have to rebuild trust.","My new captain is worse than you. Still got my bunk?");
}
export function answerLetter(ix:Index,town:TownState,id:string,day:number,invite:boolean){
  const t=edit(town),card=t.companions.exits?.find(x=>x.hero.id===id&&x.day===day);
  if(!card||card.letter!=="return"&&card.letter!=="rival")return town;
  if(!invite){
    card.letter=card.letter==="rival"&&card.banner?"filed":"closed";
    return t;
  }
  if(returnBlock(ix,t,card))return town;
  const h=structuredClone(card.hero);
  h.pack=[]; // These supplies went back to stores on resignation.
  h.morale=Math.max(40,h.morale);
  t.roster.push(h);
  card.letter="rejoined";
  // The old notice was served. A deeply unhappy veteran gets a fresh fortnight.
  const mood=opinion(t,h.id);
  if(mood.score<=-15)mood.leavingOn=t.day+14;
  else delete mood.leavingOn;
  note(t,h.id,card.banner?"I left "+card.banner.name+" and came back to the guild.":"I came back to the guild.");
  news(t,h.name+" returned to the guild. Their memories and trust remain.","story");
  return t;
}

export function thoughts(t:TownState,h:Hero) {
  const loss=t.civilianLosses?.slice().reverse().find(l=>l.reactions?.[h.id]);
  const r=loss?.reactions?.[h.id];
  if(loss&&r){
    const n=loss.person.name;
    if(loss.fate==="taken"&&!r.reunion)return voice(h,"Has anyone heard from "+n+"?",
      "I check every party coming up for "+n+".","If you hear a damn thing about "+n+", tell me first.");
    if(t.day-(r.reunion??r.heard)<4)return r.reunion?
      "I keep thinking about "+loss.rescued?.by+" bringing "+n+" back.":
      "I keep thinking of things I meant to tell "+n+".";
  }
  const m=opinion(t,h.id),relative=t.personal?.bereaved[h.id]?.at(-1);
  if(relative&&m.score<0&&t.day-(household(t,h.id)?.kin[relative]?.day??t.day)<90)return voice(h,
    "I still think about that last letter from my "+relative+". I wish you’d let me go.",
    "When you say ‘tomorrow’, I remember my "+relative+". We ran out of tomorrows.",
    "My "+relative+" is dead. Don’t ask me to smile when you walk in.");
  // Show the speaker’s actual words until their next change of opinion.
  const remark=t.personal?.events.find(e=>e.id===h.id&&e.title==="What I think of you");
  if(remark&&m.history[0]&&remark.day>=m.history[0].day)return remark.words;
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
    const memory=takeLine(t,"trust-repair",[
      "I remember day "+hurt.day+". I remember what you’ve done since then, too.",
      "I crossed a mark off my tally today. You know which one.",
      "I found my old letter of resignation in a coat pocket. It’s kindling now.",
      "I used to practise what I’d say to you. Today I just knocked.",
      "I’ve been asking round. You’ve kept your word more often than I thought.",
      "I’ve started making plans that include staying here."
    ]);
    speak(t,h,"A second chance",memory+voice(h," I’m glad I stayed."," We’re getting there.",
      " Don’t bloody waste it.")+" That wound has eased by one.");
    break;
  }
}
