import {planMaterials,queueJob} from "../../sim/town/workshops";
import { useState } from "react";
import type { TownState } from "../../sim/town";
import { enchant, priceBlock, runeOptions, weaponsAtHome } from "../../sim/town/enchant";
import { retainerBill, owedTotal } from "../../sim/town/read";
import { ItemIcon } from "../art/Icon";
import { showFold } from "../Fold";
import { ix } from "../game";
import { describeItem, SLOT_NAMES, type Act } from "./shared";

export function Enchant({ town, act }: { town: TownState; act: Act }) {
  const [weapon, chooseWeapon] = useState("");
  const [runeId, chooseRune] = useState("");
  const weapons = weaponsAtHome(ix, town);
  const options = runeOptions(ix, town);
  const selected = weapons.find(w => JSON.stringify(w) === weapon);
  const old = selected && ix.item(selected.item);
  const option = options.find(x => x.rune.id === runeId);
  const rune = option?.rune;
  const part=rune?.component;
  const same = old?.enchantment?.id === runeId;
  const plan=part && rune && !same ? planMaterials(ix,town,{materials:{[part]:1},gold:rune.gold}) : undefined;
  const job=plan?.rows[0]?.source;
  const why = option?.locked ?? (rune && priceBlock(town, rune));
  const previous = old?.enchantment?.name ?? (old?.gear?.rune!=="none" ? old?.gear?.rune : undefined);
  const left = town.gold - (rune?.gold ?? 0);
  const pay = retainerBill(ix, town) + owedTotal(town);
  return <section id="enchantments">
    <h4>Weapon enchantments · {options.filter(o => !o.locked).length} unlocked</h4>
    <p className="small">Study one monster of a kind at the Library to learn its rune. Master runes require Mastered research and a crafted part.
      Each weapon holds one rune. Only hits with that weapon gain the bonus.{" "}
      <button className="link" onClick={() => showFold("research", "research-heading")}>View research</button></p>
    <div className="controls rune-options">
      <label>Weapon at home{" "}
        <select value={selected ? weapon : ""} onChange={e => chooseWeapon(e.target.value)}>
          <option value="">Choose a weapon</option>
          {weapons.map(w => {
            const key = JSON.stringify(w);
            const owner = town.roster.find(h => h.id === w.heroId);
            return <option key={key} value={key}>
              {owner && w.slot ? owner.name + " · " + SLOT_NAMES[w.slot] : "Store room"} · {ix.item(w.item).name}
            </option>;
          })}
        </select>
      </label>
      <label>Rune{" "}
        <select value={runeId} onChange={e => chooseRune(e.target.value)}>
          <option value="">Choose an enchantment</option>
          {options.map(({ rune: r, locked }) =>
            <option key={r.id} value={r.id}>{r.component?"Master · ":""}{r.name} · +{r.percent}% vs {r.tag}{locked ? " · locked" : ""}</option>)}
        </select>
      </label>
    </div>
    {!weapons.length && <p className="small">Bring a proper weapon home or buy one at the Market. Makeshift weapons cannot hold a rune.</p>}
    {old && <p className="small"><ItemIcon id={old.id} size={24}/> {old.name} · {describeItem(old)}</p>}
    {option && rune && <div className="guild-plan small" aria-live="polite">
      <strong>{rune.name} · +{rune.percent}% weapon damage vs {rune.tag}</strong>
      {option.known.length > 0 && <div>Known targets · {option.known.join(", ")}</div>}
      <div>{rune.gold} gold and {rune.ore} iron ore · Available {town.gold} gold and {town.materials["iron-ore"] ?? 0} ore</div>
      {part && plan && job && <div className="guild-plan">
        <strong>Consumes 1 {ix.item(part).name}</strong> · {town.materials[part]??0} in store · {plan.rows[0]!.queued} queued
        <p>{ix.item(part).blurb}</p>
        {plan.jobs.length>0 && <>
          <p>{Object.entries(job.materials).map(([id,n])=>n+" "+ix.item(id).name).join(" · ")} · {job.work} work · {plan.total} gold including inscription</p>
          {(job.materials["iron-ore"]??0)>0&&<p>{job.materials["iron-ore"]!+rune.ore} iron ore for both steps.</p>}
          {town.gold<plan.total+pay&&<div className="warn">Both steps would leave you short of tonight’s payroll.</div>}
          {plan.blocked ? <div className="warn">{plan.blocked}</div> :
            <button className="btn" onClick={()=>act(t=>queueJob(ix,t,job.workshop,job.id))}>Queue {ix.item(part).name} · {job.gold} gold</button>}
        </>}
        {(town.buildings[job.workshop]??0)>0&&<button className="link" onClick={()=>showFold("workshops","bench-"+job.workshop)}>Review {ix.building(job.workshop).name} workers</button>}
      </div>}
      {!same && (why ? <div className="warn">{why}</div> :
        <div className={left < pay ? "warn" : ""}>Leaves {left} gold · {pay} for today’s retainers and arrears</div>)}
      {same ? <p>Already inscribed.</p> : selected && old && <>
        {previous && <p className="warn">Replaces {previous} permanently. No refund.</p>}
        <button className="btn small" disabled={!!why} onClick={() => {
          act(t => enchant(ix, t, selected, rune.id));
          chooseWeapon(""); chooseRune("");
        }}>{previous ? "Replace rune" : "Enchant one weapon"} · {rune.gold} gold + {rune.ore} ore{part?" + 1 "+ix.item(part).name:""}</button>
      </>}
    </div>}
  </section>;
}
