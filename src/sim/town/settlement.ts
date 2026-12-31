import {sharedEvening} from "./social";
import {aims,pursue,finishAim} from "./ambitions";
import {retail} from "./demand";
import {economyDay} from "./economy";
import {formerMail,type Pupil} from "./succession";
import {milestone,togetherAgain} from "./bondHistory";
import {houseGuest} from "./civilians";
import {draw,fragment} from "./episodes";
import {preoccupied} from "./mood";
import {diversify} from "./origins";
import {disposition} from "./routes";
import {pickName} from "./start";
import {introduce} from "../ties";
import {filedAway,updateRotation} from "./parties";
import {trust} from "./companions";
import {tales,nextFloor} from "./stories";
import {positionScout} from "./gear";
import {EQUIP_SLOTS,rollRecruit,type Hero} from "../hero";
import type {Index} from "../library";
import {nudgeMorale} from "../morale";
import {knownMonsters,monsterTier} from "../research";
import {createRng,hashText} from "../rng";
import {involved,reconcile} from "./companions";
import {edit,news} from "./internal";
import {leaveGuild,tidyWork} from "./leaving";
import {memory} from "./legacy";
import {hasCivic} from "./civic";
import {opinion,onTownDuty} from "./loyalty";
import {rosterSize,readyAtHome,awaySet,buyPrice,shopStock,standing} from "./read";
import {learnMonster} from "./research";
import {TownError,type TownState} from "./state";
import {voice} from "./voice";

export const roles=["Blacksmith","Innkeeper","Advisor"] as const;
export type Role=typeof roles[number];
export type Retiree={
  pupil?:Pupil;
  hero:Hero;role:Role;day:number;farewell?:string;
  reply?:string;gift?:string;guest?:{id:string;name:string;returns:number};
  reunion?:{day:number;visitor:string;name:string;text:string;count:number};
};
export type Settlement={
  dreams?:Record<string,Role>;
  archives?:TownState["parties"];
  announced?:string[];
  wallets:Record<string,number>;
  called:string[];
  retired:Retiree[];
  visits:number;
  careful?:boolean;
};
function life(t:TownState):Settlement{
  return t.settlement??={wallets:{},called:[],retired:[],visits:0};
}
export const savings=(t:TownState,h:Hero)=>t.settlement?.wallets[h.id]??0;
export function credit(t:TownState,h:Hero,paid:number){
  if(paid)life(t).wallets[h.id]=savings(t,h)+paid;
}
export function toggleCare(town:TownState){
  const t=edit(town);
  life(t).careful=!life(t).careful;
  return t;
}

