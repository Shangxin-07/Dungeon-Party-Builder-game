import {takeLine} from "./variation";
import {sharedEvening} from "./social";
import {teach,lessonSkill} from "./succession";
import {atOdds,oldFriends,milestone,togetherAgain,truceNeeded} from "./bondHistory";
import {fragment,draw} from "./episodes";
import {chosen} from "./routes";
import {note} from "../chronicle";
import {mournFriend} from "./care";
import {venueVisit} from "./settlement";
import {wordSpreads} from "./leadership";
import {temperament} from "../temperament";
import {betray,opinion} from "./loyalty";
import {standing,maxHp} from "./read";
import {hashText} from "../rng";
import type {Hero} from "../hero";
import type {Index} from "../library";
import {nudgeMorale} from "../morale";
import {edit,news} from "./internal";
import {awaySet,readyAtHome,stillMissing} from "./read";
import {tales} from "./stories";
import {voice} from "./voice";
import type {TownState,Outing} from "./state";

type Path="honour"|"avenge"|"finish";
export type Tribute={id:string;day:number;fallen:string;name:string;who?:string;floor:number;
  risk?:string;comforted?:number;anniversary?:number;remembrance?:{who:string;name:string;text:string};guilt?:boolean;
  words:string;path?:Path;ending?:string;done?:number;grieved?:boolean};
export type Memory={name:string;day:number;who:string;title:string;text:string};

export function memory(t:TownState,h:Hero,title:string,text:string){
  const s:NonNullable<TownState["stories"]>=t.stories??={threads:[]};
  note(t,h.id,text,title!=="Between delves");
  s.memories=[{name:h.name,day:t.day,who:h.id,title,text},...s.memories??[]].slice(0,32);
  news(t,h.name+" · "+text,"story");
}

