import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {newTown} from "./town";
import {regionV1} from "./town/region";
import {regionalMorning} from "./town/regionLife";
import {roadNetwork,planJourney} from "./town/roads";
import {tradeQuote} from "./town/tradeRoute";
import {villages} from "./town/villages";

it("quotes incoming caravans with road closures and each departure's seasonal cargo",()=>{
  const t=newTown(ix,heroNames,0);
  t.day=58;
  const q=tradeQuote(ix,t,"village-2");
  expect(q).toMatchObject({village:"Barrowwick",goods:"food",sector:"Supplies",cost:29,
    wagons:[{left:58,due:69,amount:8},{left:76,due:85,amount:5}]});
  expect(q.wagons[0].route).toContain("Barrowwick → wait 2d → Fallow Spires");
});

it("uses only project openings and local influence known when the agreement was signed",()=>{
  const t=newTown(ix,heroNames,4);
  while(t.day<43){
    t.day++;
    regionalMorning(t);
  }
  const id="village-1";
  t.localTies={[id]:{trust:3,reputation:2,count:0,history:[]}};
  const before=structuredClone(t);
  const q=tradeQuote(ix,t,id);
  expect(q).toMatchObject({village:"Briarmere",goods:"iron-ore",sector:"Armour",influence:6,
    wagons:[{amount:2},{amount:2}],cost:4*ix.item("iron-ore").value+1});
  expect(t).toEqual(before);
  t.day=44;
  regionalMorning(t);
  t.localTies[id]!.trust=-2;
  expect(tradeQuote(ix,t,id)).toMatchObject({wagons:[{amount:3},{amount:3}],influence:-6,
    cost:6*ix.item("iron-ore").value+5});
  expect(tradeQuote(ix,{...t,day:q.signed},id,q.covered,q.influence)).toEqual(q);
});

it.each([4,17,42])("keeps map %i's disputed loads fixed all week, including when covered",seed=>{
  const t=newTown(ix,heroNames,seed);
  const region=regionV1(seed);
  const roads=roadNetwork(region);
  const places=villages(region);
  const reasons=new Map(places.map(v=>[v.site.id,new Set<string>()]));
  for(let week=0;week<18;week++){
    t.day=288+week*7;
    const quotes=places.map(v=>tradeQuote(ix,t,v.site.id));
    const first=quotes.filter(q=>q.wagons[0].issue);
    const second=quotes.filter(q=>q.wagons[1].issue);
    expect(first).toHaveLength(1);
    expect(first[0]!.sector).toBe("Supplies");
    expect(second).toHaveLength(1);
    expect(second[0]!.sector).not.toBe("Supplies");
    for(const q of quotes){
      const insured=tradeQuote(ix,t,q.id,true);
      expect(insured).toEqual({...q,covered:true,cost:q.cost+4});
      const later=tradeQuote(ix,{...t,day:t.day+6},q.id);
      expect(later.wagons.map(w=>w.issue)).toEqual(q.wagons.map(w=>w.issue));
      expect(q.wagons[1].left).toBe(q.wagons[0].due+7);
      for(const w of q.wagons){
        expect(w.amount).toBeGreaterThan(0);
        expect(w.amount).toBeLessThanOrEqual(8);
        expect(w.due).toBe(planJourney(roads,q.id,"home",w.left)!.arrival);
        if(w.issue)reasons.get(q.id)!.add(w.issue);
      }
    }
  }
  for(const claims of reasons.values())expect(claims.size).toBe(6);
});

it("rejects unknown destinations, unsupported references and invalid dates",()=>{
  const t=newTown(ix,heroNames,4);
  expect(()=>tradeQuote(ix,t,"home")).toThrow(/village/);
  expect(()=>tradeQuote(ix,t,"village-1",false,9)).toThrow(/village/);
  expect(()=>tradeQuote(ix,{...t,day:Number.MAX_SAFE_INTEGER},"village-1")).toThrow(/village/);
});
