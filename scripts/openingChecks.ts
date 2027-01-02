import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {openings} from "../src/sim/town/openings";

export async function openingChecks(page:Page,loadTown:(raw:string)=>Promise<void>,fits:(label:string)=>Promise<void>,save:string){
  // Only the isolated, local-storage browser profile supplied by layout.ts.
  await page.setViewportSize({width:320,height:640});
  await loadTown(save);
  assert.equal(await page.evaluate(()=>localStorage.getItem("dpb-slot-3")),null);
  await page.locator(".menu-burger").click();
  await page.locator(".menu-list").getByText("Load",{exact:true}).click();
  const pick=page.getByLabel("Campaign opening");
  const slot=page.locator(".slots .slot").nth(2);
  assert.equal(await pick.inputValue(),"camp");
  assert.ok(await pick.evaluate(e=>e.clientHeight>=42&&e.scrollWidth<=e.clientWidth+1));
  for(const [key,option] of Object.entries(openings)){
    await pick.selectOption(key);
    await slot.getByRole("button",{name:key==="camp"?"Start a guild here":"Start "+option.title,exact:true}).waitFor();
    await fits("Campaign opening "+key);
  }
  const original=await page.evaluate(()=>localStorage.getItem("dpb-slot-1"));
  await pick.selectOption("peace");
  await slot.getByRole("button",{name:"Start The Long Peace",exact:true}).press("Enter");
  await page.waitForFunction(()=>localStorage.getItem("dpb-active-slot")==="3");
  await page.getByRole("button",{name:/Choose a permanent legacy/}).first().click();
  const panel=page.locator("#after-stone");
  await panel.getByRole("button",{name:"Lantern Row",exact:true}).press("Enter");
  await page.getByRole("alertdialog").getByText("Choose legacy",{exact:true}).press("Enter");
  await panel.getByRole("button",{name:/Begin A living from the town/}).press("Enter");
  await panel.getByText(/0 \/ 14 working days/).waitFor();
  await fits("Inherited legacy at 320");
  assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  const end=panel.getByRole("button",{name:"Take town contract"});
  const review=panel.getByRole("button",{name:/Review retirement/});
  assert.ok((await review.boundingBox())!.y>=(await end.boundingBox())!.y+(await end.boundingBox())!.height+4);
  await panel.getByText(/Review succession and endings/).click();
  await page.locator("#guild-master[open]").waitFor();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem("dpb-slot-3")??"null")?.town?.afterStone?.endeavour);
  assert.equal(await page.evaluate(()=>localStorage.getItem("dpb-slot-1")),original);
  await loadTown(save);
  await page.evaluate(()=>localStorage.removeItem("dpb-slot-3"));
  console.log("All opening choices, new slot, legacy, optional goal and handover link passed");
}
