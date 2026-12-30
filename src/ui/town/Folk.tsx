import {foodCapacity} from "../../sim/town/districts";
import {SettlementRank} from "./SettlementRank";
import {teachingRate} from "../../sim/town/civic";
import {gardenYield,activeHands,buyFood,foodOrder,productiveSlots,supplies} from "../../sim/town/folk";
import {residents} from "../../sim/town/residents";
import {qualified,trades,lessonsNeeded} from "../../sim/town/professions";
import {ResidentCard} from "./ResidentCard";
/**
 * Townsfolk (M7.15, DESIGN.md §18.1b): how many, housing and food, what they
 * pay, why no more are coming, and who works where. Worked out in
 * src/sim/town/folk.ts; rules are content (content/townsfolk.ts).
 */
import { Fold,showFold } from "../Fold";
import {
  folkAt,
  folkIdle,
  folkJobs,
  folkRoom,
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
  const plan=supplies(ix,town);
  const {beds:room,grown,eaten}=plan;
  const settlers=residents(ix,town);
  const working=activeHands(ix,town,settlers);
  const specialists=settlers.filter(r=>Object.keys(trades).some(id=>qualified(r,id))).length;
  const available=settlers.flatMap(r=>{
    if(r.job||r.training)return [];
    const skills=Object.keys(trades).filter(job=>qualified(r,job)).map(job=>trades[job]!.name);
    return skills.length?[r.hero.name+" · "+skills.join(", ")]:[];
  });
  const learners=settlers.filter(r=>r.training).length;
  const order=foodOrder(ix,town);
  const why = whyNoSettlers(ix, town);
  const idle = folkIdle(town);
  const jobs = folkJobs(ix, town);
  return (
    <Fold
      id="folk"
      title="Townsfolk"
      summary={
        room || folk.count
          ? `${folk.count}/${room} settlers, ${idle} idle, food ${folk.food} (${grown - eaten >= 0 ? "+" : ""}${grown - eaten}/day), ${folk.count * plan.tax} gold tax tonight`
          : "build Cottages and a Farm"
      }
    >
      {town.afterStone?.finish&&<SettlementRank town={town} act={act}/>}
      <div className="folk-overview">
        <section>
          <h3>Cottages</h3>
          <strong>{folk.count} settlers · {room} beds</strong>
          <p>Homes and harvest can support {plan.sustainable} settlers.</p>
          <p>{why??"More may come any day."}</p>
          {!!plan.displaced&&<p className="warn">{plan.displaced} in emergency shelter. {town.day>=plan.leave!?"One leaves tonight.":"Departures start at the end of day "+plan.leave+"."}</p>}
          <button className="btn" onClick={()=>showFold("buildings","building-cottages")}>{town.damaged.includes("cottages")?"Repair":"Review"} Cottages</button>
        </section>
        <section>
          <h3>Food stores</h3>
          <strong>{folk.food}/{foodCapacity(ix,town)} food · {grown} grown · {eaten} eaten daily</strong>
          {plan.shortage!==undefined&&plan.shortage<town.day+7?
            <p className="warn">{plan.shortage===town.day?"Short tonight":"First shortage on day "+plan.shortage}. One settler leaves each hungry night.</p>:
            <p>In seven nights · {plan.week} food at this rate.</p>}
          <button className="btn" onClick={()=>showFold("buildings","building-farm")}>{town.damaged.includes("farm")?"Repair":"Review"} Farm</button>
          {!!order.amount&&<div>
            <div className="small">{order.foodNote}{order.price!==order.base&&" · normally "+order.base+" gold"}</div>
            <button className="btn" disabled={!!order.block} onClick={()=>act(t=>buyFood(ix,t))}>Buy {order.amount} food · {order.price} gold</button>
            <div className="small">{order.block??"Market delivery · "+(town.gold-order.price)+" gold left"}</div>
          </div>}
        </section>
        <section>
          <h3>Employment</h3>
          {!!available.length&&<p className="warn">Qualified and unassigned · {available.join(" / ")} · Assign under Meet the settlers.</p>}
          <strong>{working.size} working · {folk.count-idle-working.size-learners} waiting · {learners} learning · {idle} unassigned</strong>
          <p>Tax tonight · {plan.tax*folk.count} gold if everyone stays.</p>
          <p>One garden plot per Farm level. Each worker grows {gardenYield(ix,town)} extra food daily.</p>
        </section>
      </div>
      <details className="small">
        <summary>How the settlement works</summary>
        <p>Settlers need a bed, food and {rules.safeDays} quiet days after a breach. Each eats {rules.eats} food a day and pays {rules.tax} gold, plus {rules.marketDay} every {rules.marketEvery} days with an open Market. A staffed Commercial district adds 1 gold per settler on market days. Guild members and visiting families have separate arrangements.</p>
        <p>A breach drives away {Math.round(rules.fleeOnRaid*100)}% of settlers. Emergency shelter buys {rules.shelterNights} nights to repair damaged Cottages. Restoring housing stops departures.</p>
        <p>Heroes have first call on posts and benches. A settler waiting on materials or an order keeps the assignment. Only working shifts count towards training.</p>
      </details>
      {folk.count ? (
        <>
          <details className="small">
            <summary>Meet the settlers · {specialists} qualified · {learners} learning · work and recruitment</summary>
            <p>Work five shifts in a preferred trade to qualify. Other trades take eight shifts alone, earning half a lesson each shift. Services then apply automatically while working in that trade.</p>
            <p>A specialist can teach one unassigned neighbour a different trade in {Math.ceil(lessonsNeeded/teachingRate(town))} working shifts. Apprentices still need food and a bed. They shadow the teacher without taking a bench or producing goods. Assign them after graduation.</p>
            <div className="resident-cards">
              {settlers.map(r=><ResidentCard key={r.hero.id} town={town} act={act} r={r} locals={settlers} working={working} jobs={jobs} room={room}/>)}
            </div>
          </details>
          {town.foothold&&<button className="btn" onClick={()=>showFold("station","foothold")}>Floor 5 duties · {settlers.filter(r=>r.job?.startsWith("station:")).length} visiting · {Object.keys(town.foothold.homes??{}).length} permanent</button>}
          <ul className="small folk-jobs">
            {jobs.map((job) => {
              const n = folkAt(town, job);
              const workingNow=Math.min(n,productiveSlots(ix,town,job));
              const more = !!idle && folkRoom(ix, town, job) > n;
              return (
                <li key={job}>
                  <span>{jobName(ix, job)} · <strong>{n}/{folkRoom(ix,town,job)}</strong>{workingNow<n&&" · "+(n-workingNow)+" waiting"}</span>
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
