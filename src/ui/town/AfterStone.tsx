import {collectionTitle,finalFind} from "../../sim/town/adventures";
import {charterQuote,setCharter} from "../../sim/town/charter";
import {accounts} from "../../sim/town/accounts";
import {upkeep} from "../../sim/town/services";
import {watchProgress} from "../../sim/town/progression";
import {useState,useRef,type Ref} from "react";
import {legacies,type HeartLegacy} from "../../sim/town/heartLegacy";
import {beginEndeavour,endeavour,chooseLegacy,beginChapter,chapterAction,chapterDays,chapterTitle,homeCalls,pension,period,greenStages,fundGreen,watchRelief,watchCost,type ChapterAction} from "../../sim/town/afterStone";
import {ninthGateReserve} from "../../sim/town/gateways";
import {gatewayLimit} from "../../sim/dungeon";
import type {TownState} from "../../sim/town";
import {ix} from "../game";
import {askConfirm} from "../Confirm";
import {showFold} from "../Fold";
import type {Act} from "./shared";

export function LegacyNotice({town,close}:{town:TownState;close?:()=>void}){
  const c=town.afterStone;
  if(!c?.finish||town.closed||c.legacy)return null;
  return <button className="btn btn-main" onClick={()=>{close?.();showFold("hearthstone","after-stone");}}>Choose a permanent legacy · {chapterTitle(c.way)}</button>;
}

export function ChapterRecord({town,latest}:{town:TownState;latest?:Ref<HTMLParagraphElement>}){
  const c=town.afterStone;
  if(!c)return null;
  return <section className="guild-plan">
    <h3>{chapterTitle(c.way)} · {c.finish?"Completed day "+c.finish:(town.day-c.start)+" / "+chapterDays+" nights"}</h3>
    {c.entries.map((e,i)=><p key={i} ref={i===c.entries.length-1?latest:undefined} tabIndex={-1}><strong>Day {e.day}</strong> · {e.text}</p>)}
  </section>;
}

function BeyondLegacy({town,act}:{town:TownState;act:Act}){
  const c=town.afterStone!;
  const goal=endeavour(c.way), progress=c.endeavour;
  const peace=c.way==="mended";
  const last=finalFind(town.overland?.discoveries);
  return <section aria-label="Beyond the legacy">
    <h3>{chapterTitle(c.way)} · A place to stop</h3>
    <p>Your legacy is secure. Keep playing for as long as you like, pass the seal to a successor or close the guild from its record.</p>
    <button className="btn" onClick={()=>showFold("memorial","guild-master")}>Review succession and endings →</button>
    <h4>{goal.title} · Optional</h4>
    {progress?.finish?<p>Completed on day {progress.finish}. The chapter above records the occasion.</p>:<>
      <p>{goal.text}</p>
      {progress?<p role="status">Since day {progress.start} · {progress.credit} / {goal.target} {goal.unit}</p>:
        <button className="btn" onClick={()=>act(beginEndeavour)}>Begin {goal.title}</button>}{" "}
      <button className="btn" onClick={()=>peace?showFold("accounts","household-businesses"):showFold("hearthstone","seal-9")}>
        {peace?"Assign household work":"Review gate 9"} →
      </button>
    </>}
    {last?<p><strong>{collectionTitle}</strong> · Completed day {last.back} by {last.names.join(", ")}.</p>:<>
    <p>Further afield · {town.overland?.discoveries?.length??0} discoveries recorded. Bring back finds from regional adventures for the museum.</p>
    <button className="btn" onClick={()=>showFold("party","party-heading")}>Prepare an overland crew →</button>{" "}</>}
    <button className="btn" onClick={()=>showFold("memorial","guild-museum")}>Visit the museum →</button>
  </section>;
}

