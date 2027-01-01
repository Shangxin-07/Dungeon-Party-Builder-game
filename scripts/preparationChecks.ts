import assert from "node:assert/strict";
import type {Page} from "playwright-core";
import {heroNames} from "../src/content";
import {ix} from "../src/ui/game";
import {regionalMorning} from "../src/sim/town/regionLife";
import {dispatchOverland} from "../src/sim/town/overland";
import {fieldPosting} from "../src/sim/town/fieldBoard";
import {autoStart,newTown,addParty,launchAndWait,rest} from "../src/sim/town";
import {newRecord} from "../src/sim/town/state";
import {makeHero} from "../src/sim/town/start";
import {exportSave} from "../src/sim/save";

export async function preparationChecks(page:Page,load:(raw:string)=>Promise<void>,fits:(label:string)=>Promise<void>){
  const town=autoStart(ix,newTown(ix,heroNames,4));
  town.buildings["guild-hall"]=5;
  town.buildings.library=1;
  while(town.roster.length<11){
    const hero=makeHero(ix,town,heroNames,"fighter");
    town.roster.push(hero);
    town.records[hero.id]=newRecord(town.day);
  }
  const nav=page.locator(".destinations");
  const tools=page.locator(".desk-tools");
  const draft=page.locator("#party-body");
  const steps=draft.locator(".draft-nav");
  // An independent quote for potions used to double-count the gear budget.
  const short=structuredClone(town);
  short.stash=[];
  short.gold=75;
  short.party=short.roster.slice(0,4).map(h=>h.id);
  for(const h of short.roster){ h.pack=[]; h.equipment={}; }
  await page.setViewportSize({width:390,height:844});
  await load(exportSave(short,new Date(0)));
  await nav.getByText("Guild",{exact:true}).click();
  await tools.getByText("Prepare expedition").click();
  await page.getByRole("button",{name:"Send them down",exact:true}).first().click();
  const box=page.locator(".confirm-box");
  const gear=box.getByRole("checkbox",{name:/Kit out first/});
  const supplies=box.getByRole("checkbox",{name:/supplies/i});
  const checkCost=async()=>{
    const total=await box.locator(".confirm-check").evaluateAll(labels=>labels.reduce((n,el)=>
      n+(el.querySelector("input")?.checked?Number(el.textContent?.match(/\((\d+) gold\)/)?.[1]??0):0),0));
    assert.ok(total<=short.gold);
    assert.ok((await box.innerText()).includes(total+" gold · "+(short.gold-total)+" left before departure"));
  };
  await gear.waitFor();
  await checkCost();
  await gear.uncheck();
  await supplies.uncheck();
  await checkCost();
  await supplies.check();
  await checkCost();
  await gear.check();
  await checkCost();
  await page.keyboard.press("Escape");
  console.log("Shared kit and supply budget passed");

  const expedition=autoStart(ix,newTown(ix,heroNames,4));
  for(let day=2;day<=152;day++){
    expedition.day=day;
    regionalMorning(expedition);
  }
  await load(exportSave(expedition,new Date(0)));
  await nav.getByText("Guild",{exact:true}).click();
  await tools.getByText("Prepare expedition").click();
  await steps.getByText("Overland",{exact:true}).click();
  const road=draft.locator(".overland");
  const assignment=road.getByRole("combobox",{name:"Assignment",exact:true});
  await assignment.selectOption("survey");
  await road.getByText(/Chart an approach/).waitFor();
  await assignment.selectOption("escort");
  await road.getByRole("combobox",{name:"Destination",exact:true}).selectOption("village-1");
  await road.getByText(/Briarmere gains 1 work on return. Village projects save 4 fatigue/).waitFor();
  const extra=road.locator(".local-requests");
  await extra.locator("summary").press("Enter");
  await extra.getByText(/My guards reckon a laden cart/).waitFor();
  await extra.getByRole("button",{name:"Hilda · 1 day"}).click();
  await road.locator(".local-forecast").filter({hasText:"Bid influence 0 → -3"}).waitFor();
  await extra.getByRole("button",{name:"Help both · 2 days"}).click();
  await road.locator(".local-forecast").filter({hasText:"Bid influence 0 → +3"}).waitFor();
  await road.getByText(/3 days on site/).waitFor();
  await fits("Two local requests");
  await road.getByRole("button",{name:"Review overland departure"}).click();
  await box.getByText("2 extra days for Hilda and Enid",{exact:true}).waitFor();
  await page.keyboard.press("Escape");
  await extra.getByRole("button",{name:"Head straight home"}).click();
  await fits("Overland draft");
  await road.getByRole("button",{name:"Review overland departure"}).click();
  await box.getByRole("button",{name:"Send overland",exact:true}).click();
  await page.getByText(/Overland · Briarmere · back day 155/).first().waitFor();
  console.log("Overland departure passed");

  const local=autoStart(ix,newTown(ix,heroNames,4));
  local.gold=1500;
  Object.assign(local.buildings,{gate:4,palisade:5});
  const nextCrew=local.party.splice(2);
  let memory=dispatchOverland(ix,local,{job:"escort",destination:"village-1",avoidFords:false,
    local:{choice:"both",index:0}});
  memory.party=nextCrew;
  while(memory.day<8)memory=rest(ix,memory,heroNames);
  await load(exportSave(memory,new Date(0)));
  await nav.getByText("Town",{exact:true}).click();
  const atlas=page.locator(".live-map .region-map");
  await atlas.locator(":scope > summary").press("Enter");
  await atlas.getByRole("combobox").selectOption("village-1");
  await atlas.locator(".local-ties summary").press("Enter");
  await atlas.locator(".local-choice").getByText(/Hilda and Enid remember how Garth and Bram/).waitFor();
  await fits("Village memories on the map");
  await nav.getByText("Guild",{exact:true}).click();
  await tools.getByText("Prepare expedition").click();
  await steps.getByText("Overland",{exact:true}).click();
  await road.getByRole("button",{name:"Bid",exact:true}).click();
  await road.locator(".bid-reference").getByText(/read the miners’ letters/).waitFor();
  await road.getByRole("status").filter({hasText:"3 local influence from Briarmere"}).waitFor();
  await fits("Local influence on a different crew’s bid");
  console.log("Village choices, memories and bid references passed");

  const commission=autoStart(ix,newTown(ix,heroNames,4));
  commission.day=8;
  commission.leadership={score:-3,history:[]};
  await load(exportSave(commission,new Date(0)));
  await nav.getByText("Guild",{exact:true}).click();
  await tools.getByText("Prepare expedition").click();
  await steps.getByText("Overland",{exact:true}).click();
  const bid=road.getByRole("button",{name:"Bid",exact:true});
  await bid.click();
  const fee=road.getByRole("combobox",{name:"Bid fee"});
  await fee.selectOption("10");
  await road.getByRole("status").filter({hasText:"You won at 46 gold"}).waitFor();
  await fee.selectOption("0");
  await road.getByRole("button",{name:"Review bid"}).click();
  await box.getByText(/The Bell Ringers won/).waitFor();
  await fits("Commission comparison");
  await page.keyboard.press("Escape");
  await road.getByRole("button",{name:"Review bid"}).click();
  await box.getByRole("button",{name:"Submit bid"}).click();
  await road.locator(".commission").getByText(/No one leaves/).waitFor();
  assert.equal(await bid.count(),0);
  await road.getByRole("button",{name:"Share · 28 gold"}).click();
  await road.getByRole("button",{name:"Review shared departure"}).click();
  await box.getByText(/Shared with The Bell Ringers/).waitFor();
  await fits("Shared medicine run");
  await box.getByRole("button",{name:"Share and send"}).click();
  await page.getByText(/Overland · Briarmere · back day 13/).first().waitFor();
  console.log("Commission preview, lost bid and shared departure passed");

  const guild=autoStart(ix,newTown(ix,heroNames,4));
  guild.gold=1500;
  Object.assign(guild.buildings,{gate:4,palisade:5});
  const reserve=guild.party.splice(2);
  await load(exportSave(guild,new Date(0)));
  await nav.getByText("Guild",{exact:true}).click();
  await tools.getByText("Prepare expedition").click();
  await steps.getByText("Overland",{exact:true}).click();
  await road.getByRole("button",{name:"Scout rescue",exact:true}).click();
  await road.getByRole("button",{name:"Review scout rescue"}).click();
  await box.getByText(/Nessa Clay/).waitFor();
  await fits("Scout rescue");
  await box.getByRole("button",{name:"Send rescuers"}).click();
  await page.getByText(/Overland · Dun Keep · back day 8/).first().waitFor();

  // Load the same crew's return with the reserve pair ready for a joint job.
  const p=fieldPosting(guild.regionSeed,guild.day);
  let friends=dispatchOverland(ix,guild,{job:p.job,destination:p.destination,avoidFords:false,field:{week:p.week,guild:p.guild.id}});
  while(friends.day<8)friends=rest(ix,friends,heroNames);
  friends.party=reserve;
  await load(exportSave(friends,new Date(0)));
  await nav.getByText("Guild",{exact:true}).click();
  await tools.getByText("Prepare expedition").click();
  await steps.getByText("Overland",{exact:true}).click();
  await road.getByRole("button",{name:"Joint expedition",exact:true}).click();
  await road.getByText(/Nessa Clay arrives day 11/).first().waitFor();
  await road.getByRole("button",{name:"Review joint expedition"}).click();
  await box.getByRole("button",{name:"Join expedition"}).click();
  await page.getByText(/Overland · Fox Thicket · back day 19/).first().waitFor();

  // A separate branch of that save stages a known floor-one casualty.
  const trapped=friends.roster.shift()!;
  trapped.hp=0;
  trapped.condition="downed";
  friends.sites.push({id:"s1",floor:1,room:2,day:8,heard:8,trapped:[{hero:trapped,until:8}],items:[],bodies:[]});
  await load(exportSave(friends,new Date(0)));
  await nav.getByText("Pit",{exact:true}).click();
  const lost=page.locator("#lost-heading button").first();
  if(await lost.getAttribute("aria-expanded")==="false")await lost.click();
  await page.locator("#site-s1").getByText("Call in a rescue favour",{exact:true}).click();
  await page.locator("#site-s1").getByRole("button",{name:/Ask Tobin Frost to rescue Garth/}).click();
  await box.getByText(/Tobin Frost will bring Garth home/).waitFor();
  await fits("Rescue favour");
  await box.getByRole("button",{name:"Call in favour",exact:true}).click();
  await page.locator("#site-s1").waitFor({state:"detached"});
  console.log("Scout rescue, joint expedition and medic favour passed");

  for(const [width,height] of [[320,640],[390,844],[768,1024],[1366,768],[1920,1080],[3840,2160]] as const)for(const count of [4,10]){
    await page.setViewportSize({width,height});
    town.party=town.roster.slice(0,count).map(h=>h.id);
    await load(exportSave(addParty(ix,town),new Date(0)));
    await nav.getByText("Guild",{exact:true}).click();
    await tools.getByText("Prepare expedition").click();
    await page.locator("#party-heading:focus").waitFor();
    assert.equal(await page.locator(".hero-cards:visible").count(),0);
    const pixels=await draft.evaluate(el=>el.clientHeight);
    const tactics=draft.locator(".tactics");
    await tactics.locator("summary").click();
    await tactics.locator("select").first().selectOption("line");
    await tactics.locator("select").last().selectOption("mark");
    assert.match(await tactics.innerText(),/Call targets needs/);
    assert.match(await draft.locator(".draft-summary").innerText(),/Hold the line, Call targets/);
    await fits("tactics "+width);
    await tactics.locator("summary").click();
    if(count===10){
      // Ten fighters exceed any starter leader's command. Review must return
      // to the same draft without dispatching or saving a new crew.
      const leader=draft.locator(".command select");
      const chosen=await leader.inputValue();
      const deputy=draft.locator(".deputy select");
      const [second]=await deputy.selectOption({index:1});
      const preview=await draft.locator(".deputy > div").innerText();
      assert.ok(second && second!==chosen && preview.includes("falls · "));
      await page.getByRole("button",{name:"Send them down",exact:true}).first().click();
      const dialog=page.locator(".confirm-box");
      await dialog.waitFor();
      const message=await dialog.innerText();
      assert.ok(message.includes(preview),message);
      assert.match(message,/Call targets needs/);
      assert.match(message,/Desertion per check/);
      assert.match(message,/once per trip/);
      assert.match(message,/once per follower per floor/);
      assert.match(message,/at least 130%/);
      for(const h of town.roster.slice(0,count))assert.ok(message.includes(h.name));
      await fits("command warning "+width);
      await dialog.getByText("Review party",{exact:true}).click();
      await leader.waitFor();
      assert.equal(await leader.inputValue(),chosen);
      assert.equal(await deputy.inputValue(),second);
    }
    await draft.locator(".draft-tools summary").click();
    await draft.locator(".crew-actions button").filter({hasText:/^Add /}).first().click();
    const actions=draft.locator(".draft-save button");
    assert.deepEqual(await actions.allTextContents(),["Update Party A","Save as Party B"]);
    await actions.first().click();
    await page.locator(".confirm-box .compare-orders").first().waitFor();
    await page.keyboard.press("Escape");
    await draft.locator(".crew-actions button").filter({hasText:/^Remove /}).last().click();
    await draft.locator(".draft-tools summary").click();
    await steps.getByText("Orders").click();
    const floor=draft.locator("#party-orders").getByRole("combobox",{name:"Floor",exact:true});
    await floor.selectOption("3");
    for(const step of ["Equipment","Readiness","Depart","Crew","Orders"]){
      await steps.getByText(step,{exact:true}).click();
      await fits("draft "+step+" "+width);
      assert.match(await draft.locator(".draft-summary").innerText(),/floor 3/);
      if(step==="Equipment"){
        const terrain=draft.locator("summary").filter({hasText:"Terrain & traps"});
        assert.match(await draft.innerText(),/Bless the crossing/);
        await terrain.click();
        assert.match(await draft.innerText(),/Chance to spot each trap/);
        await fits("expanded terrain "+width);
        await terrain.click();
        const gear=draft.getByRole("button",{name:/· Gear ↗/}).first();
        await gear.click();
        await page.locator(".character .compare-work").waitFor();
        await page.keyboard.press("Escape");
        assert.ok(await gear.evaluate(el=>document.activeElement===el));
      }
      if(step==="Depart")assert.match(await draft.innerText(),/full route/);
    }
    assert.equal(await floor.inputValue(),"3");
    await draft.locator(".draft-back").press("Enter");
    await steps.locator("button:focus").waitFor();
    await nav.getByText("Pit",{exact:true}).click();
    await tools.getByText("Floor pressure").click();
    await page.getByLabel("Inspect floor").selectOption("2");
    assert.equal(await page.locator(".pressure tbody tr:not(.seal-row)").count(),1);
    await fits("pressure "+width);
    await tools.getByText(/Hearthstone/).click();
    await page.locator("#hearthstone-body nav").getByText(/^Floor 1/).first().click();
    assert.equal(await page.locator('[id^="seal-"].shard-floor').count(),1);
    await tools.getByText("Research",{exact:true}).click();
    await page.locator("#research-heading:focus").waitFor();
    console.log("Draft, update, floor and seal navigation passed",width,count,pixels+"px crew panel");
  }
}

