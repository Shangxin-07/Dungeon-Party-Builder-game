import { approach, pursuits } from "./threads";
import {note} from "../chronicle";
import type {Hero} from "../hero";
import {rotate} from "./episodes";
import {news} from "./internal";
import {rememberMaster} from "./loyalty";
import {readyAtHome,stillMissing} from "./read";
import type {TownState} from "./state";
import {voice} from "./voice";

const pairs=[
  ["Two halves of a key","found the bow of a brass key","found its broken teeth",
   "We opened a little brass box. Two portraits inside, each looking towards the other."],
  ["The way back","found a map with no landmarks","found a compass etched with a map legend",
   "We marked the safe turns in chalk. The last arrow points straight home."],
  ["A song in parts","found a score with no words","found the verses sewn inside a fiddle case",
   "We played the tune at supper. By the third verse everyone knew the chorus."]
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
      const ending=base+" "+(pursuits[t.sceneCounts?.["joint/"+h.id]??-1]?.[2]??"");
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
        b.relationship!=="rivals"&&(b.relationship||b.connection||h.backstory===x.backstory);
    });
    if(!x)continue;
    const scene=rotate(t,"joint",pairs.length);
    const [title,first,second]=pairs[scene]!;
    r.paired={id:x.id,name:x.name,day:t.day,scene,title};
    t.records[x.id]!.paired={id:h.id,name:h.name,day:t.day,scene,title};
    const route=approach(t,h,"joint/"+scene);
    const counts=t.sceneCounts??={};
    counts["joint/"+h.id]=counts["joint/"+x.id]=route;
    const words=h.name+" "+first+" and "+x.name+" "+second+". "+h.name+" · "+pursuits[route]![0]+" Complete another delve together to floor 2 or deeper.";
    for(const person of [h,x])note(t,person.id,words);
    news(t,title+" · "+words,"story");
  }
}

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
    if((r.trips&&r.projectIndex===undefined)||h.untrained||!readyAtHome(h,away)||(r.homeDays??0)>=24)continue;
    const day=r.homeDays=(r.homeDays??0)+1;
    if(day%8)continue;
    const index=r.projectIndex??=rotate(t,"home",projects.length);
    const part=day/8-1;
    const routes=t.sceneCounts??={};
    const path=routes["home/"+h.id]??=approach(t,h,"home/"+index);
    const words=projects[index]![part]!+" "+pursuits[path]![part]!+(part===2?voice(h,
      " I’m glad I could help."," A good day’s work."," They’d be bloody lost without me."):"");
    note(t,h.id,words);
    if(part===2)rememberMaster(t,h.id,1,"A place in the guild");
    news(t,h.name+" · "+words+(part===2?" +1 trust.":""),"story");
  }
}
