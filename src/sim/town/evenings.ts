import {voice} from "./stories";
import {applyKills} from "../dungeon";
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

type Kind="social"|"tavern"|"library"|"invite"|"gift";
type Event={day:number;kind:Kind;who:string;other?:string;title:string;text:string;
  social?:"argument"|"lesson"|"meal";roll:number;monster?:string;guest?:Hero;relation?:string;choices:string[];cost?:number};
type Entry={day:number;title:string;text:string};
export type Evenings={
  lastText?:string;
  nextDay?:number;
  paint?:{until:number;sign:string};
  wigs?:{until:number;donors:Record<string,{id:string;name:string}>};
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
  if(s.paint && t.day>s.paint.until) delete s.paint;
  if(s.wigs && t.day>s.wigs.until) delete s.wigs;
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
  if(t.day<(s.nextDay??s.last+4)||s.later)return;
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
  const social=pairs.filter(({b})=>b.returns>=2&&!b.abandoned&&(!b.relationship||b.relationship==="rivals"));
  if(s.recent.length&&social.length&&(tavern||library))kinds.push("social");
  if(!kinds.length)return;
  const fresh=kinds.filter(k=>!s.recent.includes(k));
  const poolKinds=fresh.length?fresh:kinds.filter(k=>k!==s.recent.at(-1));
  const kind=s.recent.length&&poolKinds.length?rng.pick(poolKinds):kinds[0]!;
  if(kind===s.recent.at(-1)&&t.day-s.last<8)return;
  const pool=kind==="social"?social.map(x=>x.h):kind==="tavern"?pairs.map(x=>x.h):kind==="invite"?friendly:kind==="gift"?loyal:veteran;
  const score=(h:Hero)=>(s.previous?.[kind]===h.id?-16:0)+(s.speakers.includes(h.id)?-10:0)+(kind==="library"&&h.motivation==="knowledge"?2:0)+
    (kind==="invite"?opinion(t,h.id).score:0)+(h.favourite===kind?1:0);
  const h=[...pool].sort((a,b)=>score(b)-score(a))[0]!;
  const e:Event={day:t.day,who:h.id,kind,roll:rng.int(1,100),title:"",text:"",choices:[]};
  s.nextDay=t.day+createRng(hashText("calendar/"+t.seed+"/"+t.day)).int(3,6);
  if(kind==="social"){
    const b=rng.pick(social.filter(x=>x.h===h)).b;
    e.other=b.id;
    const x=fit.find(x=>x.id===b.id)!;
    const argument=b.relationship==="rivals"||h.alignment!==x.alignment&&e.roll<=65;
    if(argument){
      e.social="argument"; e.title="The last lantern";
      e.text=b.name+" took the only light and left me in the dark. "+voice(h,"Could we talk it through?","We need a rule about that.","I’ll let them stumble home blind next time.");
      e.choices=["Hear both sides · become friends","Take my side · rivals lose mutual cover, I gain 1 trust in you"];
    }else if(h.level!==x.level||e.roll>50){
      e.social="lesson"; e.title="A spare hour";
      e.text=voice(h,"May I show ","I’ll teach ","Somebody has to teach ")+b.name+" how to catch a blade on the guard"+(h.alignment==="good"?"?":".");
      e.choices=["Pair up · mentor and student, both +3 morale","Practise separately · both +1 morale"];
    }else{
      e.social="meal"; e.title="Half a loaf";
      e.text=b.name+" saved half a loaf for me. "+voice(h,"Can we set another place?","I owe them dinner.","Don’t tell anyone I like them.");
      e.choices=["Share a table · become friends","Leave them be · both +1 morale"];
    }
  }else if(kind==="tavern"){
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
    e.text+=h.alignment==="good"?" Has anyone got a paintbrush?":h.alignment==="neutral"?
      " How far do you reckon an empty barrel would bounce?":" Does the well water taste odd to you?";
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
    e.text+=voice(h," Can we share what we learn?"," I’ll take first watch if it starts talking."," Nobody else touches it.");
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
    e.text="My "+e.relation+" "+name+" is looking for work. We used to share a shift. "+voice(h,"Could we give them a chance?","Worth a look over a drink?","Make room. You’ll thank me.");
    e.choices=["Invite · 5 days to decide · 20 gold off signing","Decline without penalty"];
  }else{
    e.title="A favour returned";
    const kept=[...t.companions.requests].reverse().find(q=>q.who===h.id && q.state==="together" && q.agreed);
    e.text=(kept?"You sent me with "+kept.name+". I owe you one. ":"You’ve kept faith with me. ")+"I can lend a hand or share my supplies.";
    e.choices=["Volunteer · 4 timber in two days","Accept a gift · 2 bandages"];
  }
  if(e.text===s.lastText&&kind==="library"){
    e.title="A page out of place";
    e.text="I found a fresh page tucked into my notes. "+(e.monster?"It shows the tracks of a "+ix.monster(e.monster).name+". ":"")+"The ink moves whenever I speak.";
  }
  s.lastText=e.text;
  (s.previous??={})[kind]=h.id;
  s.last=t.day;
  s.pending=e;
  s.recent=[...s.recent.filter(k=>k!==kind),kind];
  s.speakers=[...s.speakers,h.id].slice(-2);
}

