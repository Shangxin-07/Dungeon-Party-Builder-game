import type { TownState, TripReport } from "../../sim/town";
import { awaySet, maxHp } from "../../sim/town/read";
import { restDays } from "../../sim/town/recovery";
import { showFold } from "../Fold";
import { ix } from "../game";
import { awayLine } from "./Away";
import { rescueTiming } from "./overviewStatus";
import { ServicesLink } from "./Recovery";
import { departureSummary } from "./orderSummary";
import { tripKey } from "./shared";

export function ExpeditionReview({town, trip}: {town:TownState; trip:TripReport}) {
  const r = trip.result;
  const final = trip.account && town.trips.find(t => !t.account && t.seed === trip.seed && t.day === trip.day);
  const away = trip.account && town.outings.find(o => o.seed === trip.seed && o.left === trip.day);
  const departed = new Set(trip.party.map(h => h.id));
  const absent = awaySet(town);
  const patients = trip.account ? [] : town.roster.filter(h =>
    !absent.has(h.id) && (departed.has(h.id) || r.rescued?.some(p => p.id === h.id)) &&
    (restDays(ix,h,town) || h.hp < maxHp(ix,h)));
  // Match only identified sites. An overdue crew's hidden location is never a clue.
  const site = !trip.account && town.sites.find(s => !s.outing && !s.unknown &&
    (s.id === trip.lossSite || s.id === r.siteVisited || s.id === r.orders.rescue ||
      (s.outingWas && s.outingWas === r.orders.rescue)));
  const timing = site && !site.visitor && rescueTiming(town,site);
  const bodies = !trip.account && town.bodies.filter(b =>
    departed.has(b.hero.id) || r.bodies?.some(x => x.hero.id === b.hero.id));
  return <section className="trip-review small" aria-label="Expedition review">
    <strong>Day {trip.day} orders · {departureSummary(r.orders)}</strong>
    {trip.account && <>
      <div className="warn">Partial account · {trip.account.by} left on floor {trip.account.floor}
        {trip.account.room > 0 && ", room "+trip.account.room}. The replay ends there. {trip.account.blame}</div>
      {final ? <button className="btn" onClick={()=>showFold("back","trip-"+tripKey(final))}>Read full report · day {final.back ?? final.day}</button>
        : away ? <button className="btn" onClick={()=>showFold("away","outing-"+away.id)}>
          {town.day > away.expected ? "Review search options" : "Follow crew"} · {awayLine(town,away).text}</button>
        : <span>Check the guild record for later news.</span>}
    </>}
    {site && <>
      {timing && <span className="warn">{timing.text}</span>}
      <button className="btn" onClick={()=>showFold("lost","site-"+site.id)}>
        {site.visitor ? "Follow search" : site.trapped.length ? "Review rescue" : "Review recovery"} · floor {site.floor}
      </button>
    </>}
    {bodies && bodies.length > 0 && <button className="btn" onClick={()=>showFold("fallen","fallen-heading")}>
      Review the fallen · {bodies.map(b=>b.hero.name).join(", ")}
    </button>}
    {!!patients.length && <details>
      <summary>Recovering at home today · {patients.map(h=>h.name).join(", ")}</summary>
      {patients.map(h=>{
        const nights=restDays(ix,h,town);
        return <p key={h.id}>{h.name} · {h.hp}/{maxHp(ix,h)} HP · {h.fatigue} fatigue
          {nights>0 && " · about "+nights+(nights===1?" night":" nights")+" of rest for fatigue and injuries"}</p>;
      })}
      <ServicesLink town={town}/>
    </details>}
  </section>;
}
