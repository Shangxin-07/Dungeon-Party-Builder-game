/** Two ten-year plays from a fresh camp. Drive only the built UI, never write
 * a save. Use the autosave after each report to audit what actually happened. */
import assert from "node:assert/strict";
import {resolve,sep} from "node:path";
import {chromium,type Browser,type Locator} from "playwright-core";
import {GAME_VERSION} from "../src/version";
import floor from "../src/content/floors/diggings";
import {newMining,staffSite} from "../src/sim/monthly/camp";
import type {Settlement} from "../src/sim/monthly/diggings";
import {answerMonth,assign,nextMonth,planMonth,resumeMonth} from "../src/sim/monthly/turn";
import {decodeMonth,encodeMonth} from "../src/sim/monthly/save";
import {ageing} from "../src/sim/town/ageing";
import {campaignDay,yearsSince} from "../src/sim/town/year";
import {ix} from "../src/ui/game";

// Optional M15.20, M15.25 or M15.30 production directory for comparison.
const control=process.argv[2];
const root=resolve(control??"dist");

// The historical controls had no record of births or migration. Only a new
// camp can account for the population all the way back to foundation.
function growth(s:Settlement,turn:number){
  const {births,migrants,reinforcements,departed,children,beds}=s.recovery;
  const deaths=Object.values(s.community.groups).reduce((sum,g)=>sum+g.lost,0);
  assert.equal(s.recovery.month,turn-4,"Each month after foundation must settle once");
  assert(s.population<=beds&&beds<=floor.capacity);
  assert.equal(s.community.issued,floor.startPopulation+births+migrants+reinforcements);
  assert.equal(s.population,s.community.issued-deaths-departed);
  for(const child of children)assert(s.community.residents.includes(child.id));
  return {beds,births,migrants,reinforcements,departed,deaths,children:children.length};
}

// This separate fixture is imported after the timed plays. Keep one gatherer
// so raids always have a cost. Both original family entries age off page one.
function oldDiary(){
  let g=newMining(ix,30);
  for(let i=1;i<=120;i++){
    if(i===1||i===3)g=staffSite(g);
    if(i===5)g=assign(g,g.town.roster[5]!.id,"forage");
    g=nextMonth(ix,g);
    if(g.pending)g=resumeMonth(ix,answerMonth(ix,g,g.pending.incident.kind!=="raid"));
    g=planMonth(g);
  }
  return encodeMonth(g);
}

