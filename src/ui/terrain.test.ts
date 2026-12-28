import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { it, expect } from "vitest";
import { heroNames } from "../content";
import { createStarterParty } from "../sim/hero";
import { createRng } from "../sim/rng";
import { autoStart, newTown } from "../sim/town";
import { ix } from "./game";
import { TerrainReview } from "./town/TerrainReview";
import { CrewTactics } from "./town/CrewTactics";

it("distinguishes stored kit from a ready crew and lists only traversed approaches",()=>{
  const town=autoStart(ix,newTown(ix,heroNames,4));
  const party=createStarterParty(ix,heroNames,createRng(5),["mage","scout"]);
  const review=()=>renderToStaticMarkup(createElement(TerrainReview,{party,town}));
  expect(review()).toMatch(/Cart track \d+%/);
  town.orders.targetFloor=8;
  town.stash=[];
  expect(review()).toContain("Equip Prism Lens or Twilight Lens");
  town.stash=["twilight-lens"];
  expect(review()).toContain("Equip Twilight Lens (in store)");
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

it("explains formation counters and signals only on routes through the Keeper floors",()=>{
  const town=autoStart(ix,newTown(ix,heroNames,4));
  const party=town.roster.slice(0,4);
  const orders=()=>renderToStaticMarkup(createElement(CrewTactics,{party,town,act:()=>{}}));
  const review=()=>renderToStaticMarkup(createElement(TerrainReview,{party,town}));
  expect(orders()).not.toContain("prioritises reachable support");
  town.orders.targetFloor=6;
  expect(orders()).toContain("prioritises reachable support");
  expect(review()).toContain("Loose ranks disrupts paired Echoes");
  expect(review()).not.toContain("Lamplighters");
  town.orders.targetFloor=8;
  expect(review()).toContain("Lamplighters");
  expect(review()).toContain("Loose ranks disrupts paired Echoes");
});
