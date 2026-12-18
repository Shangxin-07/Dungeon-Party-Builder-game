import {rollRecruit,type Hero} from "../hero";
import type {Index} from "../library";
import {nudgeMorale} from "../morale";
import {knownMonsters,monsterTier} from "../research";
import {createRng,hashText} from "../rng";
import {book,edit,news} from "./internal";
import {opinion,rememberMaster} from "./loyalty";
import {awaySet,standing} from "./read";
import {learnMonster} from "./research";
import type {TownState} from "./state";

type Kind="tavern"|"library"|"invite"|"gift";
type Event={day:number;kind:Kind;who:string;other?:string;title:string;text:string;
  roll:number;monster?:string;guest?:Hero;relation?:string;choices:string[];cost?:number};
type Entry={day:number;title:string;text:string};
export type Evenings={
  previous?:Partial<Record<Kind,string>>;
  pending?:Event; log:Entry[]; last:number; recent:Kind[]; speakers:string[];
  later?:{day:number;who:string;kind:"nightmare"|"help"|"lesson"};
  visitor?:{hero:Hero;until:number;from:string;name:string;relation:string};
};
function report(t:TownState,title:string,text:string,bad=false){
  const e=t.evenings!;
  e.log=[{day:t.day,title,text},...e.log].slice(0,40);
  news(t,text,bad?"bad":"story");
}
const available=(t:TownState)=> {
  const away=awaySet(t);
  return t.roster.filter(h=>!away.has(h.id)&&!h.porter&&h.condition==="ok"&&!h.injuries.length);
};
export function pauseReason(t:TownState,e:Event){
  if((e.kind==="tavern"||e.kind==="library")&&!standing(t,e.kind)) return "Building needs repair";
  const fit=available(t);
  for(const id of [e.who,e.other]) if(id&&!fit.some(h=>h.id===id))
    return (t.roster.find(h=>h.id===id)?.name??"A companion")+" is unavailable";
}
function resolveLater(t:TownState){
  const state=t.evenings!,due=state.later;
  if(!due||due.day>t.day)return;
  const h=t.roster.find(x=>x.id===due.who);
  if(h&&awaySet(t).has(h.id))return;
  delete state.later;
  if(!h)return;
  if(due.kind==="nightmare"){
    h.fatigue=Math.min(100,h.fatigue+30);
    report(t,"The last page",h.name+" woke up reciting the cursed book backwards. +30 fatigue. The ink has faded.",true);
  }else if(due.kind==="lesson"){
    h.technique=true;
    report(t,"The missing stroke",h.name+" mastered the guard in the Library manuscript. +1 attack permanently.");
  }else{
    t.materials.timber=(t.materials.timber??0)+4;
    report(t,"A helping hand",h.name+" brought back four sound timbers for the guild.");
  }
}

