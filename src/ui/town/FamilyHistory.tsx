import {FamilyTree} from "./FamilyTree";
import {child,relation,relatives} from "../../sim/town/childCare";
import {ChildHistory} from "./ChildHistory";
import {RelationshipHistory} from "./RelationshipHistory";
import { HomeLine } from "./Homes";
import type { TownState } from "../../sim/town/state";
import type { Hero } from "../../sim/hero";
import { visits } from "../../sim/town/visitHistory";
import { line } from "../../sim/town/episodes";
import { household } from "../../sim/town/origins";

export function FamilyHistory({ town, h }: { town: TownState; h: Hero }) {
  const family = household(town, h.id);
  const people = Object.values(town.people ?? {});
  const history = visits(town, h.id);
  return (
    <>
      {" "}
      <RelationshipHistory town={town} id={h.id}/>
      <FamilyTree key={h.id} town={town} id={h.id}/>
      <ChildHistory town={town} p={town.people?.[h.id]}/>
      {family && (
        <details>
          <summary>Family · {family.home} · Friends and connections</summary>
          {town.civilianLosses?.map(l => {
            const r = l.reactions?.[h.id];
            if (!r) return null;
            return <p key={l.day}>
              Night {l.day} · {l.person.name} · {l.address} · {l.fate}
              {" · heard on day "}{r.heard}
              {l.rescued && r.reunion && " · brought home by "+l.rescued.by+" · heard on day "+r.reunion}
              {r.supported && " · supported by "+r.supported}
              {r.choice && " · personal day "+r.choice}
              {r.remembered && " · remembered on day "+r.remembered}
            </p>;
          })}
          {h.civilian && (
            <div>
              Before joining the guild
              <HomeLine town={town} life={h.civilian} />
            </div>
          )}
          {family.members
            .filter((id) => id !== h.id)
            .map((id) => (
              <div key={id}>
                Sibling ·{" "}
                {town.roster.find((x) => x.id === id)?.name ??
                  town.memorial.find((m) => m.heroId === id)?.name ??
                  family.names?.[id] ??
                  "Away from the guild"}
              </div>
            ))}
          {Object.entries(family.kin)
            .filter(
              ([role, k]) =>
                family.members.length === 1 ||
                !["brother", "sister"].includes(role) ||
                k.state !== "alive",
            )
            .map(([role, k]) => (
              <div key={role}>
                {k.personId && town.people?.[k.personId]?.name} · {role} · {k.state}
                {k.day !== undefined ? " · day " + k.day : ""}
                <HomeLine
                  town={town}
                  life={town.people?.[k.personId ?? ""]?.life}
                  former={k.state !== "alive" && k.state !== "dying"}
                  day={k.day}
                />
                {family.members
                  .filter((id) => id !== h.id)
                  .flatMap((id) =>
                    visits(town, id)
                      .filter((v) => v.relative === role)
                      .map((v) => (
                        <div key={id + v.day}>
                          Day {v.day} · {family.names?.[id] ?? "Sibling"} · {v.outcome ?? "waiting"}
                        </div>
                      )),
                  )}
              </div>
            ))}
          {people
            .filter((x) => x.owner === h.id)
            .map((x) => (
              <div key={x.id}>
                {x.name} ·{" "}
                {child(x) ? relation(x) : x.parent && town.people?.[x.parent]
                  ? "child of " + town.people[x.parent]!.name
                  : x.role}
                <ChildHistory town={town} p={x}/>
                {x.joined && " · signed on day "+x.joined}
                {x.application && !x.joined && !x.absence && " · eligible to apply"}
                {x.absence && " · "+x.absence.state}
                <HomeLine town={town} life={x.life} former={!!x.absence} day={x.absence?.day} />
              </div>
            ))}
          {people
            .filter(x=>child(x)&&x.owner!==h.id&&relatives(town,x).some(r=>r.id===h.id))
            .map((x) => (
              <div key={x.id}>
                {x.name} · {family.members.includes(x.owner!)?(x.role==="daughter"?"niece · ":x.role==="son"?"nephew · ":""):""}
                {relation(x)} of {town.families?.find(f=>f.members.includes(x.owner!))?.names?.[x.owner!]??"my relative"}
                <ChildHistory town={town} p={x}/>
                {x.joined && " · signed on day "+x.joined}
                {x.application && !x.joined && !x.absence && " · eligible to apply"}
                {x.absence && " · "+x.absence.state}
                <HomeLine town={town} life={x.life} former={!!x.absence} day={x.absence?.day} />
              </div>
            ))}
          {(town.companions.bonds[h.id] ?? [])
            .filter((b) => b.connection)
            .map((b) => (
              <div key={b.id}>
                {b.name} · {b.connection}
              </div>
            ))}
          {[...(town.evenings?.contacts ?? []), town.evenings?.visitor].map(
            (v) =>
              v?.from === h.id && (
                <div key={v.hero.id}>
                  {v.hero.name} · {v.relation}
                  <HomeLine town={town} life={v.hero.civilian} />
                </div>
              ),
          )}
        </details>
      )}
      {!!history.length && (
        <details>
          <summary>Leave requests · {history.length}</summary>
          {history
            .slice()
            .reverse()
            .map((q) => (
              <div key={q.day}>
                <p>
                  Day {q.day} ·{" "}
                  {q.follow && (
                    <>
                      From day {q.follow.day} ({q.follow.decision}) ·{" "}
                    </>
                  )}
                  {q.offered
                    ? "offered time off"
                    : q.outcome === "left"
                      ? "left without leave"
                      : (q.outcome ?? "waiting")}
                  {q.deferred ? " · asked to wait ×" + q.deferred : ""} ·{" "}
                  {q.title ?? line(q, 0, town)}
                </p>
                {q.report && (
                  <p>
                    {q.returned ? "Day " + q.returned + " · " : ""}
                    {q.report}
                  </p>
                )}
                {q.letter && (
                  <p>
                    {q.letterDay ? "Day " + q.letterDay : "Later"} · {q.letter}
                  </p>
                )}
              </div>
            ))}
        </details>
      )}
    </>
  );
}