// One pair per existing quiet evening. Use a separate roll from partner selection.
export function venueVisit(ix:Index,t:TownState,h:Hero,x:Hero,roll:number){
  const sites=["tavern","library","training-yard"].filter(id=>standing(t,id));
  const a=t.companions.bonds[h.id]?.find(b=>b.id===x.id);
  const b=t.companions.bonds[x.id]?.find(b=>b.id===h.id);
  if(!sites.length||!a||!b||a.abandoned||b.abandoned)return false;
  if(a.relationship==="estranged"||b.relationship==="estranged")return false;

  const s=life(t);
  const site=sites[s.visits++%sites.length];
  sharedEvening(t,a,b,"an evening at the "+ix.building(site!).name);
  const both=(n:number,title:string)=>[h,x].forEach(p=>nudgeMorale(ix,p,n,title,t.day));
  const free=!a.relationship&&!b.relationship;
  const rival=()=>{a.relationship=b.relationship="rivals";a.truce=b.truce=0;for(const link of [a,b])milestone(t,link,"Rivalry at the "+ix.building(site!).name);};
  const say=(title:string,text:string)=>{memory(t,h,title,text);return true;};
  if(site==="tavern"){
    if(roll%4===0&&!s.careful&&Math.min(savings(t,h),savings(t,x))>=3){
      const winner=roll%8===0?h:x,loser=winner===h?x:h;
      credit(t,loser,-3);credit(t,winner,3);
      return say("Last throw",(winner===h?"I won 3 gold from "+x.name:x.name+" won 3 gold from me")+" at dice. "+fragment(t,"dice",[
        voice(h,"We shared the last pie.","Double or nothing next week.","Loaded? Prove it."),
        "We used a boot for a cup. The dice still smell.","One die rolled into the soup. Six, apparently.",
        "Our referee fell asleep halfway through.","We had to count the spots by candlelight.",
        "We played on a tray across our knees.","The whole table put money on the wrong one."
      ]));
    }
    if(roll%4===1&&free){
      rival();both(-2,"Tavern argument");
      return say("A disputed score",x.name+" says my dart hit the beam. "+voice(h,"I shouldn’t have shouted.","We’ll settle it below.","That beam was in my way.")+" Rivals · both −2 morale.");
    }
    if(roll%4===2){
      nudgeMorale(ix,x,3,"Tavern champion",t.day);
      return say("The copper cup",x.name+" beat me at skittles. "+cupStory(t)+" "+x.name+" +3 morale.");
    }
    if(free)togetherAgain(t,a,b,"Became friends at the Tavern");
    both(2,"A shared table");
    return say("A shared table",x.name+fragment(t,"shared-table",[
      " kept a seat for me by the fire. "," made room on the windowsill. We ate with our feet outside. ",
      " saved me the crisp corner of the pie. "," caught me drawing faces in the spilled ale. ",
      " put my mug on the warm side of the hearth. "," shared the last spoon with me. ",
      " showed me how to fold a napkin into a rat. "," talked me into trying pickled pears. "
    ])+(free?"We’re friends now. ":"")+"Both +2 morale.");
  }
  if(site==="library"){
    const subjects=[...knownMonsters(t)].filter(id=>monsterTier(ix,t,id)<3);
    const id=subjects[Math.floor(roll/3)%subjects.length];
    const forbidden=roll%3===0&&!s.careful;
    const points=forbidden?15:8;
    if(id)learnMonster(ix,t,id,points);
    else t.stash.push("bandages");
    const discovery=id?" +"+points+" research on "+ix.monster(id).name+".":" We copied a field dressing pattern. +1 bandages.";
    if(forbidden){
      nudgeMorale(ix,h,-3,"Forbidden pages",t.day);
      return say("The chained folio",x.name+fragment(t,"cipher",[" read the cipher. "," found the key under the wax. "," held the page to a mirror. ",
        " read every third word aloud. "," picked out the letters by touch. "," spotted a second hand beneath the ink. ",
        " lined the holes up against the lamp. "," read the first letter of each line. "])+voice(h,"I wish we’d left it locked.","That’s my handwriting. How?","I know what it costs now.")+" I lost 3 morale."+discovery);
    }
    return say("Two sets of notes",[
      x.name+" traced the drawings while I translated the margins.",
      "I read the measurements aloud. "+x.name+" stopped me at the third one. A copying error.",
      x.name+" and I each drew what we remembered. The differences were useful.",
      "There was a second column under the binding. "+x.name+" spotted it.",
      "I spent the evening arguing with "+x.name+" over a single footprint. We checked the casts.",
      x.name+" held the lamp behind the page. The old ink showed through.",
      x.name+" made a clay model. I had to turn it upside down before it made sense.",
      "I laid out the scraps in date order. "+x.name+" put them in floor order instead.",
      x.name+" borrowed the cook’s scales. We weighed every sample twice.",
      "I folded the map along its old creases. "+x.name+" found a whole tunnel in the fold."
    ][draw(t,"paired-study",10)]!+discovery);
  }
  if(roll%5===0&&!s.careful){
    h.injuries.push({id:"twisted-ankle",days:1});
    return say("A bad landing",x.name+" caught my shield in the Training Yard. Twisted ankle · 1 day.");
  }
  if(free&&roll%2===0){
    rival();
    return say("First blood",x.name+" beat me by a hair. We’re rivals now. Two trips together can settle it.");
  }
  if(free){
    const teacher=(t.records[h.id]?.trips??0)>=(t.records[x.id]?.trips??0)?h:x;
    a.relationship=teacher===h?"student":"mentor";
    b.relationship=teacher===h?"mentor":"student";
    return say("After drills",(teacher===h?"I’ll teach "+x.name:x.name+" will teach me")+" footwork. Return together three times for a permanent lesson.");
  }
  both(2,"Sparring");
  return say("Blunted blades",[
    x.name+" and I practised until the lamps went out.",
    "I finally got past "+x.name+"’s guard. Once.",
    x.name+" chalked the edge of a wooden blade. I’ll need a clean shirt.",
    "I tried to teach "+x.name+" a feint. By supper I was falling for it.",
    x.name+" and I worked on footwork. We’ve worn a circle in the sand."
  ][draw(t,"paired-training",5)]!+" Both +2 morale.");
}

export function spend(ix:Index,t:TownState,h:Hero){
  const gold=savings(t,h);
  if(!gold||h.porter||h.condition!=="ok"||h.owed)return;
  const stock=shopStock(ix,t);
  for(const id of ix.cls(h.classId).startingKit){
    const item=ix.item(id),slot=EQUIP_SLOTS.find(k=>k===item.slot);
    const price=buyPrice(item,t);
    if(!slot||h.equipment[slot]||!stock.includes(id)||slot==="offhand"||
       (slot==="weapon"&&h.equipment.offhand)||!price||price>gold)continue;
    retail(t,item);
    economyDay(t).kit+=price;
    credit(t,h,-price);
    h.equipment[slot]=id;
    if(slot==="weapon")positionScout(ix,h);
    memory(t,h,"My own kit","I spent "+price+" of my own gold on "+item.name+".");
    return;
  }
  if(gold<8)return;
  const away=awaySet(t);
  const home=new Map(t.roster.filter(x=>!away.has(x.id)&&x.condition==="ok").map(x=>[x.id,x]));
  const friend=t.companions.bonds[h.id]?.filter(b=>b.relationship==="friends"&&!b.abandoned&&home.has(b.id)&&
    (b.gifts?.length??0)<7).sort((a,b)=>(a.gifts?.length??0)-(b.gifts?.length??0))[0];
  if(!friend)return;
  const x=home.get(friend.id)!;
  const given=friend.gifts??=[];
  const start=draw(t,"keepsake-gift",keepsakes.length);
  const counts=t.sceneCounts??={};
  const gift=keepsakes.map((_,i)=>(start+i)%keepsakes.length).filter(i=>!given.includes(i))
    .sort((a,b)=>(counts["gift/"+a]??0)-(counts["gift/"+b]??0))[0]!;
  counts["gift/"+gift]=(counts["gift/"+gift]??0)+1;
  given.push(gift);
  economyDay(t).gifts+=4;
  credit(t,h,-4);
  nudgeMorale(ix,x,3,"A gift",t.day);
  memory(t,h,"A little something",keepsakes[gift]!(x)+" −4 gold from my purse. +3 morale for "+x.name+".");
}

