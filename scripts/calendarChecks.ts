import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {autoStart,newTown} from "../src/sim/town";
import {exportSave} from "../src/sim/save";

export async function calendarChecks(page:Page,loadTown:(raw:string)=>Promise<void>){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.day=365;
  t.guildOpened=1;
  const hero=t.roster[0]!;
  t.personal={away:[],next:380,visits:{},serial:1,bereaved:{},care:0,events:[],
    need:{kind:"exam",id:hero.id,next:361,due:365,later:0}};
  const save=exportSave(t,new Date(0));
  const calendar=page.locator("#guild-calendar");
  const preview=calendar.locator(".month-preview");
  const previous=preview.getByRole("button",{name:"Previous month",exact:true});
  const next=preview.getByRole("button",{name:"Next month",exact:true});
  const current=preview.getByRole("button",{name:"This month",exact:true});
  const month=async(name:string,season:string)=>{
    await preview.getByRole("heading",{name,exact:true}).waitFor();
    assert((await preview.innerText()).includes(season),name+" should show "+season);
    assert(await preview.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1),
      name+" preview overflowed");
    assert.match(await page.locator(".town-resources .campaign-date").innerText(),/31 Dec · Year 1/);
  };
  const show=async()=>{
    await page.locator(".destinations").getByText("Journal",{exact:true}).tap();
    await page.locator("#destination-tools").getByText("Calendar",{exact:true}).tap();
    await calendar.locator("h3").first().waitFor();
  };
  for(const [width,height] of [[320,640],[390,844],[768,1024],[1366,768],[1920,1080],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    const early=autoStart(ix,newTown(ix,heroNames,4));
    await loadTown(exportSave(early,new Date(0)));
    const advance=page.getByRole("button",{name:"Advance time",exact:true});
    await advance.tap();
    const dialog=page.getByRole("alertdialog",{name:"Advance time"});
    assert(await dialog.getByText("Next return",{exact:true}).isDisabled());
    assert(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    if(width===390){
      await dialog.getByText("When to stop",{exact:true}).tap();
      await dialog.getByRole("button",{name:"Use quiet months"}).tap();
      assert(!await dialog.getByLabel("Level choices").isChecked());
      await dialog.getByRole("button",{name:"Reset these four settings"}).tap();
      assert(await dialog.getByLabel("Level choices").isChecked());
      await dialog.getByText("When to stop",{exact:true}).tap();
    }
    if(width===768){
      await dialog.getByText("Next decision",{exact:true}).tap();
      await dialog.getByText("Stop",{exact:true}).dispatchEvent("click");
      await dialog.getByText(/Stopped by you/).waitFor();
    }
    if(width===390){
      await dialog.getByText("One week",{exact:true}).tap();
      await dialog.getByText(/Review household safety/).waitFor();
      assert.match(await dialog.innerText(),/Days 1–6/);
    }
    await page.keyboard.press("Escape");
    await dialog.waitFor({state:"hidden"});
    await loadTown(save);
    assert.match(await page.locator(".town-resources .campaign-date").innerText(),/31 Dec · Year 1/);
    await page.locator(".town-resources").getByRole("button",{name:/Winter ·/}).tap();
    await calendar.locator("h3").first().waitFor();
    const forecast=calendar.locator(".season-forecast");
    await forecast.locator("summary").tap();
    assert.equal(await forecast.locator("li").count(),7);
    assert.match(await forecast.innerText(),/Day 371 · 6 Jan · Year 2/);
    assert.match(await forecast.innerText(),/Winch Day/);
    assert(await forecast.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));
    await forecast.locator("summary").tap();
    assert.match(await calendar.innerText(),/Day 365 · 31 Dec · Year 1/);
    assert.match(await calendar.innerText(),/Day 366 · Founding Day · 1 Jan · Year 2/);
    const option=calendar.getByRole("button",{name:/Light a lamp/});
    await option.tap();
    await page.reload();
    await show();
    assert.equal(await option.getAttribute("aria-pressed"),"true");
    await month("December · Year 1","Winter");
    assert((await preview.innerText()).includes("Deadline · "+hero.name+" · Leave request"));
    assert(await previous.isDisabled());
    if(width===320||width===1366){
      const slot=()=>page.evaluate(()=>localStorage.getItem("dpb-slot-1"));
      const before=await slot();
      assert(before);
      await next.tap();
      await month("January · Year 2","Winter");
      assert.match(await preview.innerText(),/Founding Day/);
      assert.doesNotMatch(await preview.innerText(),/Leave request/);
      await next.tap();
      await month("February · Year 2","Winter");
      assert.match(await preview.innerText(),/28 days/);
      await next.tap();
      await month("March · Year 2","Spring");
      await previous.tap();
      await month("February · Year 2","Winter");
      await current.tap();
      await month("December · Year 1","Winter");
      assert(await previous.isDisabled());
      assert.ok(await slot()===before,"Browsing months changed the saved guild");
    }
    assert(await calendar.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));
    console.log("Calendar, monthly preview and tradition passed",width);
  }
}
