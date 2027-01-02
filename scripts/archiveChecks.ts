import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {exportSave} from "../src/sim/save";
import {autoStart,newTown} from "../src/sim/town";
import {retire} from "../src/sim/town/settlement";

export async function archiveChecks(page:Page,loadTown:(raw:string)=>Promise<void>,fits:(label:string)=>Promise<void>){
  const t=autoStart(ix,newTown(ix,heroNames,44),["fighter","cleric","fighter","mage"]);
  const a=t.roster[0]!;
  t.day=401;
  t.buildings.blacksmith=1;
  t.records[a.id]!.trips=120;
  t.excavations={5:{floor:5,day:370,id:a.id,name:a.name,crew:"Slate crew",room:3,
    words:"I kept the other half.",decision:{day:375,choice:"leave"}}};
  const raw=exportSave(retire(t,a.id,"Blacksmith"),new Date(0));
  const records=page.locator("#guild-records");
  const book=page.locator("#guild-chronicle");
  const museum=page.locator("#guild-museum");
  const family=page.locator("#guild-families");
  const master=page.locator("#guild-master");
  const modal=page.getByRole("alertdialog");
  const open=async()=>{
    await page.locator(".destinations").getByText("Journal",{exact:true}).press("Enter");
    await page.locator("#destination-tools").getByText("Records",{exact:true}).press("Enter");
    await page.locator("#guild-records:focus").waitFor();
  };
  await loadTown(raw);
  await open();
  await book.locator(":scope > summary").press("Enter");
  await book.getByLabel("Find a name or deed").fill(a.name);
  await book.getByLabel("Source").selectOption({label:"Museum"});
  await book.getByText("The short shift",{exact:false}).waitFor();
  assert.equal(await book.locator("p").count(),1);
  await museum.locator(":scope > summary").press("Enter");
  await museum.getByText("The short shift · Field notes",{exact:true}).press("Enter");
  await museum.getByText(/I kept the other half/).waitFor();
  await family.locator(":scope > summary").press("Enter");
  await family.getByLabel("Search the family register").fill(a.name);
  await family.getByText(/Retired day 401/).waitFor();
  await family.getByText("Family tree",{exact:true}).press("Enter");
  await family.locator(".family-focus").waitFor();
  await master.locator(":scope > summary").press("Enter");
  await master.getByLabel("Choose a successor").selectOption(a.id);
  for(const [width,height] of [[320,640],[390,844],[768,1024],[1366,768],[1920,1080],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await fits("Guild register "+width);
    for(const panel of [records,master])assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  await page.setViewportSize({width:320,height:640});
  await master.getByText("Pass the seal and continue").press("Enter");
  await modal.getByText("Keep the seal").waitFor();
  assert.match(await modal.innerText(),/Blacksmith/);
  await page.keyboard.press("Escape");
  await modal.waitFor({state:"hidden"});
  await master.getByText("Pass the seal and continue").press("Enter");
  await modal.getByText("Confirm succession").press("Enter");
  await master.getByText(/passed the guild seal/).waitFor();
  await page.waitForFunction(id=>JSON.parse(localStorage.getItem("dpb-slot-1")!).town.masters?.[0]?.id===id,a.id);
  await page.reload();
  await open();
  assert((await master.locator("summary").innerText()).includes(a.name));
  await loadTown(raw);
  await open();
  await master.locator(":scope > summary").press("Enter");
  await master.getByLabel("Choose a successor").selectOption(a.id);
  await master.getByText("Pass the seal and end this campaign").press("Enter");
  await modal.getByText("Finish campaign").press("Enter");
  await page.locator(".guild-end").getByRole("heading",{name:/The guild carries on/}).waitFor();
  await book.locator(":scope > summary").press("Enter");
  await book.getByText(/passed the guild seal/).waitFor();
  assert.equal(await master.getByRole("button").count(),0);
  await fits("Archived handover");
  console.log("Guild chronicle, family register, museum, succession, reload and optional ending passed");
}
