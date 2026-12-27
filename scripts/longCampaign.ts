/** Opt-in long test. Always run against a disposable browser origin. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve,sep} from "node:path";
import {isDeepStrictEqual} from "node:util";
import {chromium} from "playwright-core";
import {importSave} from "../src/sim/save";
import {unpackTrip} from "../src/sim/replayArchive";
import {ix} from "../src/ui/game";

const supplied=process.argv[2];
const dir=supplied??mkdtempSync(join(tmpdir(),"dpb-campaign-"));
function read(day:number){
  const file=readFileSync(join(dir,"day-"+day+".json"),"utf8");
  const town=importSave(ix,file);
  assert.equal(town.day,day);
  for(const entry of town.replayArchive??[])unpackTrip(entry.report);
  return file;
}

async function checkBrowser(){
  const browser=await chromium.launch(process.env.CHROME_PATH?
    {executablePath:process.env.CHROME_PATH}:{channel:"chrome"});
  try{
    const page=await browser.newPage({viewport:{width:1366,height:768},hasTouch:true,reducedMotion:"reduce"});
    const errors:string[]=[];
    page.on("pageerror",error=>errors.push(error.message));
    const url="https://game.test/";
    const root=resolve("dist");
    await page.route("**/*",route=>{
      const request=new URL(route.request().url());
      const path=resolve(root,"."+(request.pathname==="/"?"/index.html":request.pathname));
      return request.host==="game.test" && path.startsWith(root+sep)?route.fulfill({path}):route.abort();
    });

    // The simulation has no inbox interactions. Include a named, answered
    // letter in these independent UI fixtures and acknowledge ending overlays.
    function fixture(day:number){
      const file=JSON.parse(read(day));
      const t=file.town;
      for(const ending of Object.values<{read:boolean}>(t.endings??{}))ending.read=true;
      const h=t.roster[0];
      t.advisor.archive=[{id:"recovery-"+day,day,name:h.name,senderId:h.id,
        title:"The old watch",text:"Will you keep my place?",reply:"The chair is yours."}];
      return JSON.stringify(file);
    }
    const files=[481,701,901,1001].map(fixture);
    const first=files[0]!,last=files[3]!;
    await page.goto(url+"?playtest=town");
    await page.evaluate(raw=>localStorage.setItem("dpb-slot-1",raw),first);
    await page.goto(url);
    const open=async(section="Load")=>{
      await page.locator(".menu-burger").click();
      await page.locator(".menu-list").getByText(section,{exact:true}).click();
      await page.locator(".slot.playing").waitFor();
    };
    const confirm=(label:string)=>page.locator(".confirm-box").getByText(label,{exact:true}).click();
    const close=()=>page.locator(".menu-close").click();
    const copy=async(n:number)=>{
      await open("Save");
      await page.locator(".slots .slot").nth(n-1).getByText("Save a copy here").click();
      await page.getByText(/Copied day/).waitFor();
      await close();
    };
    const upload=async(raw:string)=>{
      await open();
      await page.locator(".file-btn input").setInputFiles({name:"campaign.json",mimeType:"application/json",buffer:Buffer.from(raw)});
      await confirm("Load it");
      await page.locator(".menu-close").waitFor({state:"detached"});
    };
    const verify=async(expected:string)=>{
      await open("Save");
      const event=page.waitForEvent("download");
      await page.locator(".save-capacity").getByText("Save to a file").click();
      const actual=readFileSync(await (await event).path(),"utf8");
      const before=importSave(ix,expected),after=importSave(ix,actual);
      assert.ok(isDeepStrictEqual(before,after),"Restored guild differs on day "+before.day);
      assert.equal(after.lastTrip,after.trips.at(-1));
      await close();
    };
    await copy(2);
    for(const raw of files.slice(1))await upload(raw);
    await copy(3);
    await page.reload();
    await verify(last);
    await open();
    const history=page.locator(".recovery").first();
    const rows=history.locator(".recovery-row");
    const show=async()=>{
      await history.locator("summary").click();
      await rows.first().waitFor();
    };
    await show();
    assert.deepEqual((await rows.locator("strong").allTextContents()).map(s=>parseInt(s.slice(4))),[901,701,481]);
    for(const [width,height] of [[320,640],[390,844],[768,1024],[1366,768],[1920,1080],[3840,2160]] as const){
      await page.setViewportSize({width,height});
      assert.ok(await page.evaluate(()=>[document.documentElement,...document.querySelectorAll(".menu-body,.recovery,.slot")]
        .every(el=>el.scrollWidth<=el.clientWidth+1)),"Overflow at "+width);
    }
    const restore=async(index:number)=>{
      await rows.nth(index).getByRole("button",{name:"Restore",exact:true}).click();
      await confirm("Restore slot 1");
      await page.locator(".destinations").waitFor();
      await page.locator(".menu-close").waitFor({state:"detached"});
    };
    await restore(1);
    await verify(files[1]!);
    await open();
    await show();
    await restore(0);
    await verify(last);
    console.log("Three slots, six widths, day 701 rollback and undo passed");

    // Lose the live record and cursor. One bad backup must not hide the
    // remaining good ones or cause startup to autosave a fresh camp.
    await page.evaluate(()=>new Promise<void>((done,fail)=>{
      const req=indexedDB.open("dpb-campaigns");
      req.onsuccess=()=>{
        const tx=req.result.transaction(["slots","recovery"],"readwrite");
        tx.objectStore("slots").delete(1);
        const history=tx.objectStore("recovery");
        history.delete(1);
        const rows=history.openCursor(IDBKeyRange.bound([1,0],[1,2]));
        rows.onsuccess=()=>{
          const c=rows.result;
          if(!c)return;
          if(JSON.parse(c.value.raw).town.day===901)c.update({...c.value,raw:"broken"});
          c.continue();
        };
        tx.oncomplete=()=>done();
        tx.onabort=()=>fail(tx.error);
        req.result.close();
      };
      req.onerror=()=>fail(req.error);
    }));
    await page.reload();
    await page.locator("#save-problem-heading").waitFor();
    await show();
    await rows.getByText("Cannot restore this version").waitFor();
    await rows.filter({hasText:"Day 1001"}).getByRole("button",{name:"Restore",exact:true}).click();
    await confirm("Restore slot 1");
    await page.locator(".destinations").waitFor();
    await verify(last);
    await upload(files[1]!);
    await open();
    await show();
    assert.match(await rows.first().innerText(),/Day 1001/);
    await restore(0);
    await page.reload();
    await verify(last);
    for(const [n,file] of [[2,first],[3,last]] as const){
      await open();
      await page.locator(".slots .slot").nth(n-1).getByText("Play",{exact:true}).click();
      await page.waitForFunction(n=>localStorage.getItem("dpb-active-slot")===String(n),n);
      await page.reload();
      await verify(file);
    }
    assert.deepEqual(errors,[]);
    console.log("Missing primary, broken backup, recovery history repair and slot isolation passed");
  }finally{await browser.close();}
}

try{
  if(!supplied){
    const policy=["--import","tsx","scripts/days.ts","--campaign","--progress","--gate-opening","--parties",
      "--policy","push","--build","--investigate","--follow-clues","--first-stone","--maintain","--review",
      "--expansion","--through","--seed","7","--crew-size","8","--days","1000"];
    execFileSync(process.execPath,[...policy,"--stress-dir",dir],{stdio:"inherit"});
    execFileSync(process.execPath,[...policy,"--save-review",join(dir,"control.json")],{stdio:"inherit"});
  }
  const control=readFileSync(join(dir,"control.json"),"utf8");
  assert.ok(read(1001)===control,"The extra reloads changed the final campaign");
  console.log("Day 1001 matches the control byte for byte");
  await checkBrowser();
}finally{
  if(!supplied)rmSync(dir,{recursive:true,force:true});
}
