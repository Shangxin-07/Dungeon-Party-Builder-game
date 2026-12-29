import {retail,marketMorning} from "../src/sim/town/demand";
import {timeFixture} from "./timeFixture";
import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {autoStart,newTown} from "../src/sim/town";
import {exportSave} from "../src/sim/save";

export async function spendingChecks(page:Page,load:(raw:string)=>Promise<void>){
  const peaceful=timeFixture("mended");
  await page.setViewportSize({width:320,height:640});
  await load(exportSave(peaceful,new Date(0)));
  await page.locator(".town-links").getByText("Accounts",{exact:true}).tap();
  const shops=page.locator("#accounts-body details").filter({has:page.locator("summary").filter({hasText:"Household businesses"})}).last();
  await shops.locator("summary").first().tap();
  const shop=shops.locator("details").first();
  await shop.locator("summary").tap();
  await shop.getByLabel("Daily worker").selectOption(peaceful.roster[0]!.id);
  await page.locator("#accounts-body").getByText(/Expected household fees/).waitFor();
  assert(await shop.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));
  await shop.getByText("End assignment").tap();
  await page.locator("#accounts-body").getByText(/Expected household fees/).waitFor({state:"detached"});
  const enterprise=page.locator("#accounts-body details").filter({has:page.locator("summary").filter({hasText:"Local enterprises"})}).last();
  await enterprise.locator("summary").first().tap();
  await enterprise.getByRole("button",{name:"Fund for 180 gold"}).tap();
  await enterprise.getByText(/Committed 180 gold/).waitFor();
  await page.locator("#accounts-body").getByText(/Guaranteed contract receipts/).first().waitFor();
  assert(await enterprise.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));
  const roll=ix.item("bandages");
  retail(peaceful,roll,5);
  marketMorning(peaceful);
  await load(exportSave(peaceful,new Date(0)));
  await page.locator(".town-links").getByText("Market",{exact:true}).tap();
  const market=page.locator("#market-body");
  await market.getByText(/Local demand · day/).tap();
  await market.getByText("Supplies · Shortage +25%",{exact:true}).waitFor();
  await market.getByRole("button",{name:"Buy "+roll.name+" for 6 gold",exact:true}).tap();
  assert.match(await market.getByRole("status").innerText(),new RegExp((peaceful.gold-6)+" gold remaining"));
  assert.match(await market.innerText(),/Today · bought 1, supplied 0/);
  assert(await market.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.gold=500;
  t.stash=[];
  t.buildings.market=1;
  t.roster[0]!.owed=10;
  const desk=page.locator(".delegation-desk");
  for(const [width,height] of [[320,640],[390,844],[1366,768],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await load(exportSave(t,new Date(0)));
    await page.locator(".town-links").getByText("Accounts",{exact:true}).tap();
    const period=page.locator("#accounts-body").getByRole("combobox",{name:"Cash flow"});
    await page.getByRole("region",{name:"Payroll cover"}).getByText(/10 outstanding shares/).waitFor();
    for(const days of ["30","7"]){
      await period.selectOption(days);
      assert.equal(await period.inputValue(),days);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    }
    await page.locator("#accounts-body").getByText("Nightly breakdown").tap();
    assert.equal(await page.locator("#accounts-body .spending-forecast details>div").count(),7);
    await page.getByText("Review spending limits →").tap();
    await desk.getByLabel("Roll of Bandages target").fill("4");
    await desk.getByLabel("Seven-day limit in gold").fill("10");
    await desk.getByLabel("While shares are unpaid").check();
    await desk.getByLabel(/Protect a full week/).check();
    await desk.getByText("Enable daily orders").tap();
    await desk.getByText("Approve once · 10 gold").tap();
    await desk.getByText("Seven-day limit prevents further spending.").waitFor();
    await page.reload();
    await page.locator(".town-links").getByText(/Delegation · On hold/).tap();
    assert.equal(await desk.getByLabel("Seven-day limit in gold").inputValue(),"10");
    assert.ok(await desk.getByLabel(/Protect a full week/).isChecked());
    assert.ok(await desk.getByText("Approve once · 0 gold").isDisabled());
    await desk.getByText("Nightly breakdown").tap();
    assert.ok(await desk.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));
    console.log("Seven-night forecast and spending holds passed at",width);
  }
}
