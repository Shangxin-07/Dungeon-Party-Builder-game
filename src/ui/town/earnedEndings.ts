import type {CoreRules,HeartWay} from "../../content/types";
import {heartWay,type TownState} from "../../sim/town";
import {chapterTitle} from "../../sim/town/afterStone";
import {ix} from "../game";

export type Chapter={id:string;heart:CoreRules;way?:HeartWay;title:string;day:number;by:string};

export function earnedEndings(t:TownState){
  const chapters:Chapter[]=[];
  for(const heart of ix.lib.hearts){
    const state=t.dungeon.hearts[heart.id];
    if(!state?.shut)continue;
    const {day,by}=state.shut;
    const title=heart.id==="hearthstone"?"The heart is still":heart.ways?"The Tender falls":"The Coalstone sleeps";
    chapters.push({id:heart.id,heart,title,day,by});
    const way=heartWay(t,heart);
    if(way&&state.way)chapters.push({id:heart.id+"/"+way.id,heart,way,title:way.ending.title,day:state.way.day,by});
  }
  return chapters;
}

export function campaignMilestones(t:TownState){
  const events=earnedEndings(t).map(c=>({
    day:c.day,text:c.way?c.title:c.heart.stone+" · "+c.title+" · "+c.by,
  }));
  const chapter=t.afterStone;
  if(chapter)for(const e of chapter.entries)
    events.push({day:e.day,text:chapterTitle(chapter.way)+" · "+e.text});
  return events;
}
