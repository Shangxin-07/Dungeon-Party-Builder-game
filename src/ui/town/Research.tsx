import {StudyQueue} from "./StudyQueue";
import { knownMonsters } from "../../sim/research";
/**
 * Research at the Library (M7.07, DESIGN.md §17.7): who's at the desks and
 * what they study, how far each topic has got, and what finishing it gives.
 * Worked out in src/sim/town/research.ts.
 */
import { studyOptions,studyQueue,fieldCases, investigateReports, commissionSurvey, surveyQuote } from "../../sim/town/research";
import { Fold } from "../Fold";
import {
  assignDesk,
  awaySet,
  canStudy,
  deskOf,
  deskTopic,
  researchDesks,
  researchTopics,
  studyRate,
  TIER_NAMES,
  type TownState,
} from "../../sim/town";
import { ix } from "../game";
import type { Act } from "./shared";

const pts = (n: number) => String(Math.round(n * 10) / 10);

export function ResearchPanel({ town, act }: { town: TownState; act: Act }) {
  const desks = researchDesks(ix, town);
  const met=knownMonsters(town,false);
  const r = town.research;
  const topics = researchTopics(ix, town);
  const open = topics.filter((x) => !x.done);
  const below = awaySet(town);
  const options=studyOptions(ix,town,topics);
  const queue=studyQueue(ix,town,options);
  const queued=queue.length>0;
  const working = r.desks.slice(0,desks).filter((d) => {
    const h = town.roster.find((x) => x.id === d.hero);
    return h && canStudy(h, below);
  });
  const followers=working.flatMap(d=>open.some(x=>x.id===d.topic)?[]:town.roster.filter(h=>h.id===d.hero));
  const daily = working.filter(d=>deskTopic(ix,town,d,topics,queue)).reduce(
    (s, d) => s + studyRate(ix, town.roster.find((x) => x.id === d.hero)!, town),
    0,
  );
  const free = town.roster
    .filter((h) => !h.porter && !deskOf(town, h.id) && !below.has(h.id))
    .sort((a, b) => studyRate(ix, b, town) - studyRate(ix, a, town));
  const studiedCount = topics.filter((x) => x.kind === "monster" && (x.tier ?? 0) >= 2).length;
  return (
    <Fold
      id="research"
      title="Research"
      summary={
        desks
          ? [
              `${r.desks.length}/${desks} desks`,
              ...(queued?[r.paused?"Queue paused":!queue.some(q=>!q.blocked)?"Queue waiting for evidence":!followers.length?"Queue needs staff":queue.length+" queued"]:[]),
              ...(daily ? [`${pts(daily)} points a day`] : []),
              ...(studiedCount
                ? [`${studiedCount} ${studiedCount === 1 ? "monster" : "monsters"} studied`]
                : []),
              ...(r.shelf.length ? [`${r.shelf.length} on the shelf`] : []),
            ].join(", ")
          : town.damaged.includes("library")?"repair the Library":"build a Library to start"
      }
    >
      <StudyQueue town={town} act={act} options={options} queue={queue} followers={followers}/>
      {fieldCases(ix,town).map(q=><p id={"field-"+q.id} className="small" key={q.id}>
        Missing shard evidence · floor {q.floor} · {Math.min(3,q.count)}/3 successful non-rescue trips with this as the deepest floor.{" "}
        <button className="btn field-investigate" disabled={q.count<3} onClick={()=>act(t=>investigateReports(ix,t,q.id))}>
          Investigate {ix.monster(q.id).name}
        </button> Unlocks the desk topic. Study still required.
      </p>)}
      <p className="small muted">
        Heroes at a Library desk study instead of delving: every day they add points (more for a
        sharp mind and good Lore, more again for the Knowledge-minded) and earn a little XP. Every
        kill teaches the guild a point too, and specimens from the haul teach more. A Studied
        monster takes +{ix.lib.research.damage[0]}% damage from the guild and its weak spots and
        tricks show in the scouting report; Mastered, +{ix.lib.research.damage[1]}% and its
        resistances are halved. Studying a monster can unlock a weapon rune at the Blacksmith.
        Some monsters can't be hurt at all until they're researched.
      </p>
      {desks ? (
        <>
          <ul className="cards">
            {r.desks.map((d) => {
              const h = town.roster.find((x) => x.id === d.hero);
              if (!h) return null;
              const now = deskTopic(ix,town,d,topics,queue);
              const out = below.has(h.id);
              return (
                <li key={d.hero} className="card">
                  <h3>{h.name}</h3>
                  <p className="small">
                    {pts(studyRate(ix, h, town))} points a day
                    {out ? (
                      <span className="muted"> (away, back to it on return)</span>
                    ) : canStudy(h, below) ? null : (
                      <span className="muted"> (laid up)</span>
                    )}
                  </p>
                  <label className="small">
                    Studying{" "}
                    <select className="study-select" aria-label={h.name+" study assignment"}
                      value={d.topic && open.some((x) => x.id === d.topic) ? d.topic : ""}
                      onChange={(e) =>
                        act((t) => assignDesk(ix, t, h.id, e.target.value || undefined))
                      }
                    >
                      <option value="">
                        {queued?"Follow queue":"Automatic study"}
                      </option>
                      {open.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="small">{now?"Current topic · "+now.name:queued?"Waiting for the queue":"No open topic"}</p>
                  <button
                    type="button"
                    className="link small"
                    onClick={() => act((t) => assignDesk(ix, t, h.id, undefined, true))}
                  >
                    leave the desk
                  </button>
                </li>
              );
            })}
          </ul>
          {r.desks.length < desks && free.length ? (
            <select
              aria-label="Put someone at a research desk"
              value=""
              onChange={(e) => {
                const id = e.target.value;
                if (id) act((t) => assignDesk(ix, t, id));
              }}
            >
              <option value="">Put someone at a desk…</option>
              {free.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}: {pts(studyRate(ix, h, town))} a day
                </option>
              ))}
            </select>
          ) : null}
        </>
      ) : (
        <p className="small">{town.damaged.includes("library")?"Repair":"Build"} the Library for research desks.</p>
      )}
      {topics.length ? (
        <table className="research">
          <thead>
            <tr>
              <th>Topic</th>
              <th>Progress</th>
              <th>Next</th>
            </tr>
          </thead>
          <tbody>
            {topics.map((x) => (
              <tr key={x.id} className={x.done ? "muted" : undefined}>
                <td>
                  {x.name}
                  <span className="muted small">
                    {" "}
                    {x.kind === "shelf"
                      ? "on the shelf"
                      : x.kind === "shard"
                        ? "a shard"
                        : x.tier===1 && !met.has(x.id.slice(8)) ? "field report" : TIER_NAMES[x.tier ?? 1]!.toLowerCase()}
                  </span>
                </td>
                <td className="small">
                  {x.done ? (
                    "done"
                  ) : (
                    <>
                      <progress max={x.need} value={Math.min(x.points, x.need)} /> {pts(x.points)}/
                      {x.need}
                    </>
                  )}
                </td>
                <td className="small">{x.unlocks}
                  {x.kind === "shard" && desks > 0 && (
                    <Survey town={town} act={act} id={x.id.slice(6)} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="small muted">
          Nothing to study yet: the guild hasn't met anything down there.
        </p>
      )}
    </Fold>
  );
}

function Survey({ town, act, id }: { town: TownState; act: Act; id: string }) {
  const q = surveyQuote(ix, town, id);
  return (
    <div>
      <button disabled={!!q.blocked} onClick={() => act((t) => commissionSurvey(ix, t, id))}>
        Commission survey · +{q.points} for {q.gold} gold
      </button>
      <div>
        {q.blocked && <strong>{q.blocked}. </strong>}
        Shares today’s research commission. Desk work is free. Finish the map for +
        {ix.lib.renown.deeds.survey} Renown.
      </div>
    </div>
  );
}