export function growTogether(ix:Index,t:TownState,home:Hero[],intact=true){
  const counts=t.sceneCounts??={};
  for(const h of home){
    for(const b of t.companions.bonds[h.id]??[]){
      const friend=home.find(x=>x.id===b.id);
      if(!friend)continue;
      const other=t.companions.bonds[b.id]?.find(x=>x.id===h.id);
      if(!other)continue;
      if(b.relationship==="mentor"&&!b.learned){
        b.lessons=(b.lessons??0)+1;
        if(b.lessons===3){
          b.learned=lessonSkill(friend);
          memory(t,h,"The third lesson",friend.name+" let me take the lead today. "+teach(ix,t,h,friend));
        }
      }else if(atOdds(b)&&h.id<friend.id&&intact){
        const estranged=b.relationship==="estranged";
        b.truce=(b.truce??0)+1;
        other.truce=b.truce;
        const need=Math.max(truceNeeded(b),truceNeeded(other));
        if(b.truce>=need){
          if(need===4){
            delete b.abandoned;
            delete other.abandoned;
            h.grudges=h.grudges?.filter(id=>id!==friend.id);
            friend.grudges=friend.grudges?.filter(id=>id!==h.id);
          }
          togetherAgain(t,b,other,need===4?"Forgiven after four safe delves":estranged?"Found their way back to each other":"Settled a rivalry");
          note(t,friend.id,h.name+takeLine(t,"truce-reply",[
            " and I can count on each other again."," and I have agreed to start fresh.",
            " and I talked on the climb back. I’m glad we did."," took the first step. I took the next.",
            " has my back again. I’ll be there too."," shook my hand at the gate. That’s enough for me."
          ]));
          if([h,friend].some(x=>counts["bondDay/"+x.id]===t.day)){
            note(t,h.id,"I can count on "+friend.name+" again.");
            continue;
          }
          counts["bondDay/"+h.id]=counts["bondDay/"+friend.id]=t.day;
          if(estranged){
            memory(t,h,"Back in step",friend.name+takeLine(t,"back-in-step",[
              " waited for me at the last stair. We walked the rest together.",
              " whistled our old signal. I answered without thinking.",
              " dug out our old pack list. We still divide the weight the same way.",
              " fell in beside me. We picked up a conversation we started months ago.",
              " offered me the last apple. We took a bite each like we used to.",
              " asked if I’d take the next watch with them. I said yes."
            ])+voice(h," I’ve missed that."," It felt familiar."," I missed the stubborn bastard."));
            continue;
          }
          memory(t,h,"A truce",need===4?"Four trips since the desertion. "+friend.name+takeLine(t,"forgive",[
            " stayed beside me every time. I can forgive that.",
            " brought up the rear. I’ve stopped looking back to check.",
            " came back for me at the fork. I’m ready to let it go.",
            " held the light until the last of us came through. We’re square.",
            " kept pace with the slowest. I’m done counting.",
            " put a hand out at the last stair. This time I took it."
          ]):friend.name+[
            " held the lantern for me all the way out. Twice now. I’m done keeping score.",
            " waited for me at the last turning. I’d have walked straight past it.",
            " offered me the last mouthful of water. We shared it.",
            " checked my rope before their own. I checked theirs.",
            " picked the thorns out of my sleeve. We both apologised.",
            " saved the last joke for me. It was dreadful. I laughed anyway."
          ][draw(t,"truce",6)]+" We’ll cover each other again.");
        }
      }else if([h,friend].some(x=>counts["bondDay/"+x.id]===t.day))continue;
      else if(b.relationship==="friends"&&other.relationship==="friends"&&h.id<friend.id&&intact){
        oldFriends(t,h,friend,b,other);
      }else if(!b.relationship&&!other.relationship&&b.returns>=4&&h.id<friend.id){
        if(h.alignment!==friend.alignment&&h.alignment!=="neutral"&&friend.alignment!=="neutral"&&b.returns>=4){
          counts["bondDay/"+h.id]=counts["bondDay/"+friend.id]=t.day;
          other.relationship=b.relationship="rivals";
          for(const link of [b,other])milestone(t,link,"Fell out over conflicting values");
          memory(t,h,"A falling out",friend.name+[
            " and I can’t agree who deserves saving.",
            " and I had it out over leaving the slowest behind.",
            " and I nearly came to blows about who gets the last bandage.",
            " won’t wait for stragglers. We argued all the way up.",
            " thinks the strong should get first pick of the food. We can’t agree.",
            " and I had words about pocketing a dead hand’s last coin."
          ][draw(t,"falling-out",6)]+" We won’t cover each other. Two clean delves together could mend this.");
        }else if(b.returns>=6){
          togetherAgain(t,b,other,"Became friends on the way home");
          counts["bondDay/"+h.id]=counts["bondDay/"+friend.id]=t.day;
          memory(t,h,"Old hands",friend.name+takeLine(t,"friendship",[
            " left a place for me at the noisy end of the table."," took the long watch so I could finish a letter.",
            " carries a spare lace since the day my boot came apart."," spotted my bad hand and cut my bread without a word.",
            " saves the burnt bits for me."," has learnt my trick for getting burrs out of wool.",
            " knows which stories I tell when I’m scared."," whistles the second half whenever I start a tune.",
            " taps a rhythm on my shield when I start to panic."," always swaps me the heel of the loaf.",
            " can find my laugh in a crowded room."," calls the long way home our shortcut.",
            " has learnt to undo my pack with one hand."," keeps the worst jokes for the climb back.",
            " waited on the stairs while I found the words."," makes two cups of tea without asking.",
            " can mend my boot without waking me."," saves me the corner of the pie.",
            " hums the bass part when I sing flat."," knows to sit beside me when I go quiet.",
            " gave my terrible sketch pride of place over the bunk."," remembers how I take my tea.",
            " splits the last apple without being asked."," tied a knot in my scarf so I’d remember market day.",
            " knows when I need a hand before I do."," keeps a spare wick for my lamp.",
            " can tell what I’m thinking by the way I hold my pack."," knows exactly when to make me laugh.",
            " and I can take a watch together without saying a word."," has learnt to lip-read my worst jokes.",
            " knocked twice on my door. That’s our signal for a walk."," knows which boot gives me trouble.",
            " waits at the last step so we come out together."," taught me the tune we whistle at blind corners.",
            " has started signing us up for the same watch."," knows I hate the dark. Never mentions it."
          ])+(b.rescues?takeLine(t,"friends-rescued",[
            " I trust them with my life."," I remember who came back for me."," I owe them a second chance at all this.",
            " I wouldn’t be here without them."," That rescue still means the world to me."," I’d go back for them too."
          ]):takeLine(t,"friends/"+h.alignment,voice(h,
            [" I want to be that kind of friend too."," I’m glad we found each other."," I’ll take their next watch.",
             " I hope they know how much that means."," I’ve saved them a place."," I’ll try to be there when it counts."],
            [" We’re friends."," We work well together."," I’ve got someone I can count on.",
             " I asked them round for tea."," I’m keeping them on my crew if I can."," We make a good pair."],
            [" Damn it. I’d go back for them."," Tell anyone we’re friends and I’ll deny it."," I’d even split the last coin. Almost.",
             " I think I like the bastard."," I’m telling them where I hide the good stuff."," I’ll break a nose for them. Just one."]
          ))));
        }
      }
    }
  }
}
const keepsakes:Record<keyof typeof tales,string>={
  steps:"I found one little mitten in the pack. I know where to look for its twin.",
  bell:"Somebody ought to answer those three knocks.",
  farm:"There’s a seed sack here with a letter home folded inside.",
  badge:"The last page is just a drumbeat, written out over and over.",
  grave:"I promised we’d go looking for Pell’s shovel.",
  ink:"I can’t leave a question mark on the last page of that notebook.",
  coast:"I can still smell salt on the rope.",
  debt:"The bailiff is still using that name. Even now.",
  pay:"There’s a list of unpaid soldiers sewn into the lining.",
  tally:"That shift token is worn smooth around the seven.",
  kin:"I’ll have to tell the family down in the Warrens.",
  shrine:"I’d like to put a stone on the steps."
};
function heir(t:TownState,id:string,spoken=new Set<string>()){
  const score=(h:Hero)=>{
    const b=t.companions.bonds[h.id]?.find(x=>x.id===id);
    return b?b.returns+3*b.rescues+(b.relationship?5:0)+(b.connection?2:0):0;
  };
  return t.roster.filter(h=>!h.porter&&h.condition!=="dead").sort((a,b)=>score(b)-score(a)||Number(spoken.has(a.id))-Number(spoken.has(b.id)))[0];
}
export function tributeDay(ix:Index,t:TownState,previous:TownState){
  const away=awaySet(t);
  const spoken=new Set<string>();
  for(const m of t.memorial){
    const id=m.heroId;
    if(!id||m.fate!=="dead"||previous.memorial.some(x=>x.heroId===id&&x.fate==="dead"))continue;
    const s:NonNullable<TownState["stories"]>=t.stories??={threads:[]};
    mournFriend(t,id,m.name);
    const h=heir(t,id,spoken);
    const again=h&&spoken.has(h.id)&&t.memorial.some(x=>x.heroId!==id&&x.fate==="dead");
    if(h)spoken.add(h.id);
    const q=s.threads.find(x=>x.who===id&&x.stage!=="done");
    const b=h&&t.companions.bonds[h.id]?.find(x=>x.id===id);
    const risk=m.cause==="raid"?undefined:s.risks?.[id];
    const guilt=b?.revived?.day===t.day;
    const line=!h?"The guild remembers "+m.name+".":(guilt?m.name+" got me back on my feet. I couldn’t do the same for them. ":b?.relationship==="mentor"?"I still turn to "+m.name+" to check my grip. ":
      b?.relationship==="estranged"?"I kept putting off that walk with "+m.name+". Now I can’t ask. ":
      b?.relationship==="rivals"?"I thought I wanted the last word with "+m.name+". I didn’t. ":
      q?"I’ve been sorting through "+m.name+"’s things. ":
      b?.returns===2?"Twice I walked home with "+m.name+". I kept looking back on the stairs today. ":
      b?.returns?"I came home with "+m.name+" "+b.returns+(b.returns===1?" time. ":" times. "):m.name+fragment(t,"tribute",["’s chair is empty. "," left a coat on the peg. I can’t move it. "," still has a tick beside their name on the slate. "," should be here for the roll call. "," won’t need waking for the watch. "]))+
      (q?keepsakes[q.key]+" "+voice(h,"May I finish the search?","Let me see this through.","This is mine to settle."):
      voice(h,"Can we do something for them?","What do we do with their things?","Somebody’s going to pay."));
    const raised=m.record.returnsFromDeath?.at(-1);
    const repeat=raised && h ? m.name+" came back to us on day "+raised.day+". "+
      fragment(t,"second-loss",["I kept the extra place set. I thought we’d need it again.",
        "I can still hear the cheer that went up. I wish I could hear it now.",
        "We had more time than I thought we would. It still wasn’t enough."])+
      (guilt?" They saved me today. I couldn’t save them.":"")+(q?" Let me finish what they started.":"") : undefined;
    const words=(repeat??(again&&!q&&!guilt?("And "+m.name+". "+[
      "I can’t take in another name today.","We’ll have to tell the others together.","Give me a moment before we go on.",
      "Someone help me gather up their things.","I’m staying for the whole roll call."
    ][draw(t,"roll-call",5)]):line))+(risk?" You sent "+m.name+" "+risk+". You knew the risk.":"");
    (s.tributes??=[]).push({risk,guilt,id:id+"-"+t.day,day:t.day,fallen:id,name:m.name,who:h?.id,floor:Math.max(1,m.floor),words});
    news(t,words,"story");
  }
  for(const v of t.stories?.tributes??[]){
    if(t.roster.some(x=>x.id===v.fallen))continue;
    const h=t.roster.find(x=>x.id===v.who);
    if(h&&!away.has(h.id))mourn(ix,t,v,h,away);
    if(v.ending)continue;
    if(!h){
      if(stillMissing(t,v.who))continue;
      const next=heir(t,v.fallen);
      if(!next)continue;
      v.who=next.id;
      v.words="I’ll take up the watch for "+v.name+".";
    }
    if(h&&!v.grieved&&!away.has(h.id)){
      nudgeMorale(ix,h,v.guilt?-5:-3,"Grieving for "+v.name,t.day);
      if(v.risk){
        const before=opinion(t,h.id).score;
        const after=betray(t,h.id,"loss",10,"Sent "+v.name+" "+v.risk).score;
        const loss=before-after;
        wordSpreads(t,h.id,-2,"Reckless orders cost "+v.name+" their life");
        v.words+=" −"+loss+" trust in you.";
      }
      v.grieved=true;
    }
  }
}
/** The fallen hero's personal quest still waiting for someone to finish it. */
export function tributeQuest(t:TownState,v:Tribute){
  return t.stories?.threads.find(q=>q.who===v.fallen&&q.stage!=="done");
}
export function goalText(t:TownState,v:Tribute){
  const q=tributeQuest(t,v);
  if(v.ending)return v.ending;
  if(v.path==="avenge")return  "Kill a monster on floor "+v.floor+" and complete the delve.";
  if(v.path==="finish"&&q)return "Finish “"+tales[q.key].title+"” on floor "+tales[q.key].floor+" or deeper and complete the delve.";
  return v.words;
}
export function tribute(ix:Index,town:TownState,id:string,path:Path){
  const t=edit(town),v=t.stories?.tributes?.find(x=>x.id===id);
  const h=t.roster.find(x=>x.id===v?.who);
  if(!v||!h||v.ending||v.path||awaySet(t).has(h.id)||path==="finish"&&!tributeQuest(t,v))return town;
  v.path=path;
  if(path==="honour"){
    const prior=t.stories?.tributes?.some(x=>x!==v&&x.day===v.day&&x.path==="honour");
    v.ending=(prior?h.name+fragment(t,"shared-supper",[
      " told a story over supper about "," led the toast at supper for "," passed round a sketch at supper of ",
      " asked for a minute’s silence at supper for "," saved the last song at supper for "
    ])+v.name:h.name+" set a place for "+v.name+" at supper")+". Everyone at home gained 3 morale.";
    v.done=t.day;
    const away=awaySet(t);
    for(const x of t.roster)if(!away.has(x.id))nudgeMorale(ix,x,3,"Remembering "+v.name,t.day);
  }
  news(t,goalText(t,v),"story");
  return t;
}
export function fulfilTributes(ix:Index,t:TownState,o:Outing,home:Hero[]){
  for(const v of t.stories?.tributes??[]){
    const h=home.find(x=>x.id===v.who);
    if(!v.path||v.ending||!h||o.left<v.day||o.result.outcome!=="returned"||o.result.orders.mission)continue;
    const q=tributeQuest(t,v);
    if(v.path==="finish"&&q&&o.result.deepestFloor>=tales[q.key].floor){
      const a=tales[q.key];
      h.stats={...h.stats,[a.stat]:h.stats[a.stat]+1};
      v.ending=h.name+" finished "+v.name+"’s search. From the last page · “"+(chosen(t,q)?.discovery??"")+" "+a.find+"” +1 "+a.stat+".";
      q.stage="done";
      q.ending=v.ending;
    }else if(v.path==="avenge"&&o.result.floorKills[v.floor]){
      nudgeMorale(ix,h,8,"Avenged "+v.name,t.day);
      v.ending=h.name+" avenged "+v.name+" on floor "+v.floor+". +8 morale.";
    }else continue;
    v.done=t.day;
    news(t,v.ending,"story");
  }
}

