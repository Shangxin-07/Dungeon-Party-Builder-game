import { consider, previewReason, threshold } from "./convictions";
import {takeLine} from "./variation";
import type { Hero } from "../hero";
import type { TownState } from "./state";
import { note, collections, trail } from "../chronicle";
import { awaySet, readyAtHome, stillMissing } from "./read";
import { book, edit, news } from "./internal";
import { opinion, rememberMaster } from "./loyalty";
import {approach,caseVoice,pursuits} from "./threads";
import { voice } from "./voice";

export type Choice = "share" | "study" | "sell";
export interface Investigation {
  floor: number;
  origin: string;
  owner: string;
  name: string;
  opened: number;
  accepted?: number;
  found?: number;
  outcome?: Choice;
  agreed?: boolean;
  decisionOrder?: number;
  reward?: string;
  closed?: number;
  history: string[];
}

// Each floor has one physical clue, even when a whole crew sees it together.
export const clues = [
  ["The lamp that wouldn’t die","A fresh wick burned without oil. Someone had run a strand of deep silver through it."],
  ["The returning cart","We took the wheels off. The cart still rolled uphill towards a splinter of warm stone."],
  ["The listening dead","The skulls face a crack in the wall. A pulse in the rock taps their teeth together."],
  ["The flood line","Every high-water mark matches a day the shift bell rang for the dead."],
  ["One last shift","A pay book records the last shift a hundred times. The ink on the final page is wet."],
  ["The extra step","A boot print in the dust matches the mark under the old smith’s anvil."],
  ["A garden in coal","Under the drawing lies a plan of our town. The first houses follow the roots."],
  ["Borrowed faces","The crystal showed us the town square before the pit was dug. The well was already there."],
  ["Footprints in ash","The prints end at a cold hearth. Beneath it we found the pattern of our first seal."],
  ["The last hammer","A hammer beat travelled up the shaft. The bell in town answered on the very same note."],
] as const;
export const options = {
  share: { label:"Give it to the town", reward:"2 timber", end:"The neighbours sent timber for the work and put the find on display." },
  study: { label:"Keep it for the guild", reward:"+1 WIL for the investigator", end:"I stayed up with the evidence until I could recognise the pulse with my eyes shut." },
  sell: { label:"Sell to a collector", reward:"18 gold", end:"The collector paid in full and left before anyone could ask where it was going." },
};
const studyStats = ["WIL","DEX","WIL","END","INT","PER","END","INT","STR","WIL"] as const;
export function rewardFor(floor:number,choice:Choice) {
  return choice==="study" ? "+1 "+(studyStats[floor-1]??"WIL")+" for the investigator" : options[choice].reward;
}
export function investigationDates(q:Investigation){
  return ["Opened day "+q.opened,q.accepted!==undefined&&"Approved day "+q.accepted,
    q.found!==undefined&&"Evidence recovered day "+q.found,q.closed!==undefined&&"Decision made day "+q.closed].filter(Boolean).join(" · ");
}
export function preferred(h:Hero):Choice {
  return h.alignment==="good"?"share":h.alignment==="evil"?"sell":"study";
}
const direction = {share:"good", study:"neutral", sell:"evil"} as const;
// Same-day cases may be settled in either order. A previous agreement buys
// latitude only once, and only with the investigator who earned that trust.
export function caseTrust(t:TownState,h:Hero,choice:Choice) {
  const score=opinion(t,h.id).score;
  if(preferred(h)===choice)
    return {delta:score>=10?0:1,label:score>=10?"trust at maximum":"+1 trust"};
  const last=t.investigations?.filter(q=>q.owner===h.id && q.outcome)
    .sort((a,b)=>(b.closed??0)-(a.closed??0) || (b.decisionOrder??0)-(a.decisionOrder??0))[0];
  if(score>=5 && last?.agreed)
    return {delta:0,label:"trust holds · backed last time", backed:clues[last.floor-1]![0]};
  return {delta:score<=-30?0:-1,label:score<=-30?"trust at minimum":"−1 trust"};
}
export function choiceEffect(t:TownState,h:Hero,choice:Choice){
  const old=t.records[h.id]?.reflection;
  if((t.records[h.id]?.reflectAfter??0)>t.day)return " · settled until day "+t.records[h.id]!.reflectAfter;
  const next=previewReason(t,h,direction[choice],"",preferred(h)!==choice);
  if(next===old)return preferred(h)!==choice?" · no further change of view":"";
  if(!next||next.reasons.length<(old?.reasons.length??0))return " · one fewer doubt";
  return " · toward "+(next.toward==="good"?"Good":next.toward==="evil"?"Evil":"Neutral")+" "+next.reasons.length+"/"+threshold;
}
export function pitch(h:Hero,t?:TownState,q?:Investigation){
  const i=caseVoice(t?.sceneCounts?.["case/"+q?.floor]??0);
  return voice(h,
    ["Let the night watch see it first.","Display it where the porters rest.","Show the apprentices what we found.","Give every crew a copy.","Let the old miners tell its story.","The cleaners ought to have the first showing."][i]!,
    ["I need time to check those dates.","Let me sketch the details.","I want to reconstruct the route.","Let me test it with a second reader.","I’ll compare it with our oldest records.","Let me check the marks against the original."][i]!,
    ["My buyer pays for discretion.","The collector pays double for secrets.","Sell it before my rival gets here.","Someone owes me a good price.","Start a bidding war.","The buyer wants the only copy. Charge accordingly."][i]!);
}

