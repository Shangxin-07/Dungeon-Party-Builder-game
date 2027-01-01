import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {autoStart,newTown,queueJob} from "../src/sim/town";
import {newRecord} from "../src/sim/town/state";
import {makeRecruit} from "../src/sim/town/start";
import {exportSave} from "../src/sim/save";

export async function managementChecks(page:Page,loadTown:(raw:string)=>Promise<void>){
  const nav=page.locator(".destinations");
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.day=90;
  t.buildings["guild-hall"]=5;
  while(t.roster.length<30){
    const h=makeRecruit(ix,t,heroNames);
    t.roster.push(h);
    t.records[h.id]=newRecord(t.day);
  }
  t.gold=600;t.posts={};
  Object.assign(t.buildings,{market:1,blacksmith:2,sawmill:2,cottages:2,farm:2});
  t.folk={count:5,food:20,jobs:{}};
  t.materials={"iron-ore":6,timber:10};
  for(const h of t.roster)h.pack=[];
  t.stash=Array(10).fill("healing-potion").concat(["bandages","bandages"]);
  const state=queueJob(ix,queueJob(ix,t,"blacksmith","iron-bands"),"sawmill","planks");
  const sample=exportSave(state,new Date(0));
  const click=async(name:string)=>page.getByRole("button",{name,exact:true}).last().tap();
  for(const [width,height] of [[320,640],[390,844],[768,1024],[1366,768],[1920,1080],[3840,2160]] as const){
   await page.setViewportSize({width,height});await loadTown(sample);
   await nav.getByText("Guild",{exact:true}).tap();
   await click("Roster");
   if(width<=640){
     await page.getByRole("button",{name:"Full cards",exact:true}).last().waitFor();
     assert.equal(await page.locator(".compact-heroes button").count(),30);
     await click("Full cards");
   }
   await click("Compact list");
   assert.equal(await page.locator(".compact-heroes button").count(),30);
   await page.getByLabel("Search heroes").fill(t.roster[0]!.name+" "+(t.roster[0]!.surname??""));
   assert.equal(await page.locator(".compact-heroes button").count(),1);
   await page.getByText("Pack from stores · 1").tap();
   await page.locator(".confirm-box .btn-main").tap();
   assert(await page.locator(".management-tools:visible").first().evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   await click("Reset roster");
   await nav.getByText("Town",{exact:true}).tap();
   await click("Market");
   const buy=page.locator('.shop button[aria-label^="Buy "]:visible').first();
   await buy.waitFor();
   assert(await buy.evaluate(e=>{
     const r=document.createRange();
     r.selectNodeContents(e);
     return r.getClientRects().length===1&&document.documentElement.scrollWidth<=innerWidth;
   }));
   await nav.getByText("Town",{exact:true}).tap();
   await click("Workshops");
   await page.getByLabel("Workshop building").selectOption("blacksmith");
   assert.equal(await page.locator(".workshop:visible").count(),1);
   await click("Reset workshops");
   await page.getByLabel("Search workshops").fill("iron bands");
   await click("Queues only");
   assert.equal(await page.locator(".workshop:visible").count(),1);
   await click("Cover queues · 1");
   await page.locator(".confirm-box .btn-main").tap();
   await page.locator("#bench-blacksmith").getByText(/covering/).first().waitFor();
   await click("Reset workshops");
   await page.getByText("Manage standing orders →").tap();
   await page.getByLabel(/Cover stalled queues/).check();
   await page.getByText("Enable daily orders").tap();
   await page.getByText("Run now · 0 gold").tap();
   await page.getByText(/Bench cover · No eligible/).waitFor();
   console.log("Roster and workshop management passed",width);
  }
}
