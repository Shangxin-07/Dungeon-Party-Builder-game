import {takeLine} from "./variation";
import type {Hero} from "../hero";
import type {Index} from "../library";
import {note} from "../chronicle";
import {tieBetween} from "../ties";
import {hashText} from "../rng";
import {lastTogether,milestone,togetherAgain} from "./bondHistory";
import type {Bond} from "./companions";
import {edit,news} from "./internal";
import {availableContact} from "./lifePlans";
import {preoccupied} from "./mood";
import {awaySet,readyAtHome} from "./read";
import {TownError,type TownState} from "./state";
import {yearsSince} from "./year";

export type Contact={id:string;name:string;first:number;last:number;days:number;firstEvent:string;latest:string;reunion?:string};
export type Social={first:number;last:number;tables:number;firstEvent:string;latest:string;reunion?:string};
const link=(t:TownState,id:string,other:string)=>t.companions.bonds[id]?.find(b=>b.id===other);

export function seeCivilian(t:TownState,h:Hero,id:string,event:string,day=t.day){
  const r=t.records[h.id],p=t.people?.[id];
  if(!r||!p)return;
  const list=r.contacts??=[];
  const c=list.find(c=>c.id===id);
  if(!c){
    list.push({id,name:p.name,first:day,last:day,days:1,firstEvent:event,latest:event});
    return;
  }
  if(day<=c.last)return;
  const gap=day-c.last;
  if(gap>=30)c.reunion="Day "+day+" · "+gap+" days since "+c.latest+".";
  c.days++;
  c.last=day;
  c.latest=event;
}

function recall(t:TownState,b:Bond,event:string){
  const gap=t.day-lastTogether(b);
  if(gap<30)return;
  const prior=b.social&&b.social.last>=b.last?b.social.latest:
    b.floor>0?"a trip to floor "+b.floor:undefined;
  if(!prior)return;
  const text="Together after "+gap+" days · "+prior+" → "+event;
  milestone(t,b,text);
  if(b.social)b.social.reunion="Day "+t.day+" · "+text;
}

export function rememberReturn(t:TownState,b:Bond,floor:number){
  if(b.relationship==="friends"||b.relationship==="rivals")recall(t,b,"floor "+floor);
}

// Keep the last expedition separate. An evening in town never creates a return.
export function sharedEvening(t:TownState,a:Bond,b:Bond,event:string,table=false){
  for(const side of [a,b]){
    const s=side.social??={first:t.day,last:0,tables:0,firstEvent:event,latest:event};
    recall(t,side,event);
    s.last=t.day;
    s.latest=event;
    if(table)s.tables++;
    delete side.apart;
  }
}

function friends(t:TownState,a:string,b:string){
  return [link(t,a,b),link(t,b,a)].every(x=>x?.relationship==="friends"&&!x.abandoned);
}

export function localHost(t:TownState,id:string){
  const p=t.people?.[id];
  return !!p?.life&&!!t.homes?.[p.life.home]?.local&&yearsSince(p.life.born,t.day)>=18&&
    availableContact(t,id)&&!t.personal?.away.some(v=>v.personId===id);
}

export function supperBlock(t:TownState,h:Hero){
  if(t.camp||t.closed||!t.roster.some(x=>x.id===h.id))return "Guild unavailable";
  const next=(t.companions.tableDay??-7)+7;
  if(t.day<next)return "Next table on day "+next;
  if(!readyAtHome(h,awaySet(t))||preoccupied(t,h))return "Wait until fit and free at home";
}

export function inviteNeighbour(town:TownState,id:string,person:string){
  const t=edit(town),h=t.roster.find(x=>x.id===id);
  const c=t.records[id]?.contacts?.find(x=>x.id===person);
  if(!h||!c||!localHost(t,person)||c.last===t.day)throw new TownError("This neighbour is unavailable.");
  const why=supperBlock(t,h);
  if(why)throw new TownError(why);
  const p=t.people![person]!;
  const event=["a supper of hot bread and pickled onions","a walk to the last lamp on the road",
    "a game of tiles that lasted well past midnight","a long argument about the best pie in town",
    "an evening drawing each other on the back of an invoice"][(c.days-1)%5]!;
  const gap=t.day-c.last;
  const words=p.name+" and I shared "+event+". "+(gap>=30?
    "After "+gap+" days we picked up right where we left off.":c.days===2?
      "We keep a chair free for each other now.":"");
  seeCivilian(t,h,person,event);
  t.companions.tableDay=t.day;
  note(t,h.id,words.trim(),false);
  news(t,h.name+" · "+words.trim(),"story");
  return t;
}

