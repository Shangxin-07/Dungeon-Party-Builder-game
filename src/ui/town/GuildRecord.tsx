import {MonthPreview} from "./MonthPreview";
import {GuildArchives} from "./GuildArchives";
import {GuildMaster,SealCeremony} from "./GuildMaster";
import {office} from "../../sim/town/guildMaster";
import {guildRescuePlan} from "../../sim/town/guildRescue";
import {conditions,tradeDates} from "../../sim/town/weather";
import {customs,opening,personalDates,setCustom,upcoming} from "../../sim/town/calendar";
import {calendarDate,dateLabel,datedDay,DAYS_PER_YEAR} from "../../sim/town/year";
import {townHistory} from "./remembrance";
import {EndingArchive,earnedEndings} from "./Ending";
import { useState } from "react";
import { heroNames } from "../../content";
import { acceptVolunteers, closeGuild, insolvency } from "../../sim/town/career";
import type { TownState } from "../../sim/town";
import { askConfirm } from "../Confirm";
import { ix } from "../game";
import { readStoredJson, writeStoredJson } from "../stored";
import { showFold } from "../Fold";
import type { Act } from "./shared";

const HISTORY = "dpb-guild-history";
function record(t: TownState) {
  const c = t.career;
  const master=t.masters?.at(-1);
  const chapters=earnedEndings(t);
  const last=chapters.at(-1);
  const voices=last&&t.endings?.[last.id]?.roll.flatMap(h=>h.words?[{name:h.name,words:h.words}]:[]);
  const events = [
    ...chapters.map(ch=>({day:ch.day,text:ch.title+" · "+ch.by})),
    ...(c?.firstRaid ? [{ day: c.firstRaid, text: "First raid reached town." }] : []),
    ...(t.volunteersDay ? [{ day: t.volunteersDay, text: "Emergency volunteers joined." }] : []),
    ...t.news.filter(n => n.tone === "story" || n.tone === "bad" || n.tone === "good").slice(-5)
      .map(n => ({ day: n.day, text: n.text })),
  ].sort((a,b) => a.day - b.day);
  return {
    day: t.day, gold: t.gold, renown: t.renown, outcome: t.closed,
    trips: c?.launched, raids: c?.raids, repelled: c?.repelled,
    heroes: t.roster.length, wall:t.wallRecord,
    deepest: Math.max(0, ...Object.values(t.records).map(r => r.deepest),
      ...t.memorial.map(m => m.record.deepest)),
    service:t.settlement?.retired.map(r=>{
      const {hero,farewell,reply,gift,guest}=r;
      return {id:hero.id,name:hero.name,...office(t,r),farewell,reply,gift,guest:guest?.name,
        trips:t.records[hero.id]?.trips??0,kills:t.records[hero.id]?.kills??0,deepest:t.records[hero.id]?.deepest??0};
    }),
    dismissed:Object.values(t.records).flatMap(r=>r.dismissedHero?[r.dismissedHero]:[]),
    fallen: t.memorial.map(m => m.name + " · " + (m.fate === "lost" ? "lost" : "died") +
      (m.cause === "raid" ? " defending town" : m.fate === "lost" ? "" : " on floor " + m.floor) + " · day " + m.day),
    events,
    // Keep a compact closing page even after the original slot is reused.
    closing:t.closed?{
      successor:master?.ending?master.name:undefined,
      shift:t.firstShift?.map(h=>h.name),
      voices,
      history:townHistory(t).map(e=>({day:e.day,text:e.text})),
      stones:t.memorial.flatMap(m=>m.buried!=null&&m.funeral?[{
        name:m.name,day:m.buried,...m.funeral,
      }]:[]),
    }:undefined,
  };
}
type Entry = ReturnType<typeof record>;
function archive() {
  const entries = readStoredJson<Entry[]>(HISTORY, []);
  return Array.isArray(entries) ? entries.filter(e => e && Array.isArray(e.events) && Array.isArray(e.fallen)) : [];
}

