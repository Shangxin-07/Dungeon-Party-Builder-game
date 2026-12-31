import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {addParty,autoStart,newTown} from "../src/sim/town";
import {quit} from "../src/sim/town/days";
import {leaveDay} from "../src/sim/town/leave";
import {exportSave} from "../src/sim/save";

export async function letterChecks(page:Page,load:(raw:string)=>Promise<void>){
  const t=addParty(ix,autoStart(ix,newTown(ix,heroNames,4)),"First shift");
  const [hero,friend]=t.roster;
  assert.ok(hero&&friend);
  t.personal={next:99,serial:1,away:[],care:0,visits:{},bereaved:{},
    need:{id:hero.id,kind:"pastime",scene:0,due:t.day,next:t.day,later:0},
    events:[{id:hero.id,day:t.day,title:"A quiet afternoon",words:"We made it home for tea.",major:false}]};
  t.companions.requests.push({id:"pair",who:friend.id,friend:hero.id,name:hero.name,day:t.day,reason:"friends",state:"open"});
  const save=exportSave(t,new Date(0));
  const box=page.getByRole("dialog",{name:"Guild inbox"});
  const article=box.locator(".personal-letter");
  const fits=async()=>{
    assert.deepEqual(await box.locator(".mailbox,.mail-list,.letter-actions,.letter-sender,.ledger-page,.mail-row").evaluateAll(els=>
      els.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className)),[]);
  };
  for(const [width,height] of [[320,640],[390,844],[1366,768],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await load(save);
    await page.locator(".orders-desk .letter").tap();
    await article.waitFor();
    assert.match(await article.innerText(),/Due today/);
    assert.match(await article.innerText(),/First shift/);
    await article.locator(".creed").waitFor();
    await fits();
    await page.keyboard.press("Escape");
    await box.getByRole("searchbox").fill(hero.name);
    await box.locator(".mail-row").filter({hasText:"Last day"}).tap();
    const grant=article.getByText(/Grant leave/);
    if(width<500){
      await article.getByText("Reply ↓").tap();
      const rect=await grant.boundingBox();
      assert.ok(rect&&rect.y>=0&&rect.y+rect.height<=height);
    }
    assert.ok((await grant.boundingBox())!.height>=44);
    await grant.tap();
    await box.getByRole("status").filter({hasText:"Leave granted"}).waitFor();
    await box.getByText("Back to Decisions").tap();
    assert.equal(await box.getByRole("searchbox").inputValue(),hero.name);
    await box.getByText(/^Stories \(/).tap();
    await box.getByLabel("New only").check();
    await box.locator(".mail-row").filter({hasText:"A quiet afternoon"}).tap();
    await article.getByText("We made it home for tea.").waitFor();
    await article.locator(".letter-history > summary").tap();
    await article.locator(".letter-history details summary").filter({hasText:"Last day"}).tap();
    await article.getByText(/Your reply · Leave granted/).waitFor();
    await fits();
    await box.getByText("← Stories").tap();
    assert.equal(await box.locator(".mail-row").filter({hasText:"A quiet afternoon"}).count(),0);
    await page.reload();
    await page.locator(".orders-desk button").filter({hasText:"Decisions ("}).tap();
    await box.getByText("Archive",{exact:true}).tap();
    await box.getByRole("searchbox").fill("Leave granted");
    await box.locator("summary").filter({hasText:"Last day"}).tap();
    await box.getByText(/Your reply · Leave granted/).waitFor();
    assert.equal(await box.locator("details button").count(),0);
    await load(save);
    await page.locator(".orders-desk button").filter({hasText:"Decisions ("}).tap();
    await box.locator(".mail-row").filter({hasText:"A companion"}).tap();
    await article.getByText("Accept & plan").tap();
    await page.locator("#crew-requests").waitFor();
    assert.equal(await box.count(),0);
    console.log("Personal letters, saved replies and companion planning passed",width);
  }

  const rival=autoStart(ix,newTown(ix,heroNames,4));
  const veteran=rival.roster[0]!;
  veteran.motivation="knowledge";
  rival.leadership={score:-2,history:[]};
  quit(ix,rival,veteran);
  rival.day+=7;
  leaveDay(ix,rival,()=>{});
  const exit=rival.companions.exits!.at(-1)!;
  assert.equal(exit.letter,"rival");
  assert.ok(exit.banner);
  rival.leadership.score=0;
  rival.day=exit.banner.back;
  leaveDay(ix,rival,()=>{});
  await page.setViewportSize({width:320,height:640});
  await load(exportSave(rival,new Date(0)));
  await page.locator(".orders-desk button").filter({hasText:"Decisions ("}).tap();
  const invitation=box.locator(".mail-row").filter({hasText:"Back from The Ink Society"});
  await invitation.waitFor();
  await invitation.tap();
  const welcome=article.getByRole("button",{name:"Welcome back",exact:true});
  await welcome.waitFor();
  await fits();
  await welcome.tap();
  await box.getByRole("status").filter({hasText:"Welcomed back"}).waitFor();
  await fits();
  console.log("Returning rival invitation and receipt passed at 320");
}
