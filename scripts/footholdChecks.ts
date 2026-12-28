import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {autoStart,newTown} from "../src/sim/town";
import {addNewFloors} from "../src/sim/dungeon";
import {exportSave} from "../src/sim/save";

export async function footholdChecks(page:Page,loadTown:(raw:string)=>Promise<void>) {
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.day=220;
  t.dungeon.hearts.hearthstone={reached:1,shut:{day:200,by:"Party A"}};
  addNewFloors(ix,t.dungeon);
  t.dungeon.stones[5]={stone:"seal-stone-old-delve-bound",day:219,setting:"shut",strain:0,level:1,damaged:false};
  t.digs[5]={"forward-camp":{level:1}};
  t.dungeon.floors[4]!.population=1;
  t.materials={planks:17,"iron-bands":5};
  t.buildings["mine-cage"]=5;
  t.gold=1600;
  const sample=exportSave(t,new Date(0));
  const panel=page.locator("#foothold");
  const click=async(name:string)=>panel.getByRole("button",{name,exact:true}).tap();
  for(const [width,height] of [[320,640],[390,844],[1366,768],[3840,2160]] as const) {
    await page.setViewportSize({width,height});
    await loadTown(sample);
    await page.locator(".destinations").getByText("Pit",{exact:true}).tap();
    await page.getByRole("button",{name:"Foothold",exact:true}).tap();
    await click("Open foothold");
    await page.locator(".confirm-box").getByText("Cancel",{exact:true}).tap();
    await click("Open foothold");
    assert.match(await page.locator(".confirm-box").innerText(),/400 gold left/);
    await page.locator(".confirm-box .btn-main").tap();
    await panel.getByText(/Opened day 220/).waitFor();
    await click("Close foothold");
    await click("Reopen foothold");
    await panel.getByText("Open",{exact:true}).waitFor();
    assert(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth));
    await panel.getByLabel("Freight route").selectOption("cage");
    await click("Load missing parts");
    await panel.getByText(/7\/16 loaded/).waitFor();
    await click("Send to floor 5");
    await page.locator(".confirm-box").getByText("Cancel",{exact:true}).tap();
    await click("Send to floor 5");
    await page.locator(".confirm-box .btn-main").tap();
    await panel.getByText(/7 reserved for delivery/).waitFor();
    await click("Close foothold");
    await panel.getByText(/Paused · 1 day left/).waitFor();
    await click("Reopen foothold");
    await panel.getByText(/Due day 221/).waitFor();
    await click("Floor 5 dig sites");
    await page.locator("#dig-floor-5").waitFor();
    const stocked={...t,gold:2000,materials:{},foothold:{founded:220,paused:false,visits:0,
      stock:{planks:5,"iron-bands":2,glowcap:1}}};
    await loadTown(exportSave(stocked,new Date(0)));
    await page.locator(".destinations").getByText("Pit",{exact:true}).tap();
    await page.getByRole("button",{name:"Foothold",exact:true}).tap();
    await panel.getByLabel("Light the return path").check();
    await click("Build dry store");
    assert.match(await page.locator(".confirm-box").innerText(),/500 left/);
    await page.locator(".confirm-box .btn-main").tap();
    await panel.getByText(/Due day 224/).waitFor();
    await panel.getByText(/Supply cache · 1\/8/).waitFor();
    assert(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    const ready={...stocked,gold:3500,folk:{count:2,food:12,jobs:{}},foothold:{...stocked.foothold,storeLevel:1,
      stock:{planks:10,"iron-bands":4,glowcap:1,"deep-silver":2},
      facilities:{barracks:{enabled:false,uses:0}}}};
    await loadTown(exportSave(ready,new Date(0)));
    await page.locator(".destinations").getByText("Pit",{exact:true}).tap();
    await page.getByRole("button",{name:"Foothold",exact:true}).tap();
    await panel.getByLabel(/Barracks · Off/).check();
    await panel.getByLabel(/Barracks · Ready/).waitFor();
    await panel.getByText(/Assign settlers/).tap();
    await panel.getByLabel("Floor 5 watch duty").selectOption({index:1});
    await panel.getByText(/Stair watch \+2 defence/).waitFor();
    await panel.getByLabel("Floor 5 barracks duty").selectOption({index:1});
    await panel.getByText(/2 crews\/day/).waitFor();
    await panel.getByLabel(/Keep the last/).check();
    assert(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    await panel.getByRole("button",{name:/^Release /}).first().tap();
    await panel.getByText(/Stair watch \+0 defence/).waitFor();
    await panel.getByLabel("Floor 5 project").selectOption("infirmary");
    await click("Build infirmary");
    assert.match(await page.locator(".confirm-box").innerText(),/1300 left/);
    await page.locator(".confirm-box .btn-main").tap();
    await panel.getByText(/Due day 226/).waitFor();
    assert(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    console.log("Foothold passed",width);
  }
}
