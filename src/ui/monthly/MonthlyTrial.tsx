import {useEffect,useRef,useState} from "react";
import {GAME_VERSION} from "../../version";
import {answerMonth,assign,available,duties,type Duty,type MonthlyGame,type MonthReport,newMonthly,
  nextMonth,planMonth,quote,resumeMonth,scene,stocks,terms,trialDates} from "../../sim/monthly/turn";
import {newMining,sites} from "../../sim/monthly/camp";
import {roadToll} from "../../sim/monthly/diggings";
import {MiningOrders,RaidAdvice} from "./Mining";
import {decodeMonth,encodeMonth} from "../../sim/monthly/save";
import {monthClock,shiftMonth} from "../../sim/town/monthClock";
import {dateLabel,yearsSince} from "../../sim/town/year";
import {ageing} from "../../sim/town/ageing";
import {savings} from "../../sim/town/settlement";
import {Portrait} from "../art/Portrait";
import {ix} from "../game";
import {Badge} from "../town/Alignment";
import {downloadMonth,readMonth,writeMonth} from "./storage";
import "./monthly.css";

type Slot={raw:string|null;game?:MonthlyGame;error?:string};
const message=(e:unknown)=>e instanceof Error?e.message:"Could not read this trial.";
function openTrial():Slot{
  const raw=readMonth();
  if(raw===null)return {raw};
  try{return {raw,game:decodeMonth(ix,raw)};}
  catch(e){return {raw,error:message(e)};}
}

export default function MonthlyTrial(){
  const [slot,setSlot]=useState(openTrial);
  const [seed,setSeed]=useState("4");
  const [issue,setIssue]=useState("");
  const [failure,setFailure]=useState("");
  const heading=useRef<HTMLHeadingElement>(null);
  const {game:g,raw}=slot;
  const phase=!g?"welcome":g.pending?g.pending.answer?"answered":"decision":g.showReport?"report":"planning";
  useEffect(()=>{
    heading.current?.focus({preventScroll:true});
    window.scrollTo(0,0);
  },[phase]);
  useEffect(()=>{
    if(!failure)return;
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true;};
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[failure]);

  function apply(change:()=>MonthlyGame){
    try{
      const game=change();
      const next=encodeMonth(game);
      const failed=writeMonth(raw,next);
      setSlot({game,raw:failed?raw:next});
      setIssue("");
      setFailure(!failed?"":failed==="conflict"?"Another tab changed this trial.":
        failed==="quota"?"Browser storage is full.":"Browser storage is unavailable.");
    }catch(e){setIssue(message(e));}
  }
  function replace(game:MonthlyGame){
    if((g||raw!==null)&&!window.confirm("Replace the monthly trial? Download a copy first if you want to keep it. Daily saves will stay untouched."))return;
    apply(()=>game);
  }
  async function load(file:File){
    try{replace(decodeMonth(ix,await file.text()));}
    catch(e){setIssue(message(e));}
  }
  const current=g&&(g.showReport?g.reports[0]!.from:g.town.day);
  const clock=monthClock(current);
  const start=<div className="trial-row">
    <label>Seed <input type="number" min="0" max="4294967295" value={seed} onChange={e=>setSeed(e.target.value)}/></label>
    <button className="btn btn-main" disabled={!seed} onClick={()=>{
      try{replace(newMining(ix,Number(seed)));}catch(e){setIssue(message(e));}
    }}>Start mining camp</button>
    <button className="btn" disabled={!seed} onClick={()=>{
      try{replace(newMonthly(ix,Number(seed)));}catch(e){setIssue(message(e));}
    }}>{g?"Start staffed Hall":"Start monthly trial"}</button>
  </div>;
  return <main className="page page-town monthly-trial">
    <header>
      <div className="trial-row"><span className="eyebrow">Dungeon Party Builder · {GAME_VERSION} · Monthly trial</span>
        <a href={location.pathname}>Daily campaign</a></div>
      <h1 ref={heading} tabIndex={-1}>{g?clock.name+" · Year "+clock.year:"A Guild Across Generations"}</h1>
      {g&&<div className="trial-row">
        <span>{clock.season} · Turn {clock.monthIndex+1} · {clock.length} days</span>
        <strong>{supply(stocks(g.town))}</strong>
      </div>}
    </header>
    {failure&&<section role="alert">{failure} This turn is only in memory. Download it before leaving.
      <div className="trial-row"><button className="btn" onClick={()=>downloadMonth(encodeMonth(g!))}>Download unsaved trial</button>
        <button className="btn" onClick={()=>apply(()=>g!)}>Retry save</button></div>
    </section>}
    {(issue||slot.error)&&<p role="alert">{issue||slot.error}</p>}
    {!g?<section>
      <h2>A first shift in the Diggings</h2>
      <p><strong>Start mining camp</strong> with four miners and an open pit. Raise a Palisade, build the Hall and decide what to do about the goblins below.</p>
      <p><strong>Start monthly trial</strong> opens the original four-hero Hall and caravan trial. Both starts share one autosave, separate from the daily game.</p>
      {slot.error&&<button className="btn" onClick={()=>downloadMonth(raw!)}>Download unreadable save</button>}
      {start}
    </section>:g.pending?<Interruption g={g} apply={apply}/>:g.showReport?
      <section className="month-report"><h2>Month-end report</h2>
        <Report g={g} r={g.reports[0]!}/>
        <button className="btn btn-main" onClick={()=>apply(()=>planMonth(g))}>Plan next month</button>
      </section>:<Planning g={g} apply={apply}/>}
    {g&&g.reports.length>Number(g.showReport)&&<section>
      <h2>Past reports</h2>
      {g.reports.slice(Number(g.showReport)).map(r=><details key={r.from}>
        <summary>{monthClock(r.from).name} · Year {monthClock(r.from).year}</summary>
        <Report g={g} r={r}/>
      </details>)}
    </section>}
    <footer>
      <div className="trial-row">
        {g&&<><span role="status">{failure?"Unsaved changes":"Trial autosaved on this device"}</span>
          <button className="btn" onClick={()=>downloadMonth(encodeMonth(g))}>Download trial</button></>}
        <label>Load trial <input type="file" accept=".json,application/json" onChange={e=>{
          const file=e.target.files?.[0];
          e.target.value="";
          if(file)void load(file);
        }}/></label>
      </div>
      {g&&<details><summary>Start another trial</summary>{start}</details>}
    </footer>
  </main>;
}