/** Run after arrivals and fresh recruits. No rolls from the dungeon or town streams. */
export function eveningDay(ix:Index,t:TownState,names:readonly string[]){
  if(t.camp||t.closed)return;
  const tavern=standing(t,"tavern"),library=standing(t,"library");
  if(!t.evenings&&!tavern&&!library)return;
  const s:Evenings=t.evenings??={last:-10,recent:[],speakers:[],log:[]};
  resolveLater(t);
  if(s.visitor){
    const v=s.visitor;
    if(t.day>v.until){
      t.recruits=t.recruits.filter(h=>h.id!==v.hero.id);
      delete s.visitor;
      report(t,"Moving on",v.hero.name+" left to look for work elsewhere.");
    }else if(!t.recruits.some(h=>h.id===v.hero.id)) t.recruits.unshift(v.hero);
  }
  if(s.pending){
    const e=s.pending;
    if(t.day<=e.day+2&&[e.who,e.other].every(id=>!id||t.roster.some(h=>h.id===id)))return;
    delete s.pending;
    report(t,e.title,"The opportunity passed without a decision.");
  }
  if(t.day-s.last<4||s.later)return;
  const rng=createRng(hashText("evening/"+t.seed+"/"+t.day));
  const fit=available(t).filter(h=>!t.companions.requests.some(q=>!q.answered&&q.who===h.id));
  const veteran=fit.filter(h=>(t.records[h.id]?.trips??0)>0);
  if(!veteran.length)return;
  const pairs=veteran.flatMap(h=>(t.companions.bonds[h.id]??[]).filter(b=>b.returns&&t.day-b.last<=2&&
    fit.some(x=>x.id===b.id)).map(b=>({h,b})));
  const loyal=veteran.filter(h=>opinion(t,h.id).score>=1);
  const friendly=veteran.filter(h=>opinion(t,h.id).score>=0 && (t.records[h.id]?.trips??0)>=2);
  const kinds:Kind[]=[];
  if(tavern&&pairs.length)kinds.push("tavern");
  if(library)kinds.push("library");
  if(!s.visitor&&names.length&&friendly.length&&tavern)kinds.push("invite");
  if(loyal.length)kinds.push("gift");
  if(!kinds.length)return;
  const kind=kinds.sort((a,b)=>s.recent.indexOf(a)-s.recent.indexOf(b))[0]!;
  if(kind===s.recent.at(-1)&&t.day-s.last<8)return;
  const pool=kind==="tavern"?pairs.map(x=>x.h):kind==="invite"?friendly:kind==="gift"?loyal:veteran;
  const score=(h:Hero)=>(s.previous?.[kind]===h.id?-16:0)+(s.speakers.includes(h.id)?-10:0)+(kind==="library"&&h.motivation==="knowledge"?2:0)+
    (kind==="invite"?opinion(t,h.id).score:0)+(h.favourite===kind?1:0);
  const h=[...pool].sort((a,b)=>score(b)-score(a))[0]!;
  const e:Event={day:t.day,who:h.id,kind,roll:rng.int(1,100),title:"",text:"",choices:[]};
  if(kind==="tavern"){
    const b=rng.pick(pairs.filter(x=>x.h===h)).b;
    e.other=b.id;
    e.title=h.morale<35?"One quiet corner":"A round for the survivors";
    e.text=b.name+" saved us a table after floor "+b.floor+". "+(h.morale<35?"I don’t want to talk about what we saw. I just don’t want to be alone.":h.alignment==="good"?"Could we raise a glass to everyone who made it home?":h.alignment==="evil"?"I won the bet. You’re buying.":"The fiddler wants to know how late we’re staying.");
    if(s.recent.includes(kind)&&h.morale>=35){
      e.title="One more verse";
      e.text=b.name+" has taught the fiddler a song about our last trip. "+
        (h.alignment==="evil"?"I sound magnificent. Make sure the fiddler gets paid.":
        h.alignment==="good"?"There’s a verse for everyone who got us out.":"I swear the beast gets bigger every verse.");
    }
    e.cost=12;
    e.choices=["Buy supper · 12 gold · both +4 morale"+(b.drinks?"":", closer friends"),"Quiet drink · both +1 morale","Let them celebrate · 25% brawl, 5% fire"];
  }else if(kind==="library"){
    const subjects=[...knownMonsters(t)].filter(id=>monsterTier(ix,t,id)<3);
    if(subjects.length)e.monster=rng.pick(subjects);
    e.title=e.monster?"The book behind the shelf":"The nameless manual";
    e.text="Someone hid a fencing manual in the Library. "+(e.monster?"There’s a sketch of a "+ix.monster(e.monster).name+" in the margin. ":"")+"The last page is writing my name.";
    if(s.recent.includes(kind)){
      e.title="Ink under the binding";
      e.text="There’s a letter sewn into the spine of this old drill book. "+
        (e.monster?"Someone drew the tracks of a "+ix.monster(e.monster).name+" here. ":"")+
        "The seal is warm. Shall I break it?";
    }
    e.choices=[e.monster?"Copy the sketch · +12 research":"Bind the book · +2 morale",
      h.technique?"Teach the guard · +3 morale to those at home":"Practise the guard · +1 attack in two days",
      h.livingInk?"Read aloud · +5 morale or curse (1 in 4)":"Read aloud · +1 INT or a curse (1 in 4)"];
  }else if(kind==="invite"){
    const used=new Set([...t.roster,...t.recruits].map(x=>x.name));
    const options=names.filter(n=>!used.has(n));
    const name=options.length?rng.pick(options):"Guest "+t.day;
    const guest=rollRecruit(ix,{id:"guest-"+t.day,name},rng,2);
    e.relation=rng.pick(["cousin","old friend","former workmate","neighbour"]);
    if(e.relation==="cousin")guest.surname=h.surname;
    e.guest=guest;
    e.title="Someone I know";
    e.text="My "+e.relation+" "+name+" is looking for work. We used to share a shift. Shall I invite them to the Tavern?";
    e.choices=["Invite · 5 days to decide · 20 gold off signing","Decline without penalty"];
  }else{
    e.title="A favour returned";
    const kept=[...t.companions.requests].reverse().find(q=>q.who===h.id && q.state==="together" && q.agreed);
    e.text=(kept?"You sent me with "+kept.name+". I owe you one. ":"You’ve kept faith with me. ")+"I can lend a hand or share my supplies.";
    e.choices=["Volunteer · 4 timber in two days","Accept a gift · 2 bandages"];
  }
  (s.previous??={})[kind]=h.id;
  s.last=t.day;
  s.pending=e;
  s.recent=[...s.recent.filter(k=>k!==kind),kind];
  s.speakers=[...s.speakers,h.id].slice(-2);
}

