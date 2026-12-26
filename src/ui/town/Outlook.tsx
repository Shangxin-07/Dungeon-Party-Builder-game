import type { Hero } from "../../sim/hero";
import { heroSheet } from "../../sim/hero";
import { partyCommand } from "../../sim/leadership";
import { partyAlignment } from "../../sim/alignment";
import { moraleChanges } from "../../sim/morale";
import { canReflect, consequences, resolveReflection, threshold, settleDays, crewOutlook } from "../../sim/town/convictions";
import type { TownState } from "../../sim/town";
import { ix } from "../game";
import type { Act } from "./shared";

function reasons(rows:import("../../sim/town/convictions").Reflection["reasons"]) {
  const groups=new Map<string,number[]>();
  for (const r of rows) {
    const text=(r.disputed?"Overruled · ":"")+r.why.replace(/^Trip \d+ · /,"");
    groups.set(text,[...(groups.get(text)??[]),r.day]);
  }
  return [...groups].map(([text,days])=><p key={text}>{days.length>1?"Days ":"Day "}{days.join(", ")} · {text}</p>);
}

export function Reflection({ town, h, act, sheet=false, expanded=false }: { town: TownState; h: Hero; act?: Act; sheet?:boolean; expanded?:boolean }) {
  const rec = town.records[h.id];
  const change = rec?.reflection;
  const last = rec?.verdict;
  const until = rec?.reflectAfter ?? 0;
  const history = last || until > town.day ? (
    <details className="small">
      <summary>Last alignment decision{last && " · Day "+last.day+" · "+
        (last.accepted ? ix.alignment(last.from).name+" → "+ix.alignment(last.considered).name
                       : "Stayed "+ix.alignment(last.from).name)}
        {until > town.day && " · settled until day "+until}</summary>
      {last && <><p>{last.words}</p>{reasons(last.reasons)}</>}
      {until > town.day && <p>New experiences start counting again on day {until}.</p>}
    </details>
  ) : null;
  if (!change) return history;
  const next = ix.alignment(change.toward);
  const current = ix.alignment(h.alignment);
  const ready = change.reasons.length === threshold;
  return (
    <>{history}<details open={expanded} className="small" id={sheet?undefined:"reflection-"+h.id}>
      <summary>
        {ready ? "Reconsider alignment" : "Second thoughts"} · {current.name} → {next.name} ·{" "}
        {change.reasons.length}/{threshold}
      </summary>
      {reasons(change.reasons)}
      <p>
        {next.name} · {next.blurb}{" "}
        {next.rules
          .filter((r) => ["goodDeeds", "evilDeeds"].includes(r.fact))
          .map((r) => r.reason + " " + (r.amount > 0 ? "+" : "") + r.amount)
          .join(" · ")}
      </p>
      {consequences(ix, town, h, change.toward).map((s, i) => (
        <p key={i}>{s}</p>
      ))}
      {ready ? (
        act && canReflect(town, h) ? (
          <>
            <p>Changing gives {settleDays.change} days to settle in. Staying puts the question aside for {settleDays.stay} days. Only new experiences count afterwards.</p>
            <button className="outlook-choice" onClick={() => act((t) => resolveReflection(t, h.id, false))}>
              Stay {current.name}
            </button>{" "}
            <button className="outlook-choice" onClick={() => act((t) => resolveReflection(t, h.id, true))}>
              Become {next.name}
            </button>
          </>
        ) : (
          <p>Decide when {h.name} is fit and home.</p>
        )
      ) : (
        <p>
          Three reasons open a choice. Rescues and carrying bodies home count together as one act of help per trip. Being overruled can supply only the first. Contrary deeds remove one reason. Alignment stays the same until
          you decide.
        </p>
      )}
    </details></>
  );
}

export function OutlookPreview({ party, leader, town }: { party: Hero[]; leader?: string; town?: TownState }) {
  const forecast = alignmentForecast(party,leader,town);
  return (
    <details className="small">
      <summary>Alignment · morale over three days</summary>
      <p>
        Estimated morale from travelling together, then the separate effect of one deed. Includes
        willpower and leadership.
      </p>
      {party.map((h) => {
        const {crew,friend,good,evil}=forecast(h);
        return (
          <p key={h.id}>
            {h.name} ({ix.alignment(h.alignment).name}) · crew{" "}
            {crew}{friend && " (one day less friction if "+friend.name+" returns with me)"} · Good deed {good} · Evil
            deed {evil}
          </p>
        );
      })}
    </details>
  );
}

/** The same three-day estimate in crew planning and on the hero's own sheet. */
export function alignmentForecast(party:Hero[], leader?:string, town?:TownState) {
  const alignment = partyAlignment(ix,party);
  const cmd = partyCommand(ix,party,leader);
  const opts = {
    leaderCha: cmd.leader ? Math.max(10,heroSheet(ix,cmd.leader).stats.CHA) : 10,
    leaderLoss: cmd.moraleLoss,
  };
  return (h:Hero)=>{
    const {facts,friend}=crewOutlook(ix,town,party,alignment,h,3);
    const amount=(facts:Parameters<typeof moraleChanges>[2])=>{
      const n=moraleChanges(ix,h,facts,opts).reduce((v,m)=>v+m.amount,0);
      return n>0?"+"+n:String(n);
    };
    return {crew:amount(facts),friend,mood:alignment,good:amount({goodDeeds:1}),evil:amount({evilDeeds:1})};
  };
}
