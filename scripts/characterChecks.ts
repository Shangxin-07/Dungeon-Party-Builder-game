import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {addParty,autoStart,launch,newTown} from "../src/sim/town";
import {xpForLevel} from "../src/sim/levels";
import {exportSave} from "../src/sim/save";

export async function characterChecks(page:Page,load:(s:string)=>Promise<void>){
  const start=autoStart(ix,newTown(ix,heroNames,5));
  start.party=start.roster.slice(0,3).map(h=>h.id);
  start.buildings.blacksmith=2;
  start.gold=500;
  start.materials["iron-ore"]=5;
  start.roster[0]!.equipment.weapon="sword~1~plain~precision~6";
  start.stash=["staff","ring-focus"];
  const t=addParty(ix,start);
  const face=page.locator(".filed-crews .portrait").first();
  const sheet=page.locator(".character");
  const tab=(name:string)=>sheet.locator("nav").getByText(name,{exact:true});
  const select=sheet.locator(".compare-work select");
  const check=async()=>{
    const bad=await sheet.evaluate(e=>[e,...e.querySelectorAll(".character-body,.loadout,.compare-work,.sheet-columns,header,nav")].filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.className));
    assert.deepEqual(bad,[]);
  };
  for(const [width,height] of [[320,640],[390,844],[1366,768],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await load(exportSave(t,new Date(0)));
    await face.tap();
    await sheet.locator("header .creed").waitFor();
    await check();
    for(const name of ["Personality","Relationships","Stats","Growth","History","Gear"]){
      await tab(name).tap();
      if(name==="Stats")assert.deepEqual(await sheet.locator("h3").allTextContents(),["Primary stats","Derived stats","Skills"]);
      if(name==="Stats"){
        for(const label of ["STR","Attack","Medicine"]){
          const stat=sheet.locator(".attribute-grid button").filter({hasText:label});
          await stat.tap();
          assert.match(await sheet.locator(".attribute-detail").innerText(),/ = /);
          await stat.tap();
        }
      }
      if(name==="Growth"){
        await sheet.getByText("Combat abilities",{exact:true}).waitFor();
        await sheet.locator("summary").filter({hasText:"Next class level"}).first().tap();
        await sheet.getByRole("progressbar").waitFor();
      }
      if(name==="Personality")await sheet.getByText("Preferences",{exact:true}).waitFor();
      if(name==="History"){
        const dismiss=sheet.locator("button.danger");
        assert.equal(await dismiss.evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(128, 43, 52)");
        await dismiss.tap();
        const dialog=page.getByRole("alertdialog");
        const cancel=dialog.getByRole("button",{name:"Cancel"});
        await cancel.waitFor();
        assert.ok(await cancel.evaluate(el=>el===document.activeElement));
        await cancel.tap();
        await dismiss.waitFor();
      }
      await check();
    }
    await select.selectOption("Equip · Staff");
    await sheet.locator("table").waitFor();
    await sheet.locator(".attack-maths").waitFor();
    assert.match(await sheet.locator("table").innerText(),/Accuracy/);
    await check();
    await page.keyboard.press("Escape");
    await page.waitForFunction(()=>document.activeElement?.matches(".filed-crews .portrait"));
    await face.press("Enter");
    await tab("Gear").tap();
    assert.match(await sheet.innerText(),/precision/i);
    await select.selectOption("Repair");
    await sheet.locator(".commit-gear").tap();
    await sheet.getByText("Completed · Repair").waitFor();
    await select.selectOption("Reforge to Fine");
    await sheet.locator(".commit-gear").tap();
    await sheet.getByText("Completed · Reforge to Fine").waitFor();
    await select.selectOption("Equip · Staff");
    await sheet.locator(".commit-gear").tap();
    await sheet.getByText("Completed · Equip · Staff").waitFor();
    await sheet.getByText("Close",{exact:true}).tap();
    await page.locator(".destinations").getByText("Guild",{exact:true}).tap();
    await page.locator(".desk-tools").getByText("Roster",{exact:true}).tap();
    await page.locator("#roster-body .hero-toggle").first().tap();
    await tab("Gear").tap();
    assert.match(await sheet.locator(".gear-pair").innerText(),/Staff/);
    await page.keyboard.press("Escape");
    const training=structuredClone(t);
    const h=training.roster[0]!;
    h.classId="fighter";
    h.classes={fighter:4};
    h.level=5;
    h.xp=xpForLevel(ix,5);
    h.levelUps=[{level:5,offers:[],freeStat:true}];
    await load(exportSave(training,new Date(0)));
    await face.tap();
    await tab("Growth").tap();
    await sheet.locator("summary").filter({hasText:"Power Strike"}).tap();
    assert.match(await sheet.innerText(),/per hit before armour/);
    await sheet.locator(".offers button").filter({hasText:"Fighter 4"}).tap();
    const commit=sheet.getByRole("button",{name:"Commit level to Fighter"});
    await commit.waitFor();
    await check();
    await tab("Stats").tap();
    await tab("Growth").tap();
    await sheet.locator(".offers button").filter({hasText:"Fighter 4"}).tap();
    await commit.tap();
    await sheet.getByRole("radio").first().tap();
    await sheet.locator(".levelup select").selectOption("END");
    assert.match(await sheet.locator(".level-preview").innerText(),/END base/);
    await check();
    await sheet.getByText("Learn it",{exact:true}).tap();
    await sheet.getByText("Fighter · Level 5",{exact:true}).waitFor();
    assert.equal(await sheet.locator(".levelup").count(),0);
    await page.keyboard.press("Escape");
    const personal=structuredClone(t);
    const owner=personal.roster[0]!, friend=personal.roster[1]!;
    owner.alignment="good";
    owner.moraleLog=[{day:1,amount:-3,reason:"Missed a shared meal"}];
    personal.records[owner.id]!.reflection={toward:"neutral",reasons:["Shared the last loaf","Kept watch","Paid a debt"].map(why=>({day:1,why}))};
    personal.companions.bonds[owner.id]=[{id:friend.id,name:friend.name,returns:6,rescues:1,last:1,savedOn:1,floor:1,relationship:"friends"}];
    personal.companions.requests.push({id:"test-companions",who:owner.id,friend:friend.id,name:friend.name,day:1,reason:"We shared a watch.",state:"open"});
    await load(exportSave(personal,new Date(0)));
    await face.tap();
    await sheet.getByRole("button",{name:/Reconsider alignment/}).tap();
    assert.match(await sheet.innerText(),/Missed a shared meal/);
    await sheet.locator("summary").filter({hasText:"Reconsider alignment"}).tap();
    await check();
    await sheet.getByText("Become Neutral",{exact:true}).tap();
    await sheet.locator("header .creed").filter({hasText:"Neutral"}).waitFor();
    const verdict=sheet.locator("details").filter({has:page.locator("summary").filter({hasText:"Last alignment decision"})});
    if(!await verdict.evaluate(el=>el.hasAttribute("open")))await verdict.locator("summary").tap();
    assert.match(await sheet.innerText(),/Shared the last loaf/);
    await tab("Relationships").tap();
    await sheet.locator(".bond-entry summary").filter({hasText:friend.name}).first().tap();
    assert.match(await sheet.innerText(),/helped bring/);
    await sheet.getByText("Accept",{exact:true}).tap();
    await sheet.getByText(/Cancel promise/).waitFor();
    await sheet.locator("summary").filter({hasText:"Do something kind"}).tap();
    await sheet.getByRole("button",{name:/Have boots fitted/}).tap();
    await sheet.getByRole("heading",{name:"Trust in you · +1"}).waitFor();
    await check();
    await page.keyboard.press("Escape");
    console.log("Character sheet, progression, relationships and gear passed",width);
  }
  await load(exportSave(launch(ix,t,heroNames,"Party A"),new Date(0)));
  await face.tap();
  await tab("Gear").tap();
  assert.equal(await select.count(),0);
  assert.match(await sheet.innerText(),/Read only/);
  await tab("Relationships").tap();
  assert.equal(await sheet.locator(".personal-panels button").count(),0);
  await page.keyboard.press("Escape");
}
