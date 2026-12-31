import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {newTown} from "./town";
import {regionV1} from "./town/region";
import {passage,planJourney,roadNetwork} from "./town/roads";
import {seasonAt} from "./town/weather";

const roads=roadNetwork(regionV1(4));

it("gives every sector a route in both directions without relying on fords",()=>{
  for(let seed=0;seed<64;seed++){
    const region=regionV1(seed),network=roadNetwork(region);
    expect(new Set(network.map(r=>r.id)).size).toBe(22);
    for(const river of region.rivers){
      const crossings=network.filter(r=>r.crossing?.river===river);
      expect(crossings.filter(r=>r.crossing!.kind==="Bridge")).toHaveLength(1);
      expect(crossings.some(r=>r.crossing!.kind==="Ford")).toBe(true);
    }
    for(const place of region.sites.slice(1)){
      const out=planJourney(network,"home",place.id,152,true)!;
      expect(out.legs.at(-1)?.to.id).toBe(place.id);
      expect(out.legs.every(l=>l.road.crossing?.kind!=="Ford")).toBe(true);
      const back=planJourney(network,place.id,"home",out.arrival,true)!;
      expect(back.arrival-out.arrival).toBe(out.arrival-152);
    }
  }
});

it("checks the whole crossing and reopens at the next safe departure",()=>{
  const pass=roads.find(r=>r.id==="home/mountains-2")!;
  expect(passage(pass,332)).toMatchObject({start:332,arrival:335,wait:0});
  expect(passage(pass,333)).toMatchObject({start:425,arrival:428,wait:92});
  const ford=roads.find(r=>r.id==="forest-2/village-2")!;
  expect(passage(ford,56)).toMatchObject({arrival:60,wait:0,slow:"Winter ice"});
  expect(passage(ford,57)).toMatchObject({start:152,wait:95});
  expect(passage(ford,244)).toMatchObject({days:4,slow:"Autumn mud"});
  const both=roads.find(r=>r.id==="mountains-1/village-1")!;
  const blocked=passage(both,335);
  expect(blocked.start).toBe(365+152);
  expect(blocked.reasons).toHaveLength(2);
});

it("compares a short summer ford with the bridge detour and reroutes during floods",()=>{
  const trip=(day:number,avoid=false)=>planJourney(roads,"home","mountains-1",day,avoid)!;
  expect(trip(152).arrival).toBe(157);
  expect(trip(152).legs[1]!.road.crossing?.kind).toBe("Ford");
  expect(trip(152,true).arrival).toBe(158);
  expect(trip(60).legs.map(l=>l.to.name)).toEqual(["Ash Ridge","White Crags"]);
  expect(trip(1).arrival).toBe(66);
  expect(trip(1).legs[0]!.wait).toBe(59);
  expect(planJourney(roads,"home","river-1",1)).toBeUndefined();
  expect(planJourney(roads,"home","home",12)).toEqual({arrival:12,legs:[]});
});

it("keeps arrival times monotonic and never travels through a closed season",()=>{
  for(const road of roads){
    let previous=0;
    for(let day=1;day<=366;day++){
      const leg=passage(road,day);
      if(leg.arrival<previous)throw Error(road.id+" day "+day);
      for(let d=leg.start;d<leg.arrival;d++){
        if(road.kind==="Pass"&&seasonAt(d)==="Winter")throw Error("Snowed in");
        if(road.crossing?.kind==="Ford"&&seasonAt(d)==="Spring")throw Error("Flooded");
      }
      previous=leg.arrival;
    }
  }
});

it("recreates previews after reload without changing the guild clock, orders or dice",()=>{
  const t=newTown(ix,heroNames,4),now=new Date(0);
  const save=exportSave(t,now);
  const preview=(seed:number)=>planJourney(roadNetwork(regionV1(seed)),"home","village-3",333);
  const plan=preview(t.regionSeed);
  expect(exportSave(t,now)).toBe(save);
  expect(preview(importSave(ix,save).regionSeed)).toEqual(plan);
});
