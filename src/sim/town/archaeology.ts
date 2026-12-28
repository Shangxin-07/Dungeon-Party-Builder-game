import {note} from "../chronicle";
import type {ExpeditionResult} from "../expedition";
import type {Hero} from "../hero";
import {edit,news} from "./internal";
import {awaySet,findHero} from "./read";
import {TownError,type TownState} from "./state";
import {voice} from "./voice";

export const treatments={
  keep:"Let the finder keep it",
  show:"Exhibit it in the guild",
  mend:"Restore it to working order",
  copy:"Make copies for the crews",
  leave:"Put it back where it lay"
};
export type Treatment=keyof typeof treatments;
type Site={
  title:string; object:string; affinity:string;
  voices:[string,string,string]; returns:Record<Treatment,string>;
};

// Each ending is a field observation. A different crew can finish the account
// even if the first witness has since died, retired or left the guild.
export const sites:Record<number,Site>={
  5:{
    title:"The short shift",affinity:"miners-child",
    object:"A brass shift token, sawn in half. Both faces say PAID.",
    voices:["Two people shared a wage. I hope they shared the work too.",
      "That cut goes straight through the date. I want to know why.",
      "I know a payroll dodge when I see one. Clever bastards."],
    returns:{
      keep:"The other half was still in the pay slot. We wrapped it up for the owner of the first.",
      show:"A retired timekeeper recognised the mark in the hall. We found the job board where two names shared a hook.",
      mend:"With the edge straightened it fits the narrow turnstile. Half a token bought half a shift.",
      copy:"Our clay halves opened two different lockers. A pair of boots inside, one in each.",
      leave:"Someone had slipped the other half beside it. The dates are twenty years apart."
    }
  },
  6:{
    title:"The quiet step",affinity:"pilgrim",
    object:"A felt slipper lined with copper wire, tucked behind a Keeper’s ward.",
    voices:["I’d like to know who had to climb all those steps in slippers.",
      "The wire follows the pattern on the stair. Even the broken part.",
      "Someone got past the bloody Keepers in their nightclothes."],
    returns:{
      keep:"We found a second slipper in the stairwell. Two left feet, two different sizes.",
      show:"A cobbler spotted the worn heel on display. Following the scuffs led us to a hidden bench halfway up.",
      mend:"We closed the copper loop. The nearest ward went quiet for exactly one footstep.",
      copy:"The copies left fine green prints. An old trail of them ran all the way to the nursery door.",
      leave:"The slipper had caught the drip from the ward. For once, nobody slipped on the landing."
    }
  },
  7:{
    title:"Breakfast underground",affinity:"farmhand",
    object:"A crushed iron mould for baking a little bird, with a coal for an eye.",
    voices:["Think of making breakfast worth waking up for, even down here.",
      "A baker filed those feathers by hand. I counted thirty.",
      "I’d kill for a hot roll. Even one with a face."],
    returns:{
      keep:"Behind a loose brick we found a recipe. The last instruction was to give the wings to the cook.",
      show:"A baker saw the mould and sent us down with a flock of rolls. We ate them on the old oven steps.",
      mend:"We tried the straightened mould in the banked coals. The bird came out singing as steam escaped its beak.",
      copy:"We set six copies in the oven. Every bird browned on the same wing.",
      leave:"A mouse had lined the iron nest with threads of blue wool."
    }
  },
  8:{
    title:"A private rainbow",affinity:"scholar",
    object:"Two scraps of smoked glass in a folding frame, one scratched with a tiny house.",
    voices:["Someone made a window for a room that never saw the sun.",
      "The house has a chimney on one lens and smoke on the other.",
      "Finally. A view down here that doesn’t hurt like hell."],
    returns:{
      keep:"We found the maker’s cutting wheel beside a whole street of unfinished houses.",
      show:"A visitor drew the view from memory. We recognised the outline of the glassworks in the rock.",
      mend:"We held the repaired hinge up to the light. For a breath, smoke rose from the chimney.",
      copy:"With two frames side by side the wall filled with houses. Each had a different colour door.",
      leave:"The light had moved. The little house now stood in a field of violet flowers."
    }
  },
  9:{
    title:"One more verse",affinity:"temple-orphan",
    object:"A clay whistle stopped with ash. Five fingerprints circle the mouthpiece.",
    voices:["I wonder who taught them to play. They had very small hands.",
      "The holes are too close for a grown hand. I tried.",
      "If that damned choir had a conductor, I’ve got their whistle."],
    returns:{
      keep:"We found a little clay case with five dents in the lid. A perfect fit.",
      show:"An old singer recognised the shape and taught us the call. The ash ducts carried the answer back.",
      mend:"We cleared the last plug. The whistle made the sound of a kettle coming to the boil.",
      copy:"We played the copies together. For a moment we could hear a sixth note under the five.",
      leave:"Someone had cleared the ash with a feather and left the feather through a finger hole."
    }
  },
  10:{
    title:"The potter’s thumb",affinity:"grave-digger",
    object:"A cracked tile bearing a deep thumbprint and the words START AGAIN.",
    voices:["I wish somebody had said that to me on my first day.",
      "The letters were cut after firing. Someone meant this one to last.",
      "First sensible bloody order I’ve read in this place."],
    returns:{
      keep:"Under the bench we found the first attempt. The thumb had gone clean through.",
      show:"An apprentice sent us a thumbprint in wet clay. We fired it in the same kiln.",
      mend:"The joined tile fitted the gap above the kiln door. The line above it read IF IT BREAKS.",
      copy:"We pressed our own thumbs into the copies. We left them to cool beside a hundred others.",
      leave:"The tile lay beside a new bowl. A little crooked, but it held water."
    }
  }
};