export function recollection(t:TownState,h:Hero,q:Investigation){
  const prior=(t.investigations??[]).filter(x=>x!==q&&x.owner===h.id&&x.found!==undefined)
    .sort((a,b)=>(b.closed??b.found!)-(a.closed??a.found!) || (b.decisionOrder??0)-(a.decisionOrder??0))[0];
  if(!prior)return "";
  const title="“"+clues[prior.floor-1]![0]+"”";
  if(!prior.outcome)return "We’re still deciding what to do about "+title+". ";
  const result={share:"went to the town",study:"stayed with us",sell:"went to the collector"}[prior.outcome];
  return title+" "+result+". "+((prior.agreed??(prior.outcome===preferred(h)))?"You backed me then. ":"We disagreed that time. ");
}
// Permission and conclusions can be discussed at a sickbed.
export function canDiscuss(t:TownState,h:Hero){
  return !t.closed&&!t.camp&&!h.untrained&&!h.porter&&h.condition==="ok"&&!awaySet(t).has(h.id);
}
export function available(t:TownState,h:Hero){
  return !t.closed&&!t.camp&&!h.untrained&&readyAtHome(h,awaySet(t));
}
export function needsHeir(t:TownState,q:Investigation){
  if(q.outcome||t.roster.some(h=>h.id===q.owner)||stillMissing(t,q.owner))return false;
  return t.memorial.some(m=>m.heroId===q.owner&&m.fate==="dead")||
    !!t.settlement?.retired.some(r=>r.hero.id===q.owner)||
    !!t.companions.exits?.some(e=>e.hero.id===q.owner);
}
function record(t:TownState,q:Investigation,text:string){
  q.history.push("Day "+t.day+" · "+q.name+" · "+text);
  note(t,q.owner,text);
  // Discovery prompts appear in the advisor and Journal. Keep the short news feed for trip outcomes.
  if(q.closed!==undefined)news(t,q.name+" · "+text,"story");
}
export function investigateReturn(t:TownState,h:Hero,rooms:Set<number>){
  if(t.camp||h.porter||h.untrained||h.condition==="dead")return;
  followPromises(t,h,rooms);
  for(const floor of rooms){
    const clue=clues[floor-1], set=collections[floor-1];
    if(!clue||!set)continue;
    const list=t.investigations??=[];
    const q=list.find(x=>x.floor===floor);
    if(!q){
      const lead:Investigation={floor,origin:h.name,owner:h.id,name:h.name,opened:t.day,history:[]};
      list.push(lead);
      const route=approach(t,h,"investigation");
      (t.sceneCounts??={})["case/"+floor]=route;
      record(t,lead,set[1]+" "+recollection(t,h,lead)+pursuits[route]![0]+" "+
        voice(h,
          ["May I check it’s safe?","Can I take another look for the next crew?","Can we bring the apprentices an answer?","Shall I map the danger?","May I follow this up for them?","Could we spare a morning to hear them out?"][caseVoice(route)]!,
          ["May I investigate?","Can I get a closer look?","Send me back to check.","Can we spare another trip?","I want to verify this.","Can I go back with paper and chalk?"][caseVoice(route)]!,
          ["Let me go back. There’s money in this.","Give me first crack at it.","Send me before the bastards beat us to it.","Let me collect.","Give me another trip. I can sell this.","I need a head start on the thief."][caseVoice(route)]!));
    }else if(q.owner===h.id&&q.accepted!==undefined&&q.found===undefined){
      q.found=t.day;
      const route=pursuits[t.sceneCounts?.["case/"+floor]??-1];
      record(t,q,clue[1]+" "+(route?route[1]+" ":"")+pitch(h,t,q));
    }
  }
}
export function pendingInvestigations(t:TownState){
  const requests=t.investigations?.filter(q=>!q.outcome&&
    (needsHeir(t,q)||((q.accepted===undefined||q.found!==undefined)&&t.roster.some(h=>h.id===q.owner&&canDiscuss(t,h)))))??[];
  const successors=t.roster.some(h=>available(t,h));
  return requests.filter(q=>!needsHeir(t,q)||successors).length+
    (successors?openTrails(t).filter(x=>x.canPass).length:0);
}

