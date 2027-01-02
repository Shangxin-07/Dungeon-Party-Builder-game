import {campaignNames} from "../../content/names";
import type {Index} from "../library";
import {hire,kitOut,newTown,trainMiners,type TownState} from "../town";
import {residents} from "../town/civilians";
import {edit} from "../town/internal";
import {household} from "../town/origins";
import {checkCamp} from "../town/posts";
import {makeHero} from "../town/start";
import {takePath} from "../town/variation";
import {voice} from "../town/voice";

export function makeCamp(ix:Index,seed:number):TownState{
  if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)throw new Error("Use a whole seed from 0 to 4294967295.");
  const t=newTown(ix,campaignNames,seed,{camp:true});
  // JSON drops undefined keys. Keep new class preferences in the same
  // position whether or not the player saved before training.
  for(const h of t.roster){
    if(h.likes===undefined)delete h.likes;
    if(h.dislikes===undefined)delete h.dislikes;
  }
  return t;
}

// The first shift trains in place. Keep its signing dates, households,
// injuries, savings and diaries, even when a miner takes a different row.
export function openHall(ix:Index,town:TownState):TownState{
  if(!town.camp)throw new Error("The Hall is already open.");
  let t=edit(town);
  t.buildings["guild-hall"]=1;
  checkCamp(ix,t);
  if(t.camp)throw new Error("Build the Palisade before opening the Hall.");
  t=trainMiners(ix,t);
  for(const h of t.roster){
    // The Hall's wagon brings the missing pieces when two miners qualify
    // for the same trade. Never spend this month's wages on equipment.
    for(const id of ix.cls(h.classId).startingKit)if(!t.stash.includes(id))t.stash.push(id);
    t=kitOut(ix,t,h.id,false);
  }
  // Trained volunteers arrive with their own kit. Use normal signing so
  // their names, relatives and service dates follow the same rules.
  for(const job of ["fighter","scout"]){
    const volunteer=makeHero(ix,t,campaignNames,job);
    t.recruits.push(volunteer);
    t.freeHires++;
    t=hire(ix,t,volunteer.id);
  }
  t.party=[];
  // The monthly report replaces the daily camp and training prompts.
  t.news=town.news.slice();
  return t;
}

export type Family={who:string;personId:string;name:string;variant:number};

function relatives(t:TownState,who:string){
  const family=household(t,who);
  if(!family)return [];
  return Object.entries(family.kin).flatMap(([role,k])=>{
    const p=k.personId&&t.people?.[k.personId];
    return k.state==="alive"&&p&&p.name&&p.role===role&&!p.absence?[p]:[];
  });
}

export function newFamily(t:TownState):Family{
  // Use the same visible household as the daily game. A shared household
  // already has its sibling on the roster.
  const visible=new Set(residents(t).map(p=>p.id));
  const miners=t.roster.filter(h=>t.firstShift?.some(m=>m.id===h.id))
    .map(h=>({who:h.id,kin:relatives(t,h.id).filter(p=>visible.has(p.id))}))
    .filter(m=>m.kin.length);
  if(!miners.length)throw new Error("No miner has a relative available.");
  const {who,kin}=miners[takePath(t,"monthly/miner",miners.length)]!;
  const p=kin[takePath(t,"monthly/kin/"+who,kin.length)]!;
  return {who,personId:p.id,name:p.name,variant:takePath(t,"monthly/family")};
}

export function validateFamily(t:TownState,f:Family):void{
  if(!f||!Number.isInteger(f.variant)||!stories[f.variant]||!t.firstShift?.some(m=>m.id===f.who)||
    !t.roster.some(h=>h.id===f.who)||!relatives(t,f.who).some(p=>p.id===f.personId&&p.name===f.name))
    throw new Error("The miner’s family record is inconsistent.");
}

