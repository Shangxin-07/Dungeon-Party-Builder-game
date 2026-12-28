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
  t.materials["iron-ore"]=8;
  t.materials["iron-bands"]=0;
  t.workshops.blacksmith={workers:[t.roster[0]!.id],queue:[]};
  t.roster[0]!.equipment.weapon=gearId({...stateFor(ix.item("longsword")),wear:12});
  const desk=page.locator(".delegation-desk");
  const shortcut=page.locator(".town-links").getByText(/Delegation/);
  for(const [width,height] of [[320,640],[390,844],[1366,768],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await load(exportSave(t,new Date(0)));
    await shortcut.tap();
    await desk.getByLabel("Repair at").selectOption("12");
    await desk.getByLabel("Roll of Bandages target").fill("3");
    await desk.getByLabel("Daily limit in gold").fill("29");
    assert.match(await desk.innerText(),/29 gold → 471 left/);
    await page.locator(".destinations").getByText("Guild",{exact:true}).press("Enter");
    await page.locator(".destinations").getByText("Town",{exact:true}).press("Enter");
    await shortcut.tap();
    assert.equal(await desk.getByLabel("Daily limit in gold").inputValue(),"29");
    // Move back to Town within the same frame as the Guild activation.
    // A stale focus transfer used to send the next Enter to Crews instead.
    const nav=page.locator(".destinations");
    const town=nav.getByRole("button",{name:"Town",exact:true});
    const guild=nav.getByRole("button",{name:"Guild",exact:true});
    await guild.evaluate((button,target)=>{
      if(!(button instanceof HTMLButtonElement) || !target)throw Error("Missing navigation buttons");
      button.focus();
      button.click();
      target.focus();
    },await town.elementHandle());
    await page.locator("#destination-tools").waitFor();
    await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve())));
    assert.ok(await town.evaluate(el=>el===document.activeElement),"Town should keep keyboard focus");
    await page.keyboard.press("Enter");
    await shortcut.tap();
    assert.equal(await desk.getByLabel("Daily limit in gold").inputValue(),"29");
    if(width===320||width===1366){
      await page.evaluate(raw=>localStorage.setItem("dpb-slot-2",raw),exportSave(t,new Date(0)));
      const play=async()=>{
        await page.locator(".menu-burger").click();
        await page.locator(".menu-list").getByText("Load",{exact:true}).click();
        await page.locator(".slots").getByRole("button",{name:"Play",exact:true}).first().press("Enter");
        await shortcut.tap();
      };
      await play();
      assert.equal(await desk.getByLabel("Daily limit in gold").inputValue(),"50");
      await play();
      assert.equal(await desk.getByLabel("Daily limit in gold").inputValue(),"29");
    }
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
    await desk.getByLabel("Blacksmith recipe").selectOption("iron-bands");
    await desk.getByLabel("Blacksmith stock target").fill("5");
    await desk.getByText("Ready to queue one batch").waitFor();
    await desk.getByText("Enable daily orders").tap();
    await desk.getByText("Run now · 0 gold").tap();
    await desk.getByText("Waiting for the queue to clear").waitFor();
    await page.reload();
    await shortcut.tap();
    assert.equal(await desk.getByLabel("Blacksmith stock target").inputValue(),"5");
    assert.ok(await desk.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));
    await desk.getByText("Manage bench →").tap();
    const smith=page.locator("#bench-blacksmith");
    await smith.getByRole("button",{name:"Make 2 sets of iron bands",exact:true}).tap();
    await smith.getByText("Do manual jobs first").tap();
    assert.match(await smith.locator(".queue li").last().innerText(),/Standing order/);
    await smith.getByText("Cancel batch and clear target").tap();
    assert.equal(await smith.locator(".queue li").count(),1);
    console.log("Delegation and workshop priority passed at",width);
  }
}
