import {faceOf} from "../art/Portrait";
import {distinguishPortrait} from "../../sim/portrait";
import {tripOutlook} from "../../sim/town/convictions";
import {investigateReturn} from "../../sim/town/investigations";
import {conversations} from "../tutorial/conversations";
import {mailbox,promptToday} from "../tutorial/mail";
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
  expect(requests()).toHaveLength(1);
  expect(first.raiseAsk?.waited).toBe(1);
  t.day+=2;
  raiseTalk(ix,t);
  expect(requests()).toHaveLength(2);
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

it("keeps dismissed leave and investigation decisions accessible between reminders",()=>{
  const t=guild(),h=t.roster[0]!;
  t.personal={away:[],next:2,serial:0,visits:{},bereaved:{},care:0,events:[],
    need:{id:h.id,kind:"exam",scene:0,next:t.day,due:t.day+2,later:0}};
  investigateReturn(t,h,new Set([1]));
  const messages=conversations(ix,t);
  const leave=messages.find(m=>m.leave)!,q=messages.find(m=>m.investigation)!;
  t.advisor={seed:1,dismissed:{[leave.id]:t.day,[q.id]:t.day},journal:[]};
  expect(promptToday(t,q)).toBe(false);
  expect(promptToday(t,leave)).toBe(false);
  const tasks=mailbox(ix,t,conversations(ix,t)).tasks;
  expect(tasks.map(d=>d.m.id)).toEqual(expect.arrayContaining([q.id,leave.id]));
  t.day+=2;
  expect(promptToday(t,q)).toBe(false);
  expect(conversations(ix,t).find(m=>m.leave)?.priority).toBe("urgent");
  t.day+=5;
  expect(promptToday(t,q)).toBe(true);
});

it("attributes a deed differently to its speaker and a companion",()=>{
  const t=guild(),a=t.roster[0]!,b=t.roster[1]!;
  const deeds={evilDeeds:1,goodDeeds:0,actors:{evilDeeds:{id:a.id,name:a.name}},memories:{evilDeeds:a.name+" cut a purse."}};
  for(const h of [a,b]){
    h.alignment="neutral";
    tripOutlook(t,h,deeds);
  }
  expect(t.records[a.id]!.reflection?.reasons[0]?.why).toContain("I led the party");
  expect(t.records[b.id]!.reflection?.reasons[0]?.why).toContain("I followed "+a.name);
});

it("changes only the newcomer when two faces would match under a hood",()=>{
  const t=guild(),a=t.roster[0]!,before=faceOf(a);
  const b=t.roster[1]!;
  for(let i=0;i<10000;i++){
    b.name="Recruit"+i;
    const f=faceOf(b);
    if(f.head===before.head&&f.beard===before.beard&&f.colour===before.colour)break;
  }
  const old=faceOf(b);
  distinguishPortrait(b,[a]);
  expect(faceOf(b)).not.toEqual(old);
  expect(faceOf(a)).toEqual(before);
  expect(faceOf(importSave(ix,exportSave(t,new Date(0))).roster[1]!)).toEqual(faceOf(b));
});