export type Action = "accept" | "inherit" | Choice;
export function respond(town:TownState,floor:number,id:string,action:Action){
  const old=town.investigations?.find(x=>x.floor===floor);
  const actor=town.roster.find(h=>h.id===id);
  if(!old||old.outcome||!actor||!(action==="inherit"?available:canDiscuss)(town,actor))return town;
  if(action==="inherit"?!needsHeir(town,old):old.owner!==id)return town;
  const t=edit(town),q=t.investigations!.find(x=>x.floor===floor)!;
  const h=t.roster.find(x=>x.id===id)!;
  const title=clues[floor-1]![0];
  if(action==="inherit"){
    const previous=q.name;
    q.owner=id;
    q.name=h.name;
    record(t,q,"I took over "+previous+"’s investigation, “"+title+"”. "+takeLine(t,"case-heir",[
      "I’ll keep both names on the cover.","I’ve got a lot of reading to do.","I started with the last question in the book.",
      "I’ve kept the original numbering.","I’ll write my notes in blue so the two hands stand apart.","I put a fresh marker in the ledger."
    ]));
  }else if(action==="accept"){
    if(q.accepted!==undefined)return town;
    q.accepted=t.day;
    record(t,q,takeLine(t,"case-permission",[
      "I have permission to investigate","The clerk stamped my request to look into","I’ve got the go-ahead to follow up",
      "The next trip is mine to investigate","We’re clear to go back for","The guild gave me leave to pursue"
    ])+" “"+title+"” on floor "+floor+".");
  }else{
    if(q.found===undefined||!Object.hasOwn(options,action))return town;
    const trust=caseTrust(t,h,action);
    q.decisionOrder=t.investigations!.filter(x=>x.outcome).length+1;
    q.outcome=action;
    q.closed=t.day;
    if(action==="share")t.materials.timber=(t.materials.timber??0)+2;
    q.reward=rewardFor(floor,action);
    if(action==="study"){
      const stat=studyStats[floor-1]??"WIL";
      h.stats={...h.stats,[stat]:h.stats[stat]+1};
    }
    if(action==="sell")book(t,"sold",18);
    const agreed=preferred(h)===action;
    rememberMaster(t,id,trust.delta,title+" · "+options[action].label);
    q.agreed=agreed;
    consider(t,h,direction[action],title+" · "+options[action].label+(agreed?"":". I wanted to "+options[preferred(h)].label.toLowerCase()+"."),!agreed);
    const replies=agreed?voice(h,
      ["That should help the next crew.","I’ll show the new hands tomorrow.","I know who’ll be glad to see it.","The watch can see it between shifts.","We’ll have to make room for visitors.","I’ll write the label in a steady hand."],
      ["I’ll enter it in the records.","I’ve cleared a spot on my desk.","I’ll keep the notes with it.","I’ll start a new file.","I’ve kept the lamp burning for this.","I’m going to need a longer shelf."],
      ["You heard me.","A bloody good deal.","I’ll count it twice.","Pleasure doing business.","I had them over a bloody barrel.","I knew it would fetch a good price."]):
      voice(h,["I hoped everyone could see it.","I’ll tell the neighbours myself.","I’d have shared it.","I’ll have to disappoint the next crew.","Everyone who helped deserved a look.","Who gets to tell the porters?"],
        ["I wanted another look.","I’m keeping my rough notes.","That leaves a few questions.","I’ll write down what I can remember.","We could have learnt so much.","I’ll have to make do with my sketches."],
        ["There goes my bloody commission.","I had a buyer lined up.","Damn. That was worth money.","My buyer won’t wait around forever.","The collector will hear about this.","I suppose knowledge pays the bloody rent now."]);
    const reply=trust.backed ? voice(h,
      "You listened about “"+trust.backed+"”. I can give you a hearing too.",
      "I still disagree. I remember you backed me on “"+trust.backed+"”.",
      "You backed me on “"+trust.backed+"”. I’ll let this one bloody slide.") : takeLine(t,"case-reply/"+h.alignment+"/"+agreed,replies);
    const route=pursuits[t.sceneCounts?.["case/"+floor]??-1];
    const endings={
      share:[options.share.end,"The town sent two timbers in thanks. They want me to tell the story at supper.","Two timbers arrived with a thank-you note signed by half the street.","The neighbours sent wood. A child asked if I’d show the find to her class.","They’ve put it by the door for all to see. We got timber for our trouble.","The first visitors carried a beam apiece. They came to see it before the doors opened."],
      study:["I drew what I saw before anyone could tell me what to think.","My notes run to six pages. The useful bit fits on my cuff.","I tried explaining it to the night watch. Halfway through I understood it myself.","I had to cross out my first three guesses. The fourth held up.","I filed the account under my own name.","I took it apart on paper and put it back together from memory."],
      sell:[options.sell.end,"The collector counted out eighteen coins on the table.","The collector left a receipt with no name on it.","Eighteen gold, and the buyer wanted the wrapping too.","I watched the collector lock it away before I took the money.","The buyer sent the money in a boot. Eighteen coins and a hole in the sole."],
    }[action];
    record(t,q,[takeLine(t,"case-ending/"+action,endings),route?.[2],reply].filter(Boolean).join(" "));
  }
  return t;
}