export function chooseEvening(ix:Index,town:TownState,day:number,choice:number){
  const e=town.evenings?.pending;
  if(!e||day!==e.day||!Number.isInteger(choice)||!e.choices[choice]||pauseReason(town,e)||
    (!choice&&town.gold<(e.cost??0)))return town;
  const t=edit(town),s=t.evenings!,h=t.roster.find(x=>x.id===e.who)!;
  delete s.pending;
  let result="",bad=false;
  const morale=(x:Hero,n:number)=>nudgeMorale(ix,x,n,e.title,t.day);
  const later=(kind:NonNullable<Evenings["later"]>["kind"])=>s.later={day:t.day+2,kind,who:h.id};
  if(e.kind==="tavern"){
    const friend=t.roster.find(x=>x.id===e.other)!;
    const both=[h,friend];
    const pair=h.name+" and "+friend.name;
    if(choice===0)book(t,"bought",-e.cost!);
    if(choice===2&&e.roll<=5){
      t.damaged.push("tavern");
      bad=true;
      result=pair+" knocked a lamp into the rushes. The Tavern burned and needs repairs.";
    }else if(choice===2&&e.roll<=30){
      for(const x of both){morale(x,-3);x.fatigue=Math.min(100,x.fatigue+15);}
      result=pair+" started a brawl. Both lose 3 morale and gain 15 fatigue.";
      bad=true;
    }else{
      const gain=choice===0?4:choice===1?1:3;
      for(const x of both){
        morale(x,gain);
        const b=t.companions.bonds[x.id]?.find(y=>y.id===(x===h?friend:h).id);
        if(b&&choice!==1)b.drinks=1;
      }
      result=pair+(choice===1?" talked until closing.":" sang the roof off the Tavern.")+" Both +"+gain+" morale."+(choice===0?" Supper cost 12 gold.":"");
    }
  }else if(e.kind==="library"){
    if(choice===0&&e.monster){
      learnMonster(ix,t,e.monster,12);
      result=h.name+" copied the drawing. +12 research on "+ix.monster(e.monster).name+".";
    }else if(choice===0){morale(h,2);result=h.name+" put the book away safely. +2 morale.";}
    else if(choice===1&&h.technique){
      for(const x of available(t))morale(x,3);
      result=h.name+" taught the guard to the guild. Fit heroes at home gain 3 morale.";
    }else if(choice===1){later("lesson");result=h.name+" will demonstrate the guard on day "+(t.day+2)+" or on returning home.";}
    else if(e.roll<=25){later("nightmare");bad=true;result=h.name+" is cursed. Nightmares will cost 30 fatigue on day "+(t.day+2)+" or on return.";}
    else if(h.livingInk){morale(h,5);result=h.name+" knew the words this time. +5 morale.";}
    else{h.livingInk=true;h.stats={...h.stats,INT:h.stats.INT+1};result=h.name+" deciphered the living ink. +1 INT.";}
  }else if(e.kind==="invite"){
    if(!choice){
      const guest=structuredClone(e.guest!);
      s.visitor={hero:guest,from:h.id,name:h.name,relation:e.relation!,until:t.day+4};
      t.recruits.unshift(guest);
      result=guest.name+" is looking for work through day "+s.visitor.until+". Choose a class and sign them under Looking for work.";
    }else result=h.name+" sent word that the guild has no vacancy.";
  }else if(choice===0){later("help");result=h.name+" will bring timber on day "+(t.day+2)+" or on return.";}
  else{t.stash.push("bandages","bandages");result=h.name+" left two rolls of bandages in the store room.";}
  report(t,e.title,result,bad);
  return t;
}

export function welcomeGuest(t:TownState,h:Hero){
  const v=t.evenings?.visitor;
  if(!v||v.hero.id!==h.id)return;
  delete t.evenings!.visitor;
  const sponsor=t.roster.find(x=>x.id===v.from);
  if(!sponsor)return;
  for(const [a,b] of [[h,sponsor],[sponsor,h]] as const)
    (t.companions.bonds[a.id]??=[]).push({id:b.id,name:b.name,returns:0,rescues:0,last:t.day,floor:0,connection:v.relation});
  rememberMaster(t,sponsor.id,1,"Welcomed "+h.name);
  report(t,"A familiar face",sponsor.name+" welcomed "+h.name+" to the guild. +1 trust in you.");
}
