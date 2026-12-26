import {fragment} from "./episodes";
import { chosen, disposition } from "./routes";
import {gearScore} from "./gear";
import {project,projectTerms} from "./leadership";
import {heirlooms} from "../../content/heirlooms";
import {temperament} from "../temperament";
import type {Hero} from "../hero";
import type {Index} from "../library";
import {nudgeMorale} from "../morale";
import {edit,news,book} from "./internal";
import {rememberMaster} from "./loyalty";
import {voice} from "./voice";
import {awaySet,standing,shopStock,stillMissing} from "./read";
import type {TownState} from "./state";

export const tales={
  farm:{title:"Winter wheat",floor:2,stat:"END",reward:"Hardy stock",
    clue:"I know the smell of our winter wheat. We lost that crop to the tax collector. What’s it doing in the Warrens?",
    find:"There’s a little field under the lamps. Mum’s seed sack is the scarecrow’s shirt. Somebody kept the strain alive.",
    keep:"Save seed for home",share:"Sow a guild plot"},
  kin:{title:"The red bowls",floor:2,stat:"CHA",reward:"Warren kin",
    clue:"My goblin foster mother left a red bowl for every child she took in. I saw her mark on a shard by the pit.",
    find:"The table in the Warrens has a place set for me. There’s a new bowl beside mine. They took in another stray.",
    keep:"Sit with the family",share:"Invite the family to supper"},
  debt:{title:"The wax seal",floor:3,stat:"CHA",reward:"House restored",
    clue:"I sold my signet to pay the bailiff. Someone is still signing debts in my name. The courier went to the Bone Halls.",
    find:"The bailiff’s own ledger. He sold my name to a dozen debtors. The last signature is his daughter’s.",
    keep:"Reclaim the seal",share:"Cancel the forged debts"},
  grave:{title:"A shovel short",floor:3,stat:"END",reward:"Gravedigger’s grip",
    clue:"I buried old Pell with my best shovel. Last night I heard him digging back up from the Bone Halls.",
    find:"Pell dug himself a second grave. He left my shovel on top with the handle mended. He remembered.",
    keep:"Carry Pell’s shovel",share:"Mark the nameless graves"},
  shrine:{title:"The pilgrim’s step",floor:2,stat:"WIL",reward:"Quiet footing",
    clue:"Each pilgrim brings a stone to the shrine. Mine rolled off the altar and down the shaft. I heard it land in the Warrens.",
    find:"A hundred stones, each worn flat by a thumb. Together they make steps up to the old shrine.",
    keep:"Walk the steps barefoot",share:"Mark the way for others"},
  ink:{title:"The missing footnote",floor:2,stat:"INT",reward:"Field scholar",
    clue:"My tutor crossed out the same line in every copy. There’s a proof in the Warrens, if the rats haven’t read it.",
    find:"The map was drawn upside down. The miners knew. They corrected it in charcoal on every wall.",
    keep:"Revise the atlas",share:"Print the miners’ map"},
  pay:{title:"Last wages",floor:3,stat:"STR",reward:"Company standard",
    clue:"We took a contract to guard the stairs. The captain took our pay into the Bone Halls. I want my share.",
    find:"The purse is empty. Every coin went to the families. The captain kept the receipts wrapped in our flag.",
    keep:"Take up the standard",share:"Read the names aloud"},
  coast:{title:"Salt on the rope",floor:2,stat:"DEX",reward:"Coast-road knots",
    clue:"That’s sea salt on the hoist. My old crew found a way past the toll gate. The rope ends in the Warrens.",
    find:"A barrel with a false bottom. Under the salt, medicine for the valley. I used to run this road for silver.",
    keep:"Learn the hidden route",share:"Deliver the medicine"},
  steps:{title:"The other mitten",floor:2,stat:"WIL",reward:"Foundling’s grace",
    clue:"The Temple kept the mitten I arrived in. Someone left its twin at the mouth of the Warrens.",
    find:"A bundle of tiny coats. Each has one mitten and a note asking the Temple to keep the children warm. Mine says ‘Loved’.",
    keep:"Sew the pair together",share:"Take the coats to the Temple"},
  tally:{title:"The missing shift",floor:5,stat:"PER",reward:"Foreman’s eye",
    clue:"Dad scratched a seven into every tool he owned. I found one on a shift token. They kept the pay rolls down in the Old Delve.",
    find:"Seven names under Dad’s mark. All paid out to widows, all a week before the collapse. He knew.",
    keep:"Study his warning signs",share:"Return the roll to the families"},
  badge:{title:"The last muster",floor:3,stat:"WIL",reward:"Unbroken ranks",
    clue:"I ran when the drums started. I’ve just heard our retreat beaten on the pipes. It came from the Bone Halls.",
    find:"Our drummer’s badge. Scratched on the back, the order to fall back. I spent years thinking I’d deserted them.",
    keep:"Pin the badge back on",share:"Read the order at roll call"},
  bell:{title:"Three knocks",floor:2,stat:"DEX",reward:"Bellringer’s hands",
    clue:"Three knocks from the shaft as we came up. That’s how my sister used to say goodnight. Her last letter came from the Warrens.",
    find:"Her bell rope runs right up to the pit mouth. There’s a note in the knot. ‘Made it out. Ring three times for the next poor fool.’",
    keep:"Learn her knots",share:"Rig a second escape rope"},
} as const;
type Tale=keyof typeof tales;
const origins:Record<string,Tale>={
  "miners-child":"tally",deserter:"badge",hunter:"bell",farmhand:"farm",
  "goblin-raised":"kin","disgraced-noble":"debt","grave-digger":"grave",
  pilgrim:"shrine",scholar:"ink",sellsword:"pay",smuggler:"coast","temple-orphan":"steps"
};
const letters:Record<Tale,[string,string]>={
  tally:["I found Dad’s escape marks in the timber.","The families want all seven names on one stone."],
  badge:["For the first time in years I slept through the drums.","Two more soldiers came forward. Both heard the order."],
  bell:["Three knocks this morning. I knocked back.","A miner used the spare rope today. He left three knots in thanks."],
  farm:["Mum sent a green shoot pressed in paper.","The cook has promised us the first loaf."],
  kin:["My little brother taught me a very rude song.","We’ll need a longer table. They’re bringing cousins."],
  debt:["My first letter with the seal was an apology.","The bailiff’s daughter sent back her copy, torn in half."],
  grave:["The handle fits my palm exactly.","For once, the cemetery is quiet."],
  shrine:["My footprints are beside my father’s.","Someone has put a lamp on every step."],
  ink:["My tutor wrote back. One word. ‘Explain.’","The miners have added a page of their own."],
  pay:["I stitched the company colours into my sleeve.","A widow came to tell us how to pronounce her wife’s name."],
  coast:["The toll man waved me through. Still got it.","The fever broke in the valley last night."],
  steps:["They fit inside my hand now. Both of them.","The Temple sent us twelve tiny thank-you notes."]
};
export type Thread={heir?:string;heirName?:string;chapter?:"lead"|"search"|"found"|"closed";finale?:string;who:string;name:string;key:Tale;stage:"offer"|"search"|"found"|"done"|"left";reply?:{day:number;share:boolean;text?:string};miss?:number;ending?:string};
type Need={pitch?:string;who:string;day:number;kind:"rest"|"equipment"|"training"|"library"|"tavern";level:number;weapon?:string;target?:string;label?:string};
export type Stories={
  risks?:Record<string,string>; nextVisit?:number;lastHost?:string;
  tributes?:import("./legacy").Tribute[];memories?:import("./legacy").Memory[];threads:Thread[];need?:Need;asked?:string[]};
