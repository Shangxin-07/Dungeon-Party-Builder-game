import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {campaignNames} from "../src/content/names";
import {exportSave} from "../src/sim/save";
import {rest,type TownState} from "../src/sim/town";
import {councilQuote,vote} from "../src/sim/town/council";
import {businesses,localOrder} from "../src/sim/town/localWork";
import {ix} from "../src/ui/game";
import {timeFixture} from "./timeFixture";

export async function councilChecks(page:Page,load:(raw:string)=>Promise<void>){
  const start=timeFixture("mended");
  const [school,watch]=businesses(start);
  const lesson=localOrder(start,school!.shop.home,start.roster[1]!.id,3);
  const both=localOrder(lesson,watch!.shop.home,start.roster[0]!.id,0);
  const council=page.locator("#accounts-body .council");
  const summary=council.locator(":scope > summary");
  const current=council.locator(".council-current");
  const confirm=page.locator(".confirm-box");
  const open=async(t:TownState)=>{
    await load(exportSave(t,new Date(0)));
    await page.locator(".town-links").getByText("Accounts",{exact:true}).tap();
    await summary.tap();
  };
  const fits=async()=>assert(await council.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));

  await page.setViewportSize({width:320,height:640});
  await open(both);
  await council.getByText(/Wren · Teaching for Della/).waitFor();
  await council.getByText(/Tavish · Guarding for Nell/).waitFor();
  assert.equal(await council.locator("[data-choice]").count(),4);
  await fits();
  await council.locator("[data-choice=market]").tap();
  await confirm.getByText(/Households spend 2 gold on supplies/).waitFor();
  await confirm.getByRole("button",{name:"Cancel",exact:true}).tap();
  await council.locator("[data-choice=worker]").tap();
  await confirm.getByText(/Guild fees 10 gold · 2 gold diverted to hero tips/).waitFor();
  await confirm.getByRole("button",{name:"Pass law",exact:true}).tap();
  await current.getByText(/Workers’ share · Nights 292–298/).waitFor();
  assert.equal(await council.locator("[data-choice]").count(),0);
  await fits();

  // Read the actual browser save after confirmation before testing expiry.
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem("dpb-slot-1")!).town.council?.minutes[0]?.choice==="worker");
  await page.reload();
  await page.locator(".town-links").getByText("Accounts",{exact:true}).tap();
  await summary.tap();
  await current.getByText(/Workers’ share · Nights 292–298/).waitFor();

  await page.setViewportSize({width:390,height:844});
  let week=vote(both,"worker",councilQuote(both));
  for(let n=0;n<7;n++)week=rest(ix,week,campaignNames);
  await open(week);
  const past=council.locator(".council-minutes");
  await past.getByText(/Nights 292–298 · Workers’ share/).tap();
  await past.getByText(/14 completed shifts/).waitFor();
  await past.getByText("Who worked and who paid").tap();
  await past.getByText(/Night 292 · Wren · Teaching for Della/).waitFor();
  await fits();
  await council.locator("[data-choice=decline]").tap();
  await confirm.getByRole("button",{name:"Decline all",exact:true}).tap();
  await current.getByText(/All proposals declined · Nights 299–305/).waitFor();
  console.log("Town council previews, cancellation, voting, reload, minutes and refusal passed at 320 and 390");
}
