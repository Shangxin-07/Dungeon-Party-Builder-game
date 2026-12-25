import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {it,expect} from "vitest";
import {heroNames,library} from "../content";
import {autoStart,newTown,launch} from "../sim/town";
import type {ExpeditionEvent} from "../sim/expedition";
import {FloorScene} from "./art/FloorScene";
import {stateAt} from "./Watch";
import {AwayPanel} from "./town/Away";
import {ix} from "./game";

it("names every floor without requiring the illustration",()=>{
  for(const floor of library.floors){
    const html=renderToStaticMarkup(createElement(FloorScene,{depth:floor.depth}));
    expect(html.replaceAll("&#x27;","'")).toContain(floor.name);
    expect(html).toContain('aria-hidden="true"');
  }
});

it("counts only rooms already seen on the current floor, including after seeking back",()=>{
  const log:ExpeditionEvent[]=[
    {kind:"floor",floor:1,room:0,text:"Landing"},
    {kind:"room",floor:1,room:1,text:"Ore seam. A glint."},
    {kind:"room",floor:1,room:2,text:"Safe nook. A fire."},
    {kind:"floor",floor:2,room:0,text:"The Warrens"},
    {kind:"home",floor:0,room:0,text:"Home"}
  ];
  expect(stateAt(log,3)).toMatchObject({depth:1,rooms:2});
  expect(stateAt(log,4)).toMatchObject({depth:2,rooms:0});
  expect(stateAt(log,5).depth).toBe(0);
  expect(stateAt(log,2)).toMatchObject({depth:1,rooms:1,where:"Room 1 · Ore seam"});
});

it("shows identical away cards even if the hidden outcome and room log change",()=>{
  const town=launch(ix,autoStart(ix,newTown(ix,heroNames,4)),heroNames);
  const render=()=>renderToStaticMarkup(createElement(AwayPanel,{town,act:()=>{}}));
  const html=render();
  expect(html).toContain("The Diggings");
  const result=town.outings[0]!.result;
  Object.assign(result,{outcome:"wiped",days:99,log:[{kind:"room",floor:4,room:2,text:"Hidden chamber"}]});
  expect(render()).toBe(html);
});