export function inheritedWords(q:Thread,text:string){
  return q.heir ? q.name+" told me, “"+text+"”" : text;
}
export function words(h:Hero,q:Thread){
  const a=tales[q.key];
  if(q.key==="farm"&&!q.heir&&h.legacy?.stage===3&&(h.legacy.branch??0)%2===0){
    if(q.stage==="offer")return "Second Harvest got a handful of seed home. The winter wheat is still growing under the lamps. Can we go back for enough to sow a field?";
    if(q.stage==="found")return "We’ve saved the strain. Now we’ve enough winter wheat for one plot. Does it go home with the first handful, or do we plant it here?";
  }
  if(q.stage==="found")return inheritedWords(q,a.find)+" "+voice(h,"May I keep it?","Your call, boss.","It belongs to me.");
  if(q.stage==="search")return (q.miss?"Day "+q.miss+" · We turned back before we could search. ":"")+"Complete a normal delve to floor "+a.floor+" or deeper with "+h.name+" without retreating.";
  return a.clue+" "+voice(h,"Will you help me look?","I’d like to check.","Send me down there.")+" "+temperament(h).line;
}
export function needWords(n:Need){
  switch(n.kind){
    case "rest":return "a full day at home";
    case "training":return "to reach level "+(n.level+1);
    case "equipment":return n.label?(/^[aeiou]/i.test(n.label)?"an ":"a ")+n.label:n.weapon?"a different weapon (any replacement)":"a weapon";
    case "library":return "a working Library";
    case "tavern":return "a working Tavern";
  }
}
export function weaponGoal(ix:Index,t:TownState,h:Hero){
  const worn=h.equipment.weapon;
  const score=worn?gearScore(ix,h,worn,"weapon")??0:-Infinity;
  const base=worn&&(ix.item(worn).baseWeapon??worn);
  return [...new Set([...t.stash,...shopStock(ix,t)])]
    .filter(id=>(ix.item(id).baseWeapon??id)!==base)
    .map(id=>({item:ix.item(id),score:gearScore(ix,h,id,"weapon")??-Infinity}))
    .filter(v=>v.score>score)
    .sort((a,b)=>Number(b.item.tags.includes(h.likes??""))-Number(a.item.tags.includes(h.likes??""))||b.score-a.score)[0]?.item;
}

