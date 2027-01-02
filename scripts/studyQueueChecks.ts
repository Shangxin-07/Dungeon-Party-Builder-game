import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {autoStart,newTown} from "../src/sim/town";
import {exportSave} from "../src/sim/save";

export async function studyQueueChecks(page:Page,load:(raw:string)=>Promise<void>){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.buildings.library=1;
  const hero=t.roster[0]!;
  t.records[hero.id]!.seen=["goblin","cave-troll","spider-matriarch"];
  const queue=page.locator(".study-queue");
  const add=queue.getByLabel("Add research priority");
  const shortcut=page.locator(".town-links").getByText("Research",{exact:true});
  for(const [width,height] of [[320,640],[390,844],[1366,768],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await load(exportSave(t,new Date(0)));
    await shortcut.tap();
    await add.selectOption("shard:diggings-library");
    await queue.getByText(/Waiting ·/).waitFor();
    await add.selectOption("monster:goblin");
    await queue.getByText(/Needs a researcher/).waitFor();
    await page.getByLabel("Put someone at a research desk").selectOption(hero.id);
    await add.selectOption("monster:cave-troll");
    await queue.getByText("Make first").last().tap();
    await page.getByText(/Current topic · Cave Troll/i).waitFor();
    await queue.getByText("Pause queue").tap();
    await page.reload();
    await shortcut.tap();
    await queue.getByText("Resume queue").waitFor();
    assert.match(await queue.locator("li").first().innerText(),/Cave Troll/i);
    assert.ok(await queue.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));
    await page.getByLabel(hero.name+" study assignment").selectOption("monster:goblin");
    await page.getByText(/Current topic · Goblin/i).waitFor();
    await queue.getByText("Resume queue").tap();
    await queue.getByText("Remove").first().tap();
    assert.equal(await queue.locator("li").count(),2);
    await queue.getByRole("button",{name:"Queue Spider Matriarch"}).tap();
    assert.match(await queue.locator("li").first().innerText(),/Spider Matriarch/);
    assert.equal(await queue.locator("li").count(),3);
    assert.equal(await page.getByLabel(hero.name+" study assignment").inputValue(),"monster:goblin");
    console.log("Research priorities and manual override passed at",width);
  }
}
