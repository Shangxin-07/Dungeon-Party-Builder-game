import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {autoStart,newTown,buyPrice,shopStock} from "../src/sim/town";
import {exportSave} from "../src/sim/save";

export async function accessibilityChecks(page:Page,load:(raw:string)=>Promise<void>,fits:(s:string)=>Promise<void>){
  const town=autoStart(ix,newTown(ix,heroNames,4));
  town.buildings.market=1;
  town.stash=[];
  const item=ix.item(shopStock(ix,town)[0]!);
  town.gold=buyPrice(item);
  await page.setViewportSize({width:320,height:640});
  await load(exportSave(town,new Date(0)));
  for(const selector of [".menu-burger",".tut-restart",".scene-toggle"]){
    const box=await page.locator(selector).boundingBox();
    assert.ok(box&&box.width>=44&&box.height>=44,selector+" "+JSON.stringify(box));
  }
  await page.locator(".town-links").getByText(/Delegation/).press("Enter");
  const rules=page.locator(".delegation-desk .order-rule");
  await rules.first().waitFor();
  assert.ok(await rules.evaluateAll(labels=>labels.every(el=>el.getBoundingClientRect().height>=44)));
  await page.locator(".destinations").getByText("Town",{exact:true}).press("Enter");
  await page.locator(".town-links").waitFor();
  await page.emulateMedia({forcedColors:"active", reducedMotion:"reduce"});
  await page.locator(".menu-burger").press("Enter");
  await page.keyboard.press("Escape");
  await page.locator(".menu-burger:focus").waitFor();
  assert.ok(await page.locator(".menu-burger").evaluate(el=>parseFloat(getComputedStyle(el).outlineWidth)>=2));
  await page.emulateMedia({forcedColors:"none", reducedMotion:"reduce"});
  await page.locator(".town-links").getByText("Market",{exact:true}).press("Enter");
  await page.locator("#market-heading:focus").waitFor();
  const market=page.locator("#market-body");
  const buy=market.getByRole("button",{name:`Buy ${item.name} for ${town.gold} gold`,exact:true});
  assert.equal(await market.getByRole("button",{name:"Buy",exact:true}).count(),0);
  await buy.press("Enter");
  await fits("320px store room");
  const scale=await page.evaluate(()=>{
    const root=document.documentElement;
    const prior=root.style.fontSize;
    root.style.fontSize="200%";
    return prior;
  });
  await fits("320px Market at 200%");
  await page.evaluate(value=>{document.documentElement.style.fontSize=value},scale);
  const status=market.locator('[role="status"]:focus');
  await status.waitFor();
  assert.match(await status.innerText(),/0 gold remaining · 1 item in store/);
  await market.getByRole("button",{name:/^Sell for/}).press("Space");
  assert.match(await status.innerText(),/0 items in store/);
  await fits("keyboard transactions");
  console.log("Touch targets, keyboard return, trade names and balance passed");
}
