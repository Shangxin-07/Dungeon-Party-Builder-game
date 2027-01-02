import {legacies,type LegacyId} from "./heartLegacy";
import {gatewayLimit} from "../dungeon";
import type {Index} from "../library";
import {nudgeMorale} from "../morale";
import {book,edit,news} from "./internal";
import {awaySet} from "./read";
import {residents} from "./civilians";
import {credit} from "./settlement";
import {TownError,type TownState} from "./state";

import {pension,prestige} from "./retirement";

export const chapterDays=42;
export {pension};
export const watchCost=500;
export const watchRelief=25;
export const greenStages=[
  {name:"Clear the old muster ground",gold:500,story:"They lifted the stakes. Under the last one they found a child’s lost spinning top."},
  {name:"Build a bandstand",gold:1500,story:"The smith hung the old watch bell under the eaves. The children know which rope to pull."},
  {name:"Endow the town green",gold:3000,story:"The first dance lasted until morning. The spinning top went home with the smallest dancer."}
] as const;
export type AfterStone={
  way:"bound"|"mended";
  start:number;
  secure:number;
  watches:number[];
  visits:{period:number;hero:string;person:string;memory?:string}[];
  pensions:string[];
  entries:{day:number;text:string}[];
  finish?:number;
  legacy?:LegacyId;
  green?:number;
  charter?:boolean;
  endeavour?:{start:number;credit:number;finish?:number};
};

export const chapterTitle=(way:string)=>way==="bound"?"The Kiln watch":"The Long Peace";
export const period=(t:TownState)=>Math.floor((t.day-t.afterStone!.start)/14);
function entry(t:TownState,text:string){
  t.afterStone!.entries.push({day:t.day,text});
  news(t,text,"story");
}

export function fundGreen(town:TownState){
  const t=edit(town),c=t.afterStone,index=c?.green??0;
  const stage=greenStages[index];
  if(t.closed||!c?.finish||!c.legacy||!stage||t.gold<stage.gold)throw new TownError("Town green project unavailable.");
  book(t,"built",-stage.gold);
  c.green=index+1;
  entry(t,"Town green · "+stage.story);
  return t;
}

export function beginChapter(town:TownState){
  const way=town.dungeon.hearts.emberstone?.way?.id;
  if(town.closed||town.afterStone||(way!=="bound"&&way!=="mended"))throw new TownError("No new chapter available.");
  const t=edit(town);
  t.afterStone={way,start:t.day,secure:0,watches:[],visits:[],pensions:[],entries:[]};
  entry(t,way==="bound"?"The first watch painted a white line across the ninth gate. If the halves shift, we’ll know.":
    "We left the warning bell hanging. This morning the children asked if they could ring it for school.");
  return t;
}

export function homeCalls(t:TownState){
  const chapter=t.afterStone;
  if(!chapter||chapter.finish||chapter.way!=="mended"||chapter.visits.some(v=>v.period===period(t)))return [];
  const away=awaySet(t);
  const links=new Map<string,string[]>();
  for(const f of t.families??[])for(const k of Object.values(f.kin))if(k.personId)links.set(k.personId,f.members);
  return residents(t).flatMap(person=>{
    const home=t.homes?.[person.life.home];
    if(!home?.local||person.status!=="alive"||chapter.visits.some(v=>v.person===person.id))return [];
    const owner=t.people?.[person.id]?.owner;
    const connections=owner?[owner]:links.get(person.id)??[];
    const hero=t.roster.find(h=>connections.includes(h.id)&&!away.has(h.id)&&h.condition==="ok"&&h.hp>0&&!h.injuries.length);
    return hero?[{hero,person,address:home.address}]:[];
  });
}

export type ChapterAction={kind:"visit";id:string}|{kind:"pension";id:string}|{kind:"watch"};
export function chapterAction(ix:Index,town:TownState,choice:ChapterAction){
  const t=edit(town),c=t.afterStone;
  if(t.closed||!c||c.finish||period(t)>=3)throw new TownError("This chapter is not active.");
  const phase=period(t);
  if(choice.kind==="watch"){
    const gate=t.dungeon.stones[9];
    if(c.way!=="bound"||!gate||gate.damaged||gate.strain<=0||c.watches.includes(phase)||t.gold<watchCost)
      throw new TownError("Cannot shore up the gate today.");
    book(t,"defending",-watchCost);
    c.watches.push(phase);
    const limit=gatewayLimit(ix,gate);
    const before=Math.floor(100*gate.strain/limit);
    gate.strain=Math.max(0,gate.strain-limit*watchRelief/100);
    entry(t,"The relief crew drove fresh wedges into gate 9. Strain fell from "+before+"% to "+Math.floor(100*gate.strain/limit)+"%.");
  }else if(choice.kind==="pension"){
    const veteran=t.settlement?.retired.find(r=>r.hero.id===choice.id);
    if(c.way!=="mended"||!veteran||c.pensions.includes(choice.id)||t.gold<pension)throw new TownError("Pension unavailable.");
    book(t,"settlements",-pension,"personal");
    credit(t,veteran.hero,pension);
    c.pensions.push(choice.id);
    const words={
      Blacksmith:"I’ll put it towards a little forge at home. No orders. Just things I fancy making.",
      Advisor:"I kept a list of places I’d go when I could afford the fare. Now where did I put it?",
      Innkeeper:"I’m taking the pot boy out for supper. He’s never sat on this side of the bar."
    };
    entry(t,veteran.hero.name+" put "+pension+" gold aside. “"+(prestige(veteran.role)?words[veteran.role]:"I can afford a place with a room for guests now.")+"”");
  }else{
    const call=homeCalls(t).find(row=>row.person.id===choice.id);
    if(!call)throw new TownError("No visit available.");
    const {hero,person,address}=call;
    // Snapshot the visit. People can move, die or leave before the last page.
    const memory=[
      "Someone drew the long way home on the watch board and marked it ‘"+hero.name+" and "+person.name+"’.",
      "The last item in the repair book reads ‘One step at "+address+", mended by "+hero.name+" and "+person.name+". Paid in tea.’",
      "In the day-book, beside the names of "+hero.name+" and "+person.name+", somebody has pencilled in the score. Somebody else has crossed it out.",
    ][phase];
    c.visits.push({period:phase,person:person.id,hero:hero.id,memory});
    nudgeMorale(ix,hero,5,"An afternoon with "+person.name,t.day);
    const moment=["They took the long way home. For once nobody had to be back before dark.",
      "They patched the step together. The hammering brought half the street out for tea.",
      "They argued over who used to cheat at cards. Neither would give an inch."][phase];
    entry(t,hero.name+" visited "+person.name+" at "+address+". "+moment);
  }
  return t;
}

