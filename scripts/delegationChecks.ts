import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {autoStart,newTown} from "../src/sim/town";
import {exportSave} from "../src/sim/save";
import {gearId,stateFor} from "../src/sim/equipment";

export async function delegationChecks(page:Page,load:(raw:string)=>Promise<void>){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.gold=500;
  t.buildings.blacksmith=1;
  t.buildings.market=1;
  t.stash=[];
  t.roster[0]!.equipment.weapon=gearId({...stateFor(ix.item("longsword")),wear:12});
  const desk=page.locator(".delegation-desk");
  const shortcut=page.locator(".town-links").getByText(/Delegation/);
  for(const [width,height] of [[320,640],[390,844],[1366,768],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await load(exportSave(t,new Date(0)));
    await shortcut.tap();
    await desk.locator("select").selectOption("12");
    await desk.getByLabel("Roll of Bandages target").fill("3");
    await desk.getByLabel("Daily limit in gold").fill("29");
    assert.match(await desk.innerText(),/29 gold → 471 left/);
    await desk.getByText("Enable daily orders").tap();
    await desk.getByText("Run now · 29 gold").tap();
    await desk.getByText("Pause orders").tap();
    await page.reload();
    await shortcut.tap();
    await desk.getByText("Resume orders").waitFor();
    assert.match(await desk.innerText(),/29 gold spent today/);
    assert.ok(await desk.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));
    await desk.getByText("Resume orders").tap();
    await desk.getByText("Skip tomorrow").tap();
    await desk.getByText("Undo skip").waitFor();
    await desk.getByText("Turn off").tap();
    await desk.getByText("Enable daily orders").waitFor();
    console.log("Delegation passed at",width);
  }
}