/** Only the departure order and kit are public. Never inspect a pending result. */
export function rememberOrders(ix:Index,t:TownState,party:Hero[]){
  if(t.camp)return;
  const risk=party.length===1 && !party[0]!.pack.some(id=>ix.item(id).tags.includes("heal")) &&
    (party[0]!.hp<maxHp(ix,party[0]!)||t.orders.retreat.kind==="never");
  for(const h of party){
    if(t.stories?.risks)delete t.stories.risks[h.id];
    if(risk){
      const s:NonNullable<TownState["stories"]>=t.stories??={threads:[]};
      (s.risks??={})[h.id]=h.hp<maxHp(ix,h)?"down hurt, alone and without medicine":"alone without medicine or permission to retreat";
    }
  }
}

// Two mourners from one loss report share a night, not two mirrored notices.
function sharedWatch(ix:Index,t:TownState,v:Tribute,h:Hero,x:Hero){
  if(v.guilt||v.risk||h.condition!=="ok")return false;
  const other=t.stories?.tributes?.find(w=>w.who===x.id && w.day===v.day && w.floor===v.floor &&
    w.grieved && !w.comforted && !w.guilt && !w.risk && !t.roster.some(a=>a.id===w.fallen));
  if(!other)return false;
  v.comforted=other.comforted=t.day;
  nudgeMorale(ix,h,2,"Comforted by "+x.name,t.day);
  nudgeMorale(ix,x,2,"Comforted by "+h.name,t.day);
  const names=v.name+" and "+other.name;
  memory(t,h,"Keeping watch",x.name+" sat with me until dawn. We told stories about "+names+". Both +2 morale.");
  note(t,x.id,"I stayed up with "+h.name+". We tried to remember the first time we met "+other.name+".",true);
  return true;
}

