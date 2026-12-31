import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {newTown} from "./town";
import {regionV1} from "./town/region";
import {roadNetwork,planJourney} from "./town/roads";
import {livelihoods,villages,villageReport} from "./town/villages";

const region=regionV1(4);
const places=villages(region);
const stock=newTown(ix,heroNames,4);

it("assigns one of each livelihood to the five existing villages across 256 charts",()=>{
  const fishers=new Set<string>();
  for(let seed=0;seed<256;seed++){
    const chart=regionV1(seed),rows=villages(chart);
    expect(new Set(rows.map(v=>v.kind))).toEqual(new Set(Object.keys(livelihoods)));
    expect(new Set(rows.map(v=>v.site))).toEqual(new Set(chart.sites.filter(s=>s.kind==="Village")));
    expect(new Set(rows.map(v=>v.contact)).size).toBe(5);
    const fisher=rows.find(v=>v.kind==="fishing")!;
    fishers.add(fisher.site.id);
    expect(chart.rivers.some(r=>r.name===fisher.near)).toBe(true);
    const fort=rows.find(v=>v.kind==="stronghold")!;
    expect(chart.sites.some(s=>s.name===fort.near&&s.kind==="Mountains")).toBe(true);
  }
  expect(fishers.size).toBe(5);
});

it("ties supplies to existing goods and gives each season a different local request",()=>{
  for(const v of places){
    const reports=[1,60,152,244].map(day=>villageReport(v,day,stock));
    expect(new Set(reports.map(r=>r.need)).size).toBe(4);
    for(const r of reports){
      expect(r.amount).toBeGreaterThan(0);
      expect(r.surplus).toBeGreaterThan(0);
      expect(r.goods).not.toBe(r.need);
      for(const id of [r.goods,r.need])if(id!=="food")expect(ix.item(id).name).toBeTruthy();
    }
  }
});

it("checks stores against arrival after a season change without consuming stock",()=>{
  const fort=places.find(v=>v.kind==="stronghold")!;
  expect(fort.site.name).toBe("Briarmere");
  const t=newTown(ix,heroNames,4);
  t.folk.food=6;
  t.materials.planks=12;
  const before=exportSave(t,new Date(0));
  const arrival=planJourney(roadNetwork(region),"home",fort.site.id,59)!.arrival;
  expect(villageReport(fort,59,t)).toMatchObject({season:"Winter",need:"food",amount:16,held:6,short:10});
  expect(villageReport(fort,arrival,t)).toMatchObject({season:"Spring",need:"planks",amount:8,held:12,short:0});
  expect(exportSave(t,new Date(0))).toBe(before);
});

it("keeps contacts, village sites and reports across years and reloads",()=>{
  const reloaded=importSave(ix,exportSave(stock,new Date(0)));
  const again=villages(regionV1(reloaded.regionSeed));
  expect(again).toEqual(places);
  const fishing=again.find(v=>v.kind==="fishing")!;
  expect(fishing).toMatchObject({site:{name:"Fallowton"},near:"Hare Beck",contact:"Gareth"});
  expect(villageReport(fishing,152+365,reloaded)).toMatchObject({goods:"food",surplus:18,need:"spider-silk"});
});
