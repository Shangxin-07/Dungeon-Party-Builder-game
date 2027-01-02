import type {Index} from "../library";
import {nudgeMorale} from "../morale";
import {book,edit,news} from "./internal";
import {stationContact} from "./people";
import {dutyIds,dutyMorale,stationRoute,type Duty} from "./stationDuties";
import {message} from "./stationLinks";
import {TownError,type Resident,type TownState} from "./state";
import {voice} from "./voice";

type Entry={day:number;text:string;change:number};
type Life={
  contact:string; settledOn?:number; lastContact:number; isolated:number; checked:number;
  posted?:number; replyIn?:number; visitDay?:number; visits?:number; letters:number;
  absence?: "missing"|"deceased"; memories:Entry[];
};
export type StationHome={resident:Resident;day:number;life?:Life};
export const visitCost=40;

// Existing homes get a fresh grace period on upgrade, never retroactive losses.
export function startStationLife(t:TownState,home:StationHome){
  return home.life??={contact:stationContact(t,home.resident.hero),settledOn:t.day,lastContact:t.day,
    isolated:0,checked:t.day,letters:0,memories:[]};
}

export function surfaceTie(t:TownState,home:StationHome){
  const person=t.people?.[home.life?.contact??""];
  const kin=t.families?.find(f=>f.members.includes(home.resident.hero.id))?.kin;
  const relation=Object.values(kin??{}).find(k=>k.personId===person?.id);
  const status=person?.absence?.state??relation?.state??"unknown";
  return {person,status,available:!!person&&status==="alive"&&!person.joined};
}

function remember(ix:Index,t:TownState,home:StationHome,text:string,amount:number){
  const h=home.resident.hero,life=home.life!;
  const change=nudgeMorale(ix,h,amount,text,t.day);
  life.memories.unshift({day:t.day,text,change});
  life.memories.length=Math.min(6,life.memories.length);
}

export function letterGain(t:TownState,home:StationHome){
  const apart=t.day-(home.life?.visitDay??home.life?.settledOn??home.day);
  return apart>=56?1:apart>=28?4:8;
}

export function contactPlan(ix:Index,t:TownState,home:StationHome){
  const life=home.life!;
  const tie=surfaceTie(t,home);
  const open=stationRoute(ix,t).active;
  const next=Math.max((life.posted??-7)+7,(life.visitDay??-7)+7);
  const blocked=!open?"Reopen the foothold first.":life.replyIn?"Waiting for a reply.":
    next>t.day?"Next contact on day "+next+".":undefined;
  const letter=blocked??(!t.foothold?.signal?"Needs a signal line.":!tie.available?"No reply possible.":undefined);
  const visit=blocked??(t.gold<visitCost?"Short of "+(visitCost-t.gold)+" gold.":undefined);
  return {...tie,open,letter,visit,apart:t.day-life.lastContact};
}

export function reachHome(ix:Index,town:TownState,id:Duty,action:"letter"|"visit"){
  const t=edit(town),home=t.foothold?.homes?.[id];
  if(!home?.life)throw new TownError("No permanent resident here.");
  const plan=contactPlan(ix,t,home);
  if(plan[action])throw new TownError(plan[action]!);
  const life=home.life,h=home.resident.hero;
  if(action==="letter"){
    life.posted=t.day;
    life.replyIn=2;
    message(t,h.name+" sent a letter to "+plan.person!.name+".");
  }else{
    book(t,"passage",-visitCost);
    life.visitDay=life.lastContact=t.day;
    const count=life.visits=(life.visits??0)+1;
    const text=plan.available?"Spent the day with "+plan.person!.name+". "+(
      count===1?voice(h,
        "I stayed to wash up. We talked more over the sink than we did at dinner.",
        "We walked the long way home. Neither of us mentioned the pit.",
        "Missed the bloody daylight. Missed that laugh even more."):
      count===2?visits[id]:
      "That makes "+count+" days upstairs. I brought back "+souvenirs[(count+dutyIds.indexOf(id))%souvenirs.length]+"."):
      "The guild kept a seat for me upstairs. It helped to sit with people who knew.";
    remember(ix,t,home,text,18);
    message(t,h.name+" took the day off duty. "+text);
  }
  return t;
}