type Active={g:MonthlyGame;apply:(change:()=>MonthlyGame)=>void};
const supply=(s:ReturnType<typeof stocks>)=>s.gold+" gold · "+s.food+" provisions · "+s.timber+" timber";
const signed=(n:number)=>n>0?"+"+n:String(n);
function Entries({rows}:{rows:MonthReport["events"]}){
  return <ul className="trial-entries">{rows.map((e,i)=><li key={i}>
    <span>{dateLabel(e.day)}</span> {e.text}
  </li>)}</ul>;
}

function Diary({g,id}:{g:MonthlyGame;id:string}){
  const t=g.town,diary=t.records[id]?.diary;
  if(!diary?.length)return null;
  const family=g.mine?.family;
  const kin=family?.who===id&&g.mine?.accepted!==undefined?t.people?.[family.personId]:undefined;
  const home=kin?.life&&t.homes?.[kin.life.home];
  const rows=diary.map(e=>({day:e.day,text:e.words}));
  return <details>
    <summary>Diary</summary>
    {kin&&<p className="trial-guide"><strong>{kin.name}</strong> · {kin.role}
      {kin.life&&" · "+yearsSince(kin.life.born,t.day)+" · "+kin.life.trade}
      {home&&" · "+home.address}
      <br/>{g.mine?.accepted?"Leave granted":"Leave refused"}</p>}
    <Entries rows={rows.slice(0,12)}/>
    {rows.length>12&&<details><summary>Earlier entries ({rows.length-12})</summary>
      <Entries rows={rows.slice(12)}/>
    </details>}
  </details>;
}