function CivicDuty({town,act}:{town:TownState;act:Act}){
  const quote=charterQuote(ix,town), enabled=town.afterStone?.charter===true;
  const week=accounts(ix,town,7);
  return <section>
    <h3>Town contract · {enabled?"On duty":"Available"}</h3>
    <p>Teach apprentices and keep the town ready for emergencies. Each trained, fit hero at home covers up to 12 gold of their own nightly pay and 2 gold of daily upkeep (40 total for upkeep). Household workers qualify too. Porters and heroes on leave do not count.</p>
    <p>{quote.staff} eligible now · {quote.wages} of {week.bill} gold in pay and {quote.facilities} of {upkeep(town)} in upkeep per day. The town pays before wages. Away crews still earn shares.</p>
    <p>Last seven days · {week.net>0?"+":""}{week.net} gold net · {week.totals.get("charter")??0} from civic duty · {week.owed} still owed.</p>
    <button className="btn" onClick={()=>act(t=>setCharter(t,!enabled))}>{enabled?"End civic duty":"Take town contract"}</button>
    <button className="btn" onClick={()=>showFold("roster","retirement")}>Review retirement and open posts →</button>
  </section>;
}

export function AfterStone({town,act}:{town:TownState;act:Act}){
  const [query,search]=useState("");
  const [limit,expand]=useState(6);
  const pending=useRef(false);
  // Only a deliberate action should move focus. Overnight entries and loading
  // an old chapter must leave keyboard users where they were.
  function commit(change:(t:TownState)=>TownState){
    pending.current=true;
    act(t=>t===town?change(t):t);
  }
  function focusEntry(node:HTMLParagraphElement|null){
    if(node&&pending.current){
      pending.current=false;
      node.focus({preventScroll:true});
      node.scrollIntoView({block:"nearest"});
    }
  }
  const way=town.dungeon.hearts.emberstone?.way?.id;
  if(!way)return null;
  const c=town.afterStone,gate=town.dungeon.stones[9];
  const phase=c?period(town):0;
  const calls=homeCalls(town);
  const matches=calls.filter(({hero,person,address})=>[hero.name,person.name,person.relation,address].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const stage=greenStages[c?.green??0];
  async function select(option:HeartLegacy){
    if(await askConfirm({message:"Choose "+option.name+"?",notes:[option.text,"Permanent. The other legacy will be unavailable."],ok:"Choose legacy"}))
      commit(t=>chooseLegacy(t,option.id));
  }
  async function pay(choice:ChapterAction,label:string,cost:number){
    if(await askConfirm({message:label+"?",notes:[cost+" gold · "+(town.gold-cost)+" left. One payment only."],ok:"Pay "+cost+" gold"}))
      commit(t=>chapterAction(ix,t,choice));
  }
  return <section className="guild-plan" id="after-stone" aria-label={chapterTitle(way)}>
    <ChapterRecord town={town} latest={focusEntry}/>
    {c?.finish&&c.legacy&&!town.closed&&<section>
      <BeyondLegacy town={town} act={act}/>
      <CivicDuty town={town} act={act}/>
      <h3>Town green · {c.green??0}/{greenStages.length}</h3>
      {stage?<>
        <p>Turn the old muster ground into a meeting place. Three optional contributions totalling 5,000 gold provide two guest beds on completion.</p>
        <button className="btn" disabled={town.gold<stage.gold} onClick={async()=>{
          if(await askConfirm({message:stage.name+"?",notes:[stage.gold+" gold · "+(town.gold-stage.gold)+" left."],ok:"Fund project"}))commit(fundGreen);
        }}>{stage.name} · {stage.gold} gold</button>
        {town.gold<stage.gold&&<p>Short of {stage.gold-town.gold} gold.</p>}
      </>:<p>The green is open · two extra beds for visitors.</p>}
    </section>}
    {c?.finish&&!c.legacy&&!town.closed&&<>
      <h3>What will the guild leave behind?</h3>
      <p>Choose one permanent legacy whenever you’re ready.</p>
      {legacies(c).map(l=><div key={l.id}><p id={"legacy-"+l.id}>{l.text}</p>
        <button className="btn" aria-describedby={"legacy-"+l.id} onClick={()=>select(l)}>{l.name}</button></div>)}
    </>}
    {!c?.finish&&<p className="small">{way==="mended"?
      "When the chapter ends, choose housing improved by visits or recruitment improved by pensions.":
      "When the watch ends, choose town defence or expedition XP. Hold for 35 nights to double the bonus."}</p>}
    {way==="bound"&&!c?.finish&&<p>{ninthGateReserve(ix,town)}</p>}
    {!c&&<><h3>{chapterTitle(way)} · Optional chapter</h3>
      <p>{way==="mended"?"Make time for three home visits and pay pensions to retired heroes. The gates are quiet.":
        "Keep gate 9 secure for 35 of 42 nights. The Kiln still breeds. Raise the gate or use Trickle before starting. Patrol floor 10, reinforce or hire relief as strain rises."}</p>
      <p>Keep playing as usual. The chapter takes 42 nights from the day you start. Your ending is permanent either way.</p>
      <button className="btn btn-main" disabled={!!town.closed} onClick={()=>commit(beginChapter)}>Begin {chapterTitle(way)}</button>
    </>}
    {c&&!c.finish&&!town.closed&&<>
      <p>Fortnight {phase+1} ends on day {c.start+(phase+1)*14} · Chapter closes on day {c.start+chapterDays}</p>
      {way==="mended"?<>
        <h4>One afternoon at home each fortnight · up to +5 morale</h4>
        {c.visits.some(v=>v.period===phase)?<p>Visit taken this fortnight.</p>:calls.length?
          <details open><summary>Choose a household · free</summary>
            {calls.length>6&&<label>Find a visit <input type="search" value={query} onChange={e=>{search(e.target.value);expand(6);}} placeholder="Name, relation or address"/></label>}
            {!matches.length&&<p>No households match this search.</p>}
            {matches.length>limit&&<button className="btn" onClick={()=>expand(limit+6)}>Show more · {matches.length-limit} remaining</button>}
            {matches.slice(0,limit).map(({hero,person,address})=><p key={person.id}><button className="btn" aria-describedby={"visit-"+person.id} onClick={()=>{search("");expand(6);commit(t=>chapterAction(ix,t,{kind:"visit",id:person.id}));}}>
              {hero.name} → {person.name}</button> <span id={"visit-"+person.id}>{person.relation} · {address}</span></p>)}
          </details>:<p>No eligible visitors. A healthy hero must be home with a local contact they haven’t visited in this chapter.</p>}
        <h4>One pension per retiree · {pension} gold into personal savings</h4>
        {!town.settlement?.retired.length&&<p>No retired heroes yet. Retirement is optional.</p>}
        {town.settlement?.retired.map(({hero})=><p key={hero.id}>{c.pensions.includes(hero.id)?hero.name+" · Pension paid":
          <button className="btn" disabled={town.gold<pension} onClick={()=>pay({kind:"pension",id:hero.id},"Pay "+hero.name+" a pension",pension)}>Pay {hero.name} · {pension} gold</button>}</p>)}
      </>:<>
        <h4>{watchProgress(c,town.day)}</h4>
        <p>Gate 9 must end the night intact, shut or trickling, below 70% strain. The Kiln keeps breeding even after this watch ends.</p>
        <p>{gate?(gate.damaged?"Breached":gate.setting)+" · "+Math.floor(100*gate.strain/gatewayLimit(ix,gate))+"% strain":"No gate"}{" "}
          <button className="link" onClick={()=>showFold("hearthstone","seal-9")}>Review gate 9</button></p>
        {c.watches.includes(phase)?<p>Relief crew used this fortnight.</p>:
          <button className="btn" disabled={!gate||gate.damaged||gate.strain<=0||town.gold<watchCost}
            onClick={()=>pay({kind:"watch"},"Remove up to "+watchRelief+" percentage points of strain",watchCost)}>Shore up gate 9 · −{watchRelief} points · {watchCost} gold once per fortnight</button>}
      </>}
    </>}
  </section>;
}
