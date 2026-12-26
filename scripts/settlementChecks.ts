import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {addParty,autoStart,launch,newTown,queueJob} from "../src/sim/town";
import {exportSave} from "../src/sim/save";

export async function settlementChecks(page:Page,load:(raw:string)=>Promise<void>,fits:(label:string)=>Promise<void>){
  let town=autoStart(ix,newTown(ix,heroNames,1));
  town.day=100;
  town.dungeon.days=99;
  town.gold=1500;
  for(const b of ix.lib.buildings)town.buildings[b.id]=Math.min(3,b.levels.length);
  town.buildings.blacksmith=1;
  Object.assign(town.materials,{timber:25,"iron-ore":25});
  town.party=town.roster.slice(0,2).map(h=>h.id);
  town=addParty(ix,town,"Party A");
  town=launch(ix,town,heroNames,"Party A");
  town=queueJob(ix,town,"blacksmith","iron-bands");
  town.damaged=["market","tavern"];
  const raw=exportSave(town,new Date(0));
  const jumps=page.locator(".town-jumps");
  const list=page.locator(".live-map .map-directory");
  const filter=list.locator("select");
  const toggle=page.locator(".scene-toggle");
  const home=page.locator(".destinations").getByText("Town",{exact:true});
  for(const [width,height] of [[320,640],[360,800],[1366,768],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await load(raw);
    assert.match(await jumps.innerText(),new RegExp((town.roster.length-2)+" home · 2 away"));
    for(const visible of [true,false]){
      assert.equal(await page.locator(".live-map svg.townmap").count(),Number(visible));
      if(width===1366) {
        await jumps.getByText("Directory").press("Enter");
        await page.keyboard.press("Tab");
        assert.ok(await filter.evaluate(el=>el===document.activeElement));
      } else await jumps.getByText("Directory").tap();
      await filter.waitFor();
      await list.locator(".service-card").nth(ix.lib.buildings.length-1).waitFor();
      assert.equal(await list.locator(".site-art image").count(),ix.lib.buildings.length);
      await fits("full directory "+width);
      await filter.selectOption("Repairs");
      assert.equal(await list.locator(".service-card").count(),2);
      await list.locator("[data-site=tavern] .site-info").tap();
      await page.locator("#building-tavern .damaged-note").waitFor();
      await home.tap();
      await page.waitForFunction(()=>document.activeElement?.matches("[data-site=tavern] .site-info"));
      assert.equal(await filter.inputValue(),"Repairs");
      await filter.selectOption("Upgrades ready");
      await list.locator("[data-site=blacksmith]").waitFor();
      await filter.selectOption("Workshops");
      await list.locator("[data-site=blacksmith] .bench-link").tap();
      await page.locator("#bench-blacksmith .site-art image").waitFor({state:"attached"});
      await page.locator("#bench-blacksmith .bench-state progress").waitFor();
      assert.equal(await page.locator("#bench-blacksmith .icon-letter").count(),0);
      await fits("workshop "+width);
      await home.tap();
      await list.locator("summary").tap();
      await jumps.getByText("Staffing").tap();
      await page.locator(".duty-list[open]").waitFor();
      await jumps.getByText("Shortcuts").tap();
      await page.waitForFunction(()=>document.activeElement?.matches(".town-links > button"));
      await jumps.getByRole("button",{name:/Crews/}).tap();
      await page.waitForFunction(()=>document.activeElement?.matches(".filed-crews button"));
      await fits("mature settlement "+width+" map "+visible);
      await toggle.tap();
    }
    if(width===360){
      for(const scale of ["200","auto"]){
        await page.locator(".menu-burger").click();
        await page.locator(".menu-list").getByText("Video",{exact:true}).click();
        await page.getByLabel("Interface scale").selectOption(scale);
        await page.keyboard.press("Escape");
        if(scale==="200"){
          await jumps.getByText("Directory").tap();
          await filter.selectOption("Repairs");
          await fits("directory at 200%");
          await toggle.tap();
          assert.equal(await filter.inputValue(),"Repairs");
          await fits("hidden map at 200%");
          await toggle.tap();
          await list.locator("summary").tap();
        }
      }
    }
    console.log("Mature settlement with and without map passed",width);
  }
}