function Planning({g,apply}:Active){
  const t=g.town,q=quote(g);
  const clock=monthClock(t.day);
  const dates=trialDates(t);
  return <>
    {g.mine&&<MiningOrders g={g} apply={apply}/>}
    <div className="trial-grid">
    <section><h2>Standing orders</h2>
      {t.roster.map(h=>{
        const away=g.road?.crew.includes(h.id);
        const below=g.mine?.trips.find(trip=>trip.crew.includes(h.id));
        const hurt=g.mine&&h.injuries.length>0;
        const age=ageing(t,h)?.age;
        return <div className="trial-hero" key={h.id}>
          <Portrait hero={h} age={age} size={56}/>
          <div>
            <strong>{h.name}</strong> · {ix.cls(h.classId).name} · {age}
            <div className="small"><Badge hero={h}/> · {h.morale} morale · {savings(t,h)} gold saved</div>
            {g.mine&&!t.camp&&<div className="small">{h.hp} HP · CHA {h.stats.CHA} · {h.equipment.weapon?ix.item(h.equipment.weapon).name:"Unarmed"}</div>}
            {hurt?<b>Recovering · twisted ankle. Light town work until {dateLabel(clock.through)}.</b>:
              below?<b>{duties[below.job]} · Below until {dateLabel(below.back)}</b>:
              away?<b>On escort until {dateLabel(g.road!.back)}</b>:
              <select aria-label={h.name+"’s order"} value={g.orders[h.id]} onChange={e=>apply(()=>assign(g,h.id,e.target.value as Duty))}>
                {Object.entries(duties).filter(([id])=>available(g,id as Duty)).map(([id,name])=>
                  <option key={id} value={id}>{id==="work"&&t.camp?"Work the seam":name}</option>)}
              </select>}
            <Diary g={g} id={h.id}/>
          </div>
        </div>;
      })}
    </section>
    <div>
      <section aria-live="polite"><h2>Before you commit</h2>
        <div>{t.camp?"Seam":"Town work"} advance +{q.advance} gold</div>
        {q.build&&q.build.workers>0&&<div>{sites[q.build.site].name} · −{q.build.gold} gold · −{q.build.timber} timber</div>}
        <div>Reserved wages −{q.wages} gold</div>
        {!!q.rations&&<div>Departures −{q.rations} provisions</div>}
        <p><strong>{q.spare} gold left for emergencies</strong></p>
        {!!q.toll&&<p className="trial-toll">Cart track toll · {q.balance+q.toll} gold due for town work − {q.toll} gold in tolls = {q.balance} gold at close. Retake the track to lift the toll next month.</p>}
        <div>Due at month’s end</div>
        <div>{supply({gold:q.balance,food:q.harvest,timber:q.wood})}</div>
        {q.sent&&<p>{duties[q.sent]} will descend this month and return on {dateLabel(shiftMonth(clock).through)}.</p>}
        {!!q.crew.length&&<p>Escort fee of {terms.fee} gold before shares, due {dateLabel(g.road?.back??shiftMonth(clock).through)}.</p>}
        {!q.block&&<RaidAdvice g={g} rations={q.rations}/>}
        {q.block&&<p role="alert">{q.block}</p>}
        <button className="btn btn-main" disabled={!!q.block} onClick={()=>apply(()=>nextMonth(ix,g))}>Next month</button>
      </section>
      <section><h2>Terms of service</h2>
        {t.camp?<p>Miners draw no wages until the Hall opens. Work the seam for 5 gold now and 5 at close, gather 4 provisions, or cut 2 timber. A paused project keeps its paid shifts.</p>:<>
        {g.mine&&<p>The winch takes one fresh crew per month. Each pair takes 4 provisions and returns at the end of the second month. Keep two people at home. The injured take light duties for one month.</p>}
        <p>Each hero at home earns {terms.wage} gold. Town work brings in {terms.advance} gold now and {terms.balance} at month’s end{g.mine&&" before tolls"}. Gather {terms.harvest} provisions, cut {terms.wood} timber or post a guard to stop a raid.</p>
        <p>Two escorts take {terms.rations} provisions for two months away. They earn shares of the {terms.fee} gold return fee in place of wages.</p></>}
        {!!dates.length&&<><h2>On the calendar</h2><Entries rows={dates}/></>}
      </section>
    </div>
    </div>
  </>;
}