export const outcomes={
  contest:"Friendly contest · truce unchanged",catchUp:"Catch up",introduce:"Introduction",
  gather:"First supper",rival:"Start a rivalry",friend:"Become friends"
};
type Invitation={peer:Hero;via:string;host:string;blocked?:string;outcome:keyof typeof outcomes};
export function invitations(ix:Index,t:TownState,h:Hero){
  const options:Invitation[]=[];
  if(t.camp||t.closed||h.porter||!t.roster.some(x=>x.id===h.id))return options;
  const away=awaySet(t);
  const free=(x:Hero)=>readyAtHome(x,away)&&!preoccupied(t,x);
  const mutual=t.roster.filter(m=>free(m)&&friends(t,h.id,m.id));
  const locals=t.records[h.id]?.contacts?.filter(c=>localHost(t,c.id))??[];
  const block=supperBlock(t,h);
  for(const x of t.roster){
    if(x.id===h.id||x.porter)continue;
    const a=link(t,h.id,x.id),b=link(t,x.id,h.id);
    if(a?.relationship!==b?.relationship||a?.abandoned||b?.abandoned||
      h.grudges?.includes(x.id)||x.grudges?.includes(h.id))continue;
    const direct=a?.relationship==="friends"||a?.relationship==="rivals";
    if(a?.relationship&&!direct)continue;
    const met=!!a?.social?.tables;
    const host=mutual.find(m=>m.id!==x.id&&friends(t,m.id,x.id));
    const person=locals.find(c=>t.records[x.id]?.contacts?.some(other=>other.id===c.id));
    if(!direct&&!met&&!host&&!person)continue;
    const via=direct||met?"pair":host?"hero/"+host.id:"local/"+person!.id;
    const rival=a?.relationship==="rivals"||(!direct&&(
      tieBetween(ix,h,x)?.tie.id==="old-score"||
      h.alignment!==x.alignment&&h.alignment!=="neutral"&&x.alignment!=="neutral"));
    const outcome=direct?rival?"contest":"catchUp":
      !met?a?.returns||a?.connection||a?.social?"gather":"introduce":rival?"rival":"friend";
    const blocked=block??(!free(x)?"Wait until both are fit and free at home":
      t.companions.requests.some(q=>!q.answered&&[h.id,x.id].includes(q.who)&&[h.id,x.id].includes(q.friend))?
        "Resolve their request first":undefined);
    options.push({peer:x,via,host:via==="pair"?"":(host??person)!.name,blocked,outcome});
  }
  return options;
}

export function shareTable(ix:Index,town:TownState,id:string,peer:string,via:string){
  const t=edit(town),h=t.roster.find(p=>p.id===id);
  const invite=h&&invitations(ix,t,h).find(o=>o.peer.id===peer&&o.via===via);
  if(!h||!invite||invite.blocked)throw new TownError(invite?.blocked??"Review who can meet.");
  const x=invite.peer;
  function side(p:Hero,q:Hero){
    const old=link(t,p.id,q.id);
    if(old)return old;
    const b:Bond={id:q.id,name:q.name,returns:0,rescues:0,last:t.day,floor:0};
    (t.companions.bonds[p.id]??=[]).push(b);
    return b;
  }
  const a=side(h,x),b=side(x,h);
  const n=a.social?.tables??0;
  let event:string;
  if(invite.host){
    event=invite.outcome==="gather"?"Shared supper with "+invite.host:"Introduced by "+invite.host+" over supper";
    if(via.startsWith("local/"))for(const p of [h,x])seeCivilian(t,p,via.slice(6),"a shared supper");
    else for(const p of [h,x]){
      const host=via.slice(5);
      sharedEvening(t,link(t,host,p.id)!,link(t,p.id,host)!,"a supper with "+(p===h?x.name:h.name));
    }
  }else if(invite.outcome==="rival"){
    event=takeLine(t,"table-rivals",[
      "A dispute over the house rules","An argument over whose turn it was to pay",
      "An ill-judged joke about the last slice","A wager on the quickest route home",
      "A disagreement over who should serve","A very close game of dice"
    ])+" turned into a rivalry";
    for(const bond of [a,b]){bond.relationship="rivals";bond.truce=0;}
  }else if(invite.outcome==="friend"){
    event=takeLine(t,"table-friends",[
      "Saved each other a seat","Swapped stories about the first day at the guild",
      "Stayed behind to finish a game of cards","Discovered a shared taste for burnt crusts",
      "Taught each other a new dance","Drew a plan for a garden on the tablecloth"
    ])+" and became friends";
    togetherAgain(t,a,b,event);
  }else if(a.relationship==="rivals"){
    const contest=takeLine(t,"table-rematch",[
      "skittles","draughts","throwing rings","a race to untie the miller’s knot","dice","a staring contest"
    ]);
    const winner=[h,x].sort((p,q)=>p.id.localeCompare(q.id))[hashText(t.day+"/"+n)%2]!;
    event=winner.name+" won at "+contest+". A rematch was demanded";
  }else{
    const moments=["Split a pie and argued over the last crust","Mended a torn coat by lamplight",
      "Stayed until the chairs were stacked around us","Drew a map of every good bakery in town",
      "Laughed over a hand of cards until the candles went out","Wrote a new verse to the cook’s favourite song"];
    event=takeLine(t,"table-visit",moments);
  }
  sharedEvening(t,a,b,event,true);
  t.companions.tableDay=t.day;
  for(const [p,q] of [[h,x],[x,h]] as const)note(t,p.id,"Supper with "+q.name+" · "+event+".",false);
  news(t,h.name+" and "+x.name+" · "+event+".","story");
  return t;
}

export function validSocial(t:TownState){
  const date=(n:number)=>Number.isSafeInteger(n)&&n>=1&&n<=t.day;
  const valid=(s:Contact|Social)=>s&&date(s.first)&&date(s.last)&&s.first<=s.last&&
    typeof s.firstEvent==="string"&&typeof s.latest==="string"&&
    (s.reunion===undefined||typeof s.reunion==="string");
  if(t.companions.tableDay!==undefined&&!date(t.companions.tableDay))return false;
  for(const r of Object.values(t.records)){
    const list=r.contacts;
    if(list===undefined)continue;
    if(!Array.isArray(list)||!list.every(c=>valid(c)&&typeof c.id==="string"&&typeof c.name==="string"&&
      Number.isSafeInteger(c.days)&&c.days>=1&&c.days<=c.last-c.first+1)||new Set(list.map(c=>c.id)).size!==list.length)return false;
  }
  for(const bonds of Object.values(t.companions.bonds))for(const b of bonds){
    const s=b.social;
    if(s!==undefined&&(!valid(s)||!Number.isSafeInteger(s.tables)||s.tables<0||s.tables>s.last-s.first+1))return false;
  }
  return true;
}
