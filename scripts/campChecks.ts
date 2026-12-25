import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {newTown, rest, upgrade} from "../src/sim/town";
import {exportSave} from "../src/sim/save";
import {ix} from "../src/ui/game";

export async function campChecks(page:Page){
  // Only the isolated test origin. Start one night before the Guild Hall finishes.
  const seed=newTown(ix,heroNames,4,{camp:true});
  const fresh=exportSave(seed,new Date(0));
  seed.materials.timber=10;
  let t=upgrade(ix,upgrade(ix,seed,"palisade"),"guild-hall");
  for(let i=0;i<2;i++)t=rest(ix,t,heroNames);
  assert.ok(t.camp);
  const load=async(raw:string)=>{
    await page.evaluate(data=>{
      localStorage.clear();
      localStorage.setItem("dpb-slot-1",data);
    },raw);
    await page.goto("http://game.test/");
    await page.locator(".townbar").waitFor();
  };
  await page.setViewportSize({width:360,height:800});
  await load(fresh);
  await page.locator("#camp-body").getByText("View camp map →").tap();
  const map=page.locator("#townmap-body");
  await map.scrollIntoViewIfNeeded();
  await page.locator("#townmap-heading.flash").waitFor();
  await map.locator(".map-spot[aria-label^='Pit Gate site']").tap();
  await page.locator("#building-gate").getByText(/Build for 60 gold/).tap();
  await page.locator("#buildings-body").getByText("View camp map →").tap();
  await map.getByText(/1 workday left/).waitFor();
  assert.equal(await map.locator(".map-spot[aria-label^='Pit Gate site']").count(),0);
  await map.locator(".shift-key summary").tap();
  await map.locator(".shift-key button").filter({hasText:"Work the seam"}).tap();
  const seam=page.locator("#post-seam select");
  await seam.selectOption({index:1});
  await page.locator("#posts-body").getByText("View camp map →").tap();
  await map.locator(".shift-key summary").filter({hasText:"1 at work"}).waitFor();
  // Leave the campaign document before replacing its autosaved state.
  await page.goto("http://game.test/?playtest=portraits");
  await load(exportSave(t,new Date(0)));
  await page.locator(".next-day button").first().tap();
  const opening=page.locator(".opening-day");
  await opening.waitFor();
  assert.match(await opening.innerText(),/seam has closed/);
  await page.locator(".live-map [aria-label='The guild wagons arrive']").waitFor();
  await opening.getByText(/Choose classes/).tap();
  await page.locator("#roster-body .train-box").first().waitFor();
  await page.reload();
  await opening.waitFor();
  await page.setViewportSize({width:3840,height:2160});
  await page.locator(".next-day button").first().click();
  await opening.waitFor({state:"detached"});
  assert.equal(await page.locator(".live-map [aria-label='The guild wagons arrive']").count(),0);
  console.log("Camp building, staffing, first shift and opening day passed");
}
