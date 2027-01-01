import {fragment} from "./episodes";
import {note} from "../chronicle";
import type {Hero} from "../hero";
import type {Index} from "../library";
import {nudgeMorale} from "../morale";
import {edit,news} from "./internal";
import {awaySet,readyAtHome,standing} from "./read";
import {prestige,teacher} from "./retirement";
import {successors,workplace,type Retiree} from "./settlement";
import {TownError,type TownState} from "./state";
import {voice} from "./voice";

export type Pupil={id:string;name:string;day:number;lessons:number;finished?:number;result?:string;keepsake?:string};

export const lessonSkill=(teacher:Hero)=>teacher.classId==="mage"?"initiative":teacher.classId==="scout"?"accuracy":
  teacher.classId==="cleric"?"evasion":"attack";

export function teach(ix:Index,t:TownState,h:Hero,teacher:Hero){
  const skill=lessonSkill(teacher);
  const skills=h.lessons??=[];
  if(skills.includes(skill)){
    nudgeMorale(ix,h,3,"Refresher lesson",t.day);
    return "I knew the drill. +3 morale.";
  }
  skills.push(skill);
  return "I can do it on my own now. +1 "+skill+" permanently.";
}

export function pupils(t:TownState,r:Retiree){
  if(t.closed||!teacher(r.role)||!standing(t,workplace(r.role)))return [];
  if(r.pupil?.finished!==undefined?r.role!=="School instructor":r.pupil&&t.roster.some(h=>h.id===r.pupil!.id))return [];
  return successors(t,r.hero.id).filter(h=>!h.untrained&&
    !t.settlement!.retired.some(v=>v.pupil?.id===h.id||v.alumni?.some(p=>p.id===h.id))&&
    (t.records[h.id]?.trips??0)<(t.records[r.hero.id]?.trips??0));
}

export function priorLessons(t:TownState,r:Retiree,id:string){
  const b=t.companions.bonds[id]?.find(b=>b.id===r.hero.id);
  const completed=b?.relationship==="mentor"&&!b.learned?Math.min(2,b.lessons??0):0;
  return Math.max(completed,r.role==="School instructor"?1:0);
}

export function takePupil(town:TownState,mentor:string,id:string){
  const t=edit(town),r=t.settlement?.retired.find(v=>v.hero.id===mentor);
  const h=r&&pupils(t,r).find(x=>x.id===id);
  if(!r||!h)throw new TownError("Choose a less experienced adventurer at home and an open workplace.");
  const lessons=priorLessons(t,r,id);
  if(r.pupil?.finished)(r.alumni??=[]).push(r.pupil);
  r.pupil={id,name:h.name,day:t.day,lessons};
  note(t,mentor,"I’m teaching "+h.name+" what I learnt below.");
  note(t,id,r.hero.name+(r.role==="School instructor"?" gave me a first lesson at the school.":lessons?" and I are picking up where we left off.":" took me on as a pupil."));
  return t;
}

// Use the same whole-party safe return as loyalty. A retreat never loses progress.
export function coachReturn(ix:Index,t:TownState,h:Hero){
  const r=t.settlement?.retired.find(v=>v.pupil?.id===h.id);
  const p=r?.pupil;
  if(!r||!p||p.finished!==undefined||!standing(t,workplace(r.role)))return;
  p.lessons++;
  const bond=t.companions.bonds[h.id]?.find(b=>b.id===r.hero.id&&b.relationship==="mentor");
  if(bond&&!bond.learned){
    bond.lessons=p.lessons;
    if(p.lessons===3)bond.learned=lessonSkill(r.hero);
  }
  const line=r.hero.name+" · "+lessonSkill(r.hero)+" lesson "+p.lessons+"/3. ";
  if(p.lessons<3){note(t,h.id,line.trim(),false);return;}
  p.finished=t.day;
  p.result=teach(ix,t,h,r.hero);
  const trips=t.records[r.hero.id]?.trips??0;
  const token=prestige(r.role)?{Innkeeper:"a tankard",Advisor:"a map case",Blacksmith:"a brass touchmark"}[r.role]:"a slate";
  p.keepsake=token+" engraved with both names and a tally of "+trips+" for "+r.hero.name+"’s trips";
  note(t,r.hero.id,h.name+" gave me "+p.keepsake+". I left room for the next name.");
  note(t,h.id,"I made "+p.keepsake+" for my teacher.");
  const reply=voice(r.hero,"I’d trust you to bring the others home.","Next time you can show me how it’s done.","You’re bloody good. Don’t let it go to your head.");
  note(t,r.hero.id,h.name+" finished training. "+reply);
  note(t,h.id,line+p.result+" "+r.hero.name+" said, “"+reply+"”");
  news(t,h.name+" finished training with "+r.hero.name+". “"+p.result+"”","story");
}

