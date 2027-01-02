import {districtChecks} from "./districtChecks";
import {timeBrowser} from "./timeBrowser";
import {footholdChecks} from "./footholdChecks";
import {managementChecks} from "./managementChecks";
import {folkChecks} from "./folkChecks";
import {calendarChecks} from "./calendarChecks";
import {recoveryChecks} from "./recoveryChecks";
import {indexedChecks} from "./indexedChecks";
import {storageChecks} from "./storageChecks";
import {finalPolishChecks} from "./finalPolishChecks";
import {matureChecks,saveFailureCheck} from "./matureChecks";
import {equipmentChecks} from "./equipmentChecks";
import {preparationChecks,challengeChecks,objectiveChecks} from "./preparationChecks";
import {accessibilityChecks} from "./accessibilityChecks";
import {discoveryChecks} from "./discoveryChecks";
import {serviceChecks} from "./serviceChecks";
import {decisionChecks} from "./decisionChecks";
/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
import {onboardingChecks} from "./onboardingChecks";
import {adventureChecks} from "./adventureChecks";
import {openingChecks} from "./openingChecks";
import {archiveChecks} from "./archiveChecks";
import {endingChecks} from "./endingChecks";
import {spendingChecks} from "./spendingChecks";
import {appealChecks} from "./appealChecks";
import {councilChecks} from "./councilChecks";
import {rotationChecks,developmentChecks} from "./rotationChecks";
import {studyQueueChecks} from "./studyQueueChecks";
import {delegationChecks} from "./delegationChecks";
import {raidChecks} from "./raidChecks";
import {caseChecks} from "./caseChecks";
import {letterChecks} from "./letterChecks";
import {expeditionChecks} from "./expeditionChecks";
import {characterChecks} from "./characterChecks";
import {settlementChecks} from "./settlementChecks";
import {newBody} from "../src/sim/town/bodies";
import {cageChecks} from "./cageChecks";
import {memorialChecks} from "./memorialChecks";
import {crewChecks} from "./crewChecks";
import {portraitChecks} from "./portraitChecks";
import {campChecks} from "./campChecks";
/** Browser checks against the production build. Only an isolated browser profile is used. */
import {checkVisuals} from "./visual";
import {studyCheck} from "./study";
import assert from "node:assert/strict";
import {resolve,sep} from "node:path";
import { chromium } from "playwright-core";
import { heroNames, library } from "../src/content";
import { indexLibrary } from "../src/sim/library";
import { addParty, autoStart, newTown, queueJob, launchAndWait } from "../src/sim/town";
import { investigateReturn } from "../src/sim/town/investigations";
import { exportSave } from "../src/sim/save";

const screens = [[360,800],[390,844],[844,390],[768,1024],[1366,768],[1920,1080],[2560,1440],[3840,2160],[320,640],[1199,900],[1200,900],[1440,900]] as const;
const ix=indexLibrary(library);
const t=autoStart(ix,newTown(ix,heroNames,4));
t.party=t.roster.slice(0,3).map(h=>h.id);
investigateReturn(t,t.roster[0]!,new Set([1,2]));
const save=exportSave(addParty(ix,t,"First shift"),new Date(0));
const browser=await chromium.launch(process.env.CHROME_PATH?
  {executablePath:process.env.CHROME_PATH}:{channel:"chrome"});
