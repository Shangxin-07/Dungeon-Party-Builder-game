import assert from "node:assert/strict";
import type { Page } from "playwright-core";
import { heroNames } from "../src/content";
import { autoStart, newTown } from "../src/sim/town";
import { exportSave } from "../src/sim/save";
import { ix } from "../src/ui/game";

export async function decisionChecks(page:Page,load:(raw:string)=>Promise<void>){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  const [a,b,c,d]=t.roster;
  assert.ok(a&&b&&c&&d);
  a.alignment="neutral";
  t.stories={threads:[
    {who:a.id,name:a.name,key:"debt",stage:"offer"},
    {who:b.id,name:b.name,key:"farm",stage:"found"}
  ]};
  c.raiseAsk={amount:2,day:t.day,waited:ix.lib.town.raises.patienceDays-1};
  b.raiseAsk={amount:1,day:t.day,waited:0};
  d.alignment="good";
  t.records[d.id]!.reflection={toward:"neutral",reasons:["First","Second","Third"].map(why=>({day:t.day,why}))};
  const save=exportSave(t,new Date(0));
  const box=page.getByRole("dialog",{name:"Guild inbox"});
  const row=(title:string)=>box.locator(".mail-row").filter({hasText:title});
  const receipt=box.locator(".letter-receipt:visible").first();
  const fits=async()=>assert.deepEqual(await box.locator(".personal-letter,.letter-actions,.story-choices,button").evaluateAll(els=>
    els.filter(el=>el.scrollWidth>el.clientWidth+1).map(e=>e.className)),[]);
  for(const [width,height] of [[320,640],[390,844],[1366,768],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await load(save);
    await page.locator(".next-day").getByText("Next day",{exact:true}).click();
    const confirm=page.getByRole("alertdialog");
    assert.match(await confirm.innerText(),/refusing the raise/);
    await confirm.getByText("Stay here").click();
    await page.locator(".orders-desk button").filter({hasText:"Decisions ("}).click();
    await box.getByText("Pay reviews · 2 waiting").click();
    assert.equal(await box.locator(".mail-row").count(),2);
    await row("A word about pay").first().click();
    await fits();
    await box.getByText("Grant raise").click();
    assert.match(await receipt.innerText(),/Granted a raise of 2/);
    await page.keyboard.press("Escape");
    await row("The wax seal").click();
    await box.locator(".story-route summary").first().click();
    await fits();
    await box.getByText("Balance the books",{exact:true}).click();
    assert.match(await receipt.innerText(),/Balance the books.*floor 3/);
    await page.keyboard.press("Escape");
    await row("Winter wheat").click();
    await fits();
    await box.getByText("Save seed for home").click();
    assert.match(await receipt.innerText(),/\+2 END/);
    await page.keyboard.press("Escape");
    await row("Reconsider alignment").click();
    await fits();
    await box.getByText("Become Neutral",{exact:true}).click();
    await receipt.waitFor();
    await page.reload();
    await page.locator(".orders-desk button").filter({hasText:"Decisions ("}).click();
    assert.equal(await row("A word about pay").count(),1);
    await box.getByText("Archive",{exact:true}).click();
    await box.locator("summary").filter({hasText:"Winter wheat"}).click();
    assert.match(await receipt.innerText(),/\+2 END/);
    console.log("Inline story, pay, deadline, alignment and archive passed",width);
  }
}
