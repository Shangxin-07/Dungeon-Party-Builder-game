import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {autoStart,newTown,launch} from "../src/sim/town";
import {investigateReturn,respond} from "../src/sim/town/investigations";
import {exportSave} from "../src/sim/save";

export async function caseChecks(page:Page,load:(raw:string)=>Promise<void>){
  let t=autoStart(ix,newTown(ix,heroNames,4));
  const h=t.roster[0]!;
  investigateReturn(t,h,new Set([1]));
  const lead=exportSave(t,new Date(0));
  const missing=exportSave({...t,party:t.party.filter(id=>id!==h.id)},new Date(0));
  const leave=exportSave({...t,personal:{next:99,serial:0,visits:{},bereaved:{},events:[],care:0,
    away:[{id:h.id,kind:"friend",asked:true,back:t.day+2}]}},new Date(0));
  t=respond(t,1,h.id,"accept");
  const away=exportSave(launch(ix,t,heroNames,"First shift"),new Date(0));
  investigateReturn(t,t.roster[0]!,new Set([1]));
  t=respond(t,1,h.id,"share");
  investigateReturn(t,t.roster[0]!,new Set([2]));
  t=respond(t,2,h.id,"accept");
  investigateReturn(t,t.roster[0]!,new Set([2]));
  const found=exportSave(t,new Date(0));
  const box=page.getByRole("dialog",{name:"Guild inbox"});
  const file=box.locator(".case-file");
  const decisions=page.locator(".orders-desk button").filter({hasText:"Decisions ("});
  const fits=async()=>{
    const overflow=await box.locator(".mailbox,.mail-list,.case-file,.case-heading,.case-choices,button").evaluateAll(els=>
      els.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className));
    assert.deepEqual(overflow,[]);
  };
  for(const [width,height] of [[320,640],[390,844],[1366,768],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    if(width===320){
      await load(leave);
      await decisions.tap();
      await box.getByText(/^Paused \(/).tap();
      await box.locator(".mail-row").filter({hasText:"Floor 1"}).tap();
      await file.getByText(/on leave until day/).waitFor();
      assert.equal(await file.locator("button").count(),0);
      await load(missing);
      await page.locator(".orders-desk .letter").tap();
      await file.getByText("Approve investigation · floor 1").tap();
      await file.getByText(/in roster/).tap();
      await page.locator(".hero-card.flash").waitFor();
    }
    await load(lead);
    await page.locator(".orders-desk .letter").tap();
    await file.getByText("Approve investigation · floor 1").tap();
    await file.getByText(/Fieldwork · No deadline/).waitFor();
    await fits();
    await file.getByText("Review expedition").tap();
    await page.locator("#investigate-floor-1.flash").waitFor();
    await load(away);
    await decisions.tap();
    await box.getByText(/^Cases \(/).tap();
    await box.locator(".mail-row").filter({hasText:"Floor 1"}).tap();
    assert.match(await file.innerText(),/First shift · due day/);
    assert.equal(await file.locator(".case-choices").count(),0);
    await file.getByText("Follow crew").tap();
    await page.locator(".away-party.flash").waitFor();
    await load(found);
    await decisions.tap();
    await box.locator(".mail-row").filter({hasText:"Floor 2"}).tap();
    await file.getByText(/Original clue/).tap();
    assert.match(await file.innerText(),/Earlier decision.*Give it to the town/);
    assert.equal(await file.locator(".case-choices button").count(),3);
    await fits();
    await file.getByText(/Keep it for the guild/).tap();
    await file.locator(".case-finding").getByText(/\+1 DEX/).waitFor();
    assert.equal(await file.locator("button").count(),0);
    await page.reload();
    await decisions.tap();
    await box.getByText(/^Cases \(/).tap();
    await box.getByRole("searchbox").fill("splinter of warm stone");
    assert.equal(await box.locator(".mail-row").count(),1);
    await box.locator(".mail-row").tap();
    await file.getByText(/Field notes/).tap();
    assert.match(await file.innerText(),/Closed/);
    assert.equal(await file.locator("button").count(),0);
    await fits();
    console.log("Investigation approval, fieldwork, evidence and saved decision passed",width);
  }
}
