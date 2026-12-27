import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {addParty,autoStart,newTown} from "../src/sim/town";
import {queueChain} from "../src/sim/town/workshops";
import {exportSave} from "../src/sim/save";

export async function finalPolishChecks(page:Page,load:(s:string)=>Promise<void>,fits:(label:string)=>Promise<void>){
  const start=autoStart(ix,newTown(ix,heroNames,4));
  start.party=start.roster.slice(0,3).map(h=>h.id);
  start.gold=5000;
  start.posts={};
  Object.assign(start.buildings,{blacksmith:1,temple:1,sawmill:1});
  start.materials={timber:50,"iron-ore":50,"shard-diggings":3};
  for(const s of ix.lib.shards.find(s=>s.floor===1)!.shards)start.shards[s.id]={found:1};
  for(const [i,weapon] of ["longsword","flail","greatsword"].entries()){
    const h=start.roster[i]!;
    h.equipment={weapon,armor:"brigandine"};
    h.fatigue=90;
  }
  start.stash=["sword"];
  const town=queueChain(ix,addParty(ix,start),"seal-stone-diggings-cleansed");
  const nav=page.locator(".destinations");
  for(const [width,height] of [[320,640],[390,844],[768,1024],[1366,768],[1920,1080],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await load(exportSave(town,new Date(0)));
    await nav.getByText("Pit",{exact:true}).tap();
    const desk=page.locator(".daily-details");
    await desk.locator("summary").first().waitFor();
    const top=await page.locator(".town-top").evaluate(e=>e.clientHeight);
    if(width>=1366) assert.ok(top<=150,"quiet Pit header "+top);
    await desk.locator("summary").first().tap();
    const actions=desk.locator(".header-actions");
    await fits("paused workshops "+width);
    await actions.getByText(/Blacksmith .*paused/).tap();
    await page.locator("#bench-blacksmith").waitFor();
    const fold=page.locator("#stones-temple-heading button").first();
    if(await fold.getAttribute("aria-expanded")==="false")await fold.tap();
    const stone=page.locator("#bench-temple .recipe").filter({hasText:"Parts reserved"}).first();
    assert.match(await stone.innerText(),/3\/3 held/);
    assert.equal(await stone.getByText(/Queue missing/).count(),0);
    await stone.getByText(/Review order/).tap();
    await page.locator("#order-"+town.workshops.temple!.queue[0]!.id+".flash").waitFor();
    await fits("reserved parts "+width);
    await nav.getByText("Guild",{exact:true}).tap();
    const preview=page.locator(".crew-preview").first();
    await preview.locator("summary").first().tap();
    for(const row of await preview.locator("details").all())await row.locator("summary").first().tap();
    const icons=preview.locator(".loadout-slots .icon");
    await icons.first().waitFor();
    for(const item of ["Longsword","Flail","Greatsword","Brigandine"]){
      const rendered=await preview.locator('.icon[title="'+item+'"]').first().evaluate(async e=>{
        const url=getComputedStyle(e).backgroundImage;
        if(!url.startsWith('url('))return false;
        const img=new Image();
        img.src=url.slice(5,-2);
        await img.decode();
        return img.naturalWidth===192 && img.naturalHeight===96;
      });
      assert.ok(rendered,item);
    }
    await preview.locator("select").first().selectOption({label:"Equip · Sword"});
    await preview.locator(".gear-pair").getByText("Proposed").first().waitFor();
    assert.equal(await preview.locator(".commit-gear").count(),0);
    await fits("read only gear "+width);
    console.log("Workshop reservation, gear and Pit header",width,top);
  }
}
