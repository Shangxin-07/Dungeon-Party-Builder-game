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
  const why = option?.locked ?? (rune && priceBlock(town, rune));
  const previous = old?.enchantment?.name ?? (old?.gear?.rune!=="none" ? old?.gear?.rune : undefined);
  const same = old?.enchantment?.id === runeId;
  const left = town.gold - (rune?.gold ?? 0);
  const pay = retainerBill(ix, town) + owedTotal(town);
  return <section id="enchantments">
    <h4>Weapon enchantments · {options.filter(o => !o.locked).length} unlocked</h4>
    <p className="small">Study one monster of a kind at the Library to learn its rune.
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
            <option key={r.id} value={r.id}>{r.name} · +{r.percent}% vs {r.tag}{locked ? " · locked" : ""}</option>)}
        </select>
      </label>
    </div>
    {!weapons.length && <p className="small">Bring a proper weapon home or buy one at the Market. Makeshift weapons cannot hold a rune.</p>}
    {old && <p className="small"><ItemIcon id={old.id} size={24}/> {old.name} · {describeItem(old)}</p>}
    {option && rune && <div className="guild-plan small" aria-live="polite">
      <strong>{rune.name} · +{rune.percent}% weapon damage vs {rune.tag}</strong>
      {option.known.length > 0 && <div>Known targets · {option.known.join(", ")}</div>}
      <div>{rune.gold} gold and {rune.ore} iron ore · Available {town.gold} gold and {town.materials["iron-ore"] ?? 0} ore</div>
      {why ? <div className="warn">{why}</div> :
        <div className={left < pay ? "warn" : ""}>Leaves {left} gold · {pay} for today’s retainers and arrears</div>}
      {same ? <p>Already inscribed.</p> : selected && old && <>
        {previous && <p className="warn">Replaces {previous} permanently. No refund.</p>}
        <button className="btn small" disabled={!!why} onClick={() => {
          act(t => enchant(ix, t, selected, rune.id));
          chooseWeapon(""); chooseRune("");
        }}>{previous ? "Replace rune" : "Enchant one weapon"} · {rune.gold} gold + {rune.ore} ore</button>
      </>}
    </div>}
  </section>;
}
