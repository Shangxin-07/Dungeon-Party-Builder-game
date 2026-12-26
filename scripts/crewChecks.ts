import assert from "node:assert/strict";
import type { Page } from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {addParty,autoStart,newTown,launch,waitUntilBack} from "../src/sim/town";
import {makeRecruit} from "../src/sim/town/start";
import {exportSave} from "../src/sim/save";

export async function crewChecks(page:Page,load:(raw:string)=>Promise<void>,fits:(label:string)=>Promise<void>){
  const start=autoStart(ix,newTown(ix,heroNames,1));
  start.party=start.roster.slice(0,3).map(h=>h.id);
  const town=addParty(ix,start);
  town.gold=500;
  for(let i=0;i<4;i++)town.recruits.push(makeRecruit(ix,town,heroNames));
  const nav=page.locator(".destinations");
  for(const [width,height] of [[390,844],[1366,768],[1920,1080],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await load(exportSave(town,new Date(0)));
    await nav.getByText("Guild",{exact:true}).tap();
    await page.locator("#crew-0 .place").first().tap();
    await page.locator(".candidate[aria-pressed]").first().tap();
    await fits("signing "+width);
    await page.locator("#signing .btn-main").tap();
    await page.locator("#crew-0 .member").nth(3).waitFor();
    await page.locator("#crew-1 .place").first().tap();
    await page.locator(".candidate").filter({hasText:"Assign "}).first().tap();
    for(let i=1;i<4;i++){
      await page.locator("#crew-1 .place").first().tap();
      await page.locator(".candidate[aria-pressed]").first().tap();
      await page.locator("#signing .btn-main").tap();
    }
    assert.equal(await page.locator("#crew-0 .member").count(),4);
    assert.equal(await page.locator("#crew-1 .member").count(),4);
    await fits("two full crews "+width);
    await page.locator("#crew-1").getByText("Edit crew & kit").tap();
    await page.locator("#party-heading.flash").waitFor();
    await fits("draft "+width);
    const badge=page.locator(".lead-badge").first();
    assert.ok(await badge.evaluate(el=>el.clientHeight<=Math.ceil(parseFloat(getComputedStyle(el).lineHeight)) &&
      el.scrollWidth<=el.clientWidth && !el.closest(".tile-face")));
    await page.locator(".draft-tools summary").tap();
    await page.locator(".draft-tools .crew-actions button").first().tap();
    await page.locator(".desk-tools").getByText("Roster",{exact:true}).tap();
    await page.locator("#roster-body .hero-card").first().waitFor();
    assert.equal(await page.locator("#party-heading:visible").count(),0);
    await fits("roster "+width);
    await nav.getByText("Guild",{exact:true}).tap();
    assert.equal(await page.locator("#crew-1 .member").count(),4);
    await page.locator("#crew-1").getByText(/Temporary changes/).tap();
    await page.locator("#party-heading.flash").waitFor();
    await fits("temporary party "+width);
    await nav.getByText("Pit",{exact:true}).tap();
    await page.locator("#pit-heading").waitFor();
    await fits("pit "+width);
    await nav.getByText("Journal",{exact:true}).tap();
    await page.locator(".journal-page").waitFor();
    await fits("journal "+width);
    console.log("Two crews and destinations passed",width);
  }

  let out=autoStart(ix,newTown(ix,heroNames,1));
  for(let i=0;i<2;i++){
    out.party=out.roster.slice(i*2,i*2+2).map(h=>h.id);
    out=launch(ix,out,heroNames,i?"Party B":"Party A");
  }
  const back=waitUntilBack(ix,out,heroNames);
  assert.equal(back.trips.length,2);
  assert.equal(back.trips[0]!.back,back.trips[1]!.back);
  await page.setViewportSize({width:390,height:844});
  await load(exportSave(back,new Date(0)));
  const reports=page.locator(".orders-desk button").filter({hasText:"Read report"});
  assert.equal(await reports.count(),2);
  await reports.filter({hasText:"Party A"}).tap();
  const picker=page.locator(".return-list button");
  await page.locator("#debrief-heading").filter({hasText:"Party A"}).waitFor();
  assert.equal(await picker.count(),2);
  await page.locator(".haul-choices").getByText("Keep all",{exact:true}).tap();
  await picker.filter({hasText:"Party B"}).tap();
  assert.match(await page.locator("#debrief-heading").innerText(),/Party B/);
  assert.match(await page.locator(".return-list").innerText(),/0 gold in proposed sales/);
  await page.getByRole("button",{name:"Watch the trip",exact:true}).tap();
  await page.getByRole("button",{name:"Back to report",exact:true}).tap();
  assert.match(await page.locator("#debrief-heading").innerText(),/Party B/);
  assert.match(await page.locator(".return-list").innerText(),/0 gold in proposed sales/);
  await fits("two debriefs on phone");
  await page.locator(".haul-choices .btn-main").filter({hasText:"settle all crews"}).tap();
  await picker.filter({hasText:"Party A"}).tap();
  assert.equal(await page.locator(".haul-choices").count(),0);
  assert.equal(await picker.count(),2);
  console.log("Same-day reports and shared haul passed");

  const draft={...town,party:town.roster.slice(1,4).map(h=>h.id)};
  await load(exportSave(draft,new Date(0)));
  await nav.getByText("Guild",{exact:true}).tap();
  await page.locator(".desk-tools").getByText("Saved orders").tap();
  const replace=page.locator("#filed-0").getByText("Replace Party A with current");
  await replace.tap();
  const dialog=page.locator(".confirm-box");
  await dialog.locator(".compare-crew").nth(1).waitFor();
  assert.equal(await dialog.locator(".compare-members > div").count(),6);
  assert.match(await dialog.innerText(),/Removed/);
  assert.match(await dialog.innerText(),/Added/);
  await fits("phone overwrite comparison");
  await dialog.getByRole("button",{name:"Cancel",exact:true}).tap();
  await replace.tap();
  await dialog.getByText("Replace Party A",{exact:true}).tap();
  await page.locator("#filed-0").getByText("saved",{exact:true}).waitFor();
  console.log("Phone crew replacement and cancellation passed");

  const ordersOnly=addParty(ix,{...start,orders:{...start.orders,clearPercent:75}});
  ordersOnly.orders={...ordersOnly.orders,clearPercent:100};
  const saved=page.locator("#filed-0");
  async function openOrders(state:typeof town){
    await load(exportSave(state,new Date(0)));
    await nav.getByText("Guild",{exact:true}).tap();
    await page.locator(".desk-tools").getByText("Saved orders").tap();
    await saved.waitFor();
  }
  await openOrders(ordersOnly);
  await saved.getByText("Update Party A",{exact:true}).tap();
  await dialog.locator(".compare-orders").first().waitFor();
  assert.deepEqual(await dialog.locator(".compare-orders").allTextContents(),[
    "floor 1, thin 75%, back below 30% HP",
    "floor 1, thin 100%, back below 30% HP",
  ]);
  await fits("phone orders only");
  await dialog.getByRole("button",{name:"Update Party A"}).tap();
  await saved.locator(".party-row-orders").filter({hasText:"thin 100%"}).waitFor();

  const trip=launch(ix,town,heroNames,"Party A");
  await openOrders(trip);
  await saved.locator(".party-row-head span.filed-away").filter({hasText:"Away"}).waitFor();
  assert.equal(await saved.getByRole("button",{name:"Send",exact:true}).count(),0);
  await openOrders(waitUntilBack(ix,trip,heroNames));
  await saved.getByRole("button",{name:"Send",exact:true}).waitFor();
  console.log("Orders-only comparison and Away status passed");
}