// Seven purchases per pair still cap the cost at 28 gold. Append only. Gift indices belong to the giver and recipient pair.
export function cupStory(t:TownState){
  const counts=t.sceneCounts??={};
  const n=counts.cup??0;
  counts.cup=n+1;
  return [
    "The cup leaks but nobody cares.",
    "Someone put a saucer under the cup. It won a prize of its own.",
    "The smith soldered the leak. Now we all miss the little puddle.",
    "They offered us a new trophy. We voted to keep the old one."
  ][n]??fragment(t,"cup",[
    "The saucer goes to whoever finishes last.","We polished the cup with a sleeve. The solder shines brighter than the brass.",
    "We drank from the cup in turns.","We scratched another name on the base.",
    "They let me carry the cup back to its shelf.","The cup’s got a dent exactly the shape of my thumb."
  ]);
}

const keepsakes:((x:Hero)=>string)[]=[
  x=>"I found a little carved fox for "+x.name+".",
  x=>x.name+" kept looking at a painted cup. I went back for it.",
  x=>"A brass clasp for "+x.name+". I wrapped it in a scrap of map.",
  x=>"I left a new pair of socks on "+x.name+"’s bunk.",
  x=>x.name+" has a proper dice bag now. I picked the green one.",
  x=>"I paid the carver to put "+x.name+"’s initials on a whistle.",
  x=>"I gave "+x.name+" a leather notebook. The first page is for us.",
  x=>"I bought "+x.name+" a thumb guard. No more split nails.",
  x=>x.name+" always borrows my comb. Now we’ve got one each.",
  x=>"A little tin for "+x.name+" to keep the chalk dry.",
  x=>"I slipped a packet of candied ginger into "+x.name+"’s pocket.",
  x=>x.name+" got the last blue scarf on the stall. I got a hug.",
  x=>"I had a second mug made for "+x.name+". Same crooked handle as mine.",
  x=>"A brass button for "+x.name+". The tailor sewed it on for free.",
  x=>"I got "+x.name+" a folding spoon. They’ve already pinched my soup.",
  x=>"I found a pocket mirror for "+x.name+". We can see round corners now.",
  x=>x.name+" liked the little wooden badger. I bought it while they were looking away.",
  x=>"A pair of felt soles for "+x.name+". I cut them to size on the stairs.",
  x=>x.name+" has a square of blue glass now. Hold it up to a lamp and it’s morning.",
  x=>"I paid for a stamp of "+x.name+"’s thumbprint in brass.",
  x=>x.name+" can stop using string as a belt. I found a buckle shaped like a trout.",
  x=>"I had a wooden hen made for "+x.name+". Squeeze the tail and it pecks.",
  x=>"Six pear drops for "+x.name+". One for every pocket.",
  x=>x.name+" laughed at the tiny broom. It’s for sweeping crumbs out of a pack.",
  x=>"I got "+x.name+" a pair of bone needles. The eyes are big enough to see by firelight.",
  x=>"I found a thimble for "+x.name+". The old one had daylight through it.",
  x=>x.name+" likes the hard pears. I found the last two on the stall.",
  x=>"I got "+x.name+" a little folding ruler. We measured everything at supper.",
  x=>"A pocket mirror for "+x.name+". It’s got a hare on the back.",
  x=>"I gave "+x.name+" a blue wool cap. It came down over both eyes.",
  x=>x.name+" and I kept passing one flint back and forth. Bought a second and tied it to their belt.",
  x=>"Two oilcloth covers cut from the same scrap. One for my pack, one for "+x.name+"’s.",
  x=>"I had the smith make a pair of hooks so "+x.name+" and I can sling a kettle between our packs.",
  x=>x.name+" lent me a needle last winter. I returned it in a leather roll with six more.",
  x=>"I bought a coil of bright cord. "+x.name+" knotted half round my lamp and half round theirs.",
  x=>"I bought "+x.name+" a spare buckle. Between us we’ve broken three.",
 ];