const visits={
  watch:"We watched the sunset. First time in ages I’ve stood still without counting footsteps.",
  barracks:"I fell asleep in the kitchen chair. Nobody woke me for the next shift.",
  infirmary:"They made me sit down and put my feet up. Apparently it’s my turn.",
  workshop:"We took the back off the kitchen clock. It runs a bit fast now."
};
const souvenirs=["a heel of warm bread","a new tune for the walk down","a twist of barley sugar",
  "a sketch of the valley","a pocketful of hazelnuts","a sprig of rosemary","a pressed cornflower"];

// A thread belongs to the household. Later replies continue the same small story.
const replies={
  watch:["A little brass bell came with the letter. It has no tongue.",
    "The missing tongue arrived on a string. I know that note from our front door.",
    "We agreed on two rings for goodnight. The first came before I’d put my boots away."],
  barracks:["I got a square of cloth cut from our old curtains.",
    "Another square. I’ve started sewing them into a quilt.",
    "The last piece still has the brass ring on it. I left it there."],
  infirmary:["There was a sprig of mint pressed against the paper.",
    "This time there were roots. I’ve planted them in a cracked cup.",
    "I sent back the first leaves from the cup. We had the same tea today."],
  workshop:["A sketch of our old kitchen stool. One leg’s gone again.",
    "I sent up a new leg. The drawing came back with a much shorter line on it.",
    "The stool stands straight. Now there’s a request for a matching table."]
};

export function stationLifeDay(ix:Index,t:TownState){
  if(!t.foothold?.homes)return;
  const open=stationRoute(ix,t).active;
  const company=Object.keys(t.foothold.homes).length>1;
  for(const id of dutyIds){
    const home=t.foothold.homes[id];
    if(!home)continue;
    const life=startStationLife(t,home);
    if(life.checked>=t.day)continue;
    life.checked=t.day;
    const h=home.resident.hero, before=h.morale;
    const {person,status,available}=surfaceTie(t,home);
    const name=person?.name??"home";
    if(!available)delete life.replyIn;
    if((status==="missing"||status==="deceased")&&status!==life.absence){
      life.absence=status;
      remember(ix,t,home,status==="missing"?name+" is missing. I keep listening for the bell.":name+" died. I still have things I wanted to say.",status==="missing"?-8:-12);
    }else if(available&&life.absence==="missing"){
      delete life.absence;
      remember(ix,t,home,name+" is safe again. I can breathe.",8);
    }
    if(t.foothold.evacuated||(t.foothold.cut&&!t.foothold.stranded?.includes(h.id))){
      life.lastContact=t.day;
      life.isolated=0;
      continue;
    }
    if(!open){
      life.isolated++;
      if(life.isolated%3===0)remember(ix,t,home,"Cut off from town for "+life.isolated+" nights.",company?-2:-4);
    }else{
      if(life.isolated>=3)remember(ix,t,home,"The bell rang again after "+life.isolated+" nights.",2);
      life.isolated=0;
      if(t.foothold.signal&&life.replyIn&&--life.replyIn===0){
        delete life.replyIn;
        life.lastContact=t.day;
        const line=replies[id][life.letters++]??"Letter "+life.letters+" brought "+souvenirs[(life.letters+dutyIds.indexOf(id))%souvenirs.length]+". "+voice(h,
          "I read it twice, then shared the news over supper.",
          "I’ve put it behind the lining of my pack.",
          "None of your bloody business what it said. I’m keeping it.");
        const text="Letter from "+name+". "+line;
        remember(ix,t,home,text,letterGain(t,home));
        message(t,h.name+" · "+text);
      }
      const sinceVisit=t.day-(life.visitDay??life.settledOn??home.day);
      if(sinceVisit>=28&&sinceVisit%14===0){
        const line=voice(h,"I’d like to give them a hug this time.","Can I take a day upstairs?","I miss their bloody laugh. Ink won’t do.");
        remember(ix,t,home,line,company?-3:-5);
        if(sinceVisit===28)message(t,h.name+" · "+line);
      }
      const apart=t.day-life.lastContact;
      if(apart>=14&&apart%7===0){
        remember(ix,t,home,apart+" days without word from home.",company?-3:-6);
        if(apart===14)message(t,h.name+" · "+voice(h,"I’d like to hear a familiar voice.",
          "Two weeks already. How are things upstairs?","I miss the noise up there. Don’t bloody tell them."));
      }
    }
    if(before>=dutyMorale&&h.morale<dutyMorale)
      news(t,h.name+" is resting on floor 5. Review morale in Pit → Foothold.","bad","reminder");
    if(before<dutyMorale&&h.morale>=dutyMorale&&open)message(t,h.name+" is ready for duty again.");
  }
}