function Summary({ entry: e }: { entry: Entry }) {
  return <>
    <div className="career-stats">
      <span>Day <strong>{e.day}</strong></span>
      <span>Gold <strong>{e.gold}</strong></span>
      <span>Roster <strong>{e.heroes}</strong></span>
      <span>Renown <strong>{e.renown}</strong></span>
      <span>Deepest recorded floor <strong>{e.deepest}</strong></span>
      {e.trips !== undefined && <span>Departures <strong>{e.trips}</strong></span>}
      {e.raids !== undefined && <span>Repelled in town / attacks past the wall <strong>{e.repelled}/{e.raids}</strong></span>}
    </div>
    {e.closing&&<div className="closing-book">
      {e.closing.successor&&<p><strong>The seal passed to {e.closing.successor}.</strong> This campaign ends here. The guild carries on.</p>}
      {!!e.closing.shift?.length&&<p><strong>First shift</strong> · {e.closing.shift.join(", ")}</p>}
      {e.closing.voices?.map((v,i)=><blockquote key={i}>{v.name} · “{v.words}”</blockquote>)}
      {!!e.closing.history.length&&<details><summary>Town history ({e.closing.history.length})</summary>
        {e.closing.history.map((h,i)=><p key={i}>Day {h.day} · {h.text}</p>)}
      </details>}
      {!!e.closing.stones.length&&<details><summary>Farewells ({e.closing.stones.length})</summary>
        {e.closing.stones.map((s,i)=><section key={i}><strong>{s.name} · Day {s.day}</strong>
          {s.inscription&&<p>{s.inscription}</p>}
          <p>{s.reading?s.reading.source+" · "+s.reading.words:"A moment of silence"}</p>
        </section>)}
      </details>}
    </div>}
    {e.wall&&<p>Organised attacks and breaches · {e.wall.Intercepted} intercepted · {e.wall.Held} held by walls · {e.wall.Repelled} repelled · {e.wall["Costly victory"]} costly victories · {e.wall.Overrun} overruns · {e.wall.damaged} buildings damaged</p>}
    {!!e.events.length && <><h3>From the ledger</h3>
      <ul>{e.events.map((n,i) => <li key={i}>Day {n.day} · {n.text}</li>)}</ul></>}
    <section id={e.closing?undefined:"guild-service"}>
    {!!e.service?.length&&<><h3>Retired heroes</h3>
      {e.service.map(r=><details key={r.id??r.role}><summary>{r.name} · {r.role} since day {r.day}</summary>
        <p>{r.trips} trips · {r.kills} kills · deepest floor {r.deepest}</p>
        {r.farewell&&<blockquote>{r.name} · “{r.farewell}”</blockquote>}
        {r.reply&&<blockquote>{r.guest} · “{r.reply}”</blockquote>}
        {r.gift&&<p>{r.guest??"The guild"} gave {r.name} {r.gift}.</p>}
      </details>)}</>}
    {!!e.dismissed?.length&&<details><summary>Dismissed from service · {e.dismissed.length}</summary>
      {e.dismissed.map((h,i)=><p key={i}>{h.name} · {ix.cls(h.classId).name}{h.day!==undefined&&" · day "+h.day}</p>)}</details>}
    </section>
    <h3>In memory</h3>
    {e.fallen.length ? <ul>{e.fallen.map((line,i) => <li key={i}>{line}</li>)}</ul> : <p>No names on the memorial.</p>}
  </>;
}

function Forecast({day}:{day:number}){
  const today=conditions(day);
  return <section className="season-forecast" aria-label="Weather and trade">
    <strong>{today.season} · {today.weather}</strong>
    {today.fair&&<p className="good">Today · {today.fair.title} · {today.fair.benefit}</p>}
    <details>
      <summary>Seven-day forecast and annual trade days</summary>
      <p>Market food orders round to the nearest gold. Hand freight normally takes three days.
        Each load keeps its departure terms. A closed foothold still pauses delivery.</p>
      <ol>
        {Array.from({length:7},(_,i)=>{
          const w=conditions(day+i);
          return <li key={w.day}>
            <strong>{datedDay(w.day)}</strong>
            <div>{w.season} · {w.weather}{w.fair&&" · "+w.fair.title}</div>
            <div>Hand freight {w.handDays} days · Market food {w.foodPercent===0?"normal":
              w.foodPercent<0?-w.foodPercent+"% off":"+"+w.foodPercent+"%"}
              {w.cageDiscount>0&&" · surface cage −"+w.cageDiscount+" gold"}</div>
          </li>;
        })}
      </ol>
      <h4>Annual trade days</h4>
      <p>Trade days mark the start of each season. They keep their dates even if a festival waits.</p>
      {tradeDates(day).map(f=><p key={f.title}><strong>{f.title} · {f.season}</strong>
        <br/>{datedDay(f.day)} · {f.benefit}</p>)}
    </details>
  </section>;
}

export function Calendar({town,act}:{town:TownState;act:Act}){
  const {ordinal}=calendarDate(town.day);
  const ahead=town.closed?[]:personalDates(town);
  const events=town.calendar?.entries??[];
  const custom=town.calendar?.custom??"bell";
  return <details id="guild-calendar">
    <summary>Guild calendar · {datedDay(town.day)}</summary>
    <p>Day {ordinal} of {DAYS_PER_YEAR} this year. The hall opened on {datedDay(opening(town))}. February always has 28 days.</p>
    {!town.closed&&<>
      <Forecast day={town.day}/>
      <MonthPreview key={town.day} town={town}/>
      <h3>Dates ahead</h3>
      {upcoming(town).map(e=><div key={e.title}>Day {e.day} · {e.title} · {dateLabel(e.day)}</div>)}
      <p>Festivals can wait up to six days for a quiet morning. Service anniversaries are marked when heroes are fit and home that week.</p>
      {!!ahead.length&&<details>
        <summary>Birthdays and service · next 30 days ({ahead.length})</summary>
        {ahead.map((e,i)=><div key={i}>{datedDay(e.day)} · {e.text}</div>)}
      </details>}
      <h3>Founding Day tradition</h3>
      <p>Choose how to mark the next anniversary. After a loss or breach the hall keeps a quiet watch instead.</p>
      {(Object.keys(customs) as (keyof typeof customs)[]).map(key=>
        <button className={"btn "+(custom===key?"btn-main":"")} key={key} aria-pressed={custom===key}
          onClick={()=>act(t=>setCustom(t,key))}>{custom===key?"✓ ":""}{customs[key]}</button>)}
    </>}
    {!!events.length&&<><h3>On the calendar</h3>
      {events.map(e=><p key={e.title+e.day}><strong>{datedDay(e.day)} · {e.title}</strong>
        {e.day!==e.due&&<> · Due {datedDay(e.due)}</>}<br/>{e.text}</p>)}
    </>}
  </details>;
}

