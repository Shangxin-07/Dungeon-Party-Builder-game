import {ChildHistory} from "./ChildHistory";
import {RelationshipHistory} from "./RelationshipHistory";
import {datedDay,nextBirthday} from "../../sim/town/year";
import {former as lastKnown} from "../../sim/town/safety";
import { useState } from "react";
import type { TownState } from "../../sim/town/state";
import { address, details, residents, type Life } from "../../sim/town/civilians";

function birthday(life:Life,day:number){
  const due=nextBirthday(life.born,day);
  return due===day?"Birthday today":"Birthday · "+datedDay(due);
}

export function HomeLine({
  town,
  life,
  day,
  former = false,
}: {
  town: TownState;
  life?: Life;
  day?: number;
  former?: boolean;
}) {
  if (!life) return null;
  const { age, work, home } = details(town, life, former ? day : town.day);
  return home ? (
    <div className="small">
      {former ? "Last known · " : ""}Age {age} · {work} · {former?home.address:address(home)}
      {!former&&<div>{birthday(life,town.day)}</div>}
      {life.interest&&<div>Day {life.interest.day} · {life.interest.title} · {life.interest.chapter}/3</div>}
    </div>
  ) : null;
}

export function Homes({ town }: { town: TownState }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="guild-plan" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Homes and neighbours</summary>
      {open && <Directory town={town} />}
    </details>
  );
}

function Directory({ town }: { town: TownState }) {
  const [query, setQuery] = useState("");
  const people = residents(town);
  for (const v of [town.evenings?.visitor, ...(town.evenings?.contacts ?? [])]) {
    if (!v?.hero.civilian) continue;
    const stay = v === town.evenings?.visitor ? "visiting through day " + v.until : "left town";
    people.push({
      id: v.hero.id,
      name: v.hero.name,
      life: v.hero.civilian,
      relation: v.name + "’s " + v.relation + " · " + stay,
      status: "alive",
    });
  }
  const groups = ["In town", "Elsewhere", "Last known"];
  const rows = people
    .map((p) => {
      const former = lastKnown(p.status);
      const { home, work, age } = details(town, p.life, former ? p.day : town.day);
      const group = former ? 2 : home?.local ? 0 : 1;
      return { ...p, group, home, work, age };
    })
    .sort((a, b) => a.life.home.localeCompare(b.life.home));
  const match = (s: string) => s.toLowerCase().includes(query.trim().toLowerCase());
  return (
    <div className="small">
      <p>
        Usual homes of family and friends. Visitors keep their own address. These households use no
        guild beds.
      </p>
      <label>
        Find a neighbour{" "}
        <input
          type="search"
          placeholder="Name, trade or address"
          style={{ maxWidth: "100%" }}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {groups.map((label, i) => {
        const shown = rows.filter(
          (p) =>
            p.group === i &&
            match([p.name, p.relation, p.work, p.life.interest?.title, p.home?.address, p.status].join(" ")),
        );
        return (
          <section key={label}>
            <h4>
              {label} · {shown.length}
            </h4>
            {shown.map((p, n) => (
              <div key={p.id}>
                {p.life.home !== shown[n - 1]?.life.home && <strong>{p.home?.address}</strong>}
                <div>
                  {p.name} · {p.age} · {p.work} · {p.relation}
                  <RelationshipHistory town={town} id={p.id}/>
                  <ChildHistory town={town} p={town.people?.[p.id]}/>
                  {!lastKnown(p.status)&&<div>{birthday(p.life,town.day)}</div>}
                  {p.life.interest&&<div>{p.life.interest.title} · {p.life.interest.chapter}/3 · day {p.life.interest.day}</div>}
                  {p.status==="alive" && town.people?.[p.id]?.application && " · Looking for work → Next generation"}
                  {p.status !== "alive" && " · " + p.status + (p.day ? " on day " + p.day : "")}
                </div>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
