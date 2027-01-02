import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import type {Page} from "playwright-core";

// Use only a disposable browser context. Supply a real, exported late-game town.
export async function matureChecks(page:Page,load:(raw:string)=>Promise<void>,fits:(label:string)=>Promise<void>,file:string){
  const raw=readFileSync(file,"utf8");
  const {town}=JSON.parse(raw);
  const nav=page.locator(".destinations");
  await load(raw);
  for(const e of Object.values<{read:boolean}>(town.endings??{})){
    if(!e.read)await page.locator(".final-page").getByText("Keep playing").click();
  }
  await page.reload();
  await nav.waitFor();
  assert.equal(await page.locator(".final-page").count(),0);
  for(const [width,height] of [[320,640],[390,844],[768,1024],[1366,768],[1920,1080],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    const timings:number[]=[];
    for(const tab of ["Guild","Pit","Journal","Town"]){
      const start=performance.now();
      await nav.getByText(tab,{exact:true}).press("Enter");
      await page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
      timings.push(Math.round(performance.now()-start));
      await fits(tab+" "+width);
      assert.match(await nav.ariaSnapshot(),new RegExp('button "'+tab+'"'));
      if(tab==="Guild"){
        for(const name of ["Roster","Prepare expedition"]){
          await page.locator("#destination-tools").getByText(name,{exact:true}).press("Enter");
          await fits(name+" "+width);
        }
      }
    }
    if(town.masters?.length&&town.overland?.discoveries?.length){
      const start=performance.now();
      await nav.getByText("Journal",{exact:true}).press("Enter");
      await page.locator("#destination-tools").getByText("Records",{exact:true}).press("Enter");
      const records=page.locator("#guild-records:focus");
      await records.waitFor();
      for(const id of ["guild-chronicle","guild-museum","guild-families"]){
        const box=page.locator("#"+id);
        if(!await box.evaluate(el=>(el as HTMLDetailsElement).open))
          await box.locator(":scope > summary").press("Enter");
      }
      await page.locator("#guild-chronicle input").fill("passed the guild seal");
      await page.locator("#guild-chronicle").getByText(/passed the guild seal/).first().waitFor();
      const last=town.overland.discoveries.at(-1);
      await page.locator("#guild-museum summary").filter({hasText:last.place}).first().waitFor();
      await page.locator("#guild-families select").waitFor();
      assert(await page.locator("#guild-records").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await fits("Mature records "+width);
      console.log("Records",width,"open and search ms",Math.round(performance.now()-start));
    }
    if(width===1366){
      await page.emulateMedia({forcedColors:"active",reducedMotion:"reduce"});
      await page.evaluate(()=>{document.documentElement.style.fontSize="200%"});
      await nav.getByText("Guild",{exact:true}).press("Enter");
      await fits("Mature Guild with large type and forced colours");
      await nav.getByText("Town",{exact:true}).press("Enter");
      await fits("Mature Town with large type and forced colours");
      await page.evaluate(()=>{document.documentElement.style.fontSize=""});
      await page.emulateMedia({forcedColors:"none",reducedMotion:"reduce"});
    }
    console.log("Day",town.day,width,"navigation ms",timings);
  }
}

export async function saveFailureCheck(page:Page,load:(raw:string)=>Promise<void>,raw:string){
  await load(raw);
  await page.evaluate(()=>{
    const original=Storage.prototype.setItem;
    Reflect.set(window,"originalWrite",original);
    Storage.prototype.setItem=new Proxy(original,{
      apply(target,store,args){
        if(args[0]==="dpb-slot-1")throw new DOMException("Full","QuotaExceededError");
        return Reflect.apply(target,store,args);
      }
    });
  });
  const day=JSON.parse(raw).town.day;
  await page.locator(".next-day button").first().click();
  const warning=page.getByRole("alert").filter({hasText:"Autosave failed"});
  await warning.waitFor();
  const storedDay=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("dpb-slot-1")!).town.day);
  assert.equal(await storedDay(),day);
  const download=page.waitForEvent("download");
  await warning.getByText("Download current guild").press("Enter");
  const path=await (await download).path();
  assert.equal(JSON.parse(readFileSync(path,"utf8")).town.day,day+1);
  await page.evaluate(()=>{Storage.prototype.setItem=Reflect.get(window,"originalWrite")});
  await warning.getByText("Retry autosave").press("Enter");
  await warning.waitFor({state:"detached"});
  assert.equal(await storedDay(),day+1);
  await page.reload();
  await page.locator(".destinations").waitFor();
  console.log("Blocked autosave preserves the slot and exports the live town");
}