// The low rolls are reserved for fires and fights. Use the remaining roll for the stunt.
function afterHours(t:TownState,h:Hero,pair:string,roll:number){
  const state=t.evenings!;
  if(h.alignment==="good"){
    const sign=roll%2?"GUILD HALLL":"GUILD HALL ↑";
    state.paint={until:t.day+2,sign};
    return pair+" repainted the Guild Hall between fits of giggles. The sign reads “"+sign+"”. They painted the door shut from the inside.";
  }
  if(h.alignment==="neutral"){
    const intro=pair+" rolled an empty barrel into the pit. ";
    const outing=t.outings.find(o=>o.heroes.length && !o.barrelScare);
    if(outing && roll<=50){
      outing.barrelScare=true;
      return intro+"A shout echoes up the shaft. "+outing.name+" risks a nasty fright on the way home.";
    }
    if(roll>=81 && t.dungeon.floors[0]!.population>=1){
      t.dungeon=applyKills(t.dungeon,{1:1});
      return intro+"Clonk. One fewer monster in the Diggings.";
    }
    return intro+"After the seventh bounce the entire Tavern started counting. Nobody agrees on the final score.";
  }
  const away=awaySet(t);
  const home=t.roster.filter(x=>!away.has(x.id));
  const donors:NonNullable<Evenings["wigs"]>["donors"]={};
  home.forEach((x,i)=>{
    const donor=home[(i+1)%home.length]!;
    donors[x.id]={id:donor.id,name:donor.name};
  });
  state.wigs={until:t.day+1,donors};
  return pair+" tipped a potion into the well. Everyone at home woke up wearing someone else’s hair. Hats off through day "+(t.day+1)+" while the potion wears off.";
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
  if(e.kind==="social"){
    const x=t.roster.find(x=>x.id===e.other)!;
    const rivals=e.social==="argument"&&choice===1;
    const mentor=e.social==="lesson"&&!choice;
    for(const [a,b] of [[h,x],[x,h]] as const){
      const bond=t.companions.bonds[a.id]?.find(y=>y.id===b.id);
      if(bond&&rivals)bond.truce=0;
      if(bond&&(rivals||!choice))bond.relationship=rivals?"rivals":mentor?(a===h?"student":"mentor"):"friends";
      if(!rivals)morale(a,mentor?3:1);
    }
    if(rivals)rememberMaster(t,h.id,1,"Took my side against "+x.name);
    result=h.name+" and "+x.name+(rivals?" are rivals. They won’t cover each other.":mentor?" practise as mentor and student. Both +3 morale.":choice?" both gain 1 morale.":" are friends. Both +1 morale and closer bonds.");
  }else if(e.kind==="tavern"){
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
      result=choice===2 ? afterHours(t,h,pair,e.roll)+" Both +3 morale." :
        pair+(choice===1?" talked until closing.":" sang the roof off the Tavern.")+" Both +"+gain+" morale."+(choice===0?" Supper cost 12 gold.":"");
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
