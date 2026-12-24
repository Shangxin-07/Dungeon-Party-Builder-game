import { createElement as el } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it } from "vitest";
import { heroNames } from "../content";
import { newTown } from "../sim/town";
import { ix } from "./game";
import { Action } from "./Controls";
import { interfaceScale, SCALES } from "./settings";
import { TownBar } from "./town/TownGame";

it("accepts only the available reading scales",()=>{
  for(const value of SCALES) expect(interfaceScale(value)).toBe(value);
  for(const value of [null,"","1000","-20","80px"]) expect(interfaceScale(value)).toBe("auto");
});

it("keeps the reason on the disabled action without relying on a tooltip",()=>{
  const text=render(el(Action,{reason:"No fit defenders"},"Muster watch"));
  expect(text).toContain("disabled");
  expect(text).toContain("No fit defenders");
  expect(render(el(Action,{},"Muster watch"))).not.toContain("disabled");
});

it("keeps the day, treasury, roster and defence outside the stock list",()=>{
  const town=newTown(ix,heroNames,4,{skipOpening:true});
  const html=render(el(TownBar,{town,act:()=>{},onNextDay:()=>{}}));
  const [bar,store]=html.split('<section id="guild-store"');
  for (const label of ["Day","gold","Roster","Defence","Next day","Stores"]) expect(bar).toContain(label);
  expect(store).toContain("hidden");
  expect(store).toContain("Timber");
});