export function writeFormer(town:TownState,id:string){
  const t=edit(town),d=t.records[id]?.dismissedHero;
  if(t.closed||!d||d.sent!==undefined||t.roster.some(h=>h.id===id))
    throw new TownError("This letter cannot be sent.");
  d.sent=t.day;
  note(t,id,"The guild wrote to ask how I was getting on.");
  return t;
}

export function formerMail(t:TownState){
  for(const [id,rec] of Object.entries(t.records)){
    const d=rec.dismissedHero;
    if(!d||d.sent===undefined||d.reply||t.day<d.sent+3)continue;
    const opening=rec.trips?"I still have the tally of my "+rec.trips+(rec.trips===1?" trip. ":" trips. "):"I didn’t get to know you well. ";
    const words=opening+fragment(t,"dismissed/"+d.alignment,d.alignment==="evil"?[
      "I got a job counting casks. I’ll be damned if I let you tell me when to get up again.",
      "The toll keeper pays me to spot a cheat. Takes one to know one.",
      "I bought a mule with a temper worse than yours. We get along beautifully.",
      "I got my own table at the market. I charge double for guild colours.",
      "I’m keeping books for a brewer. Bloody good at finding mistakes in my favour."
    ]:d.alignment==="good"?[
      "I walk the mill children home after dark. I still count heads at every turning.",
      "I mend the fishermen’s nets now. There’s always an extra bowl by the fire.",
      "The new midwife needed someone who could read a map by moonlight. I get plenty of practice.",
      "I’ve taken over the soup stall by the gate. Send hungry folk my way.",
      "I read letters for the old hands at the docks. This one I kept to myself."
    ]:[
      "I’m taking the morning shift at the ferry. Odd to see the sun come up from above ground.",
      "I weigh wool now. It’s quiet work, once the sheep have gone.",
      "I tried making candles. The first lot bent. The second paid the rent.",
      "I’ve rented a room over the bakery. I wake up when they start kneading.",
      "I ink the mile posts on the north road. I’ll be home when I run out of numbers."
    ]);
    d.reply={day:t.day,words};
    note(t,id,words);
    news(t,"A letter from "+d.name+" · "+words,"story");
  }
}

export function hearAccount(town:TownState,id:string){
  const t=edit(town),h=t.roster.find(x=>x.id===id),a=t.records[id]?.walkedHome;
  if(t.closed||!a||a.words||!h||!readyAtHome(h,awaySet(t)))
    throw new TownError("Wait until they are home and ready to talk.");
  a.heard=t.day;
  a.words="Floor "+a.floor+" · "+a.party+". "+fragment(t,"account/"+h.alignment,voice(h,
    ["I keep thinking about the moment I stopped looking back.","I meant to bring help. I should have told somebody first.",
      "I could still hear them calling. I’m ashamed of that part.","I rehearsed an apology all the way up. I’ve forgotten it.",
      "I got to the stairs and waited. Then I stopped waiting."],
    ["I thought I’d die down there. I ran. That’s the whole of it.","I counted the turns to the stairs. It kept my hands steady.",
      "I remember the sound of the straps on my pack. Nothing else.","I had my hand on the rail before I knew I’d decided.",
      "I told myself I’d go back at the next bend. I kept walking."],
    ["I wanted to live, damn it. I still hear my boots on those stairs.","You want a better excuse? Give me a day to invent one.",
      "I’d take those stairs again. I’d just bloody well tell them first.","Call me a coward if it helps. At least I’m here to hear it.",
      "I knew the way out. I used it. You can stop staring now."]));
  note(t,id,a.words);
  return t;
}
