/**
 * Backstories and surnames (M8.29, DESIGN.md §21): where a hero came from
 * before the pit (content/backstories/). Worked out from the hero's id and
 * name like their alignment, so they don't use up the dice and old saves get
 * the same ones every time they load.
 */
import type { BackstoryDef } from "../content/types";
import type { Index } from "./library";
import { createRng, hashText, pickWeighted } from "./rng";

/** A hero's backstory and surname, weighted by how well each fits their alignment. */
export function rollBackstory(
  ix: Index,
  id: string,
  name: string,
  alignment: string,
): { backstory: string; surname: string } {
  const rng = createRng(hashText(`${id}|${name}|backstory`));
  const list = ix.lib.backstories;
  const weight = (b: BackstoryDef) => b.weight * (b.alignments?.[alignment] ?? 1);
  const backstory = pickWeighted(rng, list, weight).id;
  return { backstory, surname: rng.pick(ix.lib.surnames) };
}

/** A hero's backstory as a sentence about them. */
export const backstoryText = (ix: Index, h: { name: string; backstory: string }) =>
  ix.backstory(h.backstory).text.replaceAll("{name}", h.name);
