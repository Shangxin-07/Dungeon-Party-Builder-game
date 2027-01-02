/** M15.16–35. Play fresh mining camps using the built app and disposable profiles. */
import assert from "node:assert/strict";
import {resolve,sep} from "node:path";
import {chromium,type Browser,type Locator} from "playwright-core";

const root=resolve("dist");

async function play(browser:Browser,width:number,height:number,reload:boolean){
  const phone=width<=390;
  const page=await browser.newPage({viewport:{width,height},hasTouch:phone,reducedMotion:"reduce"});
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  try{
    await page.route("**/*",route=>{
      const url=new URL(route.request().url());
      const path=resolve(root,"."+(url.pathname==="/"?"/index.html":url.pathname));
      return url.host==="game.test"&&path.startsWith(root+sep)?route.fulfill({path}):route.abort();
    });
    const button=(name:string)=>page.getByRole("button",{name,exact:true});
    const press=(control:Locator)=>phone?control.tap():control.click();
    const trial=page.locator(".monthly-trial");
    const emergency=trial.locator(".month-emergency");
    const report=trial.locator(".month-report");
    const next=button("Next month");
    const orders=trial.locator(".trial-hero select");
    const read=()=>page.evaluate(()=>localStorage.getItem("dpb-monthly-trial"));
    const saves:string[]=[];
    const fits=async(label:string)=>{
      const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll(
        "main, main section, main button, main select"
      )].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+1).map(e=>e.className||e.tagName));
      assert.deepEqual(overflow,[],label+" overflow at "+width);
    };
    // Check the same boundaries in the uninterrupted and resumed runs. All
    // decisions below use the game controls. Stored data is only read.
    const checkpoint=async(marker:Locator,label:string,restore=false)=>{
      await marker.waitFor();
      await fits(label);
      const raw=await read();
      assert(raw,"No autosave at "+label);
      saves.push(raw);
      if(reload&&restore){
        const text=await marker.innerText();
        await page.reload();
        await marker.waitFor();
        assert.equal(await marker.innerText(),text,label+" changed on reload");
        assert.ok(await read()===raw,label+" rewrote the save on reload");
      }
      return JSON.parse(raw).turn;
    };
    const settle=async(month:string,decision?:"family"|"raid")=>{
      assert.match(await trial.locator("h1").innerText(),new RegExp(month+" · Year 1"));
      assert(await next.isEnabled(),month+" orders are blocked");
      await press(next);
      await emergency.or(report).waitFor();
      const paused=await emergency.isVisible();
      if(decision)assert(paused,month+" should pause");
      if(paused){
        const turn=await checkpoint(emergency,month+" interruption",true);
        if(decision)assert.equal(turn.pending.incident.kind,decision);
        if(decision==="family"){
          assert.equal(turn.pending.incident.who,turn.mine.family.who);
          assert((await emergency.innerText()).includes(turn.mine.family.name));
        }
        if(decision==="raid"){
          const trips=turn.mine.trips;
          assert.equal(trips.length,2);
          assert.equal(new Set([...trips[0].crew,...trips[1].crew]).size,4);
          assert.deepEqual(trips.map((trip:{job:string})=>trip.job),["first","second"]);
        }
        await press(emergency.locator("button:enabled").first());
        const answer=await checkpoint(button("Resume month"),month+" answer",true);
        if(decision)assert.equal(answer.pending.answer.accepted,true);
        if(decision==="raid")assert.equal(answer.pending.answer.brace,2);
        await press(button("Resume month"));
      }
      const turn=await checkpoint(report,month+" report",!!decision);
      const text=await report.innerText();
      assert.match(text,/Opening/);
      assert.match(text,/Closing/);
      await press(button("Plan next month"));
      await next.waitFor();
      await fits("after "+month);
      return {text,mine:turn.mine};
    };
    const send=async(crew:"first"|"second")=>{
      await orders.nth(0).selectOption(crew);
      assert(await next.isDisabled(),"One hero should not set off alone");
      await orders.nth(1).selectOption(crew);
    };

    await page.goto("http://game.test/?playtest=monthly");
    await button("Start mining camp").waitFor();
    await fits("welcome");
    await press(button("Start mining camp"));
    assert.equal(await orders.count(),4);
    await press(button("Staff Palisade"));
    await settle("January");
    assert.equal((await checkpoint(next,"part-built palisade",true)).mine.progress,2);
    const february=await settle("February","family");
    assert.match(february.text,/Palisade/);
    assert.equal(february.mine.accepted,true);
    await press(button("Staff Guild Hall"));
    await settle("March");
    assert.equal((await checkpoint(next,"part-built Hall",true)).mine.progress,2);
    const april=await settle("April");
    assert.match(april.text,/Guild Hall/);
    assert.equal(await orders.count(),6);
    assert.match(await trial.locator(".trial-site").innerText(),/Raid next month/);

    await send("first");
    await page.getByLabel("First crew mission").selectOption("supply");
    const may=await settle("May");
    assert.equal(may.mine.trips.length,1);
    assert.equal(await trial.locator('[data-route="track"]').getAttribute("data-holder"),"guild");
    assert.match(await trial.locator('[data-route="track"]').innerText(),/Intelligence 1\/3/);
    assert.equal(await orders.count(),4);
    assert.match(await trial.locator(".trial-site").innerText(),/Raid this month/);
    const recovery=trial.locator(".trial-recovery");
    const beforePreview=await read();
    await press(recovery.locator("summary"));
    assert.match(await recovery.innerText(),/Food 2 → 0 of 6/);
    assert.match(await recovery.innerText(),/Raid −1 before plunder/);
    await fits("open recovery outlook");
    await press(recovery.locator("summary"));
    assert.ok(await read()===beforePreview,"Preview spent a turn");
    await send("second");
    const second=page.getByLabel("Second crew mission");
    await second.selectOption("assault");
    assert.match(await trial.locator(".trial-crews").innerText(),/3 archers.*below 2 food/);
    await second.selectOption("supply");
    await checkpoint(next,"second crew ready",true);
    const june=await settle("June","raid");
    assert.match(june.text,/Bracing/);
    assert.match(june.text,/injury|sprain/i);
    const recovering=trial.locator(".trial-hero").filter({hasText:"Recovering"});
    assert.equal(await recovering.count(),1);
    assert.equal(await recovering.locator("select").count(),0);
    assert.equal(june.mine.trips.length,1);
    assert.equal(june.mine.trips[0].job,"second");
    const july=await settle("July");
    assert.equal(july.mine.trips.length,0);
    assert.match(july.text,/has recovered/);
    assert(july.mine.followed,"Expected a letter from the miner's relative");
    assert([may,june,july].some(report=>report.text.includes(february.mine.family.name)));
    await checkpoint(next,"both crews home",true);
    await press(recovery.locator("summary"));
    assert.match(await recovery.innerText(),/Three hungry months. A civilian will leave/);
    await fits("shortage warning");
    const august=await settle("August");
    assert.match(august.text,/a resident left/);
    assert.equal(august.mine.settlement.recovery.departed,1);
    await checkpoint(next,"resident departure",true);

    // A ruined gate can still be defended. Try both crews and let the
    // resulting raid through, then reconcile the first toll with its quote.
    await press(trial.locator("footer summary"));
    await trial.getByLabel("Seed").fill("42");
    page.once("dialog",d=>d.accept());
    await press(button("Start mining camp"));
    await press(button("Staff Palisade"));
    await settle("January");
    await settle("February","family");
    await press(button("Staff Guild Hall"));
    await settle("March");
    await settle("April");
    const site=trial.locator(".trial-site");
    assert.match(await site.innerText(),/Wick Hollow/);
    await send("first");
    await page.getByLabel("First crew mission").selectOption("assault");
    const defeat=await settle("May");
    assert.match(defeat.text,/Surviving scouts warned the guards/);
    assert.match(await site.innerText(),/On alert for 2 more months/);
    assert.match(await trial.locator(".trial-groups").innerText(),/The Last Key\s+4 guards · 4 lost/);
    await send("second");
    await page.getByLabel("Second crew mission").selectOption("assault");
    await page.getByLabel("Second crew route").selectOption("track");
    assert.match(await trial.locator(".trial-crews").innerText(),/4 guards and 2 scouts/);
    await checkpoint(next,"second assault",true);
    await press(next);
    const breach=await checkpoint(emergency,"cart track threatened",true);
    assert.equal(breach.pending.breachRisk,true);
    assert.match(await emergency.innerText(),/3 gold per town job/);
    await press(emergency.locator("button").last());
    await checkpoint(button("Resume month"),"road conceded",true);
    await press(button("Resume month"));
    const raid=await checkpoint(report,"road lost",true);
    assert.equal(raid.reports[0].toll,undefined);
    await press(button("Plan next month"));
    assert.equal(await trial.locator('[data-route="track"]').getAttribute("data-holder"),"goblins");
    assert.match(await trial.locator("section[aria-live] .trial-toll").innerText(),/12 gold in tolls/);
    assert.match((await settle("July")).text,/−12 gold · 8 balance paid/);
    assert.deepEqual(errors,[]);
    console.log("Mining trial passed",width,reload?"with reloads":"uninterrupted");
    return saves;
  }finally{await page.close();}
}

const browser=await chromium.launch(process.env.CHROME_PATH?
  {executablePath:process.env.CHROME_PATH}:{channel:"chrome"});
try{
  const control=await play(browser,1366,768,false);
  for(const [width,height] of [[320,640],[390,844],[768,1024],[1366,768],[1920,1080],[3840,2160]] as const){
    const result=await play(browser,width,height,true);
    assert.equal(result.length,control.length);
    result.forEach((raw,i)=>assert.ok(raw===control[i],"Mining checkpoint "+i+" differed at "+width));
  }
}finally{await browser.close();}