export const trips=(t:TownState,h:Hero)=>t.records[h.id]?.trips??0;
export const contact=(h:Hero)=>["neighbour","old friend","former companion"][hashText(h.id+"/"+h.name)%3]!;
export function callBlock(t:TownState,h:Hero){
  if(t.camp||t.closed||h.porter||trips(t,h)<inviteAt(h)||awaySet(t).has(h.id)||h.condition!=="ok")return "Needs a veteran at home";
  if(t.settlement?.called.includes(h.id))return "Invitation used";
  if(opinion(t,h.id).score<0)return "Restore trust first";
  if(t.evenings?.visitor||t.evenings?.pending?.kind==="invite")return "Resolve the current invitation first";
}
export function recallGuest(ix:Index,town:TownState,id:string){
  const t=edit(town),s=t.evenings;
  const v=s?.contacts?.find(x=>x.hero.id===id);
  if(!s||!v||v.recalled||s.visitor||s.pending?.kind==="invite"||t.closed||t.camp||
     t.roster.length>=rosterSize(ix,t)||!t.roster.some(h=>h.id===v.from))return town;
  s.contacts=s.contacts!.filter(x=>x!==v);
  (t.sceneCounts??={}).inviteDay=t.day;
  s.visitor={...v,until:t.day+4,recalled:true};
  t.recruits.unshift(v.hero);
  return t;
}
export function callFriend(ix:Index,town:TownState,id:string,names:readonly string[]){
  const t=edit(town),h=t.roster.find(p=>p.id===id);
  if(!h||callBlock(t,h)||t.roster.length>=rosterSize(ix,t))throw new TownError("Invitation unavailable.");
  const rng=createRng(hashText("contact/"+h.id+"/"+h.name));
  const guest=diversify(ix,t,rollRecruit(ix,{id:"contact-"+t.day+"-"+id,name:pickName(t,names,rng)},rng,2));
  const relation=introduce(h,guest,contact(h));
  t.evenings??={last:-10,recent:[],speakers:[],log:[]};
  (t.sceneCounts??={}).inviteDay=t.day;
  t.evenings.visitor={hero:guest,from:id,name:h.name,relation,until:t.day+4};
  houseGuest(t);
  t.recruits.unshift(guest);
  life(t).called.push(id);
  memory(t,h,"A letter home","My "+relation+" "+guest.name+" is looking for work through day "+(t.day+4)+". 20 gold off signing.");
  return t;
}

// Break ties by identity. Prefer a calling that nobody else in the guild has chosen.
export function dreams(t:TownState){
  const chosen={...t.settlement?.dreams};
  const counts={Blacksmith:0,Innkeeper:0,Advisor:0};
  for(const h of t.roster)if(!h.porter&&chosen[h.id])counts[chosen[h.id]!]++;
  for(const h of t.roster){
    if(h.porter||chosen[h.id])continue;
    const score=(r:Role)=>{
      const affinity=r==="Blacksmith"?h.stats.STR+h.stats.END:
        r==="Advisor"?h.stats.INT+h.stats.WIL:h.stats.CHA+h.stats.PER;
      return counts[r]*-100+affinity+(h.favourite===workplace(r)?5:0)+hashText(h.name+"/"+h.id+"/"+r)%7;
    };
    const role=[...roles].sort((a,b)=>score(b)-score(a))[0]!;
    chosen[h.id]=role;
    counts[role]++;
  }
  return chosen;
}
export const workplace=(role:Role)=>role==="Blacksmith"?"blacksmith":role==="Innkeeper"?"tavern":"guild-hall";
export const inviteAt=(h:Hero)=>5+hashText(h.name+h.id)%4;
export const retirementLimits={min:12,max:48};
export function retirementPlan(t:TownState,h:Hero){
  const base=20+hashText(h.id+"/"+h.name)%20;
  const r=t.records[h.id];
  const factors:{reason:string;change:number}[]=[];
  const add=(reason:string,change:number)=>factors.push({reason,change});
  if(h.motivation==="glory")add("Seeking glory",3);
  if(h.level<5)add("Still learning the trade",3);
  if((r?.deepest??0)>=5)add("Served at the Hearthstone or deeper",-2);
  if(r?.returnsFromDeath?.length)add("Returned from death",-2);
  if(t.stories?.threads.some(q=>q.who===h.id&&q.stage==="done"))add("Personal goal reached",-2);
  if(h.injuries.length)add("Injuries",-Math.min(3,h.injuries.length*2));
  if(h.morale<40)add("Low morale",-1);
  const settled=(v:Pick<import("./people").Visit,"plan"|"returned"|"outcome">)=>v.plan?.step===2&&(v.returned||v.outcome==="missed");
  if(t.personal?.requests?.[h.id]?.some(settled)||t.visitArchive?.byHero[h.id]?.some(settled))
    add("A new chapter at home",-1);
  const target=Math.max(retirementLimits.min,Math.min(retirementLimits.max,base+factors.reduce((sum,f)=>sum+f.change,0)));
  return {base,factors,target};
}
export function veteranGoal(t:TownState,h:Hero,role:Role){
  const target=retireAt(t,h);
  // Continuing to serve never delays retirement or resets the reminder.
  const wishes={
    Blacksmith:["I want to see which fittings last twice as long as the maker promised.","I’ll take the broken ones back and show the apprentices where they gave way.","I have a bench plan ready for my first pupil."],
    Advisor:["Give me another term to mark the safe turns on our maps.","I want to bring a new company home along those paths.","I’m ready to put the maps in someone else’s hands."],
    Innkeeper:["I’m collecting a recipe from every crew I walk with.","I want enough stories for a whole winter by the fire.","I’ve saved a seat for the first youngster I teach."]
  }[role];
  const count=trips(t,h);
  if(count<target)return;
  const stage=Math.min(3,Math.floor(count/target));
  return wishes[stage-1]+(stage<3?" · "+count+"/"+((stage+1)*target)+" trips":" · Long service");
}
export const retireAt=(t:TownState,h:Hero)=>retirementPlan(t,h).target;
export const unfinished=(t:TownState,id:string)=>t.stories?.threads.filter(q=>
  (q.heir??q.who)===id&&q.stage!=="left"&&!q.finale&&q.chapter!=="closed")??[];
