import { expect, it } from "vitest";
import { library } from "../content";
import { indexLibrary } from "./library";
import { rollValue } from "./loot";
import { createRng } from "./rng";

const ix = indexLibrary(library);

it("keeps ordinary finds and the first expeditions intact while tapering rich rolls", () => {
  for (const [depth, openingTop, top] of [[1, 53, 45], [2, 140, 140], [3, 140, 140]] as const) {
    const gem = ix.item("gem");
    const values = [];
    for (let value = 10; value <= openingTop; value++) {
      const rng = { ...createRng(1), int(min: number, max: number) {
        expect([min, max]).toEqual([10, openingTop]);
        return value;
      }};
      expect(rollValue(gem, rng, depth, true)).toBe(value);
      const price = rollValue(gem, rng, depth);
      if (value <= (10 + openingTop) / 2 || depth >= 2) expect(price).toBe(value);
      expect(price).toBeLessThanOrEqual(value);
      values.push(price);
    }
    expect(values.at(-1)).toBe(top);
    expect(values).toEqual([...values].sort((a, b) => a - b));
  }
});

it("leaves coins, ordinary goods, gear and the next random roll unchanged", () => {
  for (const depth of [1, 2, 3, 5, undefined]) {
    const old = createRng(47), current = createRng(47);
    for (const id of ["gem","silver-ring","trinket","coins","iron-ore","rusty-helmet","sword"]) {
      const def = ix.item(id);
      const original = rollValue(def, old, depth, true);
      const changed = rollValue(def, current, depth);
      if (!depth || depth > 1 || !["gem","silver-ring","trinket"].includes(id))
        expect(changed).toBe(original);
      expect(current.state()).toBe(old.state());
    }
  }
});
