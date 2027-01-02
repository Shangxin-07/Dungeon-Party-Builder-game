/** M15.5. Measure a request for One month and the same nights via Next day.
 * Run after npm run build. Each branch starts in a new browser context. */
import assert from "node:assert/strict";
import {resolve,sep} from "node:path";
import {isDeepStrictEqual} from "node:util";
import {chromium,type Browser,type Locator,type Page} from "playwright-core";
import {exportSave} from "../src/sim/save";
import {daysToNextMonth} from "../src/sim/town/year";
import {GAME_VERSION} from "../src/version";
import {timeFixture} from "./timeFixture";

// Wait for the final autosave in either branch, excluding reload and comparison.
async function savedTown(page:Page,day:number){
  const handle=await page.waitForFunction(target=>new Promise<string|false>((done,reject)=>{
    const open=indexedDB.open("dpb-campaigns");
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const read=open.result.transaction("slots").objectStore("slots").get(1);
      read.onerror=()=>reject(read.error);
      read.onsuccess=()=>done(JSON.parse(read.result).town.day===target&&read.result);
      open.result.close();
    };
  }),day);
  return JSON.parse(await handle.jsonValue() as string).town;
}

async function run(browser:Browser,raw:string,day:number,until?:number){
  const root=resolve("dist");
  const page=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:"reduce"});
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  try{
    await page.route("**/*",route=>{
      const url=new URL(route.request().url());
      const path=resolve(root,"."+(url.pathname==="/"?"/index.html":url.pathname));
      return url.host==="game.test"&&path.startsWith(root+sep)?route.fulfill({path}):route.abort();
    });
    await page.goto("http://game.test/?playtest=town");
    await page.evaluate(data=>localStorage.setItem("dpb-slot-1",data),raw);
    await page.goto("http://game.test/");
    const morning=(d:number)=>page.locator(".town-resources > span:first-child").filter({hasText:"Day "+d+" ·"});
    await morning(day).waitFor();
    assert.equal(await page.locator(".masthead .version").textContent(),"("+GAME_VERSION+")");
    assert.ok(isDeepStrictEqual(await savedTown(page,day),JSON.parse(raw).town),"Starting slot differs");

    let clicks=0,idle=0,deadlines=0,report="",end=day;
    const click=async(button:Locator)=>{await button.click();clicks++;};
    const dialog=page.getByRole("alertdialog");
    const begin=performance.now();
    if(until===undefined){
      await click(page.getByRole("button",{name:"Advance time",exact:true}));
      await click(dialog.getByRole("button",{name:"One month",exact:true}));
      await dialog.getByText("Saved in slot 1.",{exact:true}).waitFor();
      report=await dialog.getByRole("status").first().innerText();
      end=Number(/^Day (\d+) ·/.exec(report)?.[1]);
      assert.ok(end>day&&end<=day+daysToNextMonth(day),report);
      await click(dialog.getByRole("button",{name:"Close",exact:true}));
      await morning(end).waitFor();
    }else{
      while(end<until){
        await click(page.locator(".next-day").getByText("Next day",{exact:true}));
        const tomorrow=morning(++end);
        await tomorrow.or(dialog).waitFor();
        if(await dialog.isVisible()){
          const prompt=await dialog.innerText();
          if(prompt.includes("Another day will pass"))idle++;
          else {assert.match(prompt,/decisions are due today/);deadlines++;}
          await click(dialog.getByRole("button",{name:"Next day",exact:true}));
          await tomorrow.waitFor();
        }
      }
    }
    const town=await savedTown(page,end);
    const elapsedMs=Math.round(performance.now()-begin);
    assert.deepEqual(errors,[]);
    return {town,report,elapsedMs,idle,deadlines,clicks};
  }finally{await page.close();}
}

const browser=await chromium.launch(process.env.CHROME_PATH?
  {executablePath:process.env.CHROME_PATH}:{channel:"chrome"});
try{
  for(const way of ["mended","bound"] as const){
    const start=timeFixture(way);
    const raw=exportSave(start,new Date(0));
    const {town,report,elapsedMs,clicks}=await run(browser,raw,start.day);
    const {town:manual,...daily}=await run(browser,raw,start.day,town.day);
    assert.ok(isDeepStrictEqual(town,manual),"Unequal browser saves after "+way);
    const target=start.day+daysToNextMonth(start.day);
    if(way==="mended"){
      assert.equal(town.day,target);
      assert.ok(report.includes("Reached day "+target+"."));
    }else{
      assert.ok(town.day<target&&town.dungeon.pressure?.pending);
      assert.match(report,/Raid warning/);
    }
    console.log(JSON.stringify({way,version:GAME_VERSION,chromium:browser.version(),from:start.day,target,
      through:town.day,advance:{report,elapsedMs,clicks},daily}));
  }
}finally{await browser.close();}