export function obligations(t:TownState,h:Hero){
  const list:{text:string;fold:string;target?:string}[]=[];
  const add=(text:string,fold="party",target?:string)=>list.push({text,fold,target});
  if(awaySet(t).has(h.id)||h.condition!=="ok")add("Wait for a safe return","away");
  if(t.roster.filter(p=>!p.porter).length<2)add("Recruit another adventurer","recruits");
  if(h.owed)add("Pay "+h.owed+" gold in outstanding shares","market");
  for(const q of t.companions.requests)if(!q.answered&&involved(q,h.id)){
    const other=t.roster.find(p=>p.id===(q.who===h.id?q.friend:q.who));
    add((q.state==="accepted"?"Keep promise to ":"Review request with ")+(other?.name??q.name)+(q.target?" · floor "+q.target+"+":""));
  }
  for(const v of t.stories?.tributes??[])if(v.who===h.id&&!v.done)add("Finish tribute for "+v.name,"party","personal-goals");
  for(const q of unfinished(t,h.id))if(q.stage==="found"||q.chapter==="found")add("Choose the reward for "+tales[q.key].title,"party","personal-goals");
  const e=t.evenings;
  if(e?.pending&&[e.pending.who,e.pending.other].includes(h.id)){
    if((e.pending.remindOn??0)>t.day)add("Town decision deferred until tomorrow","news");
    else add("Answer "+e.pending.title,"event");
  }
  if(e?.visitor?.from===h.id)add("Sign "+e.visitor.hero.name+" or wait until day "+(e.visitor.until+1),"recruits");
  if(e?.later?.who===h.id)add("Wait for town event on day "+e.later.day,"news");
  return list;
}
export function retireBlock(t:TownState,h:Hero,role:Role){
  if(t.camp||t.closed||h.untrained||h.porter||trips(t,h)<retireAt(t,h))return "Needs "+retireAt(t,h)+" trips";
  const first=obligations(t,h)[0];
  if(first)return first.text;
  if(t.settlement?.retired.some(r=>r.role===role))return "Post filled";
  if(!standing(t,workplace(role)))return "Needs "+workplace(role);
}
export function successors(t:TownState,id:string){
  const bond=(p:Hero)=>t.companions.bonds[id]?.find(b=>b.id===p.id);
  const will=t.records[id]?.will,away=awaySet(t);
  const score=(p:Hero)=>{
    const b=bond(p);
    const family=p.roots?.sponsor===id||t.people?.[p.id]?.parents?.includes(id);
    const priority=will?.primary.id===p.id?2000:will?.alternate?.id===p.id?1000:0;
    return priority+(b?.relationship==="student"?150:0)+(family?200:0)+(b?.connection?100:0)+(b?trust(b):0);
  };
  return t.roster.filter(p=>p.id!==id&&!p.porter&&!p.untrained&&!away.has(p.id)&&p.condition==="ok").sort((a,b)=>score(b)-score(a));
}
export function passOn(town:TownState,owner:string,to:string){
  const t=edit(town),q=t.stories?.threads.find(q=>q.who===owner);
  const x=successors(t,owner).find(p=>p.id===to);
  if(!q||!x||!unfinished(t,q.heir??owner).includes(q)||!t.settlement?.retired.some(r=>r.hero.id===owner)
    ||(q.heir&&t.roster.some(p=>p.id===q.heir)))throw new TownError("Choose an available successor.");
  q.heir=x.id;q.heirName=x.name;
  if(q.stage==="offer"){
    q.stage="search";
    (t.sceneCounts??={})["story/"+owner]=disposition(x)*5;
  }
  if(q.chapter==="lead")q.chapter="search";
  memory(t,x,"A promise to "+q.name,"I’ll carry on "+q.name+"’s search. "+tales[q.key].title+" · floor "+(q.stage==="done"?nextFloor(q):tales[q.key].floor)+".");
  return t;
}
export function succession(town:TownState,slot:number,id?:string,formerId?:string){
  const t=edit(town),p=t.parties[slot];
  if(!p||filedAway(t,slot))throw new TownError("Wait for the party to return.");
  if(!id){(life(t).archives??=[]).push(p);t.parties.splice(slot,1);return t;}
  const gap=p.former?.find(f=>!f.replacement&&(!formerId||formerId===f.id));
  const x=successors(t,"").find(h=>h.id===id&&!p.heroes.includes(id));
  if(!gap||!x)throw new TownError("Choose an available replacement.");
  gap.replacement=x.name;
  t.rotationPair=updateRotation(t,p.heroes,[...p.heroes,id]);
  p.heroes.push(id);
  memory(t,x,"Joining "+p.name,"I’m taking "+gap.name+"’s place in "+p.name+".");
  return t;
}
// Each phase gets a short window. Eligibility stays independent of reminders.
export function deferService(town:TownState,id:string,days:7|30|"stop"){
  const t=edit(town),rec=t.records[id],h=t.roster.find(x=>x.id===id);
  if(!rec||!h)return town;
  if(days==="stop"){
    rec.retirementSeen="ready";
    delete rec.retirementPrompt;
  }else{
    delete rec.retirementSeen;
    rec.retirementPrompt={phase:trips(t,h)>=retireAt(t,h)?"ready":"soon",day:t.day+days};
  }
  return t;
}

