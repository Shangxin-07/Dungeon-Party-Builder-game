import {atOdds} from "./bondHistory";
import {preoccupied} from "./mood";
import { approach, pursuits } from "./threads";
import {note} from "../chronicle";
import type {Hero} from "../hero";
import {draw} from "./episodes";
import {news} from "./internal";
import {rememberMaster} from "./loyalty";
import {readyAtHome,stillMissing} from "./read";
import type {TownState} from "./state";


const pairs=[
  ["Two halves of a key","found the bow of a brass key","found its broken teeth",
   "We opened a little brass box. Two portraits inside, each looking towards the other."],
  ["The way back","found a map with no landmarks","found a compass etched with a map legend",
   "We marked the safe turns in chalk. The last arrow points straight home."],
  ["A song in parts","found a score with no words","found the verses sewn inside a fiddle case",
   "We played the tune at supper. By the third verse everyone knew the chorus."],
  ["A pocket of stars","found a pierced tin lantern","found its little wheel of glass",
   "We lit it in the bunkroom. For once we slept under the stars."],
  ["The missing hour","found the hands of a clock","found a dial with thirteen marks",
   "We hung it over the door. The extra hour is ours for cards."],
  ["A narrow crossing","found a little clay boat","found two clay figures with oars",
   "We floated them in the trough. They made the far bank before we did."],
  ["The last stitch","found a sampler with a bare corner","found a needle threaded in gold",
   "We stitched our initials in the gap. Mine are upside down."]
] as const;

// The pair has its own objective. Neither personal trail nor its inheritance depends on this.
export function jointReturn(t:TownState,crew:Hero[],floor:number){
  for(const h of crew){
    const r=t.records[h.id];
    if(!r)continue;
    const q=r.paired;
    if(q){
      if(q.finished||q.closed||floor<2||q.day>=t.day)continue;
      const x=crew.find(x=>x.id===q.id);
      const other=x&&t.records[x.id]?.paired;
      if(!x||other?.id!==h.id||other.closed||other.finished)continue;
      q.finished=other.finished=t.day;
      const [title,,,base]=pairs[q.scene]!;
      const ending=base;
      for(const person of [h,x]){
        note(t,person.id,title+" · "+ending);
        rememberMaster(t,person.id,1,title);
      }
      news(t,h.name+" and "+x.name+" · "+ending+" Both +1 trust.","story");
      continue;
    }
    const x=crew.find(x=>{
      const b=t.companions.bonds[h.id]?.find(b=>b.id===x.id);
      return x.id!==h.id&&t.records[x.id]&&!t.records[x.id]?.paired&&b&&!b.abandoned&&
        !atOdds(b)&&(b.relationship||b.connection||h.backstory===x.backstory);
    });
    if(!x)continue;
    const scene=draw(t,"joint",pairs.length);
    const [title,first,second]=pairs[scene]!;
    r.paired={id:x.id,name:x.name,day:t.day,scene,title};
    t.records[x.id]!.paired={id:h.id,name:h.name,day:t.day,scene,title};
    const route=approach(t,h,"joint/"+scene);
    const words=h.name+" "+first+" and "+x.name+" "+second+". "+h.name+" · "+pursuits[route]![0]+" Complete another delve together to floor 2 or deeper.";
    for(const person of [h,x])note(t,person.id,words);
    news(t,title+" · "+words,"story");
  }
}

// Responses to a finished piece of work, independent of the material or craft.
const reactions=[
  "I’ve shown the next shift how.", "It helped someone through a long night.",
  "The new hands want to try it too.", "I couldn’t have done it without the others.",
  "Someone left a thank-you on my bunk.",
  "I’ll keep doing this on my days off.", "That took three tries.",
  "I wish I’d thought of it last winter.", "I’ve written down how I did it.",
  "I’ve already got an idea for the next one.",
  "They’d be bloody lost without me.", "I told them the next one costs extra.",
  "My name goes on it this time.", "That shut the doubters up.",
  "I’m calling in a favour for this."
];
const projects=[
  ["I started a book of names for the night watch.","Someone drew a little face beside every name.",
   "We use the faces to sign in now. Even the ones who can’t write have a mark."],
  ["I’ve been saving the short ends of candles.","I poured the wax into a chipped cup and twisted a wick.",
   "My little lamp lasted till dawn. The watch asked me to show them how."],
  ["I keep finding odd gloves around the pit.","I hung a line of lonely gloves beside the door.",
   "Every glove has a mate again. Two of them are different colours. Nobody cares."],
  ["I’ve started sorting the bent nails.","A lad came by to learn how to straighten them.",
   "He brought me a stool he made with those nails. Wobbles a bit. I love it."]
] as const;

export function homeLife(t:TownState,away:ReadonlySet<string>){
  if(t.camp||t.closed)return;
  for(const h of t.roster){
    const r=t.records[h.id];
    if(!r)continue;
    const q=r.paired;
    if(q&&!q.finished&&!q.closed&&!t.roster.some(x=>x.id===q.id)&&!stillMissing(t,q.id)){
      q.closed=t.day;
      const other=t.records[q.id]?.paired;
      if(other?.id===h.id)other.closed=t.day;
      note(t,h.id,"I put our work on “"+q.title+"” away. It belonged to "+q.name+" and me.");
    }
    if(preoccupied(t,h)||(r.trips&&r.projectIndex===undefined)||h.untrained||!readyAtHome(h,away)||(r.homeDays??0)>=24)continue;
    const day=r.homeDays=(r.homeDays??0)+1;
    if(day%8)continue;
    const index=r.projectIndex??=draw(t,"home",projects.length);
    const part=day/8-1;
    const route=(t.sceneCounts??={})["home/"+h.id]??=approach(t,h,"home");
    const words=projects[index]![part]!+(part===2?" "+reactions[route]:"");
    note(t,h.id,words);
    if(part===2)rememberMaster(t,h.id,1,"A place in the guild");
    news(t,h.name+" · "+words+(part===2?" +1 trust.":""),"story");
  }
}
