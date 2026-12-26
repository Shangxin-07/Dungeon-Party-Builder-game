import {expect,it} from "vitest";
import {heroNames} from "../../content";
import {ix} from "../game";
import {autoStart,newTown,launchAndWait} from "../../sim/town";
import {raiseTalk} from "../../sim/town/days";
import {grant,leaveDays,needWords,type Need} from "../../sim/town/leave";
import {weaponGoal} from "../../sim/town/stories";
import {townHistory} from "./remembrance";
import {noteShards} from "../../sim/town/shards";
import {exportSave,importSave} from "../../sim/save";
import {companionWords} from "../tutorial/voices";
import {shardHonours} from "./casualties";

const guild=()=>autoStart(ix,newTown(ix,heroNames,4));

it("staggers new raises while earlier requests keep ageing",()=>{
  const t=guild();
  for(const h of t.roster)h.level=h.payLevel+ix.lib.town.raises.everyLevels;
  raiseTalk(ix,t);
  const requests=()=>t.roster.filter(h=>h.raiseAsk);
  expect(requests()).toHaveLength(1);
  const first=requests()[0]!;
  t.day++;
  raiseTalk(ix,t);
  expect(requests()).toHaveLength(2);
  expect(first.raiseAsk?.waited).toBe(1);
});

it("asks for an available staff and never the staff already carried",()=>{
  const t=guild(),h=t.roster[0]!;
  h.classId="mage";
  delete h.equipment.weapon;
  t.stash=["staff"];
  h.likes="staff";
  expect(weaponGoal(ix,t,h)?.id).toBe("staff");
  h.equipment.weapon="staff";
  expect(weaponGoal(ix,t,h)?.id).not.toBe("staff");
});

it("agrees on the time away for local and distant family",()=>{
  const t=guild(),h=t.roster[0]!;
  const q:Need={kind:"family",relative:"father",id:h.id,personId:"kin",scene:0,due:t.day+4,next:t.day,later:0};
  t.personal={away:[],next:2,serial:0,visits:{},bereaved:{},care:0,events:[],need:q};
  t.people={kin:{id:"kin",name:"Tom",role:"father",life:{born:-100,trade:"smith",home:"g"}}};
  t.homes={g:{local:true,address:"Market Hill"}};
  expect(needWords(h,q,t)).toContain("one day off");
  expect(grant(t,h.id,q.kind).personal?.away[0]?.back).toBe(t.day+1);
  t.homes.g!.local=false;
  expect(leaveDays(t,q)).toBe(3);
});

it("honours each recovered shard once and never announces a partial or lost haul",()=>{
  const trip=launchAndWait(ix,guild(),heroNames).trips.at(-1)!;
  trip.result.outcome="returned";
  trip.result.shards=["diggings-bearer","bone-halls-cache","diggings-bearer"];
  expect(shardHonours(trip).map(s=>s.title)).toEqual([expect.stringMatching(/Skrag/),"Hidden shard uncovered"]);
  expect(shardHonours({...trip,account:{by:"Scout",room:1,floor:1}})).toEqual([]);
  trip.result.outcome="wiped";
  expect(shardHonours(trip)).toEqual([]);
});

it("preserves the crew's victory after save and report expiry",()=>{
  const t=launchAndWait(ix,guild(),heroNames);
  const trip=t.trips.at(-1)!;
  trip.result.shards=["diggings-bearer"];
  noteShards(ix,t,trip.result,true,"Lanterns");
  const victories=()=>townHistory(importSave(ix,exportSave(t,new Date(0)))).filter(e=>e.text.includes("Lanterns · Skrag"));
  expect(victories()).toHaveLength(1);
  t.trips=[];
  expect(victories()).toHaveLength(1);
});

it("varies the ambition without repeating the same motive in a request",()=>{
  const h=guild().roster[0]!;
  Object.assign(h,{classId:"fighter",motivation:"glory",backstory:"farm",morale:80});
  const lines=Array.from({length:8},(_,phrasing)=>companionWords(h,{
    id:"q",who:h.id,friend:"x",name:"Pell",day:8,reason:"We came home together.",state:"open",phrasing
  }));
  expect(new Set(lines).size).toBe(8);
  expect(lines.join(" ")).not.toContain("I want to make a name for myself");
});