export function serviceNotice(t:TownState){
  if(t.camp||t.closed)return;
  const goals=dreams(t),away=awaySet(t);
  return t.roster.flatMap(h=>{
    if(away.has(h.id)||h.condition!=="ok")return [];
    const left=retireAt(t,h)-trips(t,h);
    const phase=left>0?"soon" as const:"ready" as const;
    const rec=t.records[h.id];
    if(!rec||h.porter||h.untrained||left>2)return [];
    const {retirementSeen:seen,retirementPrompt:prompt}=rec;
    if(seen==="ready"||seen===phase)return [];
    // Skip the advance reminder in the first month, unless explicitly requested.
    if(phase==="soon"&&!prompt&&t.day-rec.joined<30)return [];
    if(prompt){
      if(t.day<prompt.day)return [];
      if(prompt.phase==="ready"&&phase==="soon")return [];
      if(prompt.phase===phase&&t.day>=prompt.day+3)return [];
    }
    return [{h,left,phase,role:goals[h.id]!}];
  }).sort((a,b)=>a.left-b.left)[0];
}

export function weeklyBenefit(t:TownState,h:Hero,role:Role){
  const original=h.favourite==="tavern"?"Innkeeper":h.classId==="fighter"?"Blacksmith":
    ["mage","cleric"].includes(h.classId)?"Advisor":"Innkeeper";
  return (t.settlement?.dreams?.[h.id]??(t.roster.some(x=>x.id===h.id)?dreams(t)[h.id]:original))===role?2:1;
}

export function visitors(t:TownState,id:string){
  const away=awaySet(t);
  const bonds=t.companions.bonds[id]??[];
  return t.roster.filter(h=>!away.has(h.id)&&h.condition==="ok"&&
    bonds.some(b=>b.id===h.id&&(b.returns||b.connection||b.relationship)));
}

export function visitRetiree(town:TownState,id:string,visitor:string){
  const t=edit(town),r=t.settlement?.retired.find(x=>x.hero.id===id);
  const h=visitors(t,id).find(x=>x.id===visitor);
  if(!r||!h||t.closed||!standing(t,workplace(r.role))||t.day< (r.reunion?.day??r.day)+7)
    throw new TownError("Wait for a friend at home and an open workplace.");
  const bond=t.companions.bonds[id]!.find(b=>b.id===visitor)!;
  const count=(r.reunion?.count??0)+1;
  const lines={
    Innkeeper:["still knows how I take my tea.","saved me the heel of the loaf. We used to fight over it.","let me lick the spoon while the kitchen was empty."],
    Advisor:["left a blank space on the map for me to fill in.","asked me to check the names in the old roll.","kept our first report, spelling mistakes and all."],
    Blacksmith:["still knows the shape of my hand. The grip fits perfectly.","let me work the bellows until the rain stopped.","showed me a crooked nail from the old gate."]
  }[r.role];
  const shared=bond.rescues?" We still remember the rescue.":bond.returns?
    " We made it home together "+(bond.returns===1?"once":bond.returns+" times")+".":"";
  const reply=bond.relationship==="estranged"?" We had to learn how to talk to each other again.":bond.relationship==="rivals"?" We still disagree about who was braver.":
    h.alignment==="evil"?" I missed that stubborn bastard.":" I’d forgotten how much I missed those talks.";
  const text=r.hero.name+" "+lines[(count-1)%lines.length]+(count===1?shared:count===2?reply:"");
  r.reunion={day:t.day,visitor,name:h.name,text,count};
  memory(t,h,"Visiting "+r.hero.name,text);
  memory(t,r.hero,"An old companion",h.name+" came to see me at work.");
  return t;
}

