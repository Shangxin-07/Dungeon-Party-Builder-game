import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {newTown} from "../src/sim/town";
import {exportSave} from "../src/sim/save";
import {ix} from "../src/ui/game";

export async function onboardingChecks(page:Page){
  // Start with the normal camp, then check the independent quick-start route.
  await page.setViewportSize({width:360,height:800});
  await page.goto("http://game.test/?playtest=portraits");
  await page.evaluate(raw=>{
    localStorage.clear();
    localStorage.setItem("dpb-slot-1",raw);
  },exportSave(newTown(ix,heroNames,4,{camp:true}),new Date(0)));
  await page.goto("http://game.test/");
  const speaker=page.locator(".speaker");
  const next=()=>speaker.getByRole("button",{name:"Next",exact:true}).tap();
  await next();
  await page.locator("#building-gate").getByText(/Build for 60 gold/).tap();
  await next();
  for(const post of ["salvage","salvage","salvage","seam"])
    await page.locator("#post-"+post+" select").selectOption({index:1});
  const night=async()=>{
    await page.locator(".next-day button").first().click();
    const confirm=page.locator(".confirm-box").getByText("Next day",{exact:true});
    if(await confirm.count())await confirm.click();
  };
  await night();
  await next();
  for(let n=0;n<12 && !await speaker.getByText("Raise the Palisade").count();n++)await night();
  await page.locator("#building-palisade").getByText(/Build for/).tap();
  for(let n=0;n<12 && !await speaker.getByText("Meet recruits").count();n++)await night();
  await speaker.getByText("Check Guild Hall").tap();
  await page.locator("#building-guild-hall").getByText(/Build for/).tap();
  for(let n=0;n<6 && !await page.locator(".opening-day").count();n++)await night();
  await page.locator(".first-delve").getByText("View roster").tap();
  await page.locator(".train-box").first().waitFor();
  const miner=page.locator(".train-box").first();
  assert.equal(await miner.locator(".training-grid dt").count(),7);
  assert.match(await miner.locator(".training-head").innerText(),/\+\d/);
  const outcome=miner.locator(".miner-outcome");
  const options=miner.locator(".recruit-classes button:enabled");
  const preferredClass=await miner.locator(".btn-on").first().innerText();
  for(const choice of await options.all()){
    await choice.click();
    const name=(await choice.innerText()).replace("★","").trim();
    assert.ok((await outcome.innerText()).includes(name+" · "));
    assert.match(await outcome.innerText(),/Kit out separately/);
    assert.equal(await outcome.locator("dd").count(),6);
  }
  await options.filter({hasText:preferredClass.trim()}).first().click();
  for(const [width,height] of [[320,640],[390,844],[768,1024],[1366,768],[1920,1080],[3840,2160],[360,800]] as const){
    await page.setViewportSize({width,height});
    assert.ok(await outcome.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"Miner comparison overflow "+width);
  }
  const roster=page.locator("#roster-body");
  for(let i=0;i<4;i++){
    const train=roster.locator(".train-box").first();
    await train.getByRole("button",{name:/^Train as /}).click();
    await train.getByRole("button",{name:/^Yes, train/}).click();
  }
  const add=roster.getByRole("button",{name:"Add to party",exact:true});
  await add.first().click();
  await add.first().click();
  await speaker.getByText(/Gear up/).waitFor();
  await add.first().click();
  await add.first().click();
  await speaker.getByText("Review kit",{exact:true}).click();
  await page.locator("#party-kit").getByText(/Kit out party/).waitFor();
  console.log("Guided camp through four miners and equipment passed");

  for(const width of [360,1366]){
    await page.setViewportSize({width,height:width===360?800:768});
    await page.goto("http://game.test/?playtest=portraits");
    await page.evaluate(raw=>{
      localStorage.clear();
      localStorage.setItem("dpb-slot-1",raw);
    },exportSave(newTown(ix,heroNames,4,{skipOpening:true}),new Date(0)));
    await page.goto("http://game.test/");
    const guide=page.locator(".first-delve:visible,.speaker:visible");
    const go=async(name:string)=>guide.getByRole("button",{name,exact:true}).click();
    await guide.waitFor();
    assert.ok(await guide.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    await go("Meet recruits");
    const recruit=page.locator(".recruit:has(.recruit-classes button:enabled ~ button:enabled)").first();
    const grid=recruit.locator(".training-grid");
    const initial=recruit.locator('.recruit-classes [aria-pressed="true"]');
    const preferred=await initial.getAttribute("title");
    const before=await grid.innerText();
    assert.equal(await grid.locator("dt").count(),7);
    assert.match(before,/→/);
    assert.equal(await grid.locator("button").count(),0);
    await recruit.locator('.recruit-classes [aria-pressed="false"]:enabled').first().click();
    assert.notEqual(await grid.innerText(),before);
    await recruit.getByTitle(preferred!,{exact:true}).click();
    assert.equal(await grid.innerText(),before);
    await recruit.getByText("Adjust points").click();
    await grid.getByRole("button",{name:/Take a point/}).and(page.locator(":enabled")).first().click();
    assert.match(await recruit.locator(".training").innerText(),/1 of /);
    await recruit.getByText("Reset",{exact:true}).click();
    assert.ok(await grid.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    await page.locator(".recruit-choice button").first().click();
    await page.getByText(/Yes, sign/).first().click();
    await guide.getByText(/1 of 3/).waitFor();
    await page.locator("#recruits-body").getByText("Pick for me").click();

    await guide.getByText(/Gear up/).waitFor();
    await go("Review kit");
    await page.locator("#party-kit").getByText(/Kit out party/).click();
    const spend=page.locator(".confirm-box").getByText(/^Spend /);
    if(await spend.count())await spend.click();
    await go("Next");
    await go("Next");
    await page.locator(".party-box").getByText("Send them down",{exact:true}).click();
    await page.locator(".confirm-box").getByRole("button",{name:/^Send (party|anyway)/}).click();
    await guide.getByText(/expected day/).waitFor();
    for(let day=0;day<9 && !await guide.getByText(/first report/).count();day++)await night();
    await go("Read report");
    await page.locator("#debrief-heading").waitFor();
    await go("Next");
    await page.reload();
    await go("Review haul");
    await page.locator("#settle-haul").getByText("Keep all").click();
    await page.locator("#settle-haul button").filter({hasText:/^Done/}).click();
    await guide.getByText("Plan the next trip").waitFor();
    await guide.waitFor();
    assert.ok(await guide.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    await go("End tour");
    await page.reload();
    await page.locator(".townbar").waitFor();
    assert.equal(await page.locator(".first-delve").count(),0);
    console.log("First hire to settled haul passed at "+width);
  }
}
