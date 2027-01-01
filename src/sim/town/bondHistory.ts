import type {Hero} from "../hero";
import {note} from "../chronicle";
import type {Bond} from "./companions";
import {takeLine,takePath} from "./variation";
import {edit,news} from "./internal";
import {preoccupied} from "./mood";
import {awaySet,readyAtHome} from "./read";
import {TownError,type TownState} from "./state";
import {voice} from "./voice";

export const lastTogether=(b:Bond)=>Math.max(b.last,b.social?.last??0);
export const atOdds=(b:Bond)=>b.relationship==="rivals"||b.relationship==="estranged";
export const truceNeeded=(b:Bond)=>b.abandoned?4:2;

export function milestone(t:TownState,b:Bond,text:string){
  b.history=[{day:t.day,text},...b.history??[]].slice(0,6);
}

export function togetherAgain(t:TownState,a:Bond,b:Bond,reason:string){
  for(const bond of [a,b]){
    bond.relationship="friends";
    delete bond.truce;
    delete bond.apart;
    milestone(t,bond,reason);
  }
}

// Only count completed delves. Separation alone, even for years, is harmless.
export function separateShifts(t:TownState,crew:Hero[]){
  const ids=new Set(crew.map(h=>h.id));
  for(const h of crew)for(const b of t.companions.bonds[h.id]??[]){
    if(b.relationship==="friends"&&!b.drifted&&!ids.has(b.id))
      b.apart=Math.min(5,(b.apart??0)+1);
  }
}

function tell(t:TownState,h:Hero,x:Hero,words:string,reply:string){
  news(t,h.name+" · "+words,"story");
  note(t,h.id,words);
  note(t,x.id,reply);
}

export function oldFriends(t:TownState,h:Hero,x:Hero,b:Bond,other:Bond){
  if(b.close||b.returns<12||preoccupied(t,h)||preoccupied(t,x)||t.day-(t.sceneCounts?.oldFriendsDay??-7)<7)return;
  (t.sceneCounts??={}).oldFriendsDay=t.day;
  for(const link of [b,other]){
    link.close=t.day;
    delete link.apart;
    milestone(t,link,"Old friends after "+b.returns+" shared returns");
  }
  const words=x.name+takeLine(t,"old-friends",[
    " has a key to my room now. Someone has to water the mint while I’m down there.",
    " knows where I keep the letters I never sent. We burnt one together tonight.",
    " stitched my name into a good shirt. Apparently I need something fit for weddings.",
    " has heard every story I know. Today we sat on the steps and made up a new one.",
    " brought two stools to the river. We sat till we couldn’t see the floats.",
    " knows how I take my tea, right down to the chipped blue cup."
  ]);
  tell(t,h,x,words,voice(x,"I hope "+h.name+" knows there’s always room at my table.",
    h.name+" and I have made it home together "+b.returns+" times. I still count.",
    "I’d go back into that bloody hole for "+h.name+". Don’t tell anyone."));
}

// At most one pair a week, once per pair. Both have to be free to see each
// other. A friendship doesn't end because one hero was injured or on leave.
export function friendsApart(t:TownState){
  if(t.closed||t.camp||t.day-(t.sceneCounts?.driftDay??-7)<7)return;
  const away=awaySet(t);
  const fit=new Map(t.roster.filter(h=>readyAtHome(h,away)&&!preoccupied(t,h)).map(h=>[h.id,h]));
  for(const h of fit.values())for(const b of t.companions.bonds[h.id]??[]){
    if(!b.close||b.drifted||b.relationship!=="friends"||(b.apart??0)<5||t.day-lastTogether(b)<45)continue;
    const x=fit.get(b.id);
    if(!x)continue;
    const other=t.companions.bonds[x.id]?.find(y=>y.id===h.id);
    if(!other||other.relationship!=="friends"||(other.apart??0)<5||t.day-lastTogether(other)<45)continue;
    const pending=t.evenings?.pending;
    if(pending&&[h.id,x.id].includes(pending.who)&&pending.other&&[h.id,x.id].includes(pending.other))continue;
    if(t.companions.requests.some(q=>!q.answered&&[h.id,x.id].includes(q.who)&&[h.id,x.id].includes(q.friend)))continue;
    for(const link of [b,other]){
      link.drifted=t.day;
      link.relationship="estranged";
      link.truce=0;
      milestone(t,link,"Grew apart after "+(t.day-lastTogether(b))+" days on different crews");
    }
    (t.sceneCounts??={}).driftDay=t.day;
    tell(t,h,x,x.name+takeLine(t,"drift",[
      " went straight past my bench today. I suppose it’s been a while.",
      " has a whole new set of jokes. I don’t know the names in them.",
      " came by to collect a coat. We used to talk for hours. Today we talked about the weather.",
      " still knocks twice. I almost forgot what it meant.",
      " saved a place at the table. I was halfway there before I realised it was for someone else.",
      " brought a bag of apples. I used to know whose tree they came from."
    ])+" We’ve grown apart.", "It’s been "+(t.day-b.last)+" days since I came home with "+h.name+". I miss that.");
    return;
  }
}

export function talkBlock(t:TownState,h:Hero,x:Hero){
  const away=awaySet(t);
  if(t.closed||t.camp||[h,x].some(p=>!readyAtHome(p,away)||preoccupied(t,p)))return "Wait until both are fit and home.";
  for(const [a,z] of [[h,x],[x,h]] as const){
    const b=t.companions.bonds[a.id]?.find(v=>v.id===z.id);
    if(!b||b.relationship!=="estranged"||b.abandoned||b.truce)return "They need to finish a delve together.";
  }
}

export function makeTime(town:TownState,id:string,peer:string){
  const t=edit(town);
  const h=t.roster.find(x=>x.id===id),x=t.roster.find(x=>x.id===peer);
  if(!h||!x||h===x)throw new TownError("Choose two guild members.");
  const why=talkBlock(t,h,x);
  if(why)throw new TownError(why);
  for(const [a,z] of [[h,x],[x,h]] as const){
    const b=t.companions.bonds[a.id]!.find(v=>v.id===z.id)!;
    b.truce=1;
    milestone(t,b,"Made time to talk");
  }
  const [opening,reply]=[
    [" and I walked the old path. We might do it again."," waited at the gate for me. Just like old times."],
    [" came round to return a book. We read our favourite bits again."," had marked the pages I liked."],
    [" brought the cards. By the third hand we were talking again."," still has that tell. I let it go."],
    [" helped me fix a wheel. We agreed we’d both been too busy."," handed me the right tool every time."],
    [" and I tried fishing. A whole morning and we hardly looked at the floats."," always did have the best stories."],
    [" taught me the new crew’s jokes. I finally know the names."," laughed so hard we had to stop for breath."]
  ][takePath(t,"talk-again")]!;
  tell(t,h,x,x.name+opening,h.name+reply);
  return t;
}
