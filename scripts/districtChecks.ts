import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {timeFixture} from "./timeFixture";
import {ix} from "../src/ui/game";
import {exportSave} from "../src/sim/save";
import {settleResidents} from "../src/sim/town/residents";
import {buildSite} from "../src/sim/town/districtBuild";
import {fundCivic} from "../src/sim/town/civicBuild";
import {grants} from "../src/sim/town/expansion";

export const profiles=[
  {name:"trading",buildings:{market:1},job:"district:market",project:"theatre",link:1,target:"work"},
  {name:"fortified",buildings:{palisade:5,watchtower:5,gate:4,blacksmith:3},job:"district:industry",project:"hospital",link:0,target:"homes"},
  {name:"scholarly",buildings:{library:2},job:"district:grain",project:"school",link:2,target:"civic"}
] as const;

export function matureDistrict(profile:typeof profiles[number]){
  let t=timeFixture(profile.name==="fortified"?"bound":"mended");
  Object.assign(t.buildings,{farm:3,cottages:3},profile.buildings);
  Object.assign(t.materials,{timber:80,planks:80,"iron-bands":30});
  t.damaged=[];
  t.folk={count:6,food:35,jobs:{}};
  settleResidents(ix,t);
  t.land={grants:5,population:1000,quality:[0,1,2,1,2]};
  delete t.economy;
  t=buildSite(ix,t,profile.job,0);
  t=fundCivic(ix,t,profile.project,grants[0]!.name);
  return t;
}

