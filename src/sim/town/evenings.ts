import {an} from "../combat/base";
import {takeLine} from "./variation";
import {milestone,togetherAgain} from "./bondHistory";
import {fragment} from "./episodes";
import { benefit, previousReading, shelf, type Reading } from "./books";
import { note } from "../chronicle";
import {houseGuest} from "./civilians";
import {diversify} from "./origins";
import { preoccupied } from "./mood";
import {draw,rotate} from "./episodes";
import {voice} from "./voice";
import {applyKills} from "../dungeon";
import {rollRecruit,type Hero} from "../hero";
import type {Index} from "../library";
import {nudgeMorale} from "../morale";
import {knownMonsters,monsterTier} from "../research";
import {createRng,hashText} from "../rng";
import {book,edit,news} from "./internal";
import {opinion,rememberMaster} from "./loyalty";
import {awaySet,readyAtHome,standing,rosterSize} from "./read";
import {learnMonster} from "./research";
import type {TownState} from "./state";

import {pickName} from "./start";
import {introduce,knownFamily} from "../ties";
// Store a copy of the actual offer on the event for old saves.
export const volumes=[
  [["Return the letter unopened · +1 trust","trust"],["Sell the seal · 10 gold","gold"],["Read the confession · +5 morale","courage"]],
  [["Turn the mirror to the wall · −15 fatigue","relief"],["Teach the parry · fit heroes at home +2 morale","feast"],["Face the reflection · +8 morale or 25% chance of +30 fatigue in two days","wager"]],
  [["Cut two bandages · +2 bandages","linen"],["Organise a rest rota · fit heroes at home −5 fatigue","rest"],["Keep the names private · +1 trust","trust"]],
  [["Call in the debt · 3 timber now","wood"],["Arrange delivery · 4 timber in two days","help"],["Auction the deed · 10 gold","gold"]]
] as const;
type Kind="social"|"tavern"|"library"|"invite"|"gift";
// Store the menu number with the offer so reloads honour the original terms.
const suppers=[
  {dish:"Buy supper",cost:12,morale:4,quiet:"Quiet drink",rest:0,party:"Let them celebrate",result:"sang the roof off the Tavern"},
  {dish:"Share a pot of stew",cost:8,morale:3,quiet:"Take tea by the fire",rest:4,party:"Start a singing contest",result:"mopped the pot clean with bread"},
  {dish:"Order the Sunday roast",cost:18,morale:6,quiet:"Walk home together",rest:3,party:"Open the dance floor",result:"split the last roast potato"},
  {dish:"Split a hot pie",cost:5,morale:2,quiet:"Sit on the back step",rest:5,party:"Call for a round of dice",result:"flipped a coin for the last bit of crust"},
  {dish:"Order smoked trout",cost:14,morale:5,quiet:"Sit out by the river",rest:6,party:"Invite the boatmen in",result:"saved the crisp ends for the cook’s cat"},
  {dish:"Buy a board of cheese",cost:7,morale:3,quiet:"Borrow the snug",rest:3,party:"Set up the skittle pins",result:"argued over which end of the cheese was stronger"},
  {dish:"Treat them to honey cakes",cost:10,morale:4,quiet:"Share the window seat",rest:4,party:"Hire the fiddler",result:"left sticky fingerprints on every mug"},
  {dish:"Bring out the pepper broth",cost:6,morale:2,quiet:"Watch the embers",rest:6,party:"Challenge the miners to darts",result:"had to ask for a second jug of water"}
];
type Event={menu?:number;favour?:"rest"|"bench"|"journal";wasPaused?:boolean;paused?:number;checked?:number;remindOn?:number;volume?:number;day:number;kind:Kind;who:string;other?:string;title:string;text:string;
  social?:"argument"|"lesson"|"meal";roll:number;monster?:string;guest?:Hero;relation?:string;choices:string[];cost?:number};
