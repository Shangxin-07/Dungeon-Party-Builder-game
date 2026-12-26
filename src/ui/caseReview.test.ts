import {it,expect} from "vitest";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {heroNames} from "../content";
import {autoStart,newTown} from "../sim/town";
import {investigateReturn,respond,clues} from "../sim/town/investigations";
import {ix} from "./game";
import {caseReview,fieldPlan} from "./tutorial/caseReview";
import {CaseFile} from "./tutorial/Investigations";
import {mailbox} from "./tutorial/mail";

function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  investigateReturn(t,t.roster[0]!,new Set([1,2]));
  return t;
}

it("keeps evidence private and paused decisions out of today's tasks during leave",()=>{
  const t=guild(),q=t.investigations![0]!;
  t.personal={next:99,serial:0,visits:{},bereaved:{},care:0,events:[],
    away:[{kind:"friend",back:t.day+2,id:q.owner,asked:true}]};
  const box=mailbox(ix,t);
  expect(box.tasks.filter(d=>d.m.investigation)).toHaveLength(0);
  expect(box.paused.filter(d=>d.m.investigation)).toHaveLength(2);
  expect(box.paused[0]?.paused).toContain("leave until day "+(t.day+2));
  const html=renderToStaticMarkup(createElement(CaseFile,{town:t,q,act:()=>{}}));
  expect(html).not.toContain(clues[0][1]);
  expect(html).not.toContain("Approve investigation");
  expect(html).toContain(q.history[0]!);
});

it("recognises a skipped floor without changing the orders",()=>{
  const t=guild(),q=t.investigations![0]!;
  t.orders.targetFloor=2;
  t.buildings["mine-cage"]=1;
  t.gold=500;
  expect(fieldPlan(t,q)).toContain("skips floor 1");
  t.damaged.push("mine-cage");
  expect(fieldPlan(t,q)).toContain("include this floor");
  t.orders.rescue="search";
  expect(fieldPlan(t,q)).toContain("Search orders");
  expect(t.orders.targetFloor).toBe(2);
});

it("retains evidence through inheritance and applies the right reward just once",()=>{
  let t=guild();
  const owner=t.roster[0]!;
  t=respond(t,2,owner.id,"accept");
  investigateReturn(t,t.roster[0]!,new Set([2]));
  t.roster.shift();
  t.companions.exits=[{hero:owner,day:t.day,reason:"Trust",gear:[],affected:[],trips:1,words:"Goodbye"}];
  const heir=t.roster[0]!;
  expect(caseReview(t,t.investigations![1]!).heir).toBe(true);
  t=respond(t,2,heir.id,"inherit");
  const q=t.investigations![1]!;
  expect(q.origin).toBe(owner.name);
  expect(q.name).toBe(heir.name);
  expect(caseReview(t,q).stage).toBe("Evidence ready");
  const page=renderToStaticMarkup(createElement(CaseFile,{town:t,q,act:()=>{}}));
  expect(page).toContain(clues[1][1]);
  expect(page).toContain("+1 DEX");
  const done=respond(t,2,heir.id,"study");
  expect(done.roster[0]!.stats.DEX).toBe(heir.stats.DEX+1);
  expect(respond(done,2,heir.id,"study")).toBe(done);
});
