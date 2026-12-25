import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {autoStart,newTown,newRecord} from "../src/sim/town";
import {newBody} from "../src/sim/town/bodies";
import {exportSave} from "../src/sim/save";

export async function memorialChecks(page:Page,load:(raw:string)=>Promise<void>,fits:(label:string)=>Promise<void>){
  const town=autoStart(ix,newTown(ix,heroNames,4));
  const h=town.roster.pop()!,friend=town.roster[0]!;
  town.party=town.roster.map(x=>x.id);
  town.buildings.graveyard=1;
  town.buildings.temple=1;
  town.materials["bone-dust"]=10;
  town.gold=600;
  const record=town.records[h.id]??=newRecord(1);
  record.diary=[{day:1,words:"We shared the last apple.",milestone:true}];
  town.memorial.push({heroId:h.id,name:h.name,classId:h.classId,day:1,floor:1,fate:"dead",record});
  const body=newBody(town,{...h,hp:0,condition:"dead"},1,1);
  town.bodies.push(body);
  town.companions.bonds[friend.id]=[{id:h.id,name:h.name,returns:3,rescues:0,last:1,floor:1,relationship:"friends"}];
  town.stories={threads:[],tributes:[{id:"tribute",day:1,fallen:h.id,name:h.name,who:friend.id,floor:1,words:"I kept a seat by the fire."}]};
  const home=page.locator(".destinations").getByText("Town",{exact:true});
  const grave=page.locator(".live-map .map-spot[aria-label^='Graveyard']");
  const card=page.locator(".name-card").first();
  const history=page.locator(".town-history");
  for(const [width,height] of [[360,800],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await load(exportSave(town,new Date(0)));
    await grave.tap();
    await card.locator("summary").first().tap();
    assert.match(await card.innerText(),/seat by the fire/);
    assert.equal(await card.locator(".creed").count(),1);
    await card.getByText(/diary/).tap();
    assert.match(await card.innerText(),/shared the last apple/);
    await fits("memorial "+width);
    await card.locator(".name-ties button").first().tap();
    await page.locator("#hero-card-"+friend.id+".flash").waitFor();
    await home.tap();
    await page.locator(".live-map .map-directory summary").tap();
    await page.locator(".live-map [data-site=graveyard] .bench-link").tap();
    if(!await card.evaluate(e=>(e as HTMLDetailsElement).open))await card.locator("summary").first().tap();
    await card.getByText(/remains/).tap();
    const site=page.locator("#body-"+body.id);
    await site.getByRole("button",{name:width===360?/Bury/:/^Resurrect$/}).tap();
    await site.waitFor({state:"detached"});
    if(width===3840) await page.getByRole("dialog",{name:"Morning audience"}).getByText("Close",{exact:true}).tap();
    await home.tap();
    await grave.waitFor();
    assert.equal((await grave.getAttribute("aria-label"))!.includes("1 buried"),width===360);
    await page.locator(".town-links").getByText("Memorial",{exact:true}).tap();
    await history.locator("summary").tap();
    assert.match(await history.innerText(),width===360?/laid to rest/:/returned from the Temple/);
    if(width===360){
      await history.getByText(/laid to rest/).tap();
      await page.locator(".name-card[open]").waitFor();
      assert.match(await card.innerText(),/Buried/);
    }else assert.equal(await card.count(),0);
  }
  console.log("Graveyard, tributes, companions, burial and resurrection passed");
}
