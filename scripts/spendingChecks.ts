import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {autoStart,newTown} from "../src/sim/town";
import {exportSave} from "../src/sim/save";

export async function spendingChecks(page:Page,load:(raw:string)=>Promise<void>){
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
