import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {autoStart,newTown,type TownState} from "./town";
import {exportSave,importSave} from "./save";
import {line} from "./town/episodes";
import {leaveDay,type Need} from "./town/leave";
import {legacy,pageant,type Scene} from "./town/leaveStories";
import {paths} from "./town/storyPaths";
import {archive,openVisit} from "./town/visitHistory";
import {pageantMemory,roles} from "./town/pageant";
import {revisit} from "./town/people";

function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  leaveDay(ix,t,()=>{});
  return t;
}
const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));

it("gives every recurring leave story six distinct requests, reports and letters",()=>{
  for(const kind of Object.keys(legacy) as Scene[]){
    for(const key of legacy[kind]){
      const deck=paths(key);
      expect(deck,key).toHaveLength(6);
      for(const i of [0,1,3])expect(new Set(deck.map(ep=>ep[i])).size,key).toBe(6);
      for(let path=0;path<6;path++){
        for(const i of [0,1,2,3] as const){
          const words=line({kind,storyId:key,path,relative:"sister"},i);
          expect(words,key).not.toMatch(/undefined|[{}]/);
          if(kind!=="family"||i!==2)expect(words.length,key).toBeGreaterThan(0);
        }
      }
    }
  }
});

it("locks per story across households, decisions, reloads and a cycle boundary",()=>{
  let t=guild();
  const draws:number[]=[];
  for(let i=0;i<18;i++){
    const id=t.roster[i%t.roster.length]!.id;
    const q:Need={id,kind:"exam",scene:0,storyId:"survey",next:t.day,later:0,due:t.day+5};
    const v=openVisit(t,t.personal!,q);
    draws.push(v.path!);
    const counts={...t.sceneCounts};
    expect(line(q,0,t)).toBe(v.title);
    expect(line(v,3,t)).toBe(line(q,3,t));
    expect(t.sceneCounts).toEqual(counts);
    v.outcome=i%2?"missed":"granted";
    t.day++;
    if(i===2||i===6){
      openVisit(t,t.personal!,{...q,storyId:"pilot",scene:4}).outcome="missed";
      t=reload(t);
    }
  }
  for(const start of [0,6,12]){
    expect(new Set(draws.slice(start,start+6)).size).toBe(6);
    if(start)expect(draws[start]).not.toBe(draws[start-1]);
  }
});

it("honours both old tellings even when one is archived",()=>{
  let t=guild();
  const id=t.roster[0]!.id;
  const rows=(t.personal!.requests??={})[id]=Array.from({length:26},(_,i)=>({
    day:++t.day,kind:"friend" as const,scene:i===0||i===25?0:2,alternate:i===25,outcome:"missed" as const
  }));
  archive(t,id);
  expect(rows.length).toBe(16);
  t=reload(t);
  const remaining=Array.from({length:4},()=>openVisit(t,t.personal!,{
    id,kind:"friend",scene:0,next:t.day,later:0,due:t.day+4
  }).path);
  expect(remaining.sort()).toEqual([2,3,4,5]);
});

it("remembers six roles and six prompts when the child returns, even after a missed show",()=>{
  const t=guild(), prompts=new Set<string>(),letters=new Set<string>();
  for(let i=0;i<6;i++){
    const id=t.roster[i%t.roster.length]!.id;
    const first=openVisit(t,t.personal!,{id,kind:"pastime",scene:pageant,next:1,later:0,due:5});
    first.outcome=i%2?"granted":"missed";
    const child=first.personId!;
    const back=revisit([first],t.day+42,t)!;
    expect(back.path).toBe(first.path);
    expect(back.personId).toBe(child);
    const role=roles[first.path!]!;
    expect(first.title).toContain(role);
    const q={...back,kind:"pastime" as const,scene:pageant};
    expect(line(q,0,t)).toContain(role);
    expect(line(q,0,t).includes("I missed")).toBe(i%2===0);
    expect(pageantMemory(first.path!,"Sam",i%2===0,false)).toContain(role);
    prompts.add(line(q,1,t).replace(t.people![child]!.name,"#"));
    letters.add(line(q,3,t).replace(t.people![child]!.name,"#"));
  }
  expect(prompts.size).toBe(6);
  expect(letters.size).toBe(6);
});