export function storyReturn(t:TownState,crew:Hero[],floor:number,ix?:Index, discoveries?:import("./state").Discovery[]){
  const home=t.roster.filter(h=>!h.porter&&crew.some(x=>x.id===h.id));
  if(!home.length||floor<1)return;
  const s:Stories=t.stories??={threads:[]};
  for(const q of s.threads){
    if(q.chapter==="search"&&home.some(h=>h.id===(q.heir??q.who))&&floor>=nextFloor(q)){
      q.chapter="found";
      const words=(inheritedWords(q,heirlooms[q.key][2])).trim();
      discoveries?.push({who:q.heir??q.who,title:tales[q.key].title,words});
      news(t,(q.heirName??q.name)+" · "+words,"story");
    }
    if(q.stage==="search"&&home.some(h=>h.id===(q.heir??q.who))&&floor>=tales[q.key].floor){
      q.stage="found";
      const words=((chosen(t,q)?.discovery??"")+" "+inheritedWords(q,tales[q.key].find)).trim();
      discoveries?.push({who:q.heir??q.who,title:tales[q.key].title,words});
      news(t,(q.heirName??q.name)+" · "+words,"story");
    }
  }
  // Keep room for a shorter lead while a veteran waits for a deep floor. A quest
  // nobody can carry (owner retired with no heir yet, heir gone) never blocks new ones.
  const open=s.threads.filter(q=>q.stage!=="done"&&q.stage!=="left"&&carried(t,q));
  const key=(h:Hero)=>origins[h.backstory]??"bell";
  const candidates=home.filter(h=>!s.threads.some(q=>q.who===h.id||(q.key===key(h)&&(q.stage!=="left"||s.tributes?.some(v=>v.fallen===q.who)))));
  const h=candidates.sort((a,b)=>tales[key(a)].floor-tales[key(b)].floor)[0];
  if(h&&open.length<2&&!open.some(q=>q.stage!=="search")){
    s.threads.push({who:h.id,name:h.name,key:key(h),stage:"offer"});
    news(t,h.name+" wants to talk about "+tales[key(h)].title+" in The party.","story");
  }
  const x=home.find(x=>!s.asked?.includes(x.id)&&x!==h);
  if(!s.need&&x){
    const {wish}=temperament(x);
    let kind:Need["kind"]=x.fatigue>=(wish==="rest"?15:30)?"rest":!x.equipment.weapon?"equipment":
      wish==="library"||wish==="tavern" ? standing(t,wish)?"training":wish :
      wish==="rest"?"rest":wish;
    const weapon=x.equipment.weapon;
    const wanted=ix&&kind==="equipment"?weaponGoal(ix,t,x):undefined;
    if(kind==="equipment"&&weapon&&!wanted)kind="training";
    s.need={kind,day:t.day,who:x.id,level:x.level,weapon,target:wanted?.baseWeapon??wanted?.id,label:wanted?.name};
    if(kind==="equipment"){
      const current=weapon&&ix?ix.item(weapon).name:undefined;
      const opener=fragment(t,"kit-request",[
        "I’ve been thinking about my next shift.","I’ve checked the weapon rack.",
        "Got a moment to talk about my kit?","I’d like to try something before we go below.",
        "I’ve got a favour to ask.","I’ve been weighing up my options."
      ]);
      s.need.pitch=opener+" "+(current?"I carry the "+current+". ":"I’ve got no weapon. ")+
        voice(x,"Could you find me ","I’d like ","Get me ")+needWords(s.need)+(x.alignment==="good"?"?":".");
    }
    (s.asked??=[]).push(x.id);
  }
}
/** Someone on the roster, or missing and maybe coming home, can still carry this quest. */
export function carried(t:TownState,q:Thread){
  const id=q.heir??q.who;
  return t.roster.some(h=>h.id===id)||stillMissing(t,id);
}
export function personalDay(ix:Index,t:TownState,away:Set<string>){
  const s=t.stories;
  if(!s)return;
  // A retired owner's quest stays open so it can still be passed on.
  for(const q of s.threads)if(!q.heir&&!t.settlement?.retired.some(r=>r.hero.id===q.who)&&q.stage!=="done"&&!carried(t,q)&&q.stage!=="left"){
    (t.sceneCounts??={})["paused/"+q.who]=q.stage==="found"?2:q.stage==="search"?1:0;
    q.stage="left";
  }
  for(const q of s.threads){
    const r=q.reply,h=t.roster.find(x=>x.id===(q.heir??q.who));
    if(!r||r.text||r.day>t.day||!h||awaySet(t).has(h.id))continue;
    q.chapter="lead";
    const path=chosen(t,q);
    r.text=inheritedWords(q,letters[q.key][r.share?1:0]);
    if(path)r.text+=" "+path.reply;
    r.day=t.day;
    if(r.share)t.stash.push("bandages","bandages");
    else nudgeMorale(ix,h,4,tales[q.key].title,t.day);
    r.text+=r.share?" A parcel arrived with two bandages.":" +4 morale.";
    news(t,h.name+" · "+r.text,"story");
  }
  const n=s.need;
  if(!n)return;
  const h=t.roster.find(x=>x.id===n.who);
  if(!h){delete s.need;return;}
  if(awaySet(t).has(h.id))return;
  const done=n.kind==="rest"?t.day>n.day&&!away.has(h.id):
    n.kind==="training"?h.level>n.level:n.kind==="equipment"?h.equipment.weapon&&(n.target?(ix.item(h.equipment.weapon).baseWeapon??h.equipment.weapon)===(ix.item(n.target).baseWeapon??n.target):
      (!n.weapon || (ix.item(h.equipment.weapon).baseWeapon??h.equipment.weapon)!==(ix.item(n.weapon).baseWeapon??n.weapon))||!!h.likes&&ix.item(h.equipment.weapon).tags.includes(h.likes)):
    standing(t,n.kind);
  if(!done)return;
  delete s.need;
  rememberMaster(t,h.id,1,"Wanted "+needWords(n));
  nudgeMorale(ix,h,3,"Personal goal",t.day);
  news(t,h.name+" wanted "+needWords(n)+". Goal met. +3 morale and +1 trust in you.","story");
}
export function decideStory(ix:Index,town:TownState,id:string,choice:"accept"|"keep"|"share", approach=0){
  const t=edit(town),q=t.stories?.threads.find(x=>x.who===id),h=t.roster.find(x=>x.id===(q?.heir??id));
  if(!q||!h||awaySet(t).has(h.id))return town;
  if(choice==="accept"){
    if(q.stage!=="offer")return town;
    if(!Number.isInteger(approach)||approach<0||approach>=5)return town;
    (t.sceneCounts??={})["story/"+q.who]=disposition(h)*5+approach;
    q.stage="search";
    news(t,h.name+" · "+chosen(t,q)!.action+" · "+words(h,q),"story");
    return t;
  }
  if(q.stage!=="found")return town;
  const a=tales[q.key];
  q.stage="done";
  q.reply={day:t.day+3,share:choice==="share"};
  if(choice==="keep"){
    h.stats={...h.stats,[a.stat]:h.stats[a.stat]+2};
    q.ending=a.keep+" · "+a.reward+" (+2 "+a.stat+")";
  }else{
    for(const x of t.roster)if(!awaySet(t).has(x.id))nudgeMorale(ix,x,6,a.title,t.day);
    q.ending=a.share+" · +6 morale at home";
  }
  if(q.key==="farm"&&!q.heir&&h.legacy?.stage===3&&(h.legacy.branch??0)%2===0)
    q.ending="After Second Harvest · "+q.ending;
  const path=chosen(t,q);
  if(path)q.ending=path.action+" · "+q.ending;
  rememberMaster(t,h.id,1,a.title);
  news(t,h.name+" · "+q.ending+" · +1 trust in you.","story");
  return t;
}


