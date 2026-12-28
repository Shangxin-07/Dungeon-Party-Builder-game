import { useState } from "react";
import { buyCare, careOffers } from "../../sim/town/recovery";
import { healingNights, owedTotal, retainerBill, standing } from "../../sim/town/read";
import type { TownState } from "../../sim/town/state";
import { ix } from "../game";
import { showFold } from "../Fold";
import type { Act } from "./shared";

type Offer = ReturnType<typeof careOffers>[number];
const saved = (q: Offer) => Math.max(0, ...q.crews.map((c) => c.from - c.to));
const key = (q: Offer) => q.kind + "-" + q.id;

export function ServicesLink({ town }: { town: TownState }) {
  if (town.closed || town.camp) return null;
  const offers = careOffers(ix, town).filter((q) => !q.blocked);
  const best = offers.flatMap((q) => q.crews).sort((a, b) => b.from - b.to - (a.from - a.to))[0];
  const days = best ? best.from - best.to : 0;
  return (
    <button className="link" onClick={() => showFold("buildings", "town-services")}>
      Town services{town.day >= 22 ? " & trader" : ""}
      {days > 0 && best
        ? " · " + best.name + " could rest " + days + " day" + (days === 1 ? "" : "s") + " less"
        : offers.length
          ? " · Recovery available"
          : ""}
    </button>
  );
}

function optionName(q: Offer) {
  return (
    q.name +
    (q.id
      ? " · " + q.changes[0]!.before.name
      : " · " + q.changes.length + (q.changes.length === 1 ? " guest" : " guests")) +
    " · " +
    q.price +
    " gold"
  );
}

function Treatment({
  offers,
  act,
  town,
  slot,
}: {
  offers: Offer[];
  act: Act;
  town: TownState;
  slot: "inn" | "prayer";
}) {
  const [selected, choose] = useState("");
  const inn = slot === "inn",
    site = inn ? "tavern" : "temple",
    label = inn ? "Tavern" : "Temple";
  if (!standing(town, site))
    return (
      <p>
        {town.damaged.includes(site) ? "Repair" : "Build"} the {label} for{" "}
        {inn ? "fatigue recovery" : "wound care"}.
      </p>
    );
  const choices = offers
    .filter((q) => q.slot === slot)
    .sort(
      (a, b) => Number(!!a.blocked) - Number(!!b.blocked) || saved(b) - saved(a) || a.price - b.price,
    );
  const q = choices.find((o) => key(o) === selected) ?? choices[0];
  const left = town.gold - (q?.price ?? 0) - owedTotal(town);
  return (
    <section>
      <strong>{label}</strong>
      {" · "}
      {inn
        ? "Bath for one or rooms for everyone at home."
        : "First aid restores HP. Care also shortens injuries."}
      {!inn && (town.buildings.temple ?? 0) < 2 && " Level 2 unlocks intensive care."}
      {!q ? (
        <p>
          {town.services?.[slot] === town.day
            ? "Already used today"
            : inn
              ? "No tired guests"
              : "No wounded heroes at home"}
        </p>
      ) : (
        <>
          <p>
            <select
              aria-label={label + " recovery"}
              value={key(q)}
              onChange={(e) => choose(e.target.value)}
            >
              {choices.map((o) => (
                <option key={key(o)} value={key(o)}>
                  {optionName(o)}
                </option>
              ))}
            </select>
          </p>
          {q.changes.map(({ before: h, after, from, to }) => (
            <div key={h.id}>
              {h.name} ·{" "}
              {inn ? "Fatigue " + h.fatigue + " → " + after.fatigue : "HP " + h.hp + " → " + after.hp}
              {!inn &&
                h.injuries.map(
                  (i) =>
                    " · " +
                    ix.injury(i.id).name +
                    " " +
                    healingNights(ix,town,i.days) +
                    " → " +
                    healingNights(ix,town,i.days-q.days) +
                    "d",
                )}
              {q.kind==="dress"&&from===to&&<strong className="warn"> · +{after.hp-h.hp} HP only · no earlier departure</strong>}
              {" · Nights of rest " + from + " → " + to}
            </div>
          ))}
          {q.crews.map((c, i) => (
            <div key={i}>
              <strong>{c.name}</strong> ·{" "}
              {c.from === c.to
                ? "No change to crew rest"
                : "Rested " +
                  (c.to ? "day " + (town.day + c.to) : "today") +
                  " instead of day " +
                  (town.day + c.from)}
            </div>
          ))}
          <p>
            <button disabled={!!q.blocked} onClick={() => act((s) => buyCare(ix, s, q.kind, q.id))}>
              {optionName(q)}
              {q.blocked ? " · " + q.blocked : ""}
            </button>{" "}
            {!q.blocked && (
              <span>
                {left} gold after arrears ·{" "}
                {left < retainerBill(ix, town)
                  ? "Below one day’s pay"
                  : "pay " + retainerBill(ix, town) + "/day"}
              </span>
            )}
          </p>
        </>
      )}
    </section>
  );
}

export function Recovery({ town, act }: { town: TownState; act: Act }) {
  const offers = careOffers(ix, town);
  return (
    <>
      <p>Rest estimates assume full nights off work. Crew dates cover fatigue and injuries only.</p>
      <Treatment offers={offers} town={town} act={act} slot="inn" />
      <Treatment offers={offers} town={town} act={act} slot="prayer" />
    </>
  );
}
