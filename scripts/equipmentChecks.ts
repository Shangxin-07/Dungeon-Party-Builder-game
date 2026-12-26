import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {addParty,autoStart,newTown} from "../src/sim/town";
import {xpForLevel} from "../src/sim/levels";
import {exportSave} from "../src/sim/save";

export async function equipmentChecks(page:Page,load:(s:string)=>Promise<void>,fits:(label:string)=>Promise<void>){
  const start=autoStart(ix,newTown(ix,heroNames,5));
  const [fighter,mage]=start.roster;
  assert.ok(fighter&&mage);
  start.party=[fighter.id,mage.id];
  start.buildings.blacksmith=3;
  start.gold=200;
  start.stash=["iron-sword"];
  for(const [h,role,level,weapon] of [[fighter,"fighter",11,"sword"],[mage,"mage",12,"staff~2~plain~none~0"]] as const){
    h.classId=role;
    h.classes={[role]:level};
    h.level=level;
    h.xp=xpForLevel(ix,level);
    h.equipment={weapon};
    h.levelUps=[{level,classId:role,offers:[],freeStat:level===12}];
  }
  const save=exportSave(addParty(ix,start),new Date(0));
  const sheet=page.locator(".character");
  const comparisons=page.locator(".weapon-review");
  const button=(name:string)=>sheet.getByRole("button",{name,exact:true});
  for(const [width,height] of [[320,640],[390,844],[1366,768],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await load(save);
    for(const h of [fighter,mage]){
      await page.locator(".filed-crews .portrait").nth(h===fighter?0:1).tap();
      await button("Growth").tap();
      const level=sheet.locator(".levelup");
      await level.getByText(/Perks complete/).waitFor();
      assert.equal(await button("Learn it").count(),0);
      if(h===mage){
        assert.ok(await button("Apply point").isDisabled());
        await level.locator("select").selectOption("END");
        await button("Apply point").tap();
      }else await button("Finish level").tap();
      await level.waitFor({state:"detached"});
      await button("Gear").tap();
      if(h===mage){
        await sheet.getByRole("button",{name:/Compare Iron-shod Staff/}).tap();
        assert.match(await sheet.locator(".compare-work table").innerText(),/Spell power.*\+2/);
      }
      await page.keyboard.press("Escape");
    }
    await page.locator(".destinations").getByText("Guild",{exact:true}).tap();
    await page.locator(".desk-tools").getByText("Prepare expedition").tap();
    await page.locator(".draft-nav").getByText("Equipment").tap();
    const offer=(name:string)=>comparisons.locator("details").filter({hasText:name});
    await offer("Greatsword").locator("summary").tap();
    assert.match(await offer("Greatsword").innerText(),/Lose · Disarm/);
    assert.match(await comparisons.innerText(),/Stores · free/);
    await fits("weapon review "+width);
    await offer("Greatsword").getByRole("button").tap();
    await comparisons.getByRole("status").getByText(/25 gold left/).waitFor();
    await offer("Iron-shod Staff").locator("summary").tap();
    assert.ok(await offer("Iron-shod Staff").getByRole("button").isDisabled());
    assert.match(await comparisons.innerText(),/Short 45 gold/);
    await fits("limited gold "+width);
    console.log("Weapon comparisons, shared gold and exhausted perks passed",width);
  }
}
