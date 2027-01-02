import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {autoStart,newTown,rest} from "../src/sim/town";
import {adventures,collectionTitle} from "../src/sim/town/adventures";
import {dispatchOverland,roadMorning} from "../src/sim/town/overland";
import {exportSave} from "../src/sim/save";

export async function adventureChecks(page:Page,loadTown:(raw:string)=>Promise<void>,fits:(label:string)=>Promise<void>){
  const town=autoStart(ix,newTown(ix,heroNames,4));
  town.day=152;
  town.gold=2000;
  const nav=page.locator(".destinations");
  const road=page.locator("#party-body .overland");
  const site=road.getByRole("combobox",{name:"Adventure site",exact:true});
  const objective=road.getByRole("combobox",{name:"Expedition objective",exact:true});
  const review=road.getByRole("button",{name:"Review adventure"});
  await page.setViewportSize({width:320,height:640});
  await loadTown(exportSave(town,new Date(0)));
  await nav.getByText("Guild",{exact:true}).click();
  await page.locator(".desk-tools").getByText("Prepare expedition").click();
  await page.locator("#party-body .draft-nav").getByText("Overland",{exact:true}).click();
  await road.getByRole("button",{name:"Regional adventures",exact:true}).press("Enter");
  await site.selectOption("mountains-3");
  await objective.selectOption("chorus");
  await road.getByText(/First complete Cross the glass cave/).waitFor();
  assert.ok(await review.isDisabled());
  await fits("Locked legendary expedition");
  await site.selectOption("ruins-2");
  await road.getByText(/Abandoned settlement · Settle the abandoned market/).waitFor();
  await site.selectOption("forest-1");
  assert.equal(await objective.inputValue(),"thread");
  await road.getByText("Readiness 78 · Need 50",{exact:true}).waitFor();
  await road.getByRole("checkbox",{name:/Take two days/}).check();
  await road.getByText("Readiness 93 · Need 50",{exact:true}).waitFor();
  await fits("Prepared forest expedition");
  await review.click();
  const box=page.locator(".confirm-box");
  await box.getByText(/Shepherd’s whistle/).waitFor();
  await fits("Adventure confirmation");
  await box.getByRole("button",{name:"Send expedition",exact:true}).click();
  await page.getByText(/Overland · .* · back day 161/).first().waitFor();

  // A separate return fixture shows the find on the regional chart.
  let returned=dispatchOverland(ix,town,{job:"survey",destination:"forest-1",avoidFords:false,
    adventure:{id:"thread",careful:true}});
  while(returned.overland!.active.length)returned=rest(ix,returned,heroNames);
  await loadTown(exportSave(returned,new Date(0)));
  await nav.getByText("Town",{exact:true}).click();
  const atlas=page.locator(".live-map .region-map");
  await atlas.locator(":scope > summary").press("Enter");
  await atlas.getByRole("combobox").selectOption("forest-1");
  const discoveries=atlas.getByRole("region",{name:"Site discoveries"});
  await discoveries.getByText(/Shepherd’s whistle · Day 161/).waitFor();
  await discoveries.getByText(/Rig a hoist/).waitFor();
  await fits("Site history and next objective");
  // Complete the chart. Check a partly filled museum, then a full one.
  let guild=town;
  for(const h of guild.roster)h.level=11;
  const explore=async()=>{
    await loadTown(exportSave(guild,new Date(0)));
    await nav.getByText("Guild",{exact:true}).click();
    await page.locator(".desk-tools").getByText("Prepare expedition").click();
    await page.locator("#party-body .draft-nav").getByText("Overland",{exact:true}).click();
    await road.getByRole("button",{name:"Regional adventures",exact:true}).click();
  };
  for(const a of adventures){
    guild=dispatchOverland(ix,guild,{job:"survey",destination:a.destination,avoidFords:false,
      adventure:{id:a.id,careful:true}});
    guild.day=guild.overland!.active[0]!.back;
    roadMorning(ix,guild);
    guild.party=[...town.party];
    for(const h of guild.roster)h.fatigue=0;
    if(a.id==="well"){
      await explore();
      const show=road.getByRole("checkbox",{name:/Include completed sites/});
      assert.equal(await site.locator("option").count(),8);
      await show.check();
      await site.selectOption("forest-1");
      assert.equal(await review.count(),0);
      await show.uncheck();
      assert.equal(await objective.inputValue(),"fever");
      assert.equal(await review.count(),1);
    }
  }
  await explore();
  await road.getByText(collectionTitle,{exact:true}).waitFor();
  assert.equal(await review.count(),0);
  await road.getByText("Visit the museum →",{exact:true}).click();
  const museum=page.locator("#guild-museum");
  await museum.getByText(collectionTitle,{exact:true}).waitFor();
  assert.equal(await museum.locator(".exhibit.legend").count(),3);
  await fits("Completed museum");
  await page.locator("#guild-records").getByRole("button",{name:"Chronicle"}).click();
  const book=page.locator("#guild-chronicle");
  await book.getByLabel("Source").selectOption({label:"Museum"});
  await book.getByText("Entries 1–12 of 22").waitFor();
  await book.getByText("Earlier records").click();
  await book.getByText("Entries 13–22 of 22").waitFor();
  await book.getByLabel("Find a name or deed").fill("plummet");
  await book.getByText("Entries 1–1 of 1").waitFor();
  await fits("Filtered guild records");
  console.log("Regional adventures, unlocked legends, completed museum and paged records passed");
}
