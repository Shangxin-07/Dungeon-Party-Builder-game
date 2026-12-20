import {ambition} from "../../sim/town/residents";
import { enlist, residents } from "../../sim/town/residents";
import { hirePrice } from "../../sim/town/roster";
import { askConfirm } from "../Confirm";
/**
 * Townsfolk (M7.15, DESIGN.md §18.1b): how many, housing and food, what they
 * pay, why no more are coming, and who works where. Worked out in
 * src/sim/town/folk.ts; rules are content (content/townsfolk.ts).
 */
import { Fold } from "../Fold";
import {
  folkAt,
  folkIdle,
  folkJobs,
  folkRoom,
  foodGrown,
  housing,
  jobName,
  setFolkJob,
  whyNoSettlers,
  type TownState,
} from "../../sim/town";
import { ix } from "../game";
import type { Act } from "./shared";

export function FolkPanel({ town, act }: { town: TownState; act: Act }) {
  const rules = ix.lib.townsfolk;
  const folk = town.folk;
  const room = housing(ix, town);
  const grown = foodGrown(ix, town);
  const eaten = folk.count * rules.eats;
  const why = whyNoSettlers(ix, town);
  const idle = folkIdle(town);
  const jobs = folkJobs(ix, town);
  return (
    <Fold
      id="folk"
      title="Townsfolk"
      summary={
        room || folk.count
          ? `${folk.count}/${room} settlers, ${idle} idle, food ${folk.food} (${grown - eaten >= 0 ? "+" : ""}${grown - eaten}/day), ${folk.count * rules.tax} gold a day in tax`
          : "build Cottages and a Farm"
      }
    >
      <p className="small muted">
        Settlers come when the pit has been held for {rules.safeDays} days and there's housing
        (Cottages) and food for one more (the Farm). Each eats {rules.eats} food a day and pays{" "}
        {rules.tax} gold in tax, {rules.marketDay} more on market days (every {rules.marketEvery}{" "}
        days, with a Market). Cover ends when the hero returns or recovers. They can work the salvage crew, the lookout and workshop benches, in
        whatever room the heroes leave, but never the barricade or the dungeon. A raid that gets
        through sends {Math.round(rules.fleeOnRaid * 100)}% of them packing; a town without food
        loses one a day.
      </p>
      <p className="small">
        <strong>{folk.count}</strong> of {room} homes taken. Food: <strong>{folk.food}</strong> in
        store (holds {rules.foodStore}), {grown} grown and {eaten} eaten a day.{" "}
        {why ? <span className="muted">{why}</span> : <span>More may come any day.</span>}
      </p>
      {folk.count ? (
        <>
          <p className="small">{idle ? `${idle} with nothing to do.` : "Everyone has a job."}</p>
          <details className="small">
            <summary>Meet the settlers · work and recruitment</summary>
            {residents(ix,town).map(({hero:h,preferred,job,neighbour,shared=0,rivalry,shifts=0})=>{
              const price=hirePrice(ix,town,h);
              const role=ix.cls(h.classId).name;
              const want=h.alignment==="good"?"I’d like to help at":h.alignment==="evil"?"Put me in charge of":"I know my way around";
              return <p key={h.id}><strong>{h.name}</strong> · {h.alignment} · {job?jobName(ix,job):"idle"}<br/>
                “{want} the {jobName(ix,preferred)}. {shifts>=5?"I earned my place as":"I’m training to be"} { /^(a|e|i|o|u)/.test(ambition(preferred))?"an":"a"} {ambition(preferred)}.” · {shifts}/5 shifts
                {neighbour&&<span><br/>{rivalry?"Rival":"Friend"} · {town.folk.residents?.find(x=>x.hero.id===neighbour)?.hero.name} · Cart project {shared}/4 days both working</span>}
                {!job && jobs.includes(preferred) && folkRoom(ix,town,preferred)>folkAt(town,preferred) &&
                  <button className="link" onClick={()=>act(t=>{
                    const locals=residents(ix,t);
                    const local=locals.find(r=>r.hero.id===h.id)!;
                    local.job=preferred;
                    const next=setFolkJob(ix,t,preferred,folkAt(t,preferred)+1);
                    next.folk.residents=locals;
                    return next;
                  })}>Assign {h.name}</button>}{" "}
                <button className="btn small" onClick={async()=>{
                  if(await askConfirm({message:"Train "+h.name+" as a "+role+" for "+price+" gold? They leave the Cottages and join the roster without gear."+(job?" This frees a place at the "+jobName(ix,job)+".":""),ok:"Enlist"}))
                    act(t=>enlist(ix,t,h.id));
                }}>Train {h.name} · {price} gold</button></p>;
            })}
          </details>
          <ul className="small folk-jobs">
            {jobs.map((job) => {
              const n = folkAt(town, job);
              const more = !!idle && folkRoom(ix, town, job) > n;
              return (
                <li key={job}>
                  {jobName(ix, job)}: <strong>{n}</strong>{" "}
                  <button
                    type="button"
                    className="btn small"
                    disabled={!n}
                    onClick={() => act((t) => setFolkJob(ix, t, job, n - 1))}
                    aria-label={`One less at the ${jobName(ix, job)}`}
                  >
                    −
                  </button>{" "}
                  <button
                    type="button"
                    className="btn small"
                    disabled={!more}
                    onClick={() => act((t) => setFolkJob(ix, t, job, n + 1))}
                    aria-label={`One more at the ${jobName(ix, job)}`}
                  >
                    +
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </Fold>
  );
}
