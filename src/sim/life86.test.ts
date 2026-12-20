import {orderCost} from "./town/care";
import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown,launch,rest,cantLaunch,setFolkJob} from "./town";
import {mournFriend,rememberDeath,boundary,recover} from "./town/care";
import {residentDay,residents} from "./town/residents";
import {opinion} from "./town/loyalty";
import {conversations,note,ledgerFor} from "../ui/tutorial/conversations";
import {seen,unreadMail} from "../ui/tutorial/Inbox";

const ix=indexLibrary(library);
const guild=()=>autoStart(ix,newTown(ix,heroNames,4));

it("enforces a last stand refusal until the crew returns safely",()=>{
  let t=guild();
  const normal=t.orders.retreat;
  t.party=t.roster.slice(0,4).map(h=>h.id);
  const id=t.party[0]!;
  t.orders.retreat={kind:"never"};
  t=launch(ix,t,heroNames);
  expect(t.leadership?.score).toBe(-1);
  expect(opinion(t,id).score).toBe(-orderCost(t.roster[0]!));
  for(let i=0;t.outings.length&&i<5;i++)t=rest(ix,t,heroNames);
  t.party=t.roster.slice(0,4).map(h=>h.id);
  t.orders.retreat={kind:"never"};
  expect(cantLaunch(ix,t)).toMatch(/Change Retreat/);
  t.orders.retreat=normal;
  expect(boundary(t,t.roster[0]!)).toBeUndefined();
  t=launch(ix,t,heroNames);
  for(let i=0;t.outings.length&&i<5;i++)t=rest(ix,t,heroNames);
  expect(t.roster[0]!.memories?.fear).toBe(orderCost(t.roster[0]!)===4?1:0);
});

it("keeps a death floor and repeated grief after the fear subsides",()=>{
  const t=guild(),h=t.roster[0]!;
  t.companions.bonds[h.id]=[{id:"lost",name:"Moss",returns:4,last:1,rescues:0,floor:1}];
  mournFriend(t,"lost","Moss");
  mournFriend(t,"lost","Moss");
  expect(h.memories?.losses).toBe(2);
  expect(h.memories?.fear).toBe(3);
  h.revival={count:2,day:t.day};
  rememberDeath(t,h);
  h.memories!.deathFloor=2;
  t.orders.targetFloor=2;t.party=[h.id];
  expect(boundary(t,h)).toMatch(/alone/);
  for(let i=0;i<3;i++)recover(t,[h],t.day);
  expect(boundary(t,h)).toBeUndefined();
  expect(h.memories?.losses).toBe(2);
});

it("archives read memories the next morning and recognises changed text",()=>{
  const t=guild(),h=t.roster[0]!;
  rememberDeath(t,h);
  const m=conversations(ix,t).find(s=>s.id.startsWith("memory-"))!;
  t.advisor=note(ledgerFor(t),{day:t.day,id:m.id,title:m.title,text:m.text,name:h.name});
  expect(unreadMail(ledgerFor(guild()),{...m,priority:"chatter"})).toBe(false);
  expect(unreadMail(ledgerFor(guild()),m)).toBe(true);
  expect(seen(t.advisor,m)).toBe(true);
  expect(seen(t.advisor,{...m,text:"Different"})).toBe(false);
  t.day++;
  expect(conversations(ix,t).some(s=>s.id===m.id)).toBe(false);
});

it("awards a settler's personal milestone once",()=>{
  let t=guild();
  t.folk.count=5;
  expect(new Set(residents(ix,t).map(r=>r.preferred)).size).toBe(5);
  t=setFolkJob(ix,t,"post:salvage",1);
  const before=t.materials.timber??0;
  for(let i=0;i<10;i++){t.day++;residentDay(ix,t);}
  expect(t.materials.timber).toBe(before+2);
});