type Entry={day:number;title:string;text:string};
export type Evenings={
  lastTable?:string[];
  readings?: Record<number,Reading>;
  contacts?:NonNullable<Evenings["visitor"]>[];
  lastRelation?:string;
  lastText?:string;
  nextDay?:number;
  paint?:{until:number;sign:string};
  wigs?:{until:number;donors:Record<string,{id:string;name:string}>};
  previous?:Partial<Record<Kind,string>>;
  pending?:Event; log:Entry[]; last:number; recent:Kind[]; speakers:string[];
  later?:{day:number;who:string;kind:"nightmare"|"help"|"lesson"};
  visitor?:{recalled?:boolean;hero:Hero;until:number;from:string;name:string;relation:string};
};
function report(t:TownState,title:string,text:string,bad=false){
  const e=t.evenings!;
  e.log=[{day:t.day,title,text},...e.log].slice(0,40);
  news(t,text,bad?"bad":"story");
}
const available=(t:TownState)=> {
  const away=awaySet(t);
  return t.roster.filter(h=>readyAtHome(h,away));
};
export const eveningDue=(e:Event)=>e.day+2+(e.paused??0);
export function pauseReason(t:TownState,e:Event){
  if(e.kind==="social"&&!standing(t,"tavern")&&!standing(t,"library")) return "Repair the Tavern or Library first";
  if((e.kind==="tavern"||e.kind==="library")&&!standing(t,e.kind)) return "Building needs repair";
  const busy=t.roster.find(h=>(h.id===e.who||h.id===e.other)&&preoccupied(t,h));
  if(busy)return busy.name+" needs time alone.";
  const fit=available(t);
  for(const id of [e.who,e.other]) if(id&&!fit.some(h=>h.id===id))
    return (t.roster.find(h=>h.id===id)?.name??"A companion")+(awaySet(t).has(id)?" is away. Decide when they return.":" is unavailable");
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
    report(t,"A bad night",h.name+" woke up shouting at something only they could see. +30 fatigue.",true);
  }else if(due.kind==="lesson"){
    h.technique=true;
    report(t,"The missing stroke",h.name+" mastered the technique from the Library. +1 attack permanently.");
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
      (s.contacts??=[]).push(v);
      delete s.visitor;
      report(t,"Moving on",v.hero.name+" left to look for work elsewhere.");
    }else if(!t.recruits.some(h=>h.id===v.hero.id)) t.recruits.unshift(v.hero);
  }
  if(s.pending){
    const e=s.pending;
    const overtaken=e.kind==="social"&&t.companions.bonds[e.who]?.some(b=>b.id===e.other&&b.abandoned);
    const present=!overtaken&&[e.who,e.other].every(id=>!id||t.roster.some(h=>h.id===id));
    if(present){
      const blocked=pauseReason(t,e);
      // Charge at most one decision day per morning. The first morning
      // back is playable even when they left on the last decision day.
      if(blocked || e.wasPaused){
        if(e.checked!==t.day && t.day>e.day)e.paused=(e.paused??0)+1;
        e.checked=t.day;
        e.wasPaused=!!blocked;
      }
      if(blocked||t.day<=eveningDue(e))return;
    }
    delete s.pending;
    report(t,e.title,overtaken?"The desertion put an end to those plans.":"The opportunity passed without a decision.");
  }
  if(t.day<(s.nextDay??s.last+4)||s.later)return;
  const rng=createRng(hashText("evening/"+t.seed+"/"+t.day));
  const fit=available(t).filter(h=>!preoccupied(t,h)&&!t.companions.requests.some(q=>!q.answered&&q.who===h.id));
  const veteran=fit.filter(h=>(t.records[h.id]?.trips??0)>0);
  if(!veteran.length)return;
  const pairs=veteran.flatMap(h=>(t.companions.bonds[h.id]??[]).filter(b=>b.relationship!=="estranged"&&b.returns&&t.day-b.last<=2&&
    fit.some(x=>x.id===b.id)).map(b=>({h,b})));
  const loyal=veteran.filter(h=>opinion(t,h.id).score>=1&&t.day-(t.sceneCounts?.["favour/"+h.id]??-60)>=60);
  const friendly=veteran.filter(h=>opinion(t,h.id).score>=0 && (t.records[h.id]?.trips??0)>=2);
  const kinds:Kind[]=[];
  const last=t.sceneCounts?.supperDay;
  const busy=t.sceneCounts?.townJobDay===t.day||t.sceneCounts?.payReturn===t.day||t.sceneCounts?.raiseDay===t.day-1;
  if(tavern&&pairs.length&&!busy&&(last===undefined||t.day-last>=21))kinds.push("tavern");
  if(library)kinds.push("library");
  if(!s.visitor&&t.roster.length<rosterSize(ix,t)&&t.day-(t.sceneCounts?.inviteDay??-16)>=16&&names.length&&friendly.length&&tavern)kinds.push("invite");
  if(loyal.length&&t.day-(t.sceneCounts?.lastFavour??-20)>=15)kinds.push("gift");
  const social=pairs.filter(({b})=>b.returns>=3&&!b.abandoned&&(!b.relationship||b.relationship==="rivals"));
  if(s.recent.length&&social.length&&(tavern||library))kinds.push("social");
  if(!kinds.length)return;
  const fresh=kinds.filter(k=>!s.recent.includes(k));
  const poolKinds=fresh.length?fresh:kinds.filter(k=>k!==s.recent.at(-1));
  const kind=s.recent.length&&poolKinds.length?rng.pick(poolKinds):kinds[0]!;
  if(kind===s.recent.at(-1)&&t.day-s.last<8)return;
  const otherTables=pairs.filter(({h,b})=>!s.lastTable?.includes(h.id)||!s.lastTable.includes(b.id));
  const tables=otherTables.length?otherTables:pairs;
  const pool=kind==="social"?social.map(x=>x.h):kind==="tavern"?tables.map(x=>x.h):kind==="invite"?friendly:kind==="gift"?loyal:veteran;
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
      e.social="argument";
      const [title,line]=[
        ["The last lantern"," took the only light and left me in the dark."],
        ["No warning"," kicked loose stone down on me without a shout."],
        ["The wrong turn"," wiped out my chalk marks on the way back."],
        ["A heavy pack"," dumped the wet rope in my pack again."],
        ["Out of earshot"," keeps racing ahead until nobody can hear a warning."],
        ["A knot too far"," keeps untying my safety line to show me the right knot."],
        ["Watch money"," wants paying to take the last watch. I took theirs for free."],
        ["A matter of inches"," tried to squeeze past me on a ledge. I’m still shaking."],
        ["Chalk dust"," drew a skull on my pack. The new hands think I’m cursed."],
        ["The short straw"," has drawn the long straw six times. Let me see those sleeves."]
      ][draw(t,"quarrel",10)]!;
      e.title=title!;
      e.text=b.name+line!+" "+fragment(t,"argument",voice(h,
        ["Could we talk it through?","I’d rather settle this before anyone gets hurt.","Will you hear us both out?"],
        ["We need a rule about that.","I want a witness this time.","How would you settle it?"],
        ["I’m done covering for that idiot.","Sort it out before I bloody well do.","I’ve had enough of this shit."]));
      e.choices=["Hear both sides · become friends","Take my side · rivals lose mutual cover, I gain 1 trust in you"];
    }else if(h.level!==x.level||e.roll>50){
      e.social="lesson"; e.title="A spare hour";
      e.text=voice(h,"May I show ","I’ll teach ","Somebody has to teach ")+b.name+[" how to catch a blade on the guard"," how to brace a door"," the hand signs for danger"," how to splint a wrist"," how to judge a drop by ear"," how to loosen a wet knot"][draw(t,"lesson",6)]+(h.alignment==="good"?"?":".");
      e.choices=["Pair up · mentor and student, both +3 morale","Practise separately · both +1 morale"];
    }else{
      e.social="meal"; e.title="A place at the table";
      e.text=b.name+[" saved half a loaf for me. "," kept my soup hot. "," split the last apple with me. "," remembered how I take my tea. "," brought a stool over for me. "," let me choose first from the tray. "][draw(t,"meal",6)]+voice(h,"Can we set another place?","I owe them dinner.","Don’t tell anyone I like them.");
      e.choices=["Share a table · become friends","Leave them be · both +1 morale"];
    }
  }else if(kind==="tavern"){
    (t.sceneCounts??={}).supperDay=t.day;
    const b=rng.pick(tables.filter(x=>x.h===h)).b;
    s.lastTable=[h.id,b.id];
    e.other=b.id;
    e.title=h.morale<35?"One quiet corner":"A round for the survivors";
    e.text=b.name+" saved us a table after floor "+b.floor+". "+(h.morale<35?"I don’t want to talk about what we saw. I just don’t want to be alone.":voice(h,"Could we raise a glass to everyone who made it home?","The fiddler wants to know how late we’re staying.","I won the bet. You’re buying."));
    if((b.drinks||s.recent.includes(kind))&&h.morale>=35){
      const [title,invitation]=[
        ["One more verse"," taught the fiddler a song about our last trip. "+voice(h,"There’s a verse for everyone who got us out.","I swear the beast gets bigger every verse.","I sound magnificent. Make sure the fiddler gets paid.")],
        ["The disputed map"," drew our route in spilled beer. We disagree about the stairs. Bring a clean tablecloth."],
        ["A game of spoons"," has challenged me to a game of spoons. Neither of us knows the rules."],
        ["A little privacy"," found a table behind the barrels. We could have an evening without talking shop."],
        ["The last dumpling"," saved the last dumpling under a cup. We’re drawing lots for it."],
        ["Two left feet"," reckons a few lessons will make a dancer of me. I’ve asked for sturdy boots."],
        ["A borrowed fiddle"," found a fiddle with one string. We’ve got a bet on whether anyone can name the tune."],
        ["The old menu"," found last winter’s prices scratched into the table. We’re trying our luck."],
        ["The long bench"," wants to invite the new hands over. We can shuffle up a bit."],
        ["A pocket of salt"," bet me a drink I couldn’t balance an egg on its end. I know a trick."],
        ["Second helpings"," got the cook to make the stew we talked about on floor "+b.floor+"."],
        ["An honest measure"," reckons my mug holds more. We’re going to need several careful tests."]
      ][draw(t,"return-supper",12)]!;
      e.title=title!;
      e.text=b.name+invitation!;
    }
    if(h.morale>=35&&b.rescues&&!b.drinks)e.text+=" "+fragment(t,"rescue-supper",[
      "I’ve owed them a drink since the rescue.","We never did get a proper supper after that rescue.",
      "Last time we talked about that rescue we both cried. Let’s see if we can laugh this time.",
      "I want to thank them for the rescue without a crowd listening.","I made a promise down there. First round after the rescue is mine.",
      "I’ve told the rescue story a dozen times. Tonight I want to hear their side."
    ]);
    e.menu=rotate(t,"tavern-menu",suppers.length);
    const menu=suppers[e.menu]!;
    e.cost=menu.cost;
    e.choices=[
      menu.dish+" · "+e.cost+" gold · both +"+menu.morale+" morale"+(b.drinks?"":", closer friends"),
      menu.quiet+(menu.rest?" · both −"+menu.rest+" fatigue":" · both +1 morale"),
      menu.party+" · 25% brawl, 5% fire, otherwise both +3 morale"
    ];
  }else if(kind==="library"){
    const subjects=[...knownMonsters(t)].filter(id=>monsterTier(ix,t,id)<3);
    if(subjects.length)e.monster=rng.pick(subjects);
    e.title=e.monster?"The book behind the shelf":"The nameless manual";
    e.text="Someone hid a fencing manual in the Library. "+(e.monster?"There’s a sketch of the "+ix.monster(e.monster).name+" in the margin. ":"")+"The last page is writing my name.";
    const index=rotate(t,"book",5+shelf.length);
    const volume=e.volume=index-index%5+draw(t,"shelf-"+Math.floor(index/5),5);
    if(volume===1){
      e.title="Ink under the binding";
      e.text="There’s a letter sewn into the spine of this old drill book. "+
        (e.monster?"Someone drew the tracks of "+an(ix.monster(e.monster).name)+" here. ":"")+
        "The seal is warm. Shall I break it?";
    }
    if(volume===2){
      e.title="A lesson in the glass";
      e.text="The cover is a mirror. My reflection’s showing me a parry I’ve never seen."+
        (e.monster?(/^[aeiou]/i.test(ix.monster(e.monster).name)?" An ":" A ")+ix.monster(e.monster).name+" is standing behind it.":"");
    }
    if(volume===3){
      e.title="The infirmary ledger";
      e.text="A nurse hid a roll of linen and a list of patients inside the cover.";
    }
    if(volume===4){
      e.title="A builder’s last bid";
      e.text="A timber merchant owes the bearer of this deed a favour. The ink is fading fast.";
    }
    const sequel=shelf[volume-5];
    if(sequel) {
      e.title=sequel.title;
      e.text=sequel.text;
      delete e.monster;
    }
    e.text=previousReading(t,volume)+e.text;
    // Let most books speak for themselves. Keep the reader’s aside separate.
    if(draw(t,"reader-aside",3)===0)e.text+=" "+fragment(t,"reader",voice(h,
      ["Can we share what we learn?","I’ll leave a copy for the next shift.","Could we read it together?","I know someone who’d love this.","I’ll get a second lamp."],
      ["I’ll check the fine print.","I want to compare the handwriting.","Let me put a marker here.","Give me an hour with it.","Where’s my reading glass?"],
      ["Nobody else touches it.","Finders keepers.","I’m getting first bloody look.","I’ll decide who sees the rest.","Hands off my page."]));
    e.choices=sequel ? sequel.options.map(([label,effect])=>label+" · "+benefit[effect]) : volume===0?[e.monster?"Copy the sketch · +12 research":"Bind the book · +2 morale",
      h.technique?"Teach the guard · +3 morale to those at home":"Practise the guard · +1 attack in two days",
      "Read aloud"+(h.livingInk?" · +5 morale or curse (1 in 4)":" · +1 INT or a curse (1 in 4)")]:
      volumes[volume-1]!.map(([label])=>label);
  }else if(kind==="invite"){
    (t.sceneCounts??={}).inviteDay=t.day;
    const name=pickName(t,names,rng);
    const guest=diversify(ix,t,rollRecruit(ix,{id:"guest-"+t.day,name},rng,2));
    const choices=["old friend","former companion","neighbour"];
    if(knownFamily(h)&&knownFamily(guest)&&!Object.values(h.contacts??{}).includes("cousin"))choices.unshift("cousin");
    const options=choices.filter(c=>c!==s.lastRelation);
    e.relation=s.lastRelation=introduce(h,guest,rng.pick(options));
    e.guest=guest;
    e.title="Someone I know";
    const memories:Record<string,string[]>={
      cousin:["I still owe them a birthday present.","We hid from the speeches at every wedding.","They taught me how to whistle through my fingers.","We used to steal the crusts off cooling pies.","We painted each other’s faces at the fair.","We shared a pony one summer."],
      neighbour:["We used to pass supper over the fence.","We shared a key to the well house.","Their cat used to sleep on my windowsill.","I could tell the time by their kettle.","We dug out the same ditch every spring.","We took a turn each feeding the hens."],
      "former companion":["They once walked ten miles carrying my pack.","I learnt to sleep on the road with them on watch.","We once crossed a river on a door.","They found me in a whiteout by the sound of my teeth.","They once led us out by the smell of woodsmoke.","They taught me the signs the drovers use."],
      "old friend":["They taught me to cheat at cards.","We buried a tin of pennies together. Neither of us remembers where.","They gave me my first decent boots.","They can mend a lantern in the dark.","They still owe me a bowl of soup.","We used to fish off the same bridge."]
    };
    const pool=memories[e.relation]??memories["old friend"]!;
    const detail=takeLine(t,"invitation/"+e.relation,pool);
    e.text="My "+e.relation+" "+name+" is looking for work. "+detail+" "+
      voice(h,"Could we give them a chance?","Worth a look over a drink?","Make room. You’ll thank me.");
    if(t.roster.length>=rosterSize(ix,t))e.text+=" The roster is full. We’ll need space to sign them.";
    e.choices=["Invite · 5 days to decide · 20 gold off signing","Decline without penalty"];
  }else{
    (t.sceneCounts??={})["favour/"+h.id]=t.day;
    e.title="A favour returned";
    const kept=[...t.companions.requests].reverse().find(q=>q.who===h.id && q.state==="together" && q.agreed);
    (t.sceneCounts??={}).lastFavour=t.day;
    const offer=rotate(t,"favour-work",3);
    const record=t.records[h.id];
    if(!offer&&record&&record.trips>=25&&!t.sceneCounts?.["fieldbook/"+h.id]){
      (t.sceneCounts??={})["fieldbook/"+h.id]=t.day;
      e.favour="journal";
      e.title="The margins of my field book";
      e.text="I’ve kept notes over "+record.trips+" trips. "+(record.deepest?"Even down on floor "+record.deepest+". ":"")+
        takeLine(t,"favour-journal",[
          "Someone starting out could use them. There are letters in there I’d rather keep, though.",
          "I drew every turn I took. I drew the faces round the table too.",
          "There are poems round the edges of my maps. Copy the routes and leave the verses to me.",
          "I marked the steps that crumble. Could you copy just those and leave my prayers alone?",
          "There’s a list of safe places to stop. The names beside them are private.",
          "I drew a route home for every outing. There’s a letter on the back of each in case I didn’t make it."
        ]);
      e.choices=["Copy the routes · fit heroes at home +3 morale","Keep the book private · +1 trust"];
    }else if(offer===1){
      e.favour="rest";
      e.title="My turn on the rota";
      e.text=takeLine(t,"rota-help",[
        "I can take the early chores. Or I can get the whole table laughing again.",
        "I owe the others a lie-in. Unless you think we could use a proper supper?",
        "I’ve got a spare morning and a good story. Which would help more?",
        "I could scrub the floor at dawn or clear a space for dancing tonight.",
        "Give me the key for the morning rounds. Or lend me a ladle and we’ll have a feast.",
        "We’re due a night off. Shall I see to the pans in the morning or organise the supper?"
      ]);
      e.choices=["Cover chores · fit heroes at home −5 fatigue","Host supper · fit heroes at home +2 morale"];
    }else if(offer===2&&t.day-(t.sceneCounts?.offcutsDay??-90)>=90){
      (t.sceneCounts??={}).offcutsDay=t.day;
      e.favour="bench";
      e.title="Offcuts";
      e.text=takeLine(t,"bench-help",[
        "I’ve been saving the sound bits of wood. Shall I plane them down or make something for the children?",
        "There’s enough timber left for a toy boat. Or two good boards, if we need them.",
        "I can square up a couple of planks before tea. The little ones have put in an order for a puppet, too.",
        "These pieces would make two boards or a dragon on wheels. There’s a queue for the dragon.",
        "The grain’s good for planks. Mind you, I can see the shape of a rocking horse in there.",
        "I promised to teach a child to make a kite. Can we spare the wood or do you need it planed?"
      ]);
      e.choices=["Make two planks · +2 planks","Make a toy · +1 trust"];
    }else{
      e.text=(kept?"You sent me with "+kept.name+". ":"")+takeLine(t,"favour-offer",[
        "You made time for me. I’ve a free afternoon and a full pack. What needs doing?",
        "I can bring in wood or spare a couple of bandages. Which would help?",
        "You’ve kept faith with me. I can lend a hand or share my supplies.",
        "I owe you a turn. Shall I take the cart out or sort out dressings?",
        "I finished my chores early. I can fetch timber or leave supplies at the hall.",
        "I’d like to put something back into the guild. What are we short of?",
        "The timber yard opens at dawn. I can go, unless you’d prefer something from my pack.",
        "I patched up the handcart. Want me to try it out or stock the infirmary?",
        "The woodman owes me a lift. I could take him up on it, or bring over clean linen.",
        "I’ve a bundle of dressings here and a standing offer from the sawmill. Pick one."
      ]);
      e.choices=["Volunteer · 4 timber in two days","Accept a gift · 2 bandages"];
    }
  }
  if(e.text===s.lastText&&kind==="library"&&e.volume===0){
    e.title="A page out of place";
    e.text="I found a fresh page tucked into my notes. "+(e.monster?"It shows the tracks of "+an(ix.monster(e.monster).name)+". ":"")+"The ink moves whenever I speak.";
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

export function deferEvening(t:TownState,day:number){
  const e=t.evenings?.pending;
  if(!e||day!==e.day||t.day>=eveningDue(e)||t.closed)return t;
  return {...t,evenings:{...t.evenings!,pending:{...e,remindOn:t.day+1}}};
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
    const a=t.companions.bonds[h.id]?.find(y=>y.id===x.id);
    const b=t.companions.bonds[x.id]?.find(y=>y.id===h.id);
    if(!a||!b||a.abandoned||b.abandoned)return town;
    if(rivals){
      for(const link of [a,b]){
        link.truce=0;
        link.relationship="rivals";
        milestone(t,link,"Took sides · "+e.title);
      }
    }else{
      if(mentor){a.relationship="student";b.relationship="mentor";}
      else if(!choice)togetherAgain(t,a,b,e.social==="argument"?"Heard both sides · "+e.title:"Shared a table");
      for(const p of [h,x])morale(p,mentor?3:1);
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
      const menu=suppers[e.menu??0]!;
      const rest=choice===1?menu.rest:0;
      const gain=choice===0?menu.morale:choice===1?(rest?0:1):3;
      for(const x of both){
        if(rest)x.fatigue=Math.max(0,x.fatigue-rest);
        else morale(x,gain);
        const b=t.companions.bonds[x.id]?.find(y=>y.id===(x===h?friend:h).id);
        if(b&&choice!==1)b.drinks=1;
      }
      result=choice===2 ? afterHours(t,h,pair,e.roll)+" Both +3 morale." :
        rest?pair+" · "+menu.quiet+". Both −"+rest+" fatigue.":
        pair+(choice===1?" talked until closing.":" "+menu.result+".")+" Both +"+gain+" morale."+(choice===0?" Supper cost "+e.cost+" gold.":"");
    }
  }else if(e.kind==="library"){
    // Older pending events keep exactly the effects they advertised.
    const volume=e.volume??0;
    const sequel=shelf[volume-5]?.options[choice];
    const option=sequel ? [sequel[0]+" · "+benefit[sequel[1]],sequel[1]] as const : volumes[volume-1]?.[choice];
    if(sequel && option?.[0]!==e.choices[choice])return town;
    const remember=(words:string)=>{
      const choiceText=e.choices[choice]!.split(" · ")[0]!;
      (s.readings??={})[volume]={day:t.day,who:h.id,name:h.name,title:e.title,choice:choiceText,words};
      note(t,h.id,e.title+" · "+choiceText+". "+words,false);
    };
    if(option&&option[0]===e.choices[choice]){
      const [label,effect]=option;
      result=h.name+" · "+label+".";
      switch(effect){
        case "trust": rememberMaster(t,h.id,1,e.title);break;
        case "gold": book(t,"sold",10);break;
        case "relief": h.fatigue=Math.max(0,h.fatigue-15);break;
        case "linen": t.stash.push("bandages","bandages");break;
        case "wood": t.materials.timber=(t.materials.timber??0)+3;break;
        case "help": later("help");break;
        case "feast": for(const x of available(t))morale(x,2);break;
        case "rest": for(const x of available(t))x.fatigue=Math.max(0,x.fatigue-5);break;
        case "courage": morale(h,5);break;
        case "wager":
          if(e.roll<=25){later("nightmare");bad=true;result=h.name+" saw a death in the glass. +30 fatigue in two days.";}
          else{morale(h,8);result=h.name+" faced the reflection. +8 morale.";}
          break;
      }
      remember(sequel?.[2]??result);
      if(sequel)result+=" "+sequel[2];
      report(t,e.title,result,bad);
      return t;
    }
    const move=["guard","drill","parry"][e.volume??0];
    if(choice===0&&e.monster){
      learnMonster(ix,t,e.monster,12);
      result=h.name+[" copied the drawing."," traced the tracks."," sketched the reflection."][e.volume??0]+" +12 research on "+ix.monster(e.monster).name+".";
    }else if(choice===0){morale(h,2);result=h.name+" put the book away safely. +2 morale.";}
    else if(choice===1&&h.technique){
      for(const x of available(t))morale(x,3);
      result=h.name+" taught the "+move+" to the guild. Fit heroes at home gain 3 morale.";
    }else if(choice===1){later("lesson");result=h.name+" will demonstrate the "+move+" on day "+(t.day+2)+" or on returning home.";}
    else if(e.roll<=25){later("nightmare");bad=true;result=h.name+" is cursed. Nightmares will cost 30 fatigue on day "+(t.day+2)+" or on return.";}
    else if(h.livingInk){morale(h,5);result=h.name+" knew the words this time. +5 morale.";}
    else{h.livingInk=true;h.stats={...h.stats,INT:h.stats.INT+1};result=h.name+" deciphered the enchantment. +1 INT.";}
    remember(result);
  }else if(e.kind==="invite"){
    if(!choice){
      const guest=structuredClone(e.guest!);
      s.visitor={hero:guest,from:h.id,name:h.name,relation:e.relation!,until:t.day+4};
      houseGuest(t);
      t.recruits.unshift(guest);
      result=guest.name+" is looking for work through day "+s.visitor.until+". Choose a class and sign them under Looking for work.";
    }else result=h.name+" sent word that the guild has no vacancy.";
  }else if(e.favour==="journal"){
    if(choice===0)for(const x of available(t))morale(x,3);
    else rememberMaster(t,h.id,1,e.title);
    note(t,h.id,choice===0?"They took copies of the routes. Every last word in the margins stayed mine.":"I took my field book home. Nobody asked to read it.");
    result=h.name+(choice===0?" pinned clean copies of the routes by the stairs. Fit heroes at home +3 morale.":" kept the field book. +1 trust.");
  }else if(e.favour==="rest"){
    for(const x of available(t)){
      if(choice===0)x.fatigue=Math.max(0,x.fatigue-5);
      else morale(x,2);
    }
    result=h.name+(choice===0?" did the chores before the first bell. Fit heroes at home −5 fatigue.":" held court over supper. Fit heroes at home +2 morale.");
  }else if(e.favour==="bench"){
    if(choice===0)t.materials.planks=(t.materials.planks??0)+2;
    else rememberMaster(t,h.id,1,e.title);
    result=h.name+(choice===0?" stacked two new planks by the door.":" spent the afternoon making toys. +1 trust.");
  }else if(choice===0){later("help");result=h.name+" will bring timber on day "+(t.day+2)+" or on return.";}
  else{t.stash.push("bandages","bandages");result=h.name+" left two rolls of bandages in the store room.";}
  report(t,e.title,result,bad);
  return t;
}

export function welcomeGuest(t:TownState,h:Hero){
  const v=t.evenings?.visitor;
  if(!v||v.hero.id!==h.id)return;
  if(v.hero.civilian)h.civilian=v.hero.civilian;
  delete t.evenings!.visitor;
  const sponsor=t.roster.find(x=>x.id===v.from);
  if(!sponsor)return;
  (sponsor.contacts??={})[h.id]=v.relation;
  (h.contacts??={})[sponsor.id]=v.relation;
  for(const [a,b] of [[h,sponsor],[sponsor,h]] as const)
    (t.companions.bonds[a.id]??=[]).push({id:b.id,name:b.name,returns:0,rescues:0,last:t.day,floor:0,connection:v.relation});
  rememberMaster(t,sponsor.id,1,"Welcomed "+h.name);
  report(t,"A familiar face",sponsor.name+" welcomed "+h.name+" to the guild. +1 trust in you.");
}