export function retire(town:TownState,id:string,role:Role,heir?:string){
  const t=edit(town),h=t.roster.find(p=>p.id===id);
  if(!h||!roles.includes(role)||retireBlock(t,h,role))throw new TownError("Retirement unavailable.");
  const callings=life(t).dreams=dreams(t);
  const home=new Set(visitors(t,id).map(v=>v.id));
  const friend=successors(t,id).find(x=>home.has(x.id));
  const bond=t.companions.bonds[id]?.find(b=>b.id===friend?.id);
  const line=role==="Innkeeper"?"I’ll leave a lamp lit until the last of you is home.":role==="Advisor"?"This time I’ll be the one reading the reports. Bring everyone back.":"I know where a blade breaks. I’ll make yours hold.";
  const replies=[
    "After "+bond?.returns+(bond?.returns===1?" trip":" trips")+" together, who’s going to watch my back?",
    "I still reach for your pack when we load up. I suppose I’ll have to learn.",
    "I marked our last trip in the book. Left a little room beside it, just in case."
  ];
  const reply=bond?.relationship==="estranged"?"I wish we’d made time for that walk. You know where to find me.":bond?.relationship==="rivals"?"You’ll have to find someone else to argue with.":
    bond?.connection==="cousin"?"Family looks after family. I’ll make you proud.":
    bond?.rescues?"I’m here because you came back for me.":
    bond?.returns?replies[life(t).retired.length%replies.length]:
    "Save me a seat at supper.";
  // Vary consecutive toasts even when two guests have the same tie.
  const used=new Set(life(t).retired.slice(-3).map(r=>r.reply));
  const goodbye=[reply,...replies.slice(1),"You kept my place in the line. I’ll keep yours at supper."].find(s=>s&&!used.has(s))??reply;
  const farewell=line;
  const without=(ids:string[])=>ids.filter(i=>i!==id);
  for(const slot of EQUIP_SLOTS)if(h.equipment[slot])t.stash.push(h.equipment[slot]!);
  t.stash.push(...h.pack);h.equipment={};h.pack=[];
  for(const p of t.parties){
    if(p.heroes.includes(id))(p.former??=[]).push({id,name:h.name,classId:h.classId,day:t.day});
    const kept=without(p.heroes);
    t.rotationPair=updateRotation(t,p.heroes,kept);
    p.heroes=kept;
    if(p.leader===id)delete p.leader;
    if(p.deputy===id)delete p.deputy;
  }
  leaveGuild(t,id);
  tidyWork(t);
  if(t.stories?.need?.who===id)delete t.stories.need;

  reconcile(t);
  const gift={
    Innkeeper:"a serving board carved with the outline of a pit lamp",
    Advisor:"a leather map case stamped with the guild seal",
    Blacksmith:"a brass stamp for signing finished work"
  }[role];
  const guest=friend&&bond?{id:friend.id,name:friend.name,returns:bond.returns}:undefined;
  const goal=pursue(t,h,"retirement","I’ve accepted a town post.");
  goal.amount=trips(t,h);
  finishAim(t,h,"retirement","I’ve taken the "+role+" post after "+goal.amount+" trips.");
  life(t).retired.push({hero:h,role,day:t.day,farewell,reply:guest?goodbye:undefined,gift,guest});
  if(friend&&guest)memory(t,friend,"A toast to "+h.name,"I gave "+h.name+" "+gift+". "+goodbye);
  if(t.trainingPlans)delete t.trainingPlans[id];
  memory(t,h,"A new calling","I’ve hung up my kit. "+(role===callings[id]?"Always wanted this job. ":"")+"I’m your "+role+" now.");
  memory(t,h,"Farewell · "+role,farewell);
  let result=t;
  if(heir)for(const q of unfinished(t,id))result=passOn(result,q.who,heir);
  return result;
}

// Keep the hero's own priorities separate from guild orders and civilian visits.
export function personalEvening(t:TownState,h:Hero,away:ReadonlySet<string>){
  const r=t.records[h.id];
  if(!r||t.camp||t.closed||h.untrained||h.owed||!readyAtHome(h,away)||preoccupied(t,h))return;
  const goals=r.ambitions?.goals;
  if(goals?.business?.last===t.day||goals?.scholarship?.last===t.day||
    goals?.education?.last===t.day||goals?.home?.last===t.day)return;
  // A veteran can put the decision aside and finish other plans between trips.
  if(r.trips>=retireAt(t,h)-3&&r.trips!==goals?.retirement?.amount&&!goals?.retirement?.done){
    const goal=pursue(t,h,"retirement","I’m close enough to count the trips left.");
    goal.amount=r.trips;
    goal.last=t.day;
    return;
  }
  if(onTownDuty(t,h)||t.businesses?.some(b=>b.order?.hero===h.id))return;
  const school=hasCivic(t,"school");
  const study=!goals?.education?.done&&(school||standing(t,"training-yard"));
  const room=t.land&&!goals?.home?.done;
  const save=room&&savings(t,h)>=25;
  const booksFirst=h.motivation==="knowledge"||h.backstory==="scholar";
  if(study&&(!save||booksFirst)){
    const subject=h.motivation==="knowledge"?"map scales":h.motivation==="gold"?"compound interest":
      h.motivation==="comrades"?"reading contracts":"writing dispatches";
    const goal=pursue(t,h,"education",school?"I signed up for "+subject+" at the Trade school.":
      "There’s a spare slate at the Training Yard. Tonight we’re practising "+subject+".");
    goal.amount=Math.min(aims.education.target,goal.amount+(school?2:1));
    goal.last=t.day;
    if(goal.amount===aims.education.target)finishAim(t,h,"education",voice(h,
      "I can read the contracts aloud for anyone who asks.","I found a mistake in the sums. The tutor let me keep the chalk.",
      "I read every damn clause this time. We’ll see who signs first."));
  }else if(room){
    const goal=pursue(t,h,"home","There’s a room to let beyond the old streets.");
    if(!save)return;
    economyDay(t).housing+=5;
    credit(t,h,-5);
    goal.amount+=5;
    goal.last=t.day;
    if(goal.amount===aims.home.target)finishAim(t,h,"home",voice(h,
      "I’ve got the key. I’m saving a place by the fire for visitors.","My own front door. I went outside twice just to try the key.",
      "The lock works. I checked. Nobody touches my stuff again."));
  }else if(r.ambitions&&r.ambitions.current!=="retirement")delete r.ambitions.current;
}

