import assert from "node:assert/strict";
import {isDeepStrictEqual} from "node:util";
import type {Browser,Route} from "playwright-core";
import {campaignNames} from "../src/content/names";
import {exportSave,importSave} from "../src/sim/save";
import {rest} from "../src/sim/town";
import {ix} from "../src/ui/game";
import {preserveMail} from "../src/ui/tutorial/mail";
import {timeFixture} from "./timeFixture";

// Separate browser contexts prevent fixture migration from touching any other slots.
export async function timeBrowser(browser:Browser,serve:(route:Route)=>Promise<void>){
  for(const way of ["mended","bound"] as const){
    const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:"reduce"});
    try{
      await page.route("**/*",serve);
      const raw=exportSave(timeFixture(way),new Date(0));
      const start=importSave(ix,raw);
      const expected=preserveMail(ix,start,rest(ix,start,campaignNames));
      const read=()=>page.evaluate(()=>new Promise<string>((resolve,reject)=>{
        const req=indexedDB.open("dpb-campaigns");
        req.onerror=()=>reject(req.error);
        req.onsuccess=()=>{
          const get=req.result.transaction("slots").objectStore("slots").get(1);
          get.onsuccess=()=>resolve(get.result);
          get.onerror=()=>reject(get.error);
          req.result.close();
        };
      }));
      await page.goto("http://game.test/?playtest=town");
      await page.evaluate(data=>localStorage.setItem("dpb-slot-1",data),raw);
      await page.goto("http://game.test/");
      await page.getByRole("button",{name:"Advance time",exact:true}).click();
      const dialog=page.getByRole("alertdialog",{name:"Advance time"});
      const stops=dialog.getByText("When to stop",{exact:true});
      await stops.click();
      const settings=dialog.locator("details[open]");
      assert.equal(await settings.getByRole("button").count(),2);
      assert.ok(await settings.locator("button,label").evaluateAll(items=>items.every(e=>e.getBoundingClientRect().height>=44)));
      assert.ok(await settings.getByRole("checkbox").evaluateAll(items=>items.length>0&&items.every(e=>{
        const r=e.getBoundingClientRect();
        return r.width>=32&&r.height>=32;
      })));
      await stops.click();
      // Interrupt on the first rendered morning without relying on runner speed.
      const timing=await dialog.evaluate((el,day)=>new Promise<number[]>((resolve,reject)=>{
        const begin=performance.now();
        let stopped=0,report=0;
        const timer=setTimeout(()=>{observer.disconnect();reject(new Error(el.textContent??"No progress"));},10000);
        const observer=new MutationObserver(()=>{
          const text=el.textContent??"";
          if(!stopped&&text.includes("Day "+day+" ·")){
            stopped=performance.now();
            el.querySelector<HTMLButtonElement>("button")!.click();
          }
          if(!report&&text.includes("Stopped by you."))report=performance.now();
          if(report&&text.includes("Saved in slot 1.")){
            clearTimeout(timer);
            observer.disconnect();
            resolve([stopped-begin,report-stopped,performance.now()-report].map(Math.round));
          }
        });
        observer.observe(el,{subtree:true,childList:true,characterData:true});
        Array.from(el.querySelectorAll("button")).find(b=>b.textContent==="One week")!.click();
      }),expected.day);
      await page.reload();
      await page.locator(".destinations").waitFor();
      const saved=await read();
      assert.ok(isDeepStrictEqual(JSON.parse(saved).town,JSON.parse(exportSave(expected,new Date(0))).town),
        "Autosave differed from one ordinary day after "+way);
      await page.locator(".menu-burger").click();
      await page.locator(".menu-list").getByText("Load",{exact:true}).click();
      const points=page.locator(".recovery").first();
      await points.locator("summary").click();
      await points.locator(".recovery-row").first().getByText("Restore",{exact:true}).click();
      await page.locator(".confirm-box").getByText("Restore slot 1",{exact:true}).click();
      await page.locator(".menu-close").waitFor({state:"detached"});
      await page.reload();
      await page.locator(".destinations").waitFor();
      assert.ok(isDeepStrictEqual(JSON.parse(await read()).town,JSON.parse(raw).town),"Recovery changed "+way);
      // Lose one live-slot transaction. The failed run must leave the old
      // snapshot intact, with a usable retry after dismissing the report.
      if(way==="mended"){
        await page.evaluate(()=>{
          const original=IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put=new Proxy(original,{apply(target,table,args){
            const result=Reflect.apply(target,table,args);
            if(table.name==="slots"&&args[1]===1){
              IDBObjectStore.prototype.put=original;
              table.transaction.abort();
            }
            return result;
          }});
        });
        await page.getByRole("button",{name:"Advance time",exact:true}).click();
        await dialog.getByText("One week",{exact:true}).click();
        await dialog.getByText(/Autosave failed/).waitFor();
        assert.ok(isDeepStrictEqual(JSON.parse(await read()).town,JSON.parse(raw).town));
        await dialog.getByText("Close",{exact:true}).click();
        await page.getByText("Retry autosave",{exact:true}).click();
        await page.getByText("Retry autosave",{exact:true}).waitFor({state:"detached"});
        assert.ok(JSON.parse(await read()).town.day>start.day);
      }
      console.log("Time check",way,"first morning / stop / autosave (ms)",timing,"bytes",Buffer.byteLength(saved));
    }finally{await page.close();}
  }
}
