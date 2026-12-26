import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown,usualDays} from "./town";
import {returnWindow,departureRisks} from "./town/career";
import {studyOptions} from "./town/research";

const ix=indexLibrary(library);
it("keeps the search date tied to the planned route, with or without the cage",()=>{
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.gold=1000;
  t.orders={...t.orders,targetFloor:5,clearPercent:75};
  const walk=returnWindow(ix,t);
  t.buildings["mine-cage"]=3;
  const ride=returnWindow(ix,t);
  expect(ride.due).toBeLessThan(walk.due);
  expect(ride.due).toBe(t.day+usualDays(ix,t.orders,3));
  expect(ride.early).toBeLessThanOrEqual(ride.due);
  expect(ride.late).toBeGreaterThanOrEqual(ride.due);
  expect(ride.text).toContain("Cage skips 3 floors");
  expect(departureRisks(ix,t).join(" ")).toContain("Search from day "+(ride.due+1));
  t.damaged.push("mine-cage");
  expect(returnWindow(ix,t)).toEqual(walk);
});

it("separates the Old Delve search from the Flooded Shafts seal",()=>{
  const t=autoStart(ix,newTown(ix,heroNames,4));
  const clue=studyOptions(ix,t).find(o=>o.topic.id==="shard:flooded-shafts-tally");
  expect(clue?.label).toMatch(/Search floor 5.*Old Delve.*floor 4 seal/);
});

it("includes an early floor 5 return if the main route meets the hunt target",()=>{
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.day=100;
  t.gold=1000;
  t.buildings["mine-cage"]=4;
  t.orders={...t.orders,targetFloor:5,clearPercent:75};
  const estimate=returnWindow(ix,t);
  expect(estimate.early).toBe(101);
  expect(estimate.due).toBe(103);
  expect(estimate.late).toBe(104);
  expect(estimate.text).toContain("side tunnels");
});