// A legacy stands on its own. Only count nights after the player opts in.
export function endeavour(way:AfterStone["way"]){
  return way==="mended"?{
    title:"A living from the town",target:14,unit:"working days",
    text:"Have a household business fill an order on 14 different days. Staff one in Accounts. A missed day costs no progress.",
    ending:"The last order came with a note. ‘Keep your boots by the fire tonight. There’s work again tomorrow.’"
  }:{
    title:"The relief watch",target:28,unit:"secure nights",
    text:"Hold gate 9 shut or on Trickle, undamaged and below 70% strain, for 28 nights in total. Repairs and patrols can buy the next watch time.",
    ending:"The new keepers chalked the last mark on the gate. For the first time in weeks the old watch ate supper together."
  };
}

export function beginEndeavour(town:TownState){
  const c=town.afterStone;
  if(town.closed||!c?.finish||!c.legacy||c.endeavour)
    throw new TownError("Choose a legacy before beginning a new undertaking. Each can be taken once.");
  const t=edit(town);
  t.afterStone!.endeavour={start:t.day,credit:0};
  return t;
}

export function validEndeavour(c:AfterStone,day:number){
  const e=c.endeavour;
  if(e===undefined)return true;
  const target=endeavour(c.way).target;
  return !!e&&!!c.legacy&&!!c.finish&&Number.isSafeInteger(e.start)&&e.start>=c.finish&&
    Number.isSafeInteger(e.credit)&&e.credit>=0&&e.credit<=target&&
    e.start+e.credit<=(e.finish??day)&&
    (e.credit===target?Number.isSafeInteger(e.finish)&&e.finish!<=day:e.finish===undefined);
}

function gateSecure(ix:Index,t:TownState){
  const gate=t.dungeon.stones[9];
  return !!gate&&!gate.damaged&&gate.setting!=="open"&&gate.strain<gatewayLimit(ix,gate)*.7;
}

// Called once each morning, after that night's gateway pressure and arrivals.
export function chapterMorning(ix:Index,t:TownState){
  const c=t.afterStone;
  if(!c)return;
  if(c.finish){
    const e=c.endeavour;
    if(!e||e.finish||e.start>=t.day)return;
    const earned=c.way==="bound"?gateSecure(ix,t):
      t.businesses?.some(b=>b.last?.day===t.day-1);
    if(earned){
      const goal=endeavour(c.way);
      if(++e.credit===goal.target){
        e.finish=t.day;
        entry(t,goal.title+" · "+goal.ending);
      }
    }
    return;
  }
  const elapsed=t.day-c.start;
  if(c.way==="bound"&&gateSecure(ix,t))c.secure++;
  if(elapsed>=chapterDays){
    c.finish=t.day;
    if(c.way==="bound"){
      entry(t,c.secure+" of 42 nights secure. "+(c.secure>=35?
        "The smith lifted the first strip of Kiln iron from the press. Every keeper stamped a name along its edge.":
        "The keepers left the white line on the gate and hung a second bell above the bunks. Nobody sleeps through both."));
    }else{
      const memory=c.visits.at(-1)?.memory;
      entry(t,c.visits.length+(c.visits.length===1?" family visit":" family visits")+" and "+c.pensions.length+(c.pensions.length===1?" pension. ":" pensions. ")+(memory??(c.visits.length?
        "The watch board fills up again. This time it’s a list of houses where there’s a spare chair for supper.":
        "A child rang the old warning bell for school. Half the guild stood up, then sat down laughing.")));
    }
  }else if(elapsed===14||elapsed===28){
    entry(t,c.way==="bound"?c.secure+" secure nights so far. A fresh relief crew is available.":
      (elapsed===14?"The smith has started making horseshoes again.":"The first market stalls have gone up beside the pit.")+" There’s time for another family visit.");
  }
}

export function chooseLegacy(town:TownState,id:LegacyId){
  const option=legacies(town.afterStone).find(l=>l.id===id);
  if(!option||town.closed||town.afterStone?.legacy)throw new TownError("No such legacy is available.");
  const t=edit(town);
  t.afterStone!.legacy=id;
  entry(t,option.name+" · "+option.text);
  return t;
}
