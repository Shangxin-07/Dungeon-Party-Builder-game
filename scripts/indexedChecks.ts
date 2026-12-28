import assert from "node:assert/strict";
import type {Page} from "playwright-core";

/** Disposable origin. Run before the local fallback fixtures. */
export async function indexedChecks(page:Page,raw:string){
  const url="http://game.test/";
  await page.goto(url+"?playtest=town");
  // M3 stored an unwrapped town. Exercise that path with a different active slot.
  await page.evaluate(raw=>{
    localStorage.setItem("dpb-town",JSON.stringify(JSON.parse(raw).town));
    localStorage.setItem("dpb-slot-3",raw);
    localStorage.setItem("dpb-active-slot","3");
  },raw);
  await page.goto(url);
  await page.locator(".destinations").waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem("dpb-town")),null);
  await page.locator(".menu-burger").click();
  await page.locator(".menu-list").getByText("Save",{exact:true}).click();
  assert.match(await page.locator(".slot.playing").innerText(),/Slot 3/);
  assert.match(await page.locator(".slots .slot").first().innerText(),/Day /);
  await page.goto(url+"?playtest=town");
  await page.evaluate(()=>new Promise<void>((resolve,reject)=>{
    localStorage.clear();
    const req=indexedDB.deleteDatabase("dpb-campaigns");
    req.onsuccess=()=>resolve();
    req.onerror=req.onblocked=()=>reject(new Error("Fixture cleanup blocked"));
  }));
  const large=JSON.parse(raw);
  large.town.testPadding="x".repeat(3_380_000-raw.length);
  const source=JSON.stringify(large);
  await page.evaluate(raw=>{
    localStorage.setItem("dpb-slot-1",raw);
    localStorage.setItem("dpb-slot-2","damaged");
    sessionStorage.setItem("interrupt","yes");
  },source);
  await page.addInitScript(()=>{
    if(sessionStorage.getItem("interrupt")){
      const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=new Proxy(put,{apply(target,store,args){
        const result=Reflect.apply(target,store,args);
        if(args[1]===2)store.transaction.abort();
        return result;
      }});
    }
  });
  await page.goto(url);
  await page.getByText("Could not open saved guilds").waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem("dpb-slot-2")),"damaged");
  await page.evaluate(()=>sessionStorage.removeItem("interrupt"));
  await page.getByText("Retry",{exact:true}).click();
  await page.locator(".destinations").waitFor();
  const read=(n:number)=>page.evaluate(n=>new Promise<string|null>((resolve,reject)=>{
    const open=indexedDB.open("dpb-campaigns");
    open.onsuccess=()=>{
      const db=open.result;
      const get=db.transaction("slots").objectStore("slots").get(n);
      get.onsuccess=()=>resolve(get.result);
      get.onerror=()=>reject(get.error);
      db.close();
    };
  }),n);
  assert.ok(await read(1)===source,"The migration changed the original export");
  assert.equal(await read(2),"damaged");
  assert.equal(await page.evaluate(()=>localStorage.getItem("dpb-slot-1")),null);
  await page.locator(".menu-burger").click();
  await page.locator(".menu-list").getByText("Save",{exact:true}).click();
  await page.getByText("Campaigns saved in browser storage").waitFor();
  await page.getByText("Save a copy here").click();
  await page.getByText(/Copied day/).waitFor();
  assert.equal(JSON.parse((await read(3))!).town.testPadding.length,large.town.testPadding.length);
  await page.locator(".menu-close").click();
  await page.locator(".next-day button").first().click();
  await page.waitForFunction(day=>new Promise<boolean>(resolve=>{
    const req=indexedDB.open("dpb-campaigns");
    req.onsuccess=()=>{
      const read=req.result.transaction("slots").objectStore("slots").get(1);
      read.onsuccess=()=>resolve(JSON.parse(read.result).town.day===day);
      req.result.close();
    };
  }),large.town.day+1);
  await page.reload();
  await page.locator(".destinations").waitFor();
  assert.equal(JSON.parse((await read(1))!).town.day,large.town.day+1);
  // An old tab can also leave a local copy behind. It must never take over a
  // database record, including after the player deliberately deletes that record.
  await page.evaluate(raw=>localStorage.setItem("dpb-slot-3",raw),raw);
  await page.reload();
  await page.locator(".menu-burger").click();
  await page.locator(".menu-list").getByText("Load",{exact:true}).click();
  await page.getByText("Download local copy").waitFor();
  assert.ok((await read(3))!.length>3_000_000);
  const third=page.locator(".slots .slot").nth(2);
  await third.getByText("Delete",{exact:true}).click();
  await page.locator(".confirm-box").getByText("Delete",{exact:true}).click();
  await third.getByText("Empty").waitFor();
  await page.reload();
  await page.locator(".destinations").waitFor();
  assert.equal(await read(3),null);
  assert.ok(await page.evaluate(()=>localStorage.getItem("dpb-slot-3"))===raw);
  // Simulate another tab committing a different version between load and autosave.
  await page.evaluate(raw=>new Promise<void>((resolve,reject)=>{
    const open=indexedDB.open("dpb-campaigns");
    open.onsuccess=()=>{
      const tx=open.result.transaction("slots","readwrite");
      tx.objectStore("slots").put(raw,1);
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error);
      open.result.close();
    };
  }),raw);
  await page.locator(".next-day button").first().click();
  await page.getByText(/Another tab changed this slot/).waitFor();
  assert.ok(await read(1)===raw,"Stale tab replaced the newer save");
  await page.addInitScript(()=>Object.defineProperty(window,"indexedDB",{value:undefined}));
  await page.reload();
  await page.getByText("Could not open saved guilds").waitFor();
  await page.evaluate(()=>localStorage.clear());
  console.log("IndexedDB legacy upgrade, active slot, competing write, interruption, recovery, damaged slot, large copy, autosave, reload and blocked database passed");
}