export async function districtChecks(page:Page,load:(raw:string)=>Promise<void>,fits:(label:string)=>Promise<void>){
  const street=page.locator(".live-map .district-street");
  const nav=page.locator(".destinations").getByText("Town",{exact:true});
  const toggle=page.locator(".town-scene .scene-toggle");
  for(const profile of profiles){
    await load(exportSave(matureDistrict(profile),new Date(0)));
    await nav.press("Enter");
    await street.waitFor();
    if(await toggle.getAttribute("aria-expanded")==="false")await toggle.press("Enter");
    for(const [width,height] of [[320,640],[390,844],[768,1024],[1366,768],[1920,1080],[3840,2160]] as const){
      await page.setViewportSize({width,height});
      const label=profile.name+" "+width;
      if(profile.name==="trading"){
        const region=page.locator(".live-map .region-map");
        await region.locator(":scope > summary").press("Enter");
        const selector=region.getByRole("combobox");
        const guilds=region.getByRole("region",{name:"Neighbouring guilds"});
        const rescue=guilds.getByRole("button",{name:/The Bell Ringers/});
        await rescue.waitFor();
        assert.equal(await guilds.locator(".guild-banner").count(),3);
        if(width===320)await rescue.tap();
        else await rescue.press("Enter");
        await guilds.getByText("Led by Mara Flint").waitFor();
        const career=guilds.locator(".hall-career");
        await career.locator("summary").press("Enter");
        await career.getByText(/20 people brought home/).waitFor();
        await career.getByRole("button",{name:"Briarmere · 3 work",exact:true}).press("Enter");
        const works=region.locator(".village-projects");
        await works.getByText("Projects and contributors",{exact:true}).press("Enter");
        await works.getByText(/Finished by The Ink Society/).waitFor();
        await works.getByText(/Read the mason signs · White Crags/).waitFor();
        assert.equal(await region.locator(".region-chart [data-projects='1']").count(),1);
        const memories=region.locator(".local-ties");
        await memories.locator("summary").press("Enter");
        await memories.getByText("Hilda · Gate captain · Trust 0",{exact:true}).waitFor();
        await memories.getByText("No local memories yet.",{exact:true}).waitFor();
        await fits("Guild careers, village contacts and projects "+label);
        await guilds.getByText(/Field scout · Oren Watt/).waitFor();
        await guilds.getByText(/Our history · No work together yet/).press("Enter");
        await guilds.getByText(/At .1 the scout will join/).waitFor();
        await guilds.getByText("Recent returns").waitFor();
        await guilds.getByRole("button",{name:"Hall · Alderwick"}).press("Enter");
        await region.locator("p strong").filter({hasText:"Alderwick · Village"}).first().waitFor();
        assert.equal(await selector.inputValue(),"village-5");
        await guilds.getByRole("button",{name:"Job · Briarmere"}).press("Enter");
        await region.locator("p strong").filter({hasText:"Briarmere · Village"}).first().waitFor();
        assert.equal(await selector.inputValue(),"village-1");
        await fits("Guild history "+label);
        await rescue.press("Enter");
        await selector.selectOption("home");
        const list=region.getByRole("region",{name:"Compare villages"});
        await list.waitFor();
        assert.equal(await list.getByRole("button").count(),5);
        await list.getByRole("button",{name:/Fishing village/}).press("Enter");
        const report=region.getByRole("region",{name:"Village report"});
        await report.getByText(/Fishing village/).waitFor();
        await region.getByRole("button",{name:"Compare villages",exact:true}).press("Enter");
        await list.getByRole("button",{name:/Mountain stronghold/}).press("Enter");
        await report.getByText(/Mountain stronghold/).waitFor();
        await region.getByRole("button",{name:"Winter",exact:true}).press("Enter");
        await report.getByText(/On arrival · Winter/).waitFor();
        assert.match(await report.innerText(),/Needs · 16 food/);
        await region.getByRole("button",{name:"Summer",exact:true}).press("Enter");
        await report.getByText(/Needs · 6 timber/).waitFor();
        await fits("Village report "+label);
        await selector.selectOption("village-1");
        assert.match(await region.locator("p[aria-live=polite]").innerText(),/Village/);
        const travel=region.getByRole("region",{name:"Journey preview"});
        await selector.selectOption("mountains-1");
        await travel.getByRole("button",{name:"Winter",exact:true}).press("Enter");
        await travel.getByText(/Winter snow closes the pass/).first().waitFor();
        await travel.getByRole("button",{name:/Avoid fords/}).press("Enter");
        assert.equal(await travel.getByRole("button",{name:/Avoid fords/}).getAttribute("aria-pressed"),"true");
        await travel.getByRole("button",{name:"Summer",exact:true}).press("Enter");
        await travel.getByText(/Expected arrival/).waitFor();
        assert.ok(await region.locator("[data-route]").count());
        await fits("Journey preview "+label);
        await region.locator(".region-rivers button").last().press("Enter");
        assert.equal(await selector.inputValue(),"river-2");
        await region.locator(".region-chart").getByText("Guild town",{exact:true}).tap();
        assert.equal(await selector.inputValue(),"home");
        await fits("Regional map "+label);
        await region.locator(":scope > summary").press("Enter");
      }
      await street.locator(".district-art").waitFor();
      await street.getByRole("button",{name:"Outer Ward",exact:true}).press("Enter");
      await street.getByText("Outer Ward homes",{exact:true}).waitFor();
      assert.match(await street.innerText(),/Spacious/);
      await street.getByRole("button",{name:"Mill Lane",exact:true}).press("Enter");
      await street.getByText("Mill Lane homes",{exact:true}).waitFor();
      await fits(label);
      assert(await street.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&
        [...e.querySelectorAll("button")].every(b=>b.offsetHeight>=44&&b.scrollWidth<=b.clientWidth+1)),label);
      const link=street.locator(".street-links button").nth(profile.link);
      if(width===320)await link.tap();
      else await link.press("Enter");
      await page.locator("#district-"+profile.target+"-0:focus").waitFor();
      await fits(label+" destination");
      await nav.press("Enter");
      await street.waitFor();
      console.log("District passed",label);
    }
    await toggle.press("Enter");
    await street.locator(".district-art").waitFor({state:"detached"});
    await street.getByRole("button",{name:"River Bank",exact:true}).press("Enter");
    await street.locator(".street-links button").first().press("Enter");
    await page.locator("#district-homes-1:focus").waitFor();
    await nav.press("Enter");
    await toggle.press("Enter");
  }
  await page.setViewportSize({width:320,height:640});
  await load(readFileSync(new URL("../src/sim/fixtures/saves/v69.json",import.meta.url),"utf8"));
  await nav.press("Enter");
  const atlas=page.locator(".live-map .region-map");
  await atlas.locator("summary").press("Enter");
  await atlas.getByText("Visited 1 of 14 destinations").waitFor();
  await atlas.getByRole("combobox").selectOption("forest-1");
  const notes=atlas.getByRole("region",{name:"Guild visits"});
  await notes.getByText("Survey · Last return on day 12").waitFor();
  await fits("Survey exits");
  await notes.getByRole("button",{name:"Alderwick"}).press("Enter");
  await atlas.locator("p strong").filter({hasText:"Alderwick · Village"}).first().waitFor();
  console.log("Restored regional survey passed");
}