export function settlementDay(ix:Index,t:TownState,previous?:TownState){
  if(t.camp||t.closed)return;
  const away=awaySet(t);
  const home=t.roster.filter(h=>!away.has(h.id));
  const crew=home.filter(h=>!h.porter);
  formerMail(t);
  const callings=life(t).dreams=dreams(t);
  // Start the clock only for the hero actually featured in Morning orders.
  const notice=serviceNotice(t);
  if(notice){
    const rec=t.records[notice.h.id]!;
    if(rec.retirementPrompt?.phase!==notice.phase)rec.retirementPrompt={phase:notice.phase,day:t.day};
  }
  if(previous)for(const h of crew){
    if(preoccupied(t,h))continue;
    const before=trips(previous,h),now=trips(t,h);
    const term=retireAt(t,h);
    if(now>before&&(now===term*2||now===term*3)){
      const key="service-goal/"+h.id+"/"+(now/term);
      if(!t.sceneCounts?.[key]){
        (t.sceneCounts??={})[key]=t.day;
        memory(t,h,"After the pit",veteranGoal(t,h,callings[h.id]!)!);
      }
    }
    if(before<inviteAt(h)&&now>=inviteAt(h)&&t.roster.length<rosterSize(ix,t)&&
        !t.evenings?.visitor&&t.evenings?.pending?.kind!=="invite"&&t.day-(t.sceneCounts?.inviteDay??-10)>=10){
      (t.sceneCounts??={}).inviteDay=t.day;
      memory(t,h,"A familiar face",
      voice(h,"Could I write to my ","I know someone. My ","Make room for my ")+contact(h)+
      (h.alignment==="good"?"?":".")+" Roster → Life in town to invite them.");
    }
    if(now>=retireAt(t,h)&&!life(t).announced?.includes(h.id)&&t.day-(t.sceneCounts?.retirementDay??-7)>=7){
      (t.sceneCounts??={}).retirementDay=t.day;
      (life(t).announced??=[]).push(h.id);
      const role=callings[h.id]!;
      const details={
        Blacksmith:["I know which buckles break in the dark.","I’d teach the apprentices to make a hinge that doesn’t sing.","I’ve been drawing a better grip for a wet hand.","I want to stamp my name on a blade.","I’d like to see a blade I made come home all nicked up."],
        Innkeeper:["I know who needs supper left by the fire.","I’ve got a place picked out for the long table.","I’d keep one quiet room for the night watch.","I want to learn how to make that black bread.","I’d put hooks by the door for wet cloaks."],
        Advisor:["I’ve kept every map we came home with.","I’d tell new hands about the sounds you hear in the dark.","I know what it costs to turn back.","I’d sit up with the families when a crew is late.","I’ve started writing down the signs of a bad roof."]
      }[role];
      const lead=voice(h,
        ["I could still help as ", "I think I’d be useful as ","When I hang up my pack, I’d like to be ","I’d like to stay here as ","I could look after the others as "],
        ["I’m thinking of a job as ","I’ve been thinking about becoming your ","I’ve been learning the work of the ","One day I might make a decent ","Keep me in mind for "],
        ["I’ve earned the post of ","When I’m bloody well ready, I want to be ","I’m after a better job. Make me ","I’d be wasted anywhere but here as ","I’ll be damned if I leave. I could be "]);
      memory(t,h,"After the pit",lead[draw(t,"ambition/"+h.alignment,lead.length)]+role+
        ". "+details[draw(t,"ambition-detail/"+role,details.length)]);
    }
  }
  if(t.day%7===0&&crew.length)spend(ix,t,crew[(t.day/7)%crew.length]!);
  for(const {hero,day,role} of t.settlement?.retired??[]){
    if(t.day<=day||(t.day-day)%7||!standing(t,workplace(role)))continue;
    const bonus=weeklyBenefit(t,hero,role);
    if(role==="Blacksmith")t.materials["iron-bands"]=(t.materials["iron-bands"]??0)+bonus;
    else for(const h of home)if(role==="Innkeeper"||trips(t,h)<5)nudgeMorale(ix,h,bonus,hero.name+" · "+role,t.day);
    news(t,hero.name+" · "+(role==="Blacksmith"?bonus+" iron bands forged.":"+"+bonus+" morale for "+(role==="Advisor"?"new hands":"everyone")+" at home."),"good");
  }
}
