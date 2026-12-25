import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {addParty,autoStart,launch,launchAndWait,newTown} from "../src/sim/town";
import {exportSave} from "../src/sim/save";

export async function expeditionChecks(page:Page,load:(raw:string)=>Promise<void>){
  const start=autoStart(ix,newTown(ix,heroNames,4));
  start.party=start.roster.slice(0,3).map(h=>h.id);
  const t=addParty(ix,start,"First shift");
  const away=exportSave(launch(ix,t,heroNames,"First shift"),new Date(0));
  const back=exportSave(launchAndWait(ix,t,heroNames),new Date(0));
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  const fits=async()=>{
    const wide=await page.locator(".floor-scene,.route-list,.replay-controls,.route-clock,.encounter,.move-card,.rank-board,.rank-member,.conditions,.cast-info,.hp-change").evaluateAll(els=>
      els.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className));
    assert.deepEqual(wide,[]);
  };
  for(const [width,height] of [[320,640],[390,844],[1366,768],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await load(away);
    await page.locator(".filed-crews button").filter({hasText:"Follow trip"}).first().tap();
    await page.locator(".away-party .route-clock").first().waitFor();
    assert.equal(await page.locator(".away-party .route-list").count(),0);
    await fits();
    await load(back);
    await page.locator(".orders-desk button").filter({hasText:"Read report"}).first().tap();
    await page.locator(".debrief summary").filter({hasText:"Rooms visited"}).first().tap();
    await page.locator(".route-list li").first().waitFor();
    await fits();
    await button("Watch the trip").first().tap();
    await button("Pause").tap();
    await button("Next room").tap();
    await button("Resume").waitFor();
    const room=page.locator(".where");
    assert.match(await room.innerText(),/Room /);
    await fits();
    await button("Next fight").tap();
    const encounter=page.locator(".encounter");
    await encounter.waitFor();
    for(let i=0;i<10&&!await encounter.locator(".move-path").count();i++)await button("Next event").tap();
    const path=encounter.locator(".move-path");
    assert.match(await path.innerText(),/→/);
    await fits();
    const mobile=await encounter.locator(".rank-board").isVisible();
    assert.equal(mobile,width<600);
    await encounter.locator(mobile?".acting":".actor-ring").first().waitFor();
    await encounter.locator(mobile?".targeted":".target-ring").first().waitFor();
    const first=await encounter.locator(".move-card").innerText();
    await button("Next event").tap();
    await button("Previous event").tap();
    assert.equal(await encounter.locator(".move-card").innerText(),first);
    await encounter.locator(".cast-info summary").tap();
    assert.match(await encounter.locator(".cast-info").innerText(),/50% damage/);
    await button("Next event").tap();
    assert.match(await encounter.locator(".hp-change").innerText(),/→ .*HP/);
    await button("Next condition").tap();
    const effects=encounter.locator(".conditions");
    assert.match(await effects.innerText(),/Dazed/);
    assert.match(await effects.innerText(),/2 turns/);
    await fits();
    assert.match(await encounter.locator(".cast-info").innerText(),/Shield Bash/);
    await button("Previous event").tap();
    assert.equal(await effects.count(),0);
    await button("Next event").tap();
    assert.match(await effects.innerText(),/Dazed/);
    await button("Skip to end").tap();
    await button("Previous room").tap();
    assert.match(await room.innerText(),/Room /);
    await button("Resume").tap();
    await button("Pause").waitFor();
    console.log("Expedition route passed",width);
  }
}