// Read the actual chapter ledger so older saves open at the correct point.
export function hearthPages(t:TownState){
  const pages:string[]=[];
  const cases=t.investigations??[];
  if(cases.length)pages.push("The clerk’s ledger · I used to mark a shift by the oil it cost. Then "+cases[0]!.origin+" came up with a lamp that held more oil than it left with.");
  if(t.story["first-shard"]!==undefined)pages.push("The smith · I held a shard against the split in my thumb. It closed. Down below, the same warmth is closing wounds on things we buried.");
  if(Object.keys(t.dungeon.stones).some(x=>Number(x)<=4&&t.dungeon.stones[Number(x)]))pages.push("The gate watch · We fitted the splinters back together above the stair. For the first time in weeks, I heard the children playing over the sound of the pit.");
  if(t.story["the-heart"]!==undefined)pages.push("The foreman’s figures · Our street was paid for with the silver that cracked the Hearthstone. We built our homes with the proceeds.");
  if(t.story["the-heart-stilled"]!==undefined)pages.push("The last bell · Tonight we read the names of the last shift. For once nobody answered from below. At dawn the smith brought a rubbing from a stair beneath the stone.");
  const last=cases.filter(q=>q.outcome).sort((a,b)=>b.closed!-a.closed!)[0];
  if(last)pages.push(last.name+"’s mark on the town · "+({
    share:"The children stop at the display on their way to school. They know the names of the crew who brought it home.",
    study:"The watch now checks the lamps for a pulse before opening the gate.",
    sell:"A stranger asked where the collector went. The clerk closed the ledger and drew the bolt.",
  })[last.outcome!]);
  return pages;
}

// Keep the original trail separate from its successor’s own backstory.
export function openTrails(t:TownState){
  return Object.entries(t.records).flatMap(([id,r])=>{
    const q=r.unfinishedTrail;
    if(!q)return [];
    const carrier=q.heir??id;
    const canPass=q.stage<3&&!stillMissing(t,carrier)&&!t.roster.some(h=>h.id===carrier)&&
      (t.memorial.some(m=>m.heroId===carrier&&m.fate==="dead")||
       t.settlement?.retired.some(x=>x.hero.id===carrier)||
       !!q.heir&&t.companions.exits?.some(x=>x.hero.id===carrier));
    return canPass||q.heir?[{id,q,canPass}]:[];
  });
}
export function inheritTrail(town:TownState,original:string,to:string){
  const offer=openTrails(town).find(x=>x.id===original&&x.canPass);
  const hero=town.roster.find(h=>h.id===to);
  if(!offer||!hero||!available(town,hero)||original===to)return town;
  const t=edit(town),q=t.records[original]!.unfinishedTrail!;
  q.heir=to;
  q.heirName=hero.name;
  note(t,to,"I promised to finish "+q.name+"’s search. "+trail(q).title+".");
  return t;
}
function followPromises(t:TownState,h:Hero,rooms:Set<number>){
  for(const [original,r] of Object.entries(t.records)){
    const q=r.unfinishedTrail;
    if(!q||q.heir!==h.id)continue;
    const path=trail(q);
    if(!rooms.has(path.floor))continue;
    if(q.stage===1){
      q.stage=2;
      note(t,h.id,"In "+q.name+"’s notes · "+path.proof);
      news(t,h.name+" followed "+q.name+"’s trail. One more trip to floor "+path.floor+".","story");
    }else if(q.stage===2){
      q.stage=3;
      const words=h.name+" finished "+q.name+"’s search and brought back the brooch “"+path.name+"” for the guild hall.";
      note(t,h.id,words);
      note(t,original,words);
      rememberMaster(t,h.id,1,"Kept my promise to "+q.name);
      news(t,words,"story");
    }
  }
}
