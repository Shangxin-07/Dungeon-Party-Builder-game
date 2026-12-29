import {datedDay} from "../src/sim/town/year";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import type {Page} from "playwright-core";

/** Disposable origin only. Start with the database layout shipped in M13.10. */
export async function recoveryChecks(page:Page,raw:string){
  const viewport=page.viewportSize();
  const url="http://game.test/";
  await page.goto(url+"?playtest=town");
  await page.evaluate(raw=>new Promise<void>((resolve,reject)=>{
    const req=indexedDB.open("dpb-campaigns",1);
    req.onupgradeneeded=()=>req.result.createObjectStore("slots").put(raw,1);
    req.onsuccess=()=>{req.result.close();resolve();};
    req.onerror=()=>reject(req.error);
  }),raw);
  await page.goto(url);
  const day=JSON.parse(raw).town.day;
  const menu=async()=>{
    await page.locator(".menu-burger").click();
    await page.locator(".menu-list").getByText("Load",{exact:true}).click();
  };
  const confirm=async(label:string)=>page.locator(".confirm-box").getByText(label,{exact:true}).click();
  const points=page.locator(".recovery").first();
  const rows=points.locator(".recovery-row");
  const latest=rows.first();
  const show=async()=>{
    await points.locator("summary").click();
    await latest.waitFor();
  };
  const importFile=async(buffer:Buffer)=>{
    await page.locator(".file-btn input").setInputFiles({name:"backup.json",mimeType:"application/json",buffer});
    await confirm("Load it");
    await page.locator(".menu-close").waitFor({state:"detached"});
  };
  const next=async()=>page.locator(".next-day button").first().click();
  await next();
  await menu();
  await show();
  assert.match(await latest.innerText(),/End of day/);
  const download=page.waitForEvent("download");
  await latest.getByText("Download").click();
  const backup=readFileSync(await (await download).path());
  assert.ok(backup.toString()===raw);
  for(const offset of [10,20,30]){
    const data=JSON.parse(raw);
    data.town.day=day+offset;
    await importFile(Buffer.from(JSON.stringify(data)));
    await menu();
  }
  await show();
  assert.deepEqual(await rows.locator("strong").allTextContents().then(all=>all.map(s=>parseInt(s.slice(4)))),[day+20,day+10,day+1]);
  for(const [width,height] of [[320,640],[390,844],[768,1024],[1366,768],[1920,1080],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    assert.ok(await points.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"Recovery overflow at "+width);
  }
  await latest.getByText("Restore").click();
  await confirm("Cancel");
  const current=page.locator(".slot.playing");
  assert.match(await current.innerText(),new RegExp("Day "+(day+30)));
  // Inject quota refusal after both writes have been issued, before commit.
  await page.evaluate(()=>{
    const original=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=new Proxy(original,{apply(target,table,args){
      const result=Reflect.apply(target,table,args);
      if(table.name==="recovery" && typeof args[1]==="number"){
        Object.defineProperty(table.transaction,"error",{value:new DOMException("Full","QuotaExceededError")});
        table.transaction.abort();
      }
      return result;
    }});
  });
  await latest.getByText("Restore").click();
  await confirm("Restore slot 1");
  await page.locator(".menu-body").getByText(/current guild was kept/).waitFor();
  await page.locator(".menu-close").click();
  await next();
  await page.getByText(/Low storage prevented/).waitFor();
  await page.reload();
  await menu();
  assert.match(await current.innerText(),new RegExp("Day "+(day+31)));
  await show();
  assert.match(await latest.innerText(),new RegExp("Day "+(day+20)));
  await latest.getByText("Restore").click();
  await confirm("Restore slot 1");
  await page.locator(".menu-close").waitFor({state:"detached"});
  await menu();
  await show();
  assert.match(await latest.innerText(),/Before restore/);
  assert.match(await latest.innerText(),new RegExp("Day "+(day+31)));
  await importFile(backup);
  await menu();
  assert.match(await current.innerText(),new RegExp(datedDay(day)+","));
  await page.evaluate(()=>new Promise<void>((resolve,reject)=>{
    const req=indexedDB.open("dpb-campaigns");
    req.onsuccess=()=>{
      const tx=req.result.transaction("slots","readwrite");
      tx.objectStore("slots").put("broken",1);
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error);
      req.result.close();
    };
  }));
  await page.reload();
  await page.locator("#save-problem-heading").waitFor();
  await show();
  await latest.getByText("Restore").click();
  await confirm("Restore slot 1");
  await page.locator(".destinations").waitFor();
  await menu();
  assert.match(await current.innerText(),new RegExp("Day "+(day+20)));
  // A surviving snapshot alone must keep the slot out of new-game startup.
  await show();
  const survivor=await latest.locator("strong").innerText();
  await page.evaluate(()=>new Promise<void>((resolve,reject)=>{
    const req=indexedDB.open("dpb-campaigns");
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const tx=req.result.transaction(["slots","recovery"],"readwrite");
      tx.objectStore("slots").delete(1);
      tx.objectStore("recovery").delete(1);
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error);
      req.result.close();
    };
  }));
  await page.reload();
  await page.locator("#save-problem-heading").waitFor();
  await show();
  assert.equal(await latest.locator("strong").innerText(),survivor);
  await page.goto(url+"?playtest=town");
  await page.evaluate(()=>new Promise<void>((resolve,reject)=>{
    localStorage.clear();
    const req=indexedDB.deleteDatabase("dpb-campaigns");
    req.onsuccess=()=>resolve();
    req.onerror=req.onblocked=()=>reject(new Error("Recovery fixture cleanup blocked"));
  }));
  if(viewport)await page.setViewportSize(viewport);
  console.log("Daily snapshots, rollover, export/import, quota rollback, undo and damaged save recovery passed");
}
