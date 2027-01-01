import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {autoStart,newTown} from "../src/sim/town";
import {exportSave} from "../src/sim/save";

export async function calendarChecks(page:Page,loadTown:(raw:string)=>Promise<void>){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.day=365;
  t.guildOpened=1;
  const save=exportSave(t,new Date(0));
  const calendar=page.locator("#guild-calendar");
  const show=async()=>{
    await page.locator(".destinations").getByText("Journal",{exact:true}).tap();
    await page.locator("#destination-tools").getByText("Calendar",{exact:true}).tap();
    await calendar.locator("h3").first().waitFor();
  };
  for(const [width,height] of [[320,640],[390,844],[768,1024],[1366,768],[1920,1080],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    const early=autoStart(ix,newTown(ix,heroNames,4));
    await loadTown(exportSave(early,new Date(0)));
    const advance=page.getByRole("button",{name:"Advance time",exact:true});
    await advance.tap();
    const dialog=page.getByRole("alertdialog",{name:"Advance time"});
    assert(await dialog.getByText("Next return",{exact:true}).isDisabled());
    assert(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    if(width===390){
      await dialog.getByText("When to stop",{exact:true}).tap();
      await dialog.getByRole("button",{name:"Use quiet months"}).tap();
      assert(!await dialog.getByLabel("Level choices").isChecked());
      await dialog.getByRole("button",{name:"Reset these four settings"}).tap();
      assert(await dialog.getByLabel("Level choices").isChecked());
      await dialog.getByText("When to stop",{exact:true}).tap();
    }
    if(width===768){
      await dialog.getByText("Next decision",{exact:true}).tap();
      await dialog.getByText("Stop",{exact:true}).dispatchEvent("click");
      await dialog.getByText(/Stopped by you/).waitFor();
    }
    if(width===390){
      await dialog.getByText("One week",{exact:true}).tap();
      await dialog.getByText(/Review household safety/).waitFor();
      assert.match(await dialog.innerText(),/Days 1–6/);
    }
    await page.keyboard.press("Escape");
    await dialog.waitFor({state:"hidden"});
    await loadTown(save);
    assert.match(await page.locator(".town-resources .campaign-date").innerText(),/31 Dec · Year 1/);
    await page.locator(".town-resources").getByRole("button",{name:/Winter ·/}).tap();
    await calendar.locator("h3").first().waitFor();
    const forecast=calendar.locator(".season-forecast");
    await forecast.locator("summary").tap();
    assert.equal(await forecast.locator("li").count(),7);
    assert.match(await forecast.innerText(),/Day 371 · 6 Jan · Year 2/);
    assert.match(await forecast.innerText(),/Winch Day/);
    assert(await forecast.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));
    await forecast.locator("summary").tap();
    assert.match(await calendar.innerText(),/Day 365 · 31 Dec · Year 1/);
    assert.match(await calendar.innerText(),/Day 366 · Founding Day · 1 Jan · Year 2/);
    const option=calendar.getByRole("button",{name:/Light a lamp/});
    await option.tap();
    await page.reload();
    await show();
    assert.equal(await option.getAttribute("aria-pressed"),"true");
    assert(await calendar.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));
    console.log("Calendar and tradition passed",width);
  }
}