export async function challengeChecks(page:Page,load:(raw:string)=>Promise<void>,fits:(label:string)=>Promise<void>){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.party=t.roster.slice(0,4).map(h=>h.id);
  for(const h of t.roster) h.level=4;
  t.shards["diggings-bearer"]={tracks:3};
  t.orders={...t.orders,bearer:"diggings-bearer",targetFloor:1};
  const back=exportSave(launchAndWait(ix,t,heroNames),new Date(0));
  const draft=page.locator("#party-body");
  for(const [width,height] of [[320,640],[1366,768],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await load(exportSave(t,new Date(0)));
    await page.locator(".destinations").getByText("Guild",{exact:true}).click();
    await page.locator(".desk-tools").getByText("Prepare expedition").click();
    await draft.locator(".draft-nav").getByText("Orders",{exact:true}).click();
    assert.match(await draft.innerText(),/16\/14 conscious levels/);
    await fits("Challenge preview "+width);
    await page.getByRole("button",{name:"Send them down",exact:true}).first().click();
    const dialog=page.locator(".confirm-box");
    assert.match(await dialog.innerText(),/Challenge Skrag.*16\/14 conscious levels/s);
    await fits("Challenge confirmation "+width);
    await page.keyboard.press("Escape");
    await load(back);
    await page.locator(".orders-desk button").filter({hasText:"Read report"}).first().click();
    const fight=page.locator(".debrief .trip-review").filter({hasText:"Skrag"}).first();
    assert.match(await fight.innerText(),/Escort · None/);
    await fits("Challenge debrief "+width);
    console.log("Challenge checks passed",width);
  }
}

export async function objectiveChecks(page:Page,load:(raw:string)=>Promise<void>,fits:(label:string)=>Promise<void>){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.party=t.roster.slice(0,4).map(h=>h.id);
  const draft=page.locator("#party-body");
  const back=exportSave(launchAndWait(ix,{...t,orders:{...t.orders,objective:"escort"}},heroNames),new Date(0));
  for(const [width,height] of [[320,640],[390,844],[768,1024],[1366,768],[3840,2160]] as const){
    await page.setViewportSize({width,height});
    await load(exportSave(t,new Date(0)));
    await page.locator(".destinations").getByText("Guild",{exact:true}).click();
    await page.locator(".desk-tools").getByText("Prepare expedition").click();
    await draft.locator(".draft-nav").getByText("Orders",{exact:true}).click();
    for(const [job,copy] of [["scout","Scout party"],["cache","strongbox"],["artefact","reliquary"],["specimen","Library sample"],["escort","cartographer maps"]] as const){
      await draft.locator(".mission-pick").selectOption(job);
      assert.ok((await draft.innerText()).includes(copy),job);
      await fits("Mission "+job+" "+width);
    }
    await page.getByRole("button",{name:"Send them down",exact:true}).first().click();
    const prompt=await page.locator(".confirm-box").innerText();
    assert.match(prompt,/Escort a cartographer · 4 extra hours/);
    assert.match(prompt,/Expected home day/);
    await fits("Escort confirmation "+width);
    await page.keyboard.press("Escape");
    await load(back);
    await page.locator(".orders-desk button").filter({hasText:"Read report"}).first().click();
    const report=page.locator(".debrief .trip-review").first();
    assert.match(await report.innerText(),/Cartographer home with the map/);
    assert.match(await report.innerText(),/Expected day \d+ · home day/);
    await fits("Escort report "+width);
    console.log("Field objectives and return dates passed",width);
  }
}
