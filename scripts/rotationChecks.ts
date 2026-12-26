import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {autoStart,newTown,addParty} from "../src/sim/town";
import {exportSave} from "../src/sim/save";

export async function rotationChecks(page:Page,load:(raw:string)=>Promise<void>){
  let t=autoStart(ix,newTown(ix,heroNames,4));
  t.roster[3]!.equipment={...t.roster[1]!.equipment};
  t.roster[0]!.fatigue=90;
  for(const i of [0,1])t=addParty(ix,{...t,party:t.roster.filter((_,n)=>n%2===i).map(h=>h.id)});
  const panel=page.locator(".crew-files .rotation-panel");
  const review=page.locator(".town-links").getByText("Review rotation →");
  for(const [width,height] of [[320,640],[390,844],[1366,768],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await load(exportSave(t,new Date(0)));
    await review.tap();
    await panel.getByText("Next up · Party B").waitFor();
    assert.match(await panel.innerText(),/full rest to day/);
    await panel.getByText(/Choose rotation/).tap();
    await panel.getByRole("checkbox",{name:"Party A"}).tap();
    await panel.getByText(/Hold the rotation/).waitFor();
    await page.reload();
    await review.tap();
    await panel.getByText(/Hold the rotation/).waitFor();
    await panel.getByText(/Reserves ·/).tap();
    assert.match(await panel.innerText(),/Up to 2 porters/);
    assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));
    await panel.getByText("Review Party A →").tap();
    await page.locator("#filed-0.flash").waitFor();
    console.log("Saved rotation and rest advice passed at",width);
  }
}

export async function developmentChecks(page:Page,load:(raw:string)=>Promise<void>){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  const h=t.roster[0]!;
  for(const member of t.roster.slice(0,2)){
    member.level++;
    member.levelUps=[{level:member.level,offers:[],freeStat:false}];
  }
  t.party=t.roster.slice(0,2).map(m=>m.id);
  const saved=addParty(ix,t);
  const panel=page.locator(".crew-files .rotation-panel");
  const open=async()=>{
    await page.locator(".destinations").getByText("Guild",{exact:true}).tap();
    await page.locator(".desk-tools").getByText("Roster",{exact:true}).tap();
    await page.locator("#review-upgrades > summary").tap();
  };
  const plans=page.locator("#review-upgrades");
  for(const [width,height] of [[320,640],[390,844],[1366,768],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await load(exportSave(saved,new Date(0)));
    await page.locator(".destinations").getByText("Guild",{exact:true}).tap();
    await panel.getByText(/Reserves ·/).tap();
    await panel.locator(".reserve-grid article summary").first().tap();
    await panel.getByText("Draft for one trip").first().tap();
    await page.locator("#party-heading.flash").waitFor();
    await page.locator(".desk-tools").getByText("Roster",{exact:true}).tap();
    await plans.locator(":scope > summary").tap();
    const choice=plans.getByLabel("Training plan for "+h.name);
    await choice.selectOption("class");
    await page.reload();
    await open();
    assert.equal(await choice.inputValue(),"class");
    assert.ok(await plans.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"training overflow "+width);
    await plans.getByText("Apply plans · 1").tap();
    await page.getByRole("alertdialog").getByText("Train heroes").tap();
    await plans.getByText("Apply plans · 0").waitFor();
    assert.equal(await plans.getByText(/Quick training ·/).count(),1);
    console.log("One-trip cover, persistent training and manual override passed",width);
  }
}