export function nextFloor(q:Thread){
  return tales[q.key].floor+(q.reply?.share?1:2);
}
export function chapterText(q:Thread){
  const [name,,find]=heirlooms[q.key];
  if(q.finale)return q.finale;
  if(q.chapter==="found")return inheritedWords(q,find);
  if(q.chapter==="search")return "Complete a normal delve with "+(q.heirName??q.name)+" to floor "+nextFloor(q)+" or deeper for "+name+".";
  return (q.reply?.share?"The people we helped sent a map. ":"I traced a mark on the keepsake. ")+
    "It leads to "+name+" on floor "+nextFloor(q)+".";
}
export function chapterChoice(ix:Index,town:TownState,id:string,choice:"follow"|"keep"|"give"){
  const t=edit(town),q=t.stories?.threads.find(x=>x.who===id),h=t.roster.find(x=>x.id===(q?.heir??id));
  if(!h||!q||awaySet(t).has(h.id))return town;
  if(choice==="follow"){
    if(q.chapter!=="lead")return town;
    q.chapter="search";
  }else{
    if(q.chapter!=="found")return town;
    q.chapter="closed";
    const [name,, ,gift]=heirlooms[q.key];
    if(choice==="keep"){
      t.stash.push("legacy-"+q.key);
      q.finale=name+" is in the store room. Equip it in the off hand.";
    }else{
      const away=awaySet(t);
      const {gold,morale}=projectTerms(q.key);
      if(t.gold<gold)return town;
      if(gold)book(t,"bought",-gold);
      for(const x of t.roster)if(!away.has(x.id))nudgeMorale(ix,x,morale,gift,t.day);
      project(t,h,q.key,gift);
      rememberMaster(t,h.id,2,gift);
      q.finale=gift+(gold?" · paid "+gold+" gold":"")+" · +"+morale+" morale at home, +2 trust in you.";
    }
  }
  news(t,h.name+" · "+chapterText(q),"story");
  return t;
}