function mourn(ix:Index,t:TownState,v:Tribute,h:Hero,away:Set<string>){
  if(!v.grieved)return;
  if(!v.comforted&&t.day>=v.day+3){
    const friends=t.roster.filter(x=>!x.porter&&x.id!==h.id&&!away.has(x.id)&&x.condition==="ok"&&
      !t.companions.bonds[h.id]?.some(b=>b.id===x.id&&atOdds(b)));
    const x=friends.find(x=>t.companions.bonds[h.id]?.some(b=>b.id===x.id&&b.returns))??friends[0];
    if(x && !sharedWatch(ix,t,v,h,x)){
      v.comforted=t.day;
      nudgeMorale(ix,h,2,"Comforted by "+x.name,t.day);
      memory(t,h,"Keeping watch",x.name+" sat with me until dawn. "+(v.guilt?"I finally said it out loud. I wish it had been me.":v.risk?"I still think we could have brought "+v.name+" home.":"We told every story we knew about "+v.name+".")+" +2 morale.");
    }
  }
  if(!v.anniversary&&t.day>=v.day+30){
    v.anniversary=t.day;
    const buried=t.memorial.some(m=>m.heroId===v.fallen&&m.buried);
    const text=(buried?"I left a lantern by the grave. ":"I lit a lantern by the shaft. ")+
      (v.ending?"I told "+v.name+" how it all worked out.":"There’s still something I owe "+v.name+".");
    v.remembrance={who:h.id,name:h.name,text};
    memory(t,h,"A month without "+v.name,text);
    if(v.ending)nudgeMorale(ix,h,2,"Remembered "+v.name,t.day);
  }
}

