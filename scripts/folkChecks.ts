import {timeFixture} from "./timeFixture";
import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {autoStart,newTown} from "../src/sim/town";
import {settleResidents} from "../src/sim/town/residents";
import {exportSave} from "../src/sim/save";

export async function folkChecks(page:Page,loadTown:(raw:string)=>Promise<void>){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.day=55;
  Object.assign(t.buildings,{cottages:2,farm:1,market:1});
  t.gold=200;
  t.folk={count:7,food:2,jobs:{}};
  settleResidents(ix,t);
  const teacher=t.folk.residents!.find(r=>r.preferred==="post:lookout")!;
  teacher.shifts=5;
  const save=exportSave(t,new Date(0));
  const panel=page.locator("#folk-body");
  for(const [width,height] of [[320,640],[390,844],[768,1024],[1366,768],[1920,1080],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await loadTown(save);
    await page.getByRole("button",{name:"Townsfolk",exact:true}).last().tap();
    await panel.getByText(/First shortage on day 56/).waitFor();
    await panel.getByRole("button",{name:"One more at the Kitchen garden"}).tap();
    await panel.getByText(/7 grown · 7 eaten daily/).waitFor();
    await panel.getByRole("button",{name:"Buy 21 food · 42 gold"}).tap();
    await panel.getByText(/23\/40 food/).waitFor();
    await panel.locator("summary").filter({hasText:/^Meet the settlers/}).tap();
    await panel.getByRole("button",{name:"Assign "+teacher.hero.name+" · Lookout"}).tap();
    await panel.getByLabel("Apprentice for "+teacher.hero.name).selectOption({index:1});
    await panel.getByRole("button",{name:/Teach .*watch captain/}).tap();
    await panel.getByText(/Lesson tonight/).waitFor();
    assert(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));
    await panel.getByRole("button",{name:/Stop lessons/}).tap();
    await panel.getByLabel("Apprentice for "+teacher.hero.name).waitFor();
    await panel.getByText("Review Farm",{exact:true}).tap();
    await page.locator("#building-farm").waitFor();
    console.log("Townsfolk passed",width);
  }
  const peace=timeFixture("mended");
  Object.assign(peace.buildings,{cottages:1,farm:1});
  await page.setViewportSize({width:320,height:640});
  await loadTown(exportSave(peace,new Date(0)));
  await page.getByRole("button",{name:"Townsfolk",exact:true}).last().tap();
  await panel.locator("summary").filter({hasText:/^Settlement ·/}).tap();
  await panel.getByRole("button",{name:/Open Mill Lane/}).tap();
  await panel.getByText("Outer land · 0/25 places filled",{exact:true}).waitFor();
  assert(await panel.getByRole("button",{name:/Open River Bank/}).isDisabled());
  assert(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));
}
