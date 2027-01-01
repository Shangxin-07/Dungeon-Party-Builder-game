import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {campaignNames} from "../src/content/names";
import {exportSave} from "../src/sim/save";
import {rest,type TownState} from "../src/sim/town";
import {appealQuote,respond} from "../src/sim/town/appeals";
import {ix} from "../src/ui/game";
import {timeFixture} from "./timeFixture";

export async function appealChecks(page:Page,load:(raw:string)=>Promise<void>){
  const t=timeFixture("mended");
  const panel=page.locator("#accounts-body .village-appeals");
  const current=panel.locator(".appeal-current");
  const offer=panel.locator(".appeal-offer");
  const dialog=page.locator(".confirm-box");
  const open=async(town?:TownState)=>{
    if(town)await load(exportSave(town,new Date(0)));
    else await page.reload();
    await page.locator(".town-links").getByText("Accounts",{exact:true}).tap();
    await panel.locator(":scope > summary").tap();
  };
  const fits=async()=>assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));

  await page.setViewportSize({width:320,height:640});
  await open(t);
  await offer.getByText("The seed jar",{exact:true}).waitFor();
  assert.equal(await offer.locator(".appeal-voices .creed").count(),2);
  assert(await offer.locator("[data-choice=share]").isDisabled());
  await offer.getByText(/Need 8 more food/).waitFor();
  await fits();
  await offer.locator("[data-choice=decline]").tap();
  await dialog.getByRole("button",{name:"Cancel",exact:true}).tap();
  await offer.locator("[data-choice=fund]").tap();
  await dialog.getByText(/Send 32 gold to Highwick now/).waitFor();
  await dialog.getByRole("button",{name:"Fund relief",exact:true}).tap();
  await current.getByText("Reply due day 294",{exact:true}).waitFor();
  assert.equal(await panel.locator("[data-choice]").count(),0);
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem("dpb-slot-1")!).town.appeals?.[0]?.choice==="fund");
  await open();
  await current.getByText("Who spoke",{exact:true}).tap();
  await current.locator(".appeal-voices").getByText("Wren",{exact:true}).waitFor();
  await fits();

  await page.setViewportSize({width:390,height:844});
  let paid=respond(ix,t,"fund",appealQuote(ix,t)!);
  for(let n=0;n<2;n++)paid=rest(ix,paid,campaignNames);
  await open(paid);
  await current.locator(".appeal-outcome").filter({hasText:/seed jar stayed sealed/}).waitFor();
  let late=t;
  while(late.day<305)late=rest(ix,late,campaignNames);
  const refused=respond(ix,late,"decline",appealQuote(ix,late)!);
  await open(rest(ix,refused,campaignNames));
  await offer.getByText("Smoke in the blankets",{exact:true}).waitFor();
  const previous=panel.locator(".appeal-history");
  await previous.locator("summary").first().tap();
  await previous.locator(".appeal-pending").filter({hasText:"Reply due day 312"}).waitFor();
  await fits();
  console.log("Village appeals, competing voices, confirmation, reload and overlapping replies passed at 320 and 390");
}