/** A quiet day between decisions. Visits never spend the player's gold or goods. */
export function townVisits(ix:Index,t:TownState){
  const s=t.stories;
  if(!s||t.camp||t.closed||t.day<(s.nextVisit??0)||t.evenings?.pending||s.tributes?.some(v=>v.day===t.day))return;
  const away=awaySet(t);
  const home=t.roster.filter(h=>readyAtHome(h,away));
  const pairs=home.flatMap(h=>home.filter(x=>x!==h&&t.companions.bonds[h.id]?.some(b=>
    b.id===x.id&&b.returns>=2&&!atOdds(b))).map(x=>({h,x})));
  if(!pairs.length)return;
  if(!s.nextVisit){s.nextVisit=t.day+3;return;}
  const fresh=pairs.filter(p=>p.h.id!==s.lastHost);
  const pool=fresh.length?fresh:pairs;
  const roll=hashText("visit/"+t.seed+"/"+t.day);
  const {h,x}=pool[roll%pool.length]!;
  s.lastHost=h.id;
  s.nextVisit=t.day+5+roll%4;
  if(venueVisit(ix,t,h,x,hashText("venue/"+t.seed+"/"+t.day)))return;
  const a=t.companions.bonds[h.id]?.find(b=>b.id===x.id);
  const b=t.companions.bonds[x.id]?.find(b=>b.id===h.id);
  if(a&&b)sharedEvening(t,a,b,"a quiet evening together");
  const trait=temperament(h).name;
  const name=x.name;
  let text:string;
  if(trait==="Bookish"&&standing(t,"library")){
    text=name+" and I found the old survey maps in the Library. We’ve marked the safe turns. Both +2 morale.";
  }else if(trait==="Sociable"&&standing(t,"tavern")){
    text=voice(h,"I saved a seat for ","I split a pie with ","I let ")+name+
      (h.alignment==="evil"?" win at cards. Once.":" at the Tavern.")+" Both +2 morale.";
  }else if(trait==="Practical"){
    t.stash.push("bandages");
    text=name+" helped me tear a worn shirt into strips. One roll of bandages stored. Both +2 morale.";
  }else if(trait==="Driven"){
    text=name+" took the night watch with me. We practised footwork between bells. Both +2 morale.";
  }else{
    x.fatigue=Math.max(0,x.fatigue-5);
    text="I took the last hour of "+name+"’s watch. They got some sleep. Up to 5 fatigue cleared. Both +2 morale.";
  }
  for(const hero of [h,x])nudgeMorale(ix,hero,2,"Time together",t.day);
  memory(t,h,"Between delves",text);
}