async function play(browser:Browser,active:boolean){
  const page=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:"reduce"});
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(10000);
  try{
    await page.route("**/*",route=>{
      const url=new URL(route.request().url());
      const path=resolve(root,"."+(url.pathname==="/"?"/index.html":url.pathname));
      return url.host==="game.test"&&path.startsWith(root+sep)?route.fulfill({path}):route.abort();
    });
    const trial=page.locator(".monthly-trial");
    const button=(name:string)=>trial.getByRole("button",{name,exact:true});
    const next=button("Next month"),resume=button("Resume month");
    const report=trial.locator(".month-report"),pause=trial.locator(".month-emergency");
    const site=trial.locator(".trial-site");
    const recovery=trial.locator(".trial-recovery");
    const saved=async()=>{
      const raw=await page.evaluate(()=>localStorage.getItem("dpb-monthly-trial"));
      assert(raw);
      return raw;
    };
    let reloadMs=0,controls=0;
    const restore=async(marker:Locator,timed=true)=>{
      const raw=await saved(),before=await marker.innerText(),start=performance.now();
      await page.reload();
      await marker.waitFor();
      if(timed)reloadMs+=performance.now()-start;
      assert.equal(await marker.innerText(),before);
      assert.ok(await saved()===raw,"Reload changed the trial");
    };
    const click=async(loc:Locator)=>{await loc.click();controls++;};
    const select=async(loc:Locator,value:string)=>{
      if(await loc.inputValue()===value)return false;
      await loc.selectOption(value);
      controls++;
      return true;
    };
    const order=(i:number,value:string)=>select(trial.locator(".trial-hero").nth(i).locator("select"),value);
    const pair=async(i:number,job:string)=>{
      await order(i,job);
      await order(i+1,job);
    };
    const stats={plans:0,decisions:0,quiet:0,unchanged:0,singleWait:0,locked:0,warnings:0,
      family:0,personal:0,raid:0,empty:0,guarded:0,patrols:0,escorts:0,overlaps:0,
      homeMonths:0,awayMonths:0,injuredMonths:0,wages:0,shares:0,cover:0,lost:0,brace:0,
      work:0,toll:0,returns:0,low:120};
    const years=[];
    let may="",warning=0;
    let fullTurn:number|undefined;
    const latencies:number[]=[];
    await page.goto("http://game.test/");
    await page.getByRole("button",{name:"Menu",exact:true}).click();
    await page.getByRole("link",{name:"Monthly trial",exact:true}).click();
    await button("Start mining camp").waitFor();
    const banner=await trial.locator("header").innerText();
    const build=banner.match(/\bM15\.\d+\b/)?.[0];
    assert(build);
    assert(control?["M15.20","M15.25","M15.30"].includes(build):build===GAME_VERSION);
    const early=build==="M15.20",legacy=early||build==="M15.25";
    assert.equal(await trial.getByLabel("Seed").inputValue(),"4");
    const start=performance.now();
    await click(button("Start mining camp"));
    await next.waitFor();
    if(!control)assert.match(await site.innerText(),/First shift/);
    const firstSize=Buffer.byteLength(await saved());
    for(let i=1;i<=120;i++){
      const month=(i-1)%12+1,year=Math.ceil(i/12);
      const initial=stats.plans;
      if(i===1||i===3){
        await click(button(i===1?"Staff Palisade":"Staff Guild Hall"));
        stats.plans++;
      }
      if(i===5)may=await saved();
      const threat=await site.innerText();
      if(/Raid (this|next) month/.test(threat))stats.warnings++;
      if(active){
        if(i===5||i===6){
          await pair(i===5?0:2,i===5?"first":"second");
          if(i===5)await select(page.getByLabel("First crew mission"),"supply");
          stats.plans++;
        }
        if(i>=8){
          // Replenish below 20. Compare a last-minute patrol, a guard and
          // accepting a breach in rotation. Take a caravan each September.
          const food=Number(/(\d+) provisions/.exec(await trial.locator("header").innerText())?.[1]);
          assert(Number.isInteger(food));
          if(await order(4,food<20?"forage":"work"))stats.plans++;
          const talks=i===61;
          const response=!talks&&threat.includes("Raid this month")?warning++%3:-1;
          if(await order(5,response===1?"guard":"work"))stats.plans++;
          if(response===0){
            await pair(0,"first");
            await select(page.getByLabel("First crew mission"),"patrol");
            stats.plans++;
            stats.patrols++;
          }
          if(talks){
            await pair(2,"second");
            await select(page.getByLabel("Second crew mission"),"negotiate");
            stats.plans++;
          }
          if(month===9){
            await pair(2,"escort");
            stats.plans++;
            stats.escorts++;
          }
        }
      }
      if(!control&&threat.includes("Raid this month")){
        const preview=await trial.locator("section[aria-live]").innerText();
        if(!active&&stats.lost===12)assert.match(preview,/empty stores/);
        else if(i===6)assert.match(preview,/4 provisions at risk.*2 timber/);
        else if(active&&await trial.locator(".trial-hero").nth(5).locator("select").inputValue()==="guard")assert.match(preview,/Njal will guard/);
      }
      const locked=await trial.locator(".trial-hero select").count()===0;
      if(locked)stats.locked++;
      assert(await next.isEnabled(),"Orders blocked on turn "+i);
      const begin=performance.now();
      await click(next);
      await pause.or(report).waitFor();
      latencies.push(performance.now()-begin);
      const stopped=await pause.isVisible();
      if(stopped){
        if(i===2||i===6)await restore(pause);
        const incident=decodeMonth(ix,await saved()).pending!.incident;
        stats[incident.kind]++;
        if(i===2)assert.equal(incident.day,41);
        if(i===6&&active)assert.equal(incident.day,181);
        const accept=incident.kind!=="raid"||active&&i===6;
        await click(pause.getByRole("button").nth(accept?0:1));
        await resume.waitFor();
        if(i===2||i===6)await restore(pause);
        await click(resume);
        await report.waitFor();
      }else stats.quiet++;
      if(i===2||i===6)await restore(report);
      const raw=await saved(),g=decodeMonth(ix,raw);
      const upgraded=encodeMonth(g);
      if(control){
        // Only remove the records added by migration. The original fields
        // must survive the current loader, including v3 rosters and bills.
        const copy=JSON.parse(upgraded);
        const settlement=copy.turn.mine.settlement;
        if(settlement){
          delete settlement.recovery;
          if(legacy)delete settlement.community;
        }
        copy.version=legacy?2:3;
        assert.ok(JSON.stringify(copy)===raw);
      }else assert.ok(upgraded===raw);
      assert.equal(g.town.day,campaignDay(i));
      const r=g.reports[0]!;
      const orders=Object.values(r.orders);
      const away=orders.filter(d=>d==="escort"||d==="first"||d==="second").length;
      const injuries=r.events.filter(e=>e.text.includes("has recovered")).length;
      stats.injuredMonths+=injuries;
      stats.awayMonths+=away;
      stats.homeMonths+=r.wages/4;
      assert.equal(r.wages,r.build?0:(6-away)*4);
      if(orders.includes("first")&&orders.includes("second"))stats.overlaps++;
      if(!stopped&&initial===stats.plans){
        stats.unchanged++;
        if(Number(!!r.build?.workers)+away/2===1)stats.singleWait++;
      }
      for(const key of ["wages","shares","cover","lost","brace"] as const)stats[key]+=r[key];
      stats.toll+=r.toll??0;
      stats.work+=r.advance+r.balance;
      if(!control&&r.toll)assert.match(await report.innerText(),/Cart track toll/);
      stats.returns+=r.fee;
      stats.low=Math.min(stats.low,r.closing.gold);
      if(r.events.some(e=>e.text.includes("empty stores")))stats.empty++;
      if(r.events.some(e=>e.text.includes("turned the goblin raiders away")))stats.guarded++;
      if(i===4)assert.equal(g.town.guildOpened,120);
      const s=g.mine!.settlement;
      if(s){
        assert.equal(s.population,g.town.dungeon.floors[0]!.population);
        assert(s.population<=floor.capacity);
        if(s.population===floor.capacity)fullTurn??=i;
      }
      const census=s&&!control?growth(s,i):undefined;
      if(i===5&&active)assert.equal(g.mine!.settlement!.population,26);
      if(active&&i===6){
        assert.deepEqual(r.closing,{gold:88,food:4,timber:8});
        assert.equal(g.mine!.trips.length,1);
        assert.equal(r.shares,4);
        assert.equal(g.mine!.settlement!.population,26);
      }
      if(month===12){
        assert(s);
        years.push({year,...r.closing,status:s.status,population:s.population,raidIn:s.raidIn,
          goblinFood:s.food,morale:s.morale,stockade:s.defences,census,
          plans:stats.plans,stops:stats.family+stats.raid+stats.personal});
      }
      await click(button("Plan next month"));
      await next.waitFor();
      if(census&&s){
        const unit=census.children===1?"child":"children";
        assert.equal(await recovery.locator("summary").innerText(),
          `Food and recovery · ${s.population}/${census.beds} beds · ${census.children} ${unit}`);
      }
    }
    const wallMs=Math.round(performance.now()-start);
    const raw=await saved(),g=decodeMonth(ix,raw),m=g.mine!,family=m.family;
    const p=g.town.people![family.personId]!,h=g.town.roster.find(hero=>hero.id===family.who)!;
    assert.equal(g.town.day,3651);
    assert.equal(p.name,"Leof");
    assert.equal(h.name,"Kerensa");
    assert.equal(m.followed,151);
    assert.equal(m.settlement!.status,active?"passage":"hostile");
    const entries=g.town.records[h.id]!.diary!.filter(e=>e.day===41||e.day===151);
    assert.equal(entries.length,2);
    const diary=trial.locator(".trial-hero").filter({hasText:h.name}).locator("details").first();
    await diary.locator("summary").first().click();
    assert.match(await diary.innerText(),/Leof/);
    if(!control)assert.match(await diary.innerText(),/Leof · father · 65/);
    await restore(next,false);
    assert.equal(stats.homeMonths+stats.awayMonths,116*6);
    assert.equal(stats.wages+stats.shares,Object.values(g.town.settlement!.wallets).reduce((a,b)=>a+b,0));
    assert.equal(g.town.gold,120-80+stats.work+stats.returns-stats.wages-stats.shares-stats.cover);
    assert.equal(stats.overlaps,Number(active));
    if(build==="M15.30")assert.equal(fullTurn,active?32:16);
    if(!control){
      // Recovery slows both policies. The first pair of cuts forces one
      // departure. Passage ends raiding but leaves households growing.
      assert.equal(fullTurn,active?104:52);
      assert.deepEqual(years[9]!.census,active?
        {beds:40,births:7,migrants:15,reinforcements:1,departed:1,deaths:10,children:7}:
        {beds:40,births:4,migrants:8,reinforcements:0,departed:0,deaths:0,children:4});
      await recovery.locator("summary").click();
      const outlook=await recovery.innerText();
      const {births,migrants,reinforcements,departed}=m.settlement!.recovery;
      const unit=reinforcements===1?"reinforcements?":"reinforcements";
      assert.match(outlook,new RegExp(`${births} born · ${migrants} settled · ${reinforcements} ${unit} · ${departed} left`));
      assert.match(outlook,/Next coming of age in \d+ months/);
      assert.ok(await saved()===raw,"Inspecting recovery changed the guild");
    }
    assert.equal(stats.empty,!active&&!early?26:0);
    if(legacy)assert.equal(stats.toll,0);
    else if(!active)assert.equal(stats.toll,114*6*3);
    else assert.equal(stats.toll,189);
    // Neither policy changed the number of raids or the original price of
    // any order since M15.25. Tolls are the only change to the treasury.
    assert.equal(g.town.gold+stats.toll,active?3954:4160);
    assert.equal(stats.raid+stats.empty,active?5:29);
    if(!control&&!active){
      const fixture=oldDiary();
      page.once("dialog",dialog=>dialog.accept());
      await page.getByLabel("Load trial").setInputFiles({
        name:"diary.json",mimeType:"application/json",buffer:Buffer.from(fixture),
      });
      const livia=trial.locator(".trial-hero").filter({hasText:"Livia"});
      await livia.getByText("Diary",{exact:true}).click();
      assert.match(await livia.innerText(),/Bran · brother/);
      const older=livia.locator("details details");
      await older.locator("summary").click();
      assert.match(await older.innerText(),/31 May · Year 1.*Bran/s);
      assert.match(await older.innerText(),/10 Feb · Year 1.*Bran/s);
      for(const [width,height] of [[320,640],[390,844],[768,1024],[1366,768],[1920,1080],[3840,2160]] as const){
        await page.setViewportSize({width,height});
        assert(await page.evaluate(()=>[document.documentElement,...document.querySelectorAll(
          "main section, main button, main select, main details"
        )].every(e=>!e.clientWidth||e.scrollWidth<=e.clientWidth+1)),"Diary overflow at "+width);
      }
      assert.ok(await saved()===fixture,"Reading a diary rewrote the trial");
    }
    assert.deepEqual(errors,[]);
    latencies.sort((a,b)=>a-b);
    stats.decisions=stats.plans+stats.family+stats.personal+stats.raid;
    const ms=wallMs-reloadMs;
    console.log(JSON.stringify({build,active,years,fullTurn:fullTurn??null,stats,controls,wallMs,reloadMs:Math.round(reloadMs),
      nextMedianMs:Math.round(latencies[59]!),nextP95Ms:Math.round(latencies[113]!),
      automatedDecisionsPerHour:Math.round(stats.decisions*3600000/ms),
      firstSize,lastSize:Buffer.byteLength(raw),hero:h.name,age:ageing(g.town,h)?.age,
      relative:p.name,relativeAge:yearsSince(p.life!.born,g.town.day),entries,
      leader:m.settlement!.leader,launched:m.launched}));
    return may;
  }finally{await page.close();}
}

const browser=await chromium.launch(process.env.CHROME_PATH?
  {executablePath:process.env.CHROME_PATH}:{channel:"chrome"});
try{
  console.log("Chromium",browser.version());
  const may=await play(browser,true);
  assert.ok(may===await play(browser,false),"May decision points differ");
}finally{await browser.close();}
