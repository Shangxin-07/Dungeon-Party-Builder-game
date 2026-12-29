import {retireAt} from "../src/sim/town/settlement";
import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {addParty,autoStart,newTown} from "../src/sim/town";
import {retire} from "../src/sim/town/settlement";
import {exportSave} from "../src/sim/save";

export async function serviceChecks(page:Page,load:(raw:string)=>Promise<void>){
  const t=addParty(ix,autoStart(ix,newTown(ix,heroNames,1)));
  const [h,x]=t.roster;
  assert.ok(h&&x);
  t.records[h.id]!.trips=retireAt(t,h);
  t.buildings.blacksmith=1;
  t.companions.bonds[h.id]=[{id:x.id,name:x.name,returns:9,rescues:0,last:t.day,floor:2}];
  const save=exportSave(t,new Date(0));
  const discuss=page.locator("#retirement").getByText(/Discuss Blacksmith/).first();
  const modal=page.locator(".service-dialog");
  const fits=async()=>assert.deepEqual(await page.locator(".service-board,.service-dialog,.service-dialog .mail-list,.service-board button,.town-veteran").evaluateAll(els=>els.filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+1).map(e=>e.className)),[]);
  for(const [width,height] of [[320,640],[390,844],[768,1024],[1366,768],[1920,1080],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await load(save);
    await page.locator(".orders-desk").getByText(/Review service/).tap();
    await page.locator("#retirement").getByText("In 30 days",{exact:true}).tap();
    await page.locator("#retirement").getByText(/Reminder on day/).waitFor();
    await discuss.tap();
    await fits();
    assert.match(await modal.innerText(),/Permanent.*returns all kit/);
    await modal.getByText("Cancel").tap();
    await discuss.tap();
    await modal.getByText("Confirm retirement").tap();
    await modal.getByText("A toast to "+h.name).waitFor();
    assert.match(await modal.innerText(),/brass stamp/);
    assert.equal(await modal.locator("blockquote").count(),2);
    await fits();
    await modal.getByText(/at work/).tap();
    const worker=page.locator("#building-blacksmith .town-veteran");
    await worker.locator("summary").tap();
    assert.match(await worker.innerText(),/Next visit/);
    await worker.getByLabel("Choose a pupil").selectOption(x.id);
    await worker.getByText("Have "+h.name+" teach "+x.name).tap();
    await worker.getByText(/Next lesson on a safe return/).waitFor();
    await fits();
    await page.reload();
    await page.locator(".destinations").getByText("Guild",{exact:true}).tap();
    await page.locator(".desk-tools").getByText("Roster",{exact:true}).tap();
    await page.locator("#retirement > summary").tap();
    await page.locator("#retirement summary").filter({hasText:"Blacksmith since"}).first().tap();
    assert.match(await page.locator("#retirement").innerText(),/brass stamp/);
    await page.locator("#retirement").getByText(/Next lesson on a safe return/).waitFor();
    if(width===390){
      const later=retire(t,h.id,"Blacksmith");
      later.day+=7;
      await load(exportSave(later,new Date(0)));
      await page.locator(".destinations").getByText("Guild",{exact:true}).tap();
      await page.locator(".desk-tools").getByText("Roster",{exact:true}).tap();
      await page.locator("#retirement > summary").tap();
      await page.locator("#retirement summary").filter({hasText:"Blacksmith since"}).first().tap();
      await page.locator("#retirement").getByText(/at work/).tap();
      await worker.locator("summary").tap();
      await worker.getByText("Visit with "+x.name).tap();
      await worker.getByText(/9 times/).waitFor();
      assert.equal(await worker.getByText("Visit with "+x.name).count(),0);
      await page.locator(".destinations").getByText("Journal",{exact:true}).tap();
      await page.locator("#destination-tools").getByText("Service",{exact:true}).tap();
      await page.locator(".guild-record summary").filter({hasText:"Blacksmith since"}).first().tap();
      assert.match(await page.locator(".guild-record").first().innerText(),/brass stamp/);
      await fits();
    }
    console.log("Retirement, farewell, workplace and reload passed",width);
  }
}