export function GuildRecord({ town, act, onNew }: { town: TownState; act: Act; onNew?: () => void }) {
  const [failed, setFailed] = useState(false);
  const crisis = insolvency(ix, town);
  const passed=town.masters?.at(-1)?.ending;
  const end = async () => {
    if (!await askConfirm({
      message: "Close this guild permanently? Its record stays in this slot. You can save a playable copy in another slot first.",
      ok: crisis ? "Confirm defeat" : "Confirm retirement", cancel: "Keep playing", danger: true,
    })) return;
    saveEnding(t=>closeGuild(ix,t));
  };
  const saveEnding:Act=f=>{
    act(t=>{
      const final=f(t);
      if(final.closed)setFailed(!writeStoredJson(HISTORY, [record(final), ...archive()].slice(0,20)));
      return final;
    });
  };
  const history = archive();
  return <section className="panel guild-record">
    <h2>{town.closed === "defeat" ? "Defeat · The guild falls silent" :
      passed?"Retired · The guild carries on":town.closed ? "Retired · The guild closes its doors" : "Guild record"}</h2>
    {passed&&<SealCeremony town={town} index={town.masters!.length-1}/>}
    {town.closed&&!passed && <p>{town.closed === "defeat" ?
      "No adventurers remained and the treasury and stores could not cover another hire." :
      "You chose to end the guild’s watch over the pit. The clerk has put the last page away with the first."}</p>}
    {!town.camp&&<Calendar town={town} act={act}/>}
    {!town.camp&&<>
      <GuildArchives town={town}/>
      {(!town.closed||!!town.masters?.length)&&<GuildMaster town={town} act={saveEnding}/>}
    </>}
    <EndingArchive town={town}/>
    <Summary entry={record(town)} />
    {town.closed ? <>
      {onNew && <button className="btn btn-main" onClick={onNew}>Start a guild in an empty slot</button>}
      <p className="muted small">Full ending pages stay in this save. Use Menu → Load to change slots. Menu → Save lets you keep a file of this run.</p>
    </> : town.outings.length||town.overland?.active.length ? <p>Resolve outstanding expeditions before retiring.</p> :
      <button className="btn" onClick={end}>{crisis ? "Accept defeat" : "Retire this guild"}</button>}
    {failed && <p role="alert">History could not be stored. Download a copy from Menu → Save.</p>}
    {!!history.length && <details><summary>Guild history · {history.length} in this browser</summary>
      {history.map((e,i) => <details key={i}>
        <summary>{e.outcome === "defeat" ? "Defeat" : "Retirement"} · Day {e.day} · {e.gold} gold · {e.fallen.length} remembered</summary>
        <Summary entry={e} />
      </details>)}
    </details>}
  </section>;
}

export function LastCall({ town, act, onContinue }: { town: TownState; act: Act; onContinue: () => void }) {
  const crisis = insolvency(ix,town)!;
  const help=town.sites.some(s=>{
    const plan=guildRescuePlan(ix,town,s.id);
    return plan&&!plan.block;
  });
  return <div className="guild-end">
    <section className="panel guild-record">
      <h2>The guild can’t afford another hire</h2>
      <p>No adventurers remain. You have {town.gold} gold. Selling every spare item would raise
        {" "}{crisis.stores} more, leaving you {crisis.short} short.</p>
      {help&&<p>A friendly medic can bring a survivor home today. Choose Keep trying, then Pit → Lost in the dungeon → Call in a rescue favour.</p>}
      {crisis.available ? <>
        <p>{town.camp ? "Two miners" : "A fighter and a cleric"} will join with their own equipment.
          No signing fee. {town.camp ? "Put them to work at the camp." : "Normal retainers and loot shares apply. Their orders start on floor 1."}
          {" "}You can take this offer only once per guild.</p>
        <button className="btn btn-main" onClick={() => {
          act(t => acceptVolunteers(ix,t,heroNames));
          showFold(town.camp ? "posts" : "party", town.camp ? "posts-heading" : "party-check");
        }}>Accept volunteers</button>{" "}
      </> : <p>{town.volunteersDay !== undefined ? "The volunteers already answered your call on day " + town.volunteersDay + "." :
        "Two volunteers need two free roster slots."}</p>}
      <button className="btn" onClick={onContinue}>Keep trying</button>
    </section>
    <GuildRecord town={town} act={act} />
  </div>;
}
