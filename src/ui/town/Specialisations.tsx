import { refit, refitBlock } from "../../sim/town/buildings";
import { branches, choicesFor, refitDays } from "../../sim/town/specialisations";
import type { TownState } from "../../sim/town";
import { askConfirm } from "../Confirm";
import { ix } from "../game";
import { estimateDays } from "./map/activity";
import { costWords } from "./map/cost";
import type { Act } from "./shared";

export function Specialisations({town, id, act}:{town:TownState; id:string; act:Act}) {
  const choices = choicesFor(id);
  if (!choices.length) return null;
  if ((town.buildings[id]??0)<2)
    return <p className="small muted">Level 2 unlocks {branches[choices[0]!].name} or {branches[choices[1]!].name}.</p>;
  const installed = town.specialisations?.[id];
  const current = installed && branches[installed];
  const eta = town.day + estimateDays(ix,town,refitDays,town.construction);
  return <>
    {current && <p className="small"><strong>{current.name}</strong> · {town.damaged.includes(id) ? "Offline until repaired" : current.effect}</p>}
    <details className="branch-options">
      <summary>{current ? "Change specialisation" : "Choose a specialisation"}</summary>
      <p className="small">One at a time. Normal upgrades and services stay available. Changing later costs the full price.</p>
      {choices.filter(key=>key!==installed).map(key=>{
        const option = branches[key];
        const cost = costWords(option.cost,option.materials);
        const why = refitBlock(ix,town,key);
        const swap = current ? " Replaces "+current.name+" on completion, with no refund." : "";
        return <div key={key}>
          <strong>{option.name}</strong>
          <p className="small">{option.effect}{swap}</p>
          <p className="small">{cost} · {refitDays} workdays{!why && " · estimated day "+eta}</p>
          {why && <p className="small warn">{why}</p>}
          <button className="btn" disabled={!!why} onClick={async()=>{
            if (await askConfirm({
              message:ix.building(id).name+" · Install "+option.name+" for "+cost+"? "+option.effect+swap+" Estimated day "+eta+". "+(town.gold-option.cost)+" gold left.",
              ok:"Install "+option.name,
            })) act(t=>refit(ix,t,key));
          }}>Install {option.name}</button>
        </div>;
      })}
    </details>
  </>;
}
