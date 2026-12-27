import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { it, expect } from "vitest";
import { heroNames } from "../content";
import { createStarterParty } from "../sim/hero";
import { createRng } from "../sim/rng";
import { autoStart, newTown } from "../sim/town";
import { ix } from "./game";
import { TerrainReview } from "./town/TerrainReview";

it("distinguishes stored kit from a ready crew and lists only traversed approaches",()=>{
  const town=autoStart(ix,newTown(ix,heroNames,4));
  const party=createStarterParty(ix,heroNames,createRng(5),["mage","scout"]);
  const review=()=>renderToStaticMarkup(createElement(TerrainReview,{party,town}));
  expect(review()).toMatch(/Cart track \d+%/);
  town.orders.targetFloor=8;
  town.stash=["prism-lens"];
  expect(review()).toContain("Equip Prism Lens (in store)");
  expect(review()).toContain("Floor 5 · An unknown spirit");
  town.buildings["mine-cage"]=5;
  town.gold=200;
  party[1]!.equipment.offhand=town.stash.pop()!;
  const ready=review();
  expect(ready).toContain("✓ Separate the reflections");
  expect(ready).toContain("Mage + Prism Lens");
  expect(ready).toContain("On the way · Floor 7");
  expect(ready).not.toContain("unknown spirit");
  expect(ready).not.toContain("On the way · Floor 4");
});
