import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import type {Page} from "playwright-core";

/** Disposable Chromium profile only. Padding keeps the quota scenario independent of campaign balance. */
export async function storageChecks(page:Page,load:(raw:string)=>Promise<void>,fits:(label:string)=>Promise<void>,raw:string){
  const large=JSON.parse(raw);
  large.town.testPadding="s".repeat(3_380_000-raw.length);
  const open=async()=>{
    await page.locator(".menu-burger").click();
    await page.locator(".menu-list").getByText("Save",{exact:true}).click();
  };
  await load(JSON.stringify(large));
  await open();
  const capacity=page.locator(".save-capacity");
  const target=page.locator(".slots .slot").nth(1);
  assert.match(await target.innerText(),/Copy may not fit/);
  for(const [width,height] of [[320,640],[390,844],[768,1024],[1366,768],[1920,1080],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await fits("save capacity "+width);
  }
  const stored=()=>page.evaluate(()=>localStorage.getItem("dpb-slot-1"));
  const before=await stored();
  await target.getByText("Save a copy here").click();
  await page.locator(".confirm-box").getByText("Try copy").click();
  await page.getByRole("dialog",{name:"Menu"}).getByText(/Slot 2 was unchanged/).waitFor();
  assert.ok(await stored()===before,"Failed copy changed the playing slot");
  assert.equal(await page.evaluate(()=>localStorage.getItem("dpb-slot-2")),null);
  const download=page.waitForEvent("download");
  await capacity.getByText("Save to a file").click();
  const path=await (await download).path();
  assert.equal(JSON.parse(readFileSync(path,"utf8")).town.testPadding.length,large.town.testPadding.length);
  await page.locator(".menu-close").click();
  await load(raw);
  await open();
  await target.getByText("Save a copy here").click();
  await capacity.getByText(/Copied day/).waitFor();
  const previous=await page.evaluate(()=>localStorage.getItem("dpb-slot-2"));
  assert.ok(previous);
  await target.getByText("Save a copy here").click();
  await page.locator(".confirm-box").getByText("Cancel").click();
  assert.equal(await page.evaluate(()=>localStorage.getItem("dpb-slot-2")),previous);
  await page.locator(".menu-list").getByText("Load",{exact:true}).click();
  const current=await stored();
  large.town.testPadding="x".repeat(5_500_000);
  await page.locator(".file-btn input").setInputFiles({
    name:"oversized.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(large)),
  });
  await page.locator(".confirm-box").getByText("Load it").click();
  await page.getByRole("dialog",{name:"Menu"}).getByText(/current guild was kept/).waitFor();
  assert.ok(await stored()===current,"Failed import replaced the playing slot");
  await target.getByText("Delete").click();
  await page.locator(".confirm-box").getByText("Delete",{exact:true}).click();
  await target.getByText("Empty").waitFor();
  await page.locator(".menu-close").click();
  console.log("Local quota, export, copy, overwrite cancellation, oversized import and deletion passed");
}
