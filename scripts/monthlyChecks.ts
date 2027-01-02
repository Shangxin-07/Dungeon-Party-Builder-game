/** M15.11–15. Exercise the production trial through its controls in fresh profiles. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {resolve,sep} from "node:path";
import {chromium,type Browser,type Locator,type Page} from "playwright-core";

const root=resolve("dist");

// Capture the real daily town and recovery points created by the daily app.
function dailySaves(page:Page){
  return page.evaluate(()=>new Promise<string>((done,reject)=>{
    const open=indexedDB.open("dpb-campaigns");
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      const tx=db.transaction(["slots","recovery"]);
      const slots=tx.objectStore("slots").getAll();
      const recovery=tx.objectStore("recovery").getAll();
      tx.onabort=()=>reject(tx.error);
      tx.oncomplete=()=>done(JSON.stringify([slots.result,recovery.result,
        localStorage.getItem("dpb-active-slot"),localStorage.getItem("dpb-slot-3")]));
      db.close();
    };
  }));
}

// Download an answered decision, try a truncated copy, then restore the real
// file over the settled month. Replaying the answer must yield the same books.
async function restoreDecision(page:Page,answered:string){
  const download=page.waitForEvent("download");
  await page.getByRole("button",{name:"Download trial",exact:true}).click();
  const file=await download;
  const buffer=await readFile(await file.path());
  assert.ok(buffer.toString()===answered,"Download differs from the answered checkpoint");
  const input=page.getByLabel("Load trial");
  const upload={name:file.suggestedFilename(),mimeType:"application/json",buffer};
  await input.setInputFiles({...upload,buffer:buffer.subarray(0,buffer.length-1)});
  await page.getByRole("alert").filter({hasText:/invalid JSON/}).waitFor();
  assert.ok(await read(page)===answered,"Failed import overwrote the decision");
  const incomplete=JSON.parse(answered);
  delete incomplete.guild.town.roster[0].classId;
  await input.setInputFiles({...upload,buffer:Buffer.from(JSON.stringify(incomplete))});
  await page.getByRole("alert").filter({hasText:/inconsistent/}).waitFor();
  assert.ok(await read(page)===answered,"Incomplete hero overwrote the trial");

  const resume=page.getByRole("button",{name:"Resume month",exact:true});
  await resume.click();
  await page.locator(".month-report").waitFor();
  const settlement=await read(page);
  const confirmation=page.waitForEvent("dialog");
  const loading=input.setInputFiles(upload);
  const prompt=await confirmation;
  assert.match(prompt.message(),/Replace the monthly trial/);
  await prompt.accept();
  await loading;
  await resume.waitFor();
  assert.ok(await read(page)===answered,"Import failed to restore the decision");
  return settlement;
}

const read=(page:Page)=>page.evaluate(()=>localStorage.getItem("dpb-monthly-trial"));

async function check(browser:Browser,width:number,height:number,reload:boolean,escort:boolean){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:"reduce"});
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  try{
    await page.route("**/*",route=>{
      const url=new URL(route.request().url());
      const path=resolve(root,"."+(url.pathname==="/"?"/index.html":url.pathname));
      return url.host==="game.test"&&path.startsWith(root+sep)?route.fulfill({path}):route.abort();
    });
    const button=(name:string)=>page.getByRole("button",{name,exact:true});
    const trial=page.locator(".monthly-trial");
    const emergency=page.locator(".month-emergency");
    const report=page.locator(".month-report");
    const fits=async(label:string)=>{
      const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll(
        ".monthly-trial, .monthly-trial section, .monthly-trial button, .month-emergency, .month-report"
      )].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+1).map(e=>e.className||e.tagName));
      assert.deepEqual(overflow,[],label+" overflow at "+width);
    };
    const checkpoint=async(marker:Locator,label:string)=>{
      await marker.waitFor();
      const saved=await read(page);
      assert(saved,"Missing checkpoint at "+label);
      await fits(label);
      if(reload){
        const text=await marker.innerText();
        await page.reload();
        await marker.waitFor();
        assert.equal(await marker.innerText(),text,label+" changed on reload");
        assert.ok(await read(page)===saved,label+" rewrote its checkpoint on reload");
      }
      return saved;
    };

    await page.goto("http://game.test/");
    await page.waitForFunction(()=>localStorage.getItem("dpb-active-slot")==="1");
    await button("Menu").click();
    // A leftover local save in an unused slot would be migrated if the trial
    // accidentally used the daily startup path.
    await page.evaluate(()=>localStorage.setItem("dpb-slot-3","daily sentinel"));
    const daily=await dailySaves(page);
    assert.equal(await read(page),null);
    await page.getByRole("link",{name:"Monthly trial",exact:true}).click();
    await page.waitForURL("**/?playtest=monthly");
    await button("Start monthly trial").click();
    await button("Next month").waitFor();
    const month=trial.locator("h1");
    assert.match(await month.innerText(),/January/);
    await fits("planning");
    const orders=page.getByRole("combobox");
    if(escort){
      await orders.nth(2).selectOption("escort");
      assert(await button("Next month").isDisabled());
      await orders.nth(3).selectOption("escort");
      assert.match(await trial.innerText(),/48 gold before shares, due 28 Feb/);
    }

    await button("Next month").click();
    await checkpoint(emergency,"urgent decision");
    await emergency.getByRole("button",{name:/Grant one day/}).click();
    const answered=await checkpoint(button("Resume month"),"answered decision");
    const first=escort&&reload?await restoreDecision(page,answered):undefined;
    await button("Resume month").click();
    const january=await checkpoint(report,"monthly report");
    if(first!==undefined)assert.ok(january===first,"Reimport changed January settlement");
    const account=await report.innerText();
    for(const line of [/opening/i,/wages/i,/closing/i])assert.match(account,line);
    await button("Plan next month").click();
    let end=await checkpoint(button("Next month"),"next planning screen");
    assert.match(await month.innerText(),/February/);
    assert.equal(JSON.parse(end).guild.town.day,32);
    assert.equal(await report.count(),0);
    assert.equal(await emergency.count(),0);
    if(escort){
      assert.equal(await orders.count(),2);
      assert.equal(await trial.getByText(/On escort until 28 Feb/).count(),2);
      assert.equal(JSON.parse(end).guild.town.gold,108);
      await button("Next month").click();
      await checkpoint(emergency,"raid");
      await emergency.getByRole("button",{name:/Brace the stores/}).click();
      await checkpoint(button("Resume month"),"braced raid");
      await button("Resume month").click();
      await checkpoint(report,"return report");
      assert.match(await report.innerText(),/\+48 fee · −10 shares/);
      assert.match(await report.innerText(),/158 gold · 4 provisions · 2 timber/);
      await button("Plan next month").click();
      end=await checkpoint(button("Next month"),"escort home");
      assert.match(await month.innerText(),/March/);
      assert.equal(await orders.count(),4);
      const {guild,turn}=JSON.parse(end);
      assert.equal(guild.town.day,60);
      assert.equal(guild.town.gold,158);
      assert.equal(turn.road,undefined);
      assert.equal(turn.reports.length,2);
    }
    assert.ok(await dailySaves(page)===daily,"Monthly play changed daily storage");
    assert.deepEqual(errors,[]);
    console.log("Monthly trial passed",width,escort?"escort":"town",reload?"with reloads":"uninterrupted");
    return end;
  }finally{await page.close();}
}

const browser=await chromium.launch(process.env.CHROME_PATH?
  {executablePath:process.env.CHROME_PATH}:{channel:"chrome"});
try{
  for(const escort of [false,true]){
    const control=await check(browser,1366,768,false,escort);
    for(const [width,height] of [[320,640],[390,844],[768,1024],[1366,768],[1920,1080],[3840,2160]] as const){
      const resumed=await check(browser,width,height,true,escort);
      assert.ok(resumed===control,"Checkpoint differs from uninterrupted play at "+width);
    }
  }
}finally{await browser.close();}
