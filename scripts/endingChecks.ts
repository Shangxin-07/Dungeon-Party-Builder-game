import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {autoStart,newTown,launch} from "../src/sim/town";
import {beginChapter,chapterMorning} from "../src/sim/town/afterStone";
import {chooseWay,coreNews} from "../src/sim/town/core";
import {storyDay} from "../src/sim/town/story";
import {exportSave} from "../src/sim/save";

export async function endingChecks(page:Page,load:(raw:string)=>Promise<void>){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  const expedition=launch(ix,t,heroNames,"Lantern watch").outings[0]!;
  t.day=250;
  t.gold=5000;
  t.buildings.temple=1;
  t.buildings["black-market"]=1;
  Object.assign(t.materials,{"deep-silver":20,"iron-bands":20,"bone-dust":20,"spider-silk":20,glowcap:20});
  for(const [i,h] of ix.lib.hearts.entries()){
    expedition.left=70+i*80;
    expedition.result.core={heart:h.id,day:2,shut:true};
    if(i===0){
      const leaving=expedition.result.party.pop()!;
      expedition.result.deserters=[{hero:leaving,id:leaving.id,name:leaving.name,home:false,
        left:2,back:8,floor:h.floor,room:1,saw:1,from:"the guardian"}];
      coreNews(ix,t,expedition);
      expedition.result.party.push(leaving);
      delete expedition.result.deserters;
    }else coreNews(ix,t,expedition);
  }
  storyDay(ix,t);
  const save=exportSave(t,new Date(0));
  const combined=structuredClone(t);
  const edwin=combined.roster[0]!;
  combined.lossReports=[{id:"edwin",day:t.day,party:"Lantern watch",account:"The stairs fell.",
    people:[{id:"edwin",name:"Edwin",alignment:edwin.alignment,classId:edwin.classId,state:"dead"}]}];
  combined.pit.push({day:t.day-1,climbed:6,level:1,strength:12,defence:20,outcome:"held",damage:[],attack:{floor:1,siege:false}});
  const audience=page.getByRole("dialog",{name:"Morning audience"});
  await load(exportSave(combined,new Date(0)));
  await audience.getByText(/Edwin · Fallen/).waitFor();
  console.log("Casualty before victory");
  assert.equal(await page.locator(".final-page").count(),0);
  await page.keyboard.press("Escape");
  for(let i=0;i<3;i++){
    const ending=page.locator(".final-page");
    await ending.waitFor();
    assert.equal(await audience.count(),0);
    await ending.getByText("Keep playing").tap();
  }
  await audience.locator(".night-account").waitFor();
  assert.doesNotMatch(await audience.innerText(),/Edwin · Fallen/);
  await audience.getByText("Close",{exact:true}).click();
  await page.reload();
  await page.locator(".morning-link").click();
  assert.doesNotMatch(await audience.innerText(),/Edwin · Fallen/);
  await page.keyboard.press("Escape");
  const book=page.locator(".final-page");
  const fit=async()=>{
    assert.deepEqual(await page.locator(".final-page,.final-page div,.final-page button,.way-options section").evaluateAll(els=>
      els.filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+1).map(e=>e.className)),[]);
  };
  for(const [width,height,mend] of [[320,640,true],[390,844,false],[768,1024,true],[1366,768,false],[1920,1080,false],[3840,2160,true]] as const){
    await page.setViewportSize({width,height});
    await load(save);
    await book.getByText(/Tamm, foreman/).waitFor();
    assert.match(await book.innerText(),/floor 6 .*Coalstone on floor 7/);
    await book.locator(".final-roll .creed").first().waitFor();
    const missing=expedition.result.party.at(-1)!;
    assert.ok((await book.innerText()).includes("Lost after deserting · "+missing.name));
    assert.equal(await book.locator(".final-roll .creed").count(),expedition.result.party.length-1);
    await fit();
    await book.getByText("Keep playing").tap();
    await book.getByText("The Coalstone sleeps",{exact:true}).waitFor();
    assert.match(await book.innerText(),/floor 8 .*Emberstone on floor 10/);
    await book.getByText("Keep playing").tap();
    await book.getByText("Compare endings").tap();
    await page.locator("#final-way.flash").waitFor();
    const name=mend?"Mend it":"Bind it";
    const title=mend?"The Emberstone is whole":"The Emberstone is bound";
    const other=mend?"The Emberstone is bound":"The Emberstone is whole";
    const choice=page.locator(".way-options").getByRole("button",{name,exact:true});
    await fit();
    await choice.tap();
    const confirm=page.getByRole("alertdialog");
    await confirm.getByText("Keep deciding").tap();
    await choice.tap();
    await confirm.getByText(/3000 gold left/).waitFor();
    await confirm.getByRole("button",{name,exact:true}).tap();
    await book.getByText(title,{exact:true}).waitFor();
    await book.locator(".final-voice .creed").first().waitFor();
    await fit();
    const chapter=mend?"The Long Peace":"The Kiln watch";
    await book.getByText("Review "+chapter).tap();
    await book.waitFor({state:"detached"});
    const panel=page.locator("#after-stone");
    await panel.getByText("Begin "+chapter).press("Enter");
    await panel.locator("p:focus").waitFor();
    await panel.getByText(/0 \/ 42 nights/).waitFor();
    assert(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    // Continuing must advance the same town and preserve its choice on reload.
    await page.locator(".next-day button").first().click();
    const advance=page.locator(".confirm-box").getByText("Next day",{exact:true});
    if(await advance.count())await advance.click();
    await page.waitForFunction(day=>JSON.parse(localStorage.getItem("dpb-slot-1")!).town.day===day,t.day+1);
    await page.reload();
    await page.locator(".destinations").getByText("Journal",{exact:true}).tap();
    await page.locator("#destination-tools").getByText("Endings",{exact:true}).tap();
    const archive=page.locator("#ending-archive.flash");
    await archive.waitFor();
    assert.equal(await archive.getByText(new RegExp(other)).count(),0);
    await archive.getByText(new RegExp(title)).tap();
    await book.getByText(title,{exact:true}).waitFor();
    await book.getByText(/1 \/ 42 nights/).waitFor();
    await book.getByText("Close",{exact:true}).tap();
    if(width===390){
      await page.getByText("Retire this guild",{exact:true}).tap();
      await confirm.getByText("Confirm retirement").tap();
      await page.locator(".guild-end #ending-archive").getByText(new RegExp(title)).tap();
      await book.getByText("Close",{exact:true}).tap();
    }
    const finished=beginChapter(chooseWay(ix,t,ix.lib.hearts.at(-1)!,mend?"mended":"bound"));
    finished.day+=42;
    chapterMorning(ix,finished);
    for(const e of Object.values(finished.endings!))e.read=true;
    finished.endings!["emberstone/"+(mend?"mended":"bound")]!.read=false;
    await load(exportSave(finished,new Date(0)));
    await book.getByText("Choose a legacy").tap();
    const pick=panel.getByRole("button",{name:mend?"Lantern Row":"The iron parapet",exact:true});
    assert.match(await pick.evaluate(el=>document.getElementById(el.getAttribute("aria-describedby")!)?.textContent??""),mend?/beds/:/town defence/);
    await pick.press("Enter");
    await confirm.waitFor();
    await page.keyboard.press("Escape");
    await confirm.waitFor({state:"detached"});
    await page.waitForFunction(()=>document.activeElement?.matches("#after-stone button"));
    assert(await pick.evaluate(el=>el===document.activeElement));
    await page.keyboard.press("Enter");
    await confirm.getByText("Choose legacy",{exact:true}).press("Enter");
    await panel.locator("p:focus").waitFor();
    await panel.getByText(mend?/Lantern Row ·/:/The iron parapet ·/).waitFor();
    assert.equal(await pick.count(),0);
    await panel.getByRole("button",{name:/Clear the old muster ground/}).tap();
    await confirm.getByText("Fund project",{exact:true}).tap();
    await panel.getByText("Town green · 1/3",{exact:true}).waitFor();
    assert(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    await panel.getByRole("button",{name:mend?/Begin A living from the town/:/Begin The relief watch/}).press("Enter");
    await panel.getByText(mend?/0 \/ 14 working days/:/0 \/ 28 secure nights/).waitFor();
    console.log("Endings and archive passed",width,name);
  }
}