// Each request begins with “My [relation], [name], …”. Both outcomes and
// the later letter are first-person entries in that miner's diary.
type Lines=[request:string,granted:string,refused:string,afterGrant:string,afterRefusal:string];
type Story=[title:string,good:Lines,neutral:Lines,evil:Lines];
const stories:Story[]=[
  ["The family loaf",
    ["is entering a loaf in the fair today. Can I go along? It takes two of us to lift that tin.",
      "We carried the tin between us. {name} let the children tear off the first crust.",
      "{name} baked two little loaves instead. I missed the smell of them.",
      "{name} has sent a sketch of our big tin. The village is getting an oven to fit it.",
      "{name} bakes the little loaves in pairs now. One goes to a neighbour who can’t knead anymore."],
    ["has a place at the fair oven today. Can I take the other end of the bread tin?",
      "{name} steered. I took the corners backwards. We got it in with an inch to spare.",
      "{name} had to use two small tins. Apparently the big one caught on the door.",
      "{name} wants my measurements again. Someone’s ordered a tin like ours.",
      "{name} has swapped the big tin for a pair of scales. I’d have kept it."],
    ["reckons we can beat the baker at the fair. Can I take today to carry the bloody tin?",
      "{name} and I brought in a loaf so big the baker asked for a saw.",
      "{name} split the dough. Two good loaves and that bastard still took the prize.",
      "{name} sent me the baker’s offer for our tin. I’ve put another zero on it.",
      "{name} has been practising with two tins. Next fair we’re entering twice."],
  ],
  ["The blue door",
    ["has brought our old door to the joiner. Can I help save the strip where we marked everyone’s height?",
      "{name} steadied the strip while I cut it free. We found a tiny mark right down by the hinge.",
      "The joiner had to start. {name} saved a few of the marks on paper for me.",
      "{name} fitted the strip beside the new door. There’s a little handprint on it now.",
      "{name} sent a copy of those pencil marks. I’ve pinned it up beside my bunk."],
    ["is having a door cut down today. I want to take the height marks off the jamb first. May I?",
      "{name} held the ruler. We measured from the sill and numbered every mark.",
      "{name} took a rubbing before the saw went through. There’s no scale on it.",
      "{name} checked our numbers against the new frame. Apparently I’ve shrunk half an inch.",
      "{name} found the old hinge. At last we can put a scale to that rubbing."],
    ["is letting a joiner cut up our door. Can I rescue the marks that prove I grew taller than the smug bastard?",
      "I prised off the jamb. {name} and I found the joiner’s mark right under mine.",
      "Too late. {name} says the joiner sawed straight through the evidence.",
      "{name} mounted our strip upside down. Even the bloody joiner thinks it’s funny.",
      "{name} sent me a challenge from the joiner. We’re settling it in our socks."],
  ],
  ["The ferry parcel",
    ["is seeing a parcel of letters onto the ferry. Can I add one today? Someone far away is waiting to hear from us.",
      "{name} made room for my letter. We waved till the boat was a speck.",
      "{name} left a blank page for me in the bundle. I couldn’t fill it in time.",
      "{name} shared the reply. They read my bit aloud at supper, twice.",
      "{name} sent me the blank page back with a fresh address. I can still write."],
    ["has a bundle of letters going out today. Can I go down to the ferry and sort the addresses?",
      "{name} read out each name. I tied the bundles by landing.",
      "{name} had to send the lot to the first landing, unsorted.",
      "{name} has a receipt from every landing. Even the one on the island.",
      "{name} says the last letter came back. We’ll try the island boat next time."],
    ["wants help getting our letters on the ferry. That thieving bastard charges by the knot. Can I go?",
      "{name} stacked the letters. I tied one magnificent knot.",
      "{name} paid the full fare. I could have got those bloody letters across for half.",
      "{name} says the ferryman charges by weight now. We had a good run.",
      "{name} found a boatman who’ll take letters for gossip. I’ve got plenty."],
  ],
  ["The kettle tune",
    ["remembers a tune we used to hum while the kettle boiled. Could I sit down with them today and write it out?",
      "{name} hummed and I drew little steps for the notes. We both forgot to make the tea.",
      "{name} left a few notes on a scrap. I can’t quite hear the ending.",
      "{name} says the little steps worked. A whole table of us can sing it now.",
      "{name} sent another scrap with the ending. I recognised it halfway through."],
    ["has booked an hour with a fiddler. May I go today? I know the second half of the tune.",
      "{name} started it. I came in halfway and the fiddler took it down.",
      "{name} had the fiddler leave eight bars empty.",
      "{name} sent the finished sheet. The fiddler’s given our tune a name.",
      "{name} mailed me the sheet. Turns out I need nine bars."],
    ["has found the fiddler who pinched our tune. Can I take today to make the bastard play it properly?",
      "{name} kept time while I made the fiddler try that last bit seven times.",
      "{name} went alone. That damned fiddler still plays it too fast.",
      "{name} heard our tune at a dance. Seven tries did the trick.",
      "{name} says they’re calling it a gallop now. I give up."],
  ],
  ["The last bulbs",
    ["needs to move the last flowers before the lane is widened. Could I help dig up the bulbs today?",
      "{name} wrapped each bulb in damp cloth. I carried them all in my hat.",
      "{name} saved a handful before the carts arrived. I wish I’d been there.",
      "{name} counted eleven green shoots. One for every bulb I carried.",
      "{name} says two have taken. They’ve put a little fence round them."],
    ["has until sundown to clear a flower bed. Can I help move it?",
      "{name} tagged the bulbs. I made a plan of the bed so the colours go back in order.",
      "{name} had to tip everything into one sack. There go the labels.",
      "{name} has sent back my plan with each new shoot ticked off.",
      "{name} says we’ll have to wait for the flowers to tell us which is which."],
    ["is losing a flower bed to the new lane. Can I get our bulbs out before the bastards pave them over?",
      "{name} filled my hat, both boots and a bucket. The road crew can keep the weeds.",
      "{name} grabbed what fit in a pocket. The rest are under that bloody lane.",
      "{name} has planted the lot outside the road surveyor’s window. Bright pink.",
      "{name} spotted a shoot between the paving stones. Stubborn little sod."],
  ],
  ["The lantern slide",
    ["has a turn at the lantern show tonight. Can I work the slides? They’re nervous about standing up alone.",
      "{name} told the story and I turned the slides. We got a cheer for the last one.",
      "{name} had to hold up the pictures by hand. I wanted to be there.",
      "{name} has painted a new ending for us. This time the lost dog finds its way home.",
      "{name} turned the pictures into a little book. I’ve got the first copy."],
    ["needs a second pair of hands at the lantern show. Can I run the slides tonight?",
      "{name} read from the script. I changed slides at each pencil mark.",
      "{name} skipped every other slide to manage the show alone.",
      "{name} kept my pencil marks for the next show. I’m down to run it again.",
      "{name} has cut the script in half to match. It reads better."],
    ["is showing lantern slides tonight. I can make the dragon swallow the bloody mayor. Can I have the day?",
      "{name} gave the signal. I slid the mayor right between the dragon’s bloody teeth.",
      "{name} played it safe without me. The mayor got away.",
      "{name} says the mayor wants to buy that slide. The vain bastard loved it.",
      "{name} has painted an even bigger dragon. Next time it gets the whole council."],
  ],
];

function lines(t:TownState,f:Family){
  validateFamily(t,f);
  const h=t.roster.find(hero=>hero.id===f.who)!;
  const [title,good,neutral,evil]=stories[f.variant]!;
  const [ask,yes,no,afterYes,afterNo]=voice(h,good,neutral,evil);
  const named=(text:string)=>text.replaceAll("{name}",f.name);
  return {title,ask,yes:named(yes),no:named(no),afterYes:named(afterYes),afterNo:named(afterNo)};
}

export function familyScene(t:TownState,f:Family){
  const {title,ask,yes,no}=lines(t,f);
  const role=t.people![f.personId]!.role;
  return {title,words:"My "+role+", "+f.name+", "+ask,yes:"Grant one day · 4 gold",no:"Refuse leave",
    accepted:yes,declined:no};
}

export function familyFollowup(t:TownState,f:Family,accepted:boolean):string{
  const story=lines(t,f);
  return accepted?story.afterYes:story.afterNo;
}