function Interruption({g,apply}:Active){
  const p=g.pending!,a=p.answer,t=g.town;
  const {hero,title,words,yes,no,block}=scene(g);
  return <section className="month-emergency">
    <p className="eyebrow">{dateLabel(t.day)} · {a?"Decision recorded":"Time paused"}</p>
    <h2>{title}</h2>
    <div className="trial-hero"><Portrait hero={hero} age={ageing(t,hero)?.age} size={72}/>
      <div><strong>{hero.name}</strong> <Badge hero={hero}/> · {duties[g.orders[hero.id]!]}<blockquote>“{words}”</blockquote></div>
    </div>
    {a?<><p><strong>{a.accepted?yes:no}</strong></p>
      <blockquote>“{a.words}”</blockquote>
      <p>{p.incident.kind!=="raid"?signed(a.morale)+" morale · "+a.cover+" gold spent on cover":
        a.brace?a.brace+" timber used":a.lost+" provisions lost"}</p>
      {p.breachRisk&&<p>{a.brace?"The cart track is safe this month.":
        "The goblins took the cart track. From next month they’ll collect "+roadToll+" gold per town job."}</p>}
      <button className="btn btn-main" onClick={()=>apply(()=>resumeMonth(ix,g))}>Resume month</button>
    </>:<>
      {g.mine?.settlement&&p.incident.kind==="raid"&&<>
        <p>{g.mine.settlement.leader}’s raiders ({g.mine.settlement.community.groups.raiders.name}) are at the Palisade. {Math.min(terms.loss,t.folk.food)} provisions at risk. Crews due home this month are still away.</p>
        {p.breachRisk&&<p className="trial-danger">Without bracing, the goblins will take the cart track and charge {roadToll} gold per town job from next month.</p>}
      </>}
      <p>{t.gold-p.wages} gold available after reserving {p.wages} for wages. Work balances and returning crews arrive at month’s end.</p>
      {block&&<p role="alert">{block}</p>}
      <div className="trial-row"><button className="btn btn-main" disabled={!!block} onClick={()=>apply(()=>answerMonth(ix,g,true))}>{yes}</button>
        <button className="btn" onClick={()=>apply(()=>answerMonth(ix,g,false))}>{no}</button></div>
    </>}
  </section>;
}

function Report({g,r}:{g:MonthlyGame;r:MonthReport}){
  return <>
    <div className="trial-account">
      <strong>Opening</strong><span>{supply(r.opening)}</span>
      {r.build&&!!r.build.workers&&<><span>{sites[r.build.site].name}</span><span>−{r.build.gold} gold · −{r.build.timber} timber</span></>}
      {r.toll?<><span>Town work</span><span>+{r.advance} advance · +{r.balance+r.toll} before toll</span>
        <span>Cart track toll</span><span className="trial-toll">−{r.toll} gold · {r.balance} balance paid</span></>:
        <><span>{r.build?"Mining":"Town work"}</span><span>+{r.advance} advance · +{r.balance} balance</span></>}
      <span>Wages</span><span>−{r.wages} gold</span>
      <span>Gathered</span><span>+{r.harvest} provisions · +{r.wood} timber</span>
      {!!r.rations&&<><span>Departure</span><span>−{r.rations} provisions</span></>}
      {!!r.cover&&<><span>Cover</span><span>−{r.cover} gold</span></>}
      {!!r.lost&&<><span>Raid</span><span>−{r.lost} provisions</span></>}
      {!!r.brace&&<><span>Bracing</span><span>−{r.brace} timber</span></>}
      {!!r.fee&&<><span>Return</span><span>+{r.fee} fee · −{r.shares} shares</span></>}
      <strong>Closing</strong><strong>{supply(r.closing)}</strong>
    </div>
    <p>{g.town.roster.filter(h=>r.orders[h.id]).map(h=>h.name+" · "+(r.build&&r.orders[h.id]==="work"?"Work the seam":duties[r.orders[h.id]!])).join(" / ")}</p>
    <Entries rows={r.events}/>
  </>;
}