type Witness={id:string;name:string;crew:string;day:number;room:number};
export type FieldFind=Witness&{floor:number;words:string;decision?:{day:number;choice:Treatment};later?:Witness};
export function fieldReturn(t:TownState,r:ExpeditionResult,crew:string,left:number,heroes:Hero[]){
  const floor=r.orders.targetFloor,site=sites[floor];
  if(!site||!t.dungeon.hearts.hearthstone?.shut||r.orders.rescue||r.outcome!=="returned"||!heroes.length)return;
  const rooms=r.log.filter(e=>e.kind==="room"&&e.floor===floor&&e.room>0);
  if(!rooms.length)return;
  const room=rooms[(t.seed>>>0)%rooms.length]!.room;
  const prior=t.excavations?.[floor];
  const witness=(h:Hero)=>({id:h.id,name:h.name,day:t.day,room,crew});
  if(prior){
    if(!prior.decision||prior.later||left<prior.decision.day)return;
    const h=heroes.find(h=>h.id===prior.id)??heroes[0]!;
    prior.later=witness(h);
    const line=site.returns[prior.decision.choice];
    note(t,h.id,site.title+" · "+line);
    news(t,h.name+" · "+site.title+" · "+line,"story");
    return {floor,followup:true};
  }
  const previous=Object.values(t.excavations??{});
  const fresh=heroes.filter(h=>!previous.some(f=>f.id===h.id));
  const pool=fresh.length?fresh:heroes;
  const h=pool.find(h=>h.backstory===site.affinity)??pool[(floor-5)%pool.length]!;
  const words=voice(h,...site.voices);
  (t.excavations??={})[floor]={...witness(h),floor,words};
  note(t,h.id,site.title+" · "+site.object+" "+words);
  news(t,h.name+" found “"+site.title+"” on floor "+floor+". Decide its fate in Pit → Foothold.","story");
  return {floor,followup:false};
}

export function fieldBlock(t:TownState,f:FieldFind,choice:Treatment){
  if(t.closed||f.decision)return "Record closed.";
  const finder=findHero(t,f.id);
  if(!finder)return choice==="keep"?"The finder is no longer in the guild.":undefined;
  if(awaySet(t).has(f.id))return "Wait for "+f.name+" to return.";
}

export function decideFind(town:TownState,floor:number,choice:Treatment){
  const t=edit(town),f=t.excavations?.[floor];
  if(!f||!sites[floor]||!Object.hasOwn(treatments,choice))throw new TownError("Unknown discovery or choice.");
  const reason=fieldBlock(t,f,choice);
  if(reason)throw new TownError(reason);
  f.decision={day:t.day,choice};
  const line=sites[floor]!.title+" · "+treatments[choice]+".";
  if(findHero(t,f.id))note(t,f.id,line);
  news(t,line+" Revisit floor "+floor+" to follow the trail.","story");
  return t;
}
