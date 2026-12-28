import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {autoStart,newTown,rest} from "../src/sim/town";
import {exportSave} from "../src/sim/save";

export async function raidChecks(page:Page,load:(raw:string)=>Promise<void>){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.day=71;
  t.gold=900;
  t.dungeon.days=70;
  t.dungeon.floors[1]!.population=35;
  t.dungeon.pressure={charge:0,waves:2,pending:{floor:2,siege:true,due:70,firstEstimate:{day:69,strength:25}}};
  const joint=structuredClone(t);
  joint.materials.timber=10;
  for(const f of joint.dungeon.floors)f.population=30;
  joint.dungeon.pressure={charge:0,waves:4,pending:{floor:2,allies:3,siege:false,due:72}};
  const dawn=rest(ix,t,heroNames);
  assert.ok(dawn.raids.at(-1)?.log.length);
  for(const [width,height] of [[320,640],[390,844],[1366,768],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await load(exportSave(joint,new Date(0)));
    const watch=page.locator(".wall-watch").first();
    await watch.locator("summary").tap();
    await watch.getByText(/Floor 3 · Reinforcements/).waitFor();
    assert.match(await watch.innerText(),/Joint raid/i);
    assert(await watch.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    await watch.getByText("Brace gate",{exact:true}).tap();
    await watch.getByText("Muster watch",{exact:true}).tap();
    await watch.getByText(/Both preparations in place/).waitFor();
    await load(exportSave(t,new Date(0)));
    await page.locator(".next-day button").first().tap();
    const box=page.getByRole("dialog",{name:"Morning audience"});
    const report=box.locator(".night-account");
    await report.waitFor();
    assert.match(await report.innerText(),/Day 69 warning · 25 projected attack/);
    assert.equal(await report.locator(".night-guard").count(),dawn.raids.at(-1)!.defenders.length);
    assert.deepEqual(await report.locator("button,div,summary").evaluateAll(els=>
      els.filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+1).map(e=>e.className)),[]);
    await box.getByText("Close",{exact:true}).tap();
    await load(exportSave({...dawn,raids:[]},new Date(0)));
    await page.locator(".destinations").getByText("Pit",{exact:true}).tap();
    await page.locator(".raid-ledger>summary").tap();
    await page.locator(".raid-ledger>details>summary").first().tap();
    const old=page.locator(".raid-ledger .night-account").first();
    await old.waitFor();
    assert.match(await old.innerText(),/At the wall/);
    assert.equal(await old.getByText("Watch the fight").count(),0);
    await old.getByText("Review defences").tap();
    await page.locator("#wall-plan.flash").waitFor();
    if(width===320){
      await load(exportSave(dawn,new Date(0)));
      await page.locator(".morning-link").tap();
      await report.getByText(/Review repairs/).first().tap();
      await page.locator("#building-market .damaged-note").waitFor();
      await load(exportSave(dawn,new Date(0)));
      await page.locator(".morning-link").tap();
      await report.getByText(/Plan expedition for/).tap();
      await page.locator("#party-heading.flash").waitFor();
      await load(exportSave(dawn,new Date(0)));
      await page.locator(".morning-link").tap();
      await report.getByText("Watch the fight").tap();
      await page.locator("#watch-heading").waitFor();
    }
    console.log("Raid review passed",width);
  }
}
