import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {autoStart,newTown,type TownState} from "./town";
import {exportSave,importSave} from "./save";
import {nextScene} from "./town/leaveCalendar";
import {legacy,storyKey} from "./town/leaveStories";
import {line,origins} from "./town/episodes";
import {archive,openVisit} from "./town/visitHistory";
import {pageant} from "./town/people";
import {leaveDay,type Need} from "./town/leave";

function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  leaveDay(ix,t,()=>{});
  return t;
}
const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));

it("shares a full deck across households even when every child has already had a pageant",()=>{
  let t=guild();
  const requests=t.personal!.requests??={};
  for(const h of t.roster){
    (t.sceneCounts??={})["origin-day/"+origins.indexOf(h.backstory)]=1;
    requests[h.id]=[{day:t.day,kind:"pastime",scene:pageant,outcome:"cancelled"}];
  }
  const pool=legacy.pastime.slice(origins.length).filter(key=>key!=="pageant-tree");
  for(let cycle=0;cycle<3;cycle++){
    const deck=[];
    for(let i=0;i<pool.length;i++){
      if(i===3)t=reload(t);
      const h=t.roster[i%t.roster.length]!;
      const scene=nextScene(t,h,"pastime");
      deck.push(storyKey({kind:"pastime",scene}));
    }
    expect(deck.sort()).toEqual([...pool].sort());
  }
});

it.each(["dog","pottery","portrait","letters","flute","bridge","swim","moving","honey"] as const)(
  "doesn't repeat a friend's first %s after archiving and reloading",storyId=>{
    const t=guild(),id=t.roster[0]!.id;
    const q:Need={id,kind:storyId==="portrait"?"pastime":"friend",storyId,due:4,next:1,later:0};
    const v=openVisit(t,t.personal!,{...q});
    v.outcome="missed";
    const list=t.personal!.requests![id]!;
    for(let i=0;i<24;i++)list.push({day:++t.day,kind:"pastime",scene:0,outcome:"granted"});
    archive(t,id);
    expect(list).not.toContain(v);
    const u=reload(t);
    u.personal!.need=q;
    const again=openVisit(u,u.personal!,q);
    expect(again.personId).toBe(v.personId);
    expect(again.title).not.toBe(v.title);
    const copy=reload(u);
    for(const i of [0,1,2,3] as const){
      const text=line(copy.personal!.need!,i,copy);
      expect(text).toBe(line(again,i,u));
      expect(text).not.toMatch(/undefined|[{}]/);
    }
  });
