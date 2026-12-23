import {note} from "../chronicle";
import type {Hero} from "../hero";
import type {TownState} from "./state";
import {temperament} from "../temperament";
import {betray,opinion,consequence} from "./loyalty";
import {wordSpreads} from "./leadership";
import {voice} from "./voice";

function recall(h:Hero,day:number,words:string,change:number) {
  const m=h.memories??={fear:0,orders:0,losses:0,recent:[]};
  m.fear=Math.min(3,Math.max(0,m.fear+change));
  m.recent=[{day,words},...m.recent].slice(0,6);
  return m;
}

export function rememberDeath(t:TownState,h:Hero) {
  const floor=t.memorial.find(x=>x.heroId===h.id&&x.fate==="dead")?.floor;
  const m=recall(h,t.day,"I died "+(floor?"on floor "+floor:floor===0?"above ground":"before the Temple brought me back")+". I still hear the bell.",
    (h.revival?.count??1)>1?2:1);
  m.deathFloor=floor;
}

// Each witness has a different place in the same loss. Reuse that detail on return.
function witness(t:TownState,h:Hero,id:string,name:string,used:Set<number>,back=false){
  const b=t.companions.bonds[h.id]?.find(x=>x.id===id);
  const lines=[
    ["I still leave room for "+name+" beside me at supper.",name+" took their seat at supper again. I still wake up counting heads."],
    ["I put "+name+"’s share aside. Nobody gets to touch it.","I handed "+name+" every bloody penny. They counted it twice."],
    ["I took "+name+"’s name off the watch. I can still see the mark.","I put "+name+" back on the watch. In ink this time."],
    [name+" got me out once. I never paid that back.","I told "+name+" we were square. Neither of us believed it."],
    ["I keep starting letters to "+name+". I hide them under my pillow.","I let "+name+" read one of the letters. Just one."],
    ["I can hear "+name+" laughing in the next room. Then I open the door.","I heard that laugh again. This time "+name+" was there."],
    ["I mended "+name+"’s pack anyway.","I showed "+name+" the new stitching. My hands wouldn’t stop shaking."]
  ];
  const first=b?.rescues?3:b?.relationship==="friends"?4:h.alignment==="evil"?1:h.alignment==="neutral"?2:0;
  // A used line can be repeated when the pool runs out. An invented rescue cannot.
  const eligible=(i:number)=>i!==3||!!b?.rescues;
  const choices=lines.map((_,n)=>(first+n)%lines.length).filter(eligible);
  const saved=back?b?.mourningLine:undefined;
  if(back&&(saved===undefined||!lines[saved]||!eligible(saved)))
    return voice(h,"I’m just glad "+name+" is here again.",name+" walked out of the Temple. I checked twice.","I’m not bloody crying. "+name+" is back.");
  const i=saved!==undefined&&lines[saved]&&eligible(saved)?saved:
    choices.find(n=>!used.has(n))??first;
  if(b&&!back)b.mourningLine=i;
  used.add(i);
  return lines[i]![back?1:0]!;
}

export function mournFriend(t:TownState,id:string,name:string) {
  const witnesses=new Set<number>();
  for(const h of t.roster) {
    const b=t.companions.bonds[h.id]?.find(x=>x.id===id);
    if(!b||b.relationship==="rivals"||!(b.relationship||b.returns>=3||b.rescues))continue;
    const last=h.memories?.fallen;
    if(last)delete b.mourningLine;
    const words=last===name?"I watched them bring "+name+" back once. How many more times?":
      last?"First "+last+", now "+name+". I’ve had enough of empty chairs.":
      witness(t,h,id,name,witnesses);
    const m=recall(h,t.day,words,last?2:1);
    m.losses++;
    m.fallen=name;
    m.fallenId=id;
    note(t,h.id,words);
  }
}

export function welcomeBack(t:TownState,returned:Hero){
  const witnesses=new Set<number>();
  for(const h of t.roster){
    const m=h.memories;
    if(!m || (m.fallenId?m.fallenId!==returned.id:m.fallen!==returned.name))continue;
    const words=witness(t,h,returned.id,returned.name,witnesses,true);
    recall(h,t.day,words,0);
    delete m.fallen;
    delete m.fallenId;
    note(t,h.id,words);
  }
}

export function boundary(t:TownState,h:Hero) {
  const m=h.memories;
  if(!m?.fear||t.orders.mission||t.orders.rescue)return;
  if(t.orders.retreat.kind==="never")
    return h.name+" refuses to go without a way out. Change Retreat to allow turning back.";
  if(t.party.length===1&&m.deathFloor&&t.orders.targetFloor>=m.deathFloor)
    return h.name+" won’t face floor "+m.deathFloor+" alone again. Add a companion or choose a shallower floor.";
}

export function dangerous(t:TownState) {
  return !t.orders.mission&&!t.orders.rescue&&t.orders.retreat.kind==="never";
}

export function orderCost(h:Hero) {
  const trait=temperament(h).name;
  return trait==="Cautious"?4:trait==="Driven"?2:3;
}

export function orderWarning(t:TownState,h:Hero) {
  const m=opinion(t,h.id);
  return h.name+" ("+temperament(h).name+") "+m.score+" → "+consequence(m,"orders",orderCost(h));
}

export function recordOrders(t:TownState) {
  if(!dangerous(t))return;
  const crew=t.roster.filter(h=>t.party.includes(h.id));
  for(const h of crew) {
    const line=voice(h,"Please let us carry our wounded home next time.",
      "You ordered us to fight to the last. I won’t do that again.",
      "You want a last stand? Lead it yourself.");
    recall(h,t.day,line,temperament(h).name==="Cautious"?2:1).orders++;
    betray(t,h.id,"orders",orderCost(h),"Forbidden to retreat on floor "+t.orders.targetFloor);
  }
  if(crew.length)wordSpreads(t,crew[0]!.id,-1,"Forbade retreat for "+crew.map(h=>h.name).join(", "),t.party);
}

export function recover(t:TownState,crew:Hero[],start:number) {
  const calmer=crew.filter(h=>h.memories?.fear&&h.memories.recent[0]!.day<=start);
  for(const h of calmer) {
    recall(h,t.day,"You gave us a way out. We all made it home.",-1);

  }
  if(calmer.length)wordSpreads(t,calmer[0]!.id,1,"Restored confidence for "+calmer.map(h=>h.name).join(", "),crew.map(h=>h.id));
}
