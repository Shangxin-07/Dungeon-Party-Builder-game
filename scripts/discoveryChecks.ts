import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {autoStart,newTown,launchAndWait} from "../src/sim/town";
import {exportSave} from "../src/sim/save";

export async function discoveryChecks(page:Page,load:(raw:string)=>Promise<void>){
  const t=launchAndWait(ix,autoStart(ix,newTown(ix,heroNames,1)),heroNames);
  const trip=t.trips.at(-1)!;
  trip.result.outcome="returned";
  trip.result.shards=["diggings-bearer","bone-halls-cache"];
  const original=page.viewportSize()!;
  for(const [width,height] of [[320,640],[390,844],[1366,768],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await load(exportSave(t,new Date(0)));
    for(const panel of [".orders-desk",".debrief"]){
      const honours=page.locator(panel+" .shard-honour");
      await honours.first().waitFor();
      assert.equal(await honours.count(),2);
      assert.match(await honours.first().innerText(),/Skrag/);
      assert.ok(await honours.evaluateAll(nodes=>nodes.every(n=>n.scrollWidth<=n.clientWidth+1)));
      if(panel===".orders-desk")await page.locator(".orders-desk button").filter({hasText:"Skrag"}).click();
    }
  }
  await page.setViewportSize(original);
}
