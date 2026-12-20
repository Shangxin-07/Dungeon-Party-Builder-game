import { askConfirm } from "../Confirm";
import type { TownState } from "../../sim/town";
import type { Index } from "../../sim/library";
import type { Act } from "./shared";

export async function confirmKit(ix: Index, town: TownState, act: Act, kit: (t: TownState, buy: boolean) => TownState) {
  const full = kit(town, true);
  const cost = town.gold - full.gold;
  let buy = true;
  if (cost) {
    const stores = kit(town, false);
    const preview = () => {
      const next = buy ? full : stores;
      const notes = next.roster.flatMap(h => {
        const old = town.roster.find(x => x.id === h.id)!;
        const items = Object.entries(h.equipment).flatMap(([slot,id]) =>
          id && old.equipment[slot as keyof typeof old.equipment] !== id ? [ix.item(id).name] : []);
        items.push(...h.pack.slice(old.pack.length).map(id => ix.item(id).name));
        return items.length ? [h.name + " · " + items.join(", ")] : [];
      });
      return {
        message: "Kit out for " + (town.gold - next.gold) + " gold? " + next.gold + " left.",
        notes: notes.length ? notes : ["No suitable equipment in stores."],
        ok: buy ? "Spend " + cost + " gold" : "Use stores",
      };
    };
    if (!await askConfirm({ ...preview(), preview, check: {
      label: "Use stores only", onChange: v => { buy = !v; },
    }})) return;
  }
  act(t => kit(t, buy));
}
