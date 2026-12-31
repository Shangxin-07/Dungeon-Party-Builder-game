import {note} from "../chronicle";
import {validIdentity} from "../identity";
import type {Index} from "../library";
import {news} from "./internal";
import {opinion,type ExitCard} from "./loyalty";
import {rosterSize} from "./read";
import {regionV1} from "./region";
import {guildActivity,regionalGuilds,type RegionalGuild} from "./regionalGuilds";
import {roadNetwork} from "./roads";
import type {TownState} from "./state";
import {villages} from "./villages";
import {voice} from "./voice";

type Reason="reputation"|"culture"|"trust"|"legacy";
export type Banner={
  id:RegionalGuild["id"];name:string;leader:string;reason:Reason;
  joined:number;left:number;back:number;report?:string;
};

// A former member joins the next muster, never an expedition already under way.
function firstAssignment(seed:number,card:ExitCard,joined:number){
  const {motivation,alignment}=card.hero;
  const pay=motivation==="gold"||(motivation==="glory"&&alignment==="evil");
  const id=motivation==="knowledge"?"research":pay?"profit":"rescue";
  const region=regionV1(seed);
  const g=regionalGuilds(seed,villages(region)).find(x=>x.id===id)!;
  const left=1+Math.ceil((joined-1)/g.interval)*g.interval;
  const {back}=guildActivity(g,roadNetwork(region),region.sites,left);
  return {id:g.id,name:g.name,leader:g.leader,joined,left,back};
}

export function signWithRival(t:TownState,card:ExitCard,reason:Reason){
  const service=firstAssignment(t.regionSeed,card,t.day);
  card.banner={...service,reason};
  card.letter="rival";
  note(t,card.hero.id,"I signed with "+service.name+" under "+service.leader+".");
}

export function rivalReason(t:TownState,card:ExitCard,strict:boolean):Reason|undefined{
  if((t.leadership?.score??0)<=-2)return "reputation";
  if(strict)return "culture";
  if(opinion(t,card.hero.id).score<=-3)return "trust";
}

export function rivalWords(card:ExitCard,b:Banner){
  const h=card.hero;
  if(!b.report){
    const why=b.reason==="reputation"?"Word gets around about how you treat people.":
      b.reason==="culture"?"You always put orders first.":"I couldn’t take your word for it again.";
    const work=b.id==="rescue"?"We go after the ones who don’t come home.":
      b.id==="profit"?"I know what I’ll earn before I set foot on the road.":"They give me a desk and let me keep my field notes.";
    return why+" "+b.leader+" signed me on with "+b.name+". "+work+" "+voice(h,
      "Tell the others I’ll write when I get back.","I’ll send a report after my first job.",
      "I’ll let you know what you missed.");
  }
  const memory=card.closest?"I still remember walking back through the gate with "+card.closest+".":
    card.trips===1?"I still remember my one trip with you.":card.trips?
      "I counted them up. "+card.trips+" trips under your colours.":"I remember the day I handed in my pack.";
  return "I’m back from my first job with "+b.name+". "+b.report+" "+memory+" "+voice(h,
    "If things have changed, could I come home?","I’d consider signing on again. The old accounts still stand.",
    "I haven’t forgotten a damn thing. Still got room for me?");
}

export function finishService(t:TownState,card:ExitCard){
  const b=card.banner;
  if(!b||b.report||t.day<b.back)return;
  const region=regionV1(t.regionSeed);
  const g=regionalGuilds(t.regionSeed,villages(region)).find(x=>x.id===b.id)!;
  // Read the return on its actual day, even if the calendar has moved on.
  const r=guildActivity(g,roadNetwork(region),region.sites,b.back).reports[0]!;
  const where=r.target.id===g.home.id?"stayed in ":"went to ";
  b.report="We "+where+r.target.name+" to "+r.task.toLowerCase()+". "+r.text;
  card.letter="return";
  note(t,card.hero.id,b.name+" · "+b.report);
  news(t,card.hero.name+" is back from "+b.name+". "+b.report+" Check the letter in Decisions.","story");
}

export function returnBlock(ix:Index,t:TownState,card:ExitCard){
  const id=card.hero.id;
  const latest=t.companions.exits?.slice().reverse().find(c=>c.hero.id===id);
  if(card.letter!=="return"||latest!==card||
    t.roster.some(h=>h.id===id)||t.recruits.some(h=>h.id===id)||t.memorial.some(m=>m.heroId===id)||
    t.settlement?.retired.some(r=>r.hero.id===id)||t.sites.some(s=>s.trapped.some(h=>h.hero.id===id))||
    t.bodies.some(b=>b.hero.id===id)||t.risen.some(r=>r.body.hero.id===id)||
    t.outings.some(o=>o.heroes.includes(id)||o.porters.includes(id)))return "This invitation is no longer current.";
  if(card.banner){
    if(!card.banner.report||card.banner.back>t.day)return "Still serving with "+card.banner.name+".";
    const score=t.leadership?.score??0;
    if(score<0)return "Reputation "+score+". Reach 0 by keeping promises or completing community projects. The invitation can wait.";
  }
  if(t.roster.length>=rosterSize(ix,t))return "Roster full";
}

export function validBanners(t:TownState){
  const cards=t.companions?.exits;
  if(cards===undefined)return true;
  if(!Array.isArray(cards))return false;
  const active=new Set<string>();
  for(const c of cards){
    if(!c?.hero?.id||!validIdentity(c.hero.identity))return false;
    const b=c.banner;
    if(!b){
      if(c.letter==="rival"||c.letter==="filed")return false;
      continue;
    }
    if(!["rescue","profit","research"].includes(b.id)||!["reputation","culture","trust","legacy"].includes(b.reason)||
      ![b.leader,b.name].every(s=>typeof s==="string"&&s.trim())||
      ![b.joined,b.left,b.back].every(Number.isSafeInteger)||b.joined<c.day||b.joined>t.day||
      b.left<b.joined||b.back<=b.left||b.back>b.joined+32)return false;
    if(b.back>t.day){
      const expected=firstAssignment(t.regionSeed,c,b.joined);
      if(b.id!==expected.id||b.name!==expected.name||b.leader!==expected.leader||
        b.left!==expected.left||b.back!==expected.back)return false;
      if(b.report!==undefined||c.letter!=="rival"&&c.letter!=="filed")return false;
    }else if(typeof b.report!=="string"||!b.report||!["return","closed","rejoined"].includes(c.letter??""))return false;
    if(c.letter!=="closed"&&c.letter!=="rejoined"){
      if(active.has(c.hero.id)||t.roster.some(h=>h.id===c.hero.id))return false;
      active.add(c.hero.id);
    }
  }
  return true;
}
