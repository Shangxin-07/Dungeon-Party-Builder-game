/// <reference lib="dom" />
import type { Page } from "playwright-core";
import assert from "node:assert/strict";

// Exercise the study itself. Synthetic timings must never enter the player results.
export async function studyCheck(page:Page){
  const storage=()=>page.evaluate(()=>JSON.stringify({...localStorage}));
  // Let ordinary autosave finish before measuring the sample document.
  await page.route("http://game.test/check-storage",r=>r.fulfill({contentType:"text/html",body:"<p>Storage check</p>"}));
  await page.goto("http://game.test/check-storage");
  const before=await storage();
  async function feedback(){
    await page.locator("select[name=mistakes]").selectOption("0");
    await page.locator("select[name=lost]").selectOption("No");
    await page.locator("form button").tap();
  }
  for(const width of [320,3840]){
    await page.setViewportSize({width,height:width===320?640:2160});
    await page.goto("http://game.test/?playtest=town");
    await page.getByText(width===320?"New player · Begin":"Returning player · Begin",{exact:true}).tap();
    const labels=page.locator(".portraits .creed");
    await labels.first().waitFor();
    assert.deepEqual(await labels.evaluateAll(list=>list.map(e=>e.lastElementChild?.textContent)),["Neutral","Evil","Good"]);
    assert.ok(await labels.evaluateAll(list=>list.every(e=>{
      const b=e.lastElementChild!.getBoundingClientRect();
      return b.width>12&&b.left>=0&&b.right<=innerWidth&&b.bottom<=innerHeight;
    })),"Names and alignment words in the first view");
    await page.locator("textarea").fill("Three adventurers");
    await page.getByText("Continue",{exact:true}).tap();
    await page.getByText(width===320?"Evil":"Unsure",{exact:true}).tap();
    await page.locator(".study-task").waitFor();
    assert.equal(await page.locator(".study-task button").evaluate(e=>getComputedStyle(e).whiteSpace),"nowrap");
    if(width===320){
      await page.locator(".destinations").getByText("Pit",{exact:true}).tap();
      await page.locator("#pit-heading.flash").waitFor();
      await page.locator(".destinations").getByText("Town",{exact:true}).tap();
    }
    await page.locator("[data-crew='0']").tap();
    await page.locator("#filed-0.flash").waitFor();
    await page.locator(".destinations").getByText("Town",{exact:true}).tap();
    await feedback();
    await page.locator(".valley .smith").tap();
    await page.locator(".study-task").getByText("Continue",{exact:true}).tap();
    await feedback();
    if(width===320){
      await page.locator(".orders-desk button").filter({hasText:"Rescue · floor"}).first().tap();
      await page.locator(".study-task").getByText("Continue",{exact:true}).tap();
    }
    else await page.getByText("Skip",{exact:true}).tap();
    await feedback();
    const report=JSON.parse(await page.locator("textarea[readonly]").inputValue());
    assert.equal(report.matched,width===320);
    assert.equal(report.rows.length,3);
    assert.equal(report.rows[0].returned,true);
    assert.equal(report.rows[0].otherJumps.includes("pit-heading"),width===320);
    assert.equal(report.rows[1].actions,1);
    assert.ok(report.rows[1].firstActionSeconds<=report.rows[1].seconds);
    assert.equal(report.rows[2].skipped,width!==320);
    assert.equal(report.rows[2].seconds===null,width!==320);
    assert.ok(await storage()===before,"Real browser storage changed during study");
    console.log("Study passed at "+width);
  }
}
