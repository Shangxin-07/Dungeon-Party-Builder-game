import {askConfirm} from "../Confirm";
import { captive, ransom, ransomCost, rescueOrder } from "../../sim/town/breach";
import { ix } from "../game";
import type { Act } from "./shared";
import type { TownState } from "../../sim/town/state";
import {
  assess,
  freePlaces,
  hallSpace,
  households,
  protect,
  safetySummary,
  wagonCost,
  warning,
} from "../../sim/town/safety";

export function Safety({ town: t, act, forecast }: { town: TownState; act: Act; forecast?:ReturnType<typeof warning> }) {
  if (t.closed || t.camp) return null;
  const w = forecast ?? warning(ix, t);
  const groups = households(t);
  const risk = assess(t, w.gap, groups);
  const free = freePlaces(t, groups);
  const missing = captive(t);
  const last = t.pit.at(-1)?.safety;
  const approaching = t.dungeon.pressure?.pending;
  const alarm = w.gap > 0;
  const shown = w.blind ? groups : risk.reached;
  const names = shown.filter((g) => !g.route).flatMap((g) => g.people.map((p) => p.name));
  const alert = alarm || !!t.safety?.orders.length;
  return (
    <>
      {missing && (
        <section className="guild-plan">
          <strong>Rescue {missing.person.name} · {missing.person.relation}</strong>
          <div>Taken from {missing.address} on night {missing.day} · {t.day-missing.day} {t.day-missing.day===1?"night":"nights"} missing. {rescueOrder}</div>
          {t.day-missing.day>=30?<button className="btn" disabled={t.gold<ransomCost(missing,t)} onClick={async()=>{
            if(await askConfirm({message:"Ransom "+missing.person.name+"?",notes:["Bring them home today. "+ransomCost(missing,t)+" gold · "+(t.gold-ransomCost(missing,t))+" left."],ok:"Pay ransom"}))
              act(s=>s===t?ransom(s):s);
          }}>Ransom · {ransomCost(missing,t)} gold · increases daily to 1200</button>:<p>A ransom escort becomes available on day {missing.day+30}.</p>}
        </section>
      )}
      {last && (
        <details className="small" open={!!last.loss}>
          <summary>
            Last night ·{" "}
            {last.reached.length
              ? last.protectedCount + " protected · " + last.exposed + " exposed"
              : "No households reached"}
          </summary>
          {last.gap} through the wall. {safetySummary(last)}
        </details>
      )}
      {(t.dungeon.hearts.emberstone?.way?.id!=="mended"||alert)&&<details
        className={alert ? "guild-plan small" : "small"}
        key={t.day + "-" + alarm}
        open={alarm || undefined}
      >
        <summary>
          <strong>{alarm ? "⚠ " : ""}Civilian safety · tonight</strong>
          {alarm
            ? w.blind
              ? " · Trouble at the pit"
              : risk.reached.length
                ? " · Up to " + risk.exposed + " exposed"
                : " · Wall at risk"
            : ""}
        </summary>
        {w.blind ? (
          <p>
            {alarm
              ? "The miners hear a crowd coming up the shaft. We may lose the gate."
              : "No reliable count tonight."}{" "}
            Staff the Lookout or build a Watchtower to identify the threatened homes.
          </p>
        ) : (
          <p>
            {w.estimate !== undefined
              ? "With expected patrol kills, " + Math.max(0, w.estimate) + " through. "
              : ""}
            At most {risk.gap} through the wall with current staffing. {risk.protectedCount}{" "}
            protected and {risk.exposed} exposed in that case.
          </p>
        )}
        {alarm && names.length > 0 && (w.blind || w.gap >= 12) && (
          <p><strong>Danger to civilians.</strong> If the defenders lose with 12 or more through,
            someone left exposed could be taken. At 18 or more, an adult could be killed.</p>
        )}
        {alarm && names.length > 0 && (
          <p>
            {w.blind ? "Check on" : "At risk"} · {names.join(", ")}
          </p>
        )}
        {approaching && approaching.due > t.dungeon.days && (
          <p>
            The approaching band is due on day {t.day + approaching.due - t.dungeon.days}. Make
            arrangements again on that night.
          </p>
        )}
        <p>
          Each 6 strength through the wall reaches another home, starting with visitors and then the
          lowest door numbers. Heroes at home gain 2 morale if all their loved ones in the path are
          protected.
        </p>
        <p>
          Guild Hall · {free}/{hallSpace(t)} places free. Keep households together. A wagon takes
          them out of town until dawn. Cancel before nightfall for a full refund.
        </p>
        {!groups.length && <p>No known households or visitors in town.</p>}
        <div style={{ maxHeight: "32vh", overflowY: "auto" }}>
          {groups.map((g) => {
            const n = g.people.length,
              cost = n * wagonCost;
            return (
              <section key={g.home} className="guild-plan">
                <strong>{g.address}</strong> ·{" "}
                {g.route === "shelter"
                  ? "Sheltered"
                  : g.route === "wagon"
                    ? "Evacuated"
                    : w.blind
                      ? "Unconfirmed risk"
                      : risk.reached.includes(g)
                        ? "At risk"
                        : "Beyond forecast reach"}
                <div>{g.people.map((p) => p.name + " (" + p.relation + ")").join(" · ")}</div>
                {g.route ? (
                  <button onClick={() => act((s) => protect(s, g.home, "cancel"))}>
                    Cancel {g.route === "wagon" ? "wagon · refund " + cost + " gold" : "shelter"}
                  </button>
                ) : (
                  <>
                    <button
                      disabled={n > free}
                      onClick={() => act((s) => protect(s, g.home, "shelter"))}
                    >
                      Shelter {n} · {n > free ? "too few places" : "free"}
                    </button>{" "}
                    <button
                      disabled={t.gold < cost}
                      onClick={() => act((s) => protect(s, g.home, "wagon"))}
                    >
                      Evacuate {n} · {cost} gold ·{" "}
                      {t.gold >= cost ? t.gold - cost + " left" : "short " + (cost - t.gold)}
                    </button>
                  </>
                )}
              </section>
            );
          })}
        </div>
      </details>}
    </>
  );
}