async function checkLayout(){
  const page=await browser.newPage({viewport:{width:360,height:800},hasTouch:true,reducedMotion:"reduce"});
  page.setDefaultTimeout(25000);
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  // Route only the compiled app. No server, external services or live saves required.
  const root=resolve("dist");
  const serve=(route:import("playwright-core").Route)=>{
    const url=new URL(route.request().url());
    const path=resolve(root,"."+(url.pathname==="/" ? "/index.html":url.pathname));
    return url.host==="game.test" && path.startsWith(root+sep) ? route.fulfill({path}) : route.abort();
  };
  await page.route("**/*",serve);
  await timeBrowser(browser,serve);
  await recoveryChecks(page,save);
  await indexedChecks(page,save);
  // Remaining fixtures inject local slots and exercise the no-IndexedDB fallback.
  await page.goto("http://game.test/");
  const nav=page.locator(".destinations");
  const video=async()=>{
    await page.locator(".menu-burger").click();
    await page.locator(".menu-list").getByText("Video",{exact:true}).click();
  };
  async function fits(label:string) {
    const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll(".mailbox,.mail-list,.town-panes,.town-top,.town-pane,.living-town,.menu-body,.confirm-box,.orders-desk,.filed-crews")].filter(e=>e.clientWidth && e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.clientWidth,e.scrollWidth]));
    assert.deepEqual(overflow,[],label);
  }
  await page.locator(".townbar").waitFor();
  await fits("camp");
  await page.locator(".phone-tabs button").first().tap();
  const camp=page.locator("#camp-heading button");
  if(await camp.getAttribute("aria-expanded")==="false") await camp.click();
  await page.getByText("Skip the opening",{exact:true}).click();
  await page.getByRole("alertdialog").waitFor();
  await fits("confirmation");
  await page.keyboard.press("Escape");
  assert.equal(await page.getByRole("alertdialog").count(),0);
  await page.getByText("Skip the opening",{exact:true}).tap();
  await page.getByRole("button",{name:"Skip it",exact:true}).click();
  await nav.waitFor();
  await page.evaluate(raw=>localStorage.setItem("dpb-slot-1",raw),save);
  await page.reload();
  await nav.waitFor();
  const decisions=page.locator(".orders-desk button").filter({hasText:"Decisions ("});
  const inbox=page.getByRole("dialog",{name:"Guild inbox"});
  await decisions.tap();
  await fits("phone inbox");
  const count=await inbox.locator(".mail-row").count();
  assert.ok(count>=2);
  assert.ok((await decisions.innerText()).includes("("+count+")"));
  await inbox.getByRole("searchbox").fill("Floor 2");
  await inbox.locator(".mail-row").filter({hasText:"Floor 2"}).first().tap();
  await inbox.getByText("Approve investigation · floor 2",{exact:true}).tap();
  await inbox.getByText(/Fieldwork · No deadline/).waitFor();
  await inbox.getByText("← Decisions").tap();
  assert.equal(await inbox.getByRole("searchbox").inputValue(),"Floor 2");
  await inbox.getByRole("searchbox").fill("");
  assert.equal(await inbox.locator(".mail-row").count(),count-1);
  await inbox.getByText("Archive",{exact:true}).tap();
  await inbox.locator("summary").filter({hasText:"Floor 2"}).first().tap();
  assert.equal(await inbox.locator("details[open] button").count(),0);
  await page.keyboard.press("Escape");
  await page.reload();
  await decisions.tap();
  assert.equal(await inbox.locator(".mail-row").count(),count-1);
  await inbox.getByText("Archive",{exact:true}).tap();
  await inbox.locator("summary").filter({hasText:"Floor 2"}).first().waitFor();
  await inbox.getByText("Close",{exact:true}).tap();
  await nav.getByText("Journal",{exact:true}).tap();
  await page.locator("#inbox-link").tap();
  assert.equal(await inbox.locator(".mail-row").count(),count-1);
  await inbox.getByText("Close",{exact:true}).tap();
  await page.locator(".journal-page").getByRole("button",{name:"Investigations",exact:true}).tap();
  await page.locator(".guild-book").getByText("Approve investigation · floor 1",{exact:true}).tap();
  await nav.getByText("Town",{exact:true}).tap();
  await decisions.tap();
  assert.equal(await inbox.locator(".mail-row").count(),count-2);
  await inbox.getByText("Archive",{exact:true}).tap();
  await inbox.locator("summary").filter({hasText:"Floor 1"}).first().waitFor();
  await inbox.getByText("Close",{exact:true}).tap();
  console.log("Inbox, investigation and archive passed");
  // A pending autosave from the outgoing town can overwrite a fixture
  // written before reload. Install it once in the next document, before
  // the app reads the slot. Ordinary reloads still test real persistence.
  await page.addInitScript(()=>{
    if(window!==window.top || location.origin!=="http://game.test")return;
    const raw=sessionStorage.getItem("layout-next-town");
    if(raw===null)return;
    sessionStorage.removeItem("layout-next-town");
    localStorage.setItem("dpb-slot-1",raw);
    localStorage.setItem("dpb-active-slot","1");
  });
  const loadTown=async(raw:string)=>{
    await page.evaluate(data=>{
      history.scrollRestoration="manual";
      sessionStorage.setItem("layout-next-town",data);
    },raw);
    await page.reload();
    await nav.waitFor();
  };
  if(process.env.CAMPAIGN_SAVE){
    await matureChecks(page,loadTown,fits,process.env.CAMPAIGN_SAVE);
    await page.evaluate(()=>localStorage.clear());
    await loadTown(save);
  }
  await openingChecks(page,loadTown,fits,save);
  await adventureChecks(page,loadTown,fits);
  await archiveChecks(page,loadTown,fits);
  await page.setViewportSize({width:360,height:800});
  await saveFailureCheck(page,loadTown,save);
  if(process.argv.includes("--release")){
    await accessibilityChecks(page,loadTown,fits);
    await endingChecks(page,loadTown);
    assert.deepEqual(errors,[]);
    return;
  }
  await storageChecks(page,loadTown,fits,save);
  // M12.181–190
  // The scrolling destination must contain its positioned descendants (M9.19).
  for(const [width,height] of [[1366,768],[1920,1080],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await loadTown(save);
    await nav.getByText("Guild",{exact:true}).press("Enter");
    const tools=page.locator("#destination-tools");
    await tools.locator('button[aria-pressed="true"]:focus').waitFor();
    for(const [label,id] of [["Roster","roster"],["Prepare expedition","party"]] as const){
      await tools.getByText(label,{exact:true}).press("Enter");
      await page.locator("#"+id+"-heading:focus").waitFor();
      const metrics=await page.locator(".destination-page").evaluate(el=>{
        el.scrollTop=el.scrollHeight;
        const content=el.querySelector(".guild-column")!.getBoundingClientRect();
        return {outer:document.documentElement.scrollHeight,inner:el.scrollTop,
          end:content.bottom,top:el.getBoundingClientRect().top};
      });
      assert.ok(metrics.outer<=height+1 && metrics.end>metrics.top,width+" "+label+" "+JSON.stringify(metrics));
      if(width===1366)assert.ok(metrics.inner>0,"Expected Guild content to scroll");
      await fits(label+" "+width);
    }
  }
  await page.setViewportSize({width:320,height:640});
  await loadTown(save);
  await decisions.press("Enter");
  await inbox.getByRole("button",{name:"Close",exact:true}).waitFor();
  const archive=inbox.getByText("Archive",{exact:true});
  assert.ok(await archive.evaluate(e=>e.getBoundingClientRect().bottom<=e.parentElement!.getBoundingClientRect().bottom+1));
  await archive.press("Enter");
  await fits("320px archive");
  await page.keyboard.press("Escape");
  assert.ok(await decisions.evaluate(e=>e===document.activeElement));
  console.log("Guild scroll, keyboard navigation and narrow inbox passed");
  await accessibilityChecks(page,loadTown,fits);
  await delegationChecks(page,loadTown);
  await studyQueueChecks(page,loadTown);
  await rotationChecks(page,loadTown);
  await developmentChecks(page,loadTown);
  await serviceChecks(page,loadTown);
  await calendarChecks(page,loadTown);
  await folkChecks(page,loadTown);
  await districtChecks(page,loadTown,fits);
  await managementChecks(page,loadTown);
  await footholdChecks(page,loadTown);
  await discoveryChecks(page,loadTown);
  await appealChecks(page,loadTown);
  await councilChecks(page,loadTown);
  await spendingChecks(page,loadTown);
  await raidChecks(page,loadTown);
  await caseChecks(page,loadTown);
  await letterChecks(page,loadTown);
  await decisionChecks(page,loadTown);
  await expeditionChecks(page,loadTown);
  await characterChecks(page,loadTown);
  await equipmentChecks(page,loadTown,fits);
  await finalPolishChecks(page,loadTown,fits);
  await settlementChecks(page,loadTown,fits);
  await memorialChecks(page,loadTown,fits);
  await endingChecks(page,loadTown);
  await cageChecks(page,loadTown,fits);
  await crewChecks(page,loadTown,fits);
  await preparationChecks(page,loadTown,fits);
  await challengeChecks(page,loadTown,fits);
  await objectiveChecks(page,loadTown,fits);
  const siege=addParty(ix,t,"Longwatch · West gate relief patrol");
  siege.materials.timber=12;
  siege.dungeon.floors[1]!.population=35;
  siege.dungeon.pressure={charge:9,waves:2,pending:{floor:2,allies:3,siege:true,due:siege.dungeon.days}};
  await loadTown(exportSave(siege,new Date(0)));
  await checkVisuals(page);
  siege.day=17;
  siege.dungeon.days=16;
  siege.dungeon.pressure.pending!.due=16;
  await loadTown(exportSave(siege,new Date(0)));
  await page.setViewportSize({width:360,height:800});
  await page.locator(".next-day button").first().tap();
  const audience=page.getByRole("dialog",{name:"Morning audience"});
  await audience.waitFor();
  assert.match(await audience.innerText(),/siege/i);
  await audience.getByText("Close",{exact:true}).tap();
  const loss=autoStart(ix,newTown(ix,heroNames,4));
  const hero=loss.roster.pop()!;
  loss.party=loss.roster.map(h=>h.id);
  loss.gold=500;
  loss.buildings.temple=1;
  loss.materials["bone-dust"]=10;
  loss.buildings.blacksmith=1;
  loss.damaged=["blacksmith"];
  loss.bodies.push(newBody(loss,{...hero,condition:"dead",hp:0},loss.day,1));
  loss.lossReports=[{id:"report",day:loss.day,party:"First shift",account:"The last watch.",
    people:[{...hero,state:"dead"}]}];
  await loadTown(exportSave(loss,new Date(0)));
  await page.locator(".live-map .map-spot[aria-label*='Blacksmith'][aria-label*='damaged']").waitFor();
  await page.locator(".live-map button").filter({hasText:"Review repairs"}).tap();
  const damagedSmith=page.locator("#building-blacksmith");
  await damagedSmith.waitFor();
  assert.equal(await damagedSmith.locator(".bench-link").count(),0);
  await damagedSmith.getByText(/Repair for .*gold/).tap();
  await damagedSmith.locator(".bench-link").filter({hasText:"Idle"}).waitFor();
  await page.locator(".morning-link").tap();
  await audience.locator(".creed").waitFor();
  await audience.getByText(/Review resurrection/).tap();
  await page.getByRole("button",{name:"Resurrect",exact:true}).tap();
  await audience.waitFor();
  assert.match(await audience.innerText(),/Resurrected/);
  await page.keyboard.press("Escape");
  console.log("Siege, map damage, casualty and resurrection passed");
  const build=autoStart(ix,newTown(ix,heroNames,4));
  build.buildings.blacksmith=1;
  build.gold=1200;
  Object.assign(build.materials,{timber:10,"iron-ore":15});
  await loadTown(exportSave(build,new Date(0)));
  const site=page.locator(".live-map [data-site=blacksmith]");
  await page.locator(".live-map .map-directory summary").tap();
  await site.getByText(/Upgrade available/).tap();
  await page.locator("#building-blacksmith").getByText(/Upgrade for 450 gold/).tap();
  const works=await page.locator("#building-blacksmith .works").innerText();
  await nav.getByText("Town",{exact:true}).tap();
  assert.ok((await site.innerText()).includes("est. day "+works.match(/estimated day (\d+)/)![1]));
  await site.locator(".bench-link").filter({hasText:"Idle"}).waitFor();
  console.log("Upgrade estimate and bench checked");
  const shift=autoStart(ix,newTown(ix,heroNames,4));
  shift.party=[shift.roster[0]!.id];
  shift.roster[0]!.row="back";
  shift.buildings.blacksmith=1;
  shift.materials["iron-ore"]=2;
  shift.dungeon.stones[1]={stone:"seal-stone-diggings-cleansed",day:1,setting:"shut",level:1,damaged:false,strain:0};
  shift.dungeon.stones[2]={...shift.dungeon.stones[1],stone:"seal-stone-warrens-cleansed",damaged:true};
  const stalled=exportSave(queueJob(ix,addParty(ix,shift,"Lone scout"),"blacksmith","iron-bands"),new Date(0));
  for(const [width,height] of [screens[0],screens[7]]){
    await page.setViewportSize({width,height});
    await loadTown(stalled);
    await fits("staffing "+width);
    const smithCard=page.locator(".live-map [data-site=blacksmith]");
    await smithCard.locator(".bench-link").filter({hasText:"Needs a worker"}).waitFor();
    await smithCard.locator(".site-info").tap();
    await page.locator("#building-blacksmith .bench-link").tap();
    await page.locator("#bench-blacksmith").waitFor();
    await nav.getByText("Town",{exact:true}).tap();
    const card=page.locator(".filed-crews button").first();
    assert.match(await card.innerText(),/Solo trip.*No front row/s);
    await page.locator(".valley .smith").tap();
    await page.locator("#bench-blacksmith button").filter({hasText:"until reassigned"}).first().tap();
    await nav.getByText("Town",{exact:true}).tap();
    await page.waitForFunction(()=>document.activeElement?.matches(".valley .smith"));
    assert.doesNotMatch(await page.locator(".valley .smith").innerText(),/Paused/);
    await page.locator(".live-map .map-directory summary").tap();
    await smithCard.locator(".bench-link").filter({hasText:/Working.*est. day/}).waitFor();
    await fits("running workshop "+width);
    await page.locator(".duty-list summary").tap();
    await fits("duty list "+width);
    assert.match(await page.locator(".duty-list").innerText(),/Blacksmith/);
    await page.locator(".townbar button").filter({hasText:"Gate 2"}).tap();
    await page.locator("#seal-2.flash").waitFor();
    await nav.getByText("Town",{exact:true}).tap();
    await page.waitForFunction(()=>document.activeElement?.textContent?.includes("Gate 2"));
    await card.tap();
    await page.locator("#filed-0").getByText("Send",{exact:true}).tap();
    const dialog=page.getByRole("alertdialog");
    assert.match(await dialog.innerText(),/Solo trip|alone/);
    await dialog.getByText("Review party",{exact:true}).tap();
    await page.locator("#party-check").waitFor();
    await nav.getByText("Town",{exact:true}).tap();
    await card.waitFor();
    assert.match(await card.innerText(),/Solo trip/);
  }
  await page.setViewportSize({width:360,height:800});
  const returned=launchAndWait(ix,autoStart(ix,newTown(ix,heroNames,4)),heroNames);
  await loadTown(exportSave(returned,new Date(0)));
  await page.locator(".orders-desk button").filter({hasText:"Read report"}).first().tap();
  await page.locator(".debrief.flash").waitFor();
  await fits("return report");
  const haul=page.locator(".haul-choices table");
  assert.ok(await haul.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  const search=autoStart(ix,newTown(ix,heroNames,4));
  const missing=search.roster.pop()!;
  search.party=[search.roster[0]!.id];
  search.sites.push({id:"test",day:1,floor:1,room:1,items:[],bodies:[],trapped:[{hero:missing,until:search.day}]});
  await loadTown(exportSave(search,new Date(0)));
  await page.locator(".orders-desk button").filter({hasText:"last day of supplies"}).tap();
  await page.locator("#site-test").getByText("Plan rescue",{exact:true}).tap();
  await page.locator("#site-test").getByText("Review departure",{exact:true}).tap();
  const launch=page.locator(".launch-control").filter({hasText:"Solo rescue"}).first();
  await launch.getByText("Send them down",{exact:true}).tap();
  const searchDialog=page.getByRole("alertdialog");
  assert.match(await searchDialog.innerText(),/last day of supplies/);
  await searchDialog.getByText("Review party",{exact:true}).tap();
  await page.locator("#party-check").waitFor();
  await loadTown(save);
  console.log("Staffing, gate, solo review, rescue and report passed");
  for (const [width,height] of screens) {
    await page.setViewportSize({width,height});
    await page.locator(".filed-crews .portrait").first().waitFor();
    await fits("town "+width);
    const size=await page.locator(".filed-crews .portrait").first().boundingBox();
    assert.ok(size && size.width >= (width>=2560?96:48));
    if(width<500) {
      const bar=await nav.boundingBox();
      assert.ok(bar && Math.abs(bar.y+bar.height-height)<2);
    }
    await page.locator(".store-toggle").tap();
    await page.locator("#guild-store").waitFor();
    await fits("stores "+width);
    if(width===360) {
      const material=page.locator(".store-chips details").first();
      await material.locator("summary").tap();
      assert.ok(await material.evaluate(e=>e.hasAttribute("open")));
    }
    await page.locator(".store-toggle").click();
    await page.locator(".valley .smith").click();
    await page.locator("#building-blacksmith").waitFor();
    await fits("buildings "+width);
    await nav.getByText("Town",{exact:true}).click();
    await page.waitForFunction(()=>document.activeElement?.matches(".valley .smith"));
    await page.locator(".filed-crews button").first().click();
    await page.locator("#filed-0").waitFor();
    await fits("crew "+width);
    await nav.getByText("Town",{exact:true}).click();
    console.log(width+" × "+height+" passed");
  }
  await page.setViewportSize({width:390,height:844});
  await video();
  const scale=page.getByLabel("Interface scale");
  for(const value of ["80","100","125","150","175","200"]) {
    await scale.selectOption(value);
    await fits("scale "+value);
  }
  await page.keyboard.press("Escape");
  await page.locator(".scene-toggle").click();
  await page.locator(".store-toggle").click();
  await page.reload();
  await nav.waitFor();
  assert.equal(await page.locator(".scene-toggle").getAttribute("aria-expanded"),"false");
  assert.equal(await page.locator(".store-toggle").getAttribute("aria-expanded"),"true");
  assert.equal(await page.evaluate(()=>document.documentElement.style.fontSize),"200%");
  await fits("restored");
  await page.setViewportSize({width:1366,height:768});
  await nav.getByText("Guild",{exact:true}).click();
  assert.ok(await page.locator(".phone-tabs").isVisible(),"200% should switch laptop panes to tabs");
  await fits("large type on laptop");
  await studyCheck(page);
  await portraitChecks(page,save);
  await campChecks(page);
  await onboardingChecks(page);
  assert.deepEqual(errors,[]);
  console.log("Scale, dialog and saved preferences passed");
}
try {
  await checkLayout();
} finally {
  await browser.close();
}
