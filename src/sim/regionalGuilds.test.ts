import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {autoStart,newTown,rest} from "./town";
import {regionV1} from "./town/region";
import {guildActivity,regionalGuilds,valueOfOffer} from "./town/regionalGuilds";
import {planJourney,roadNetwork} from "./town/roads";
import {villages} from "./town/villages";

function chart(seed:number){
  const region=regionV1(seed);
  return {sites:region.sites,roads:roadNetwork(region),guilds:regionalGuilds(seed,villages(region))};
}

it("keeps three distinct leaders and halls on the seeded village map",()=>{
  const names=new Set<string>();
  for(let seed=0;seed<128;seed++){
    const {guilds}=chart(seed);
    expect(guilds.map(g=>g.id)).toEqual(["rescue","profit","research"]);
    expect(new Set(guilds.map(g=>g.home.id)).size).toBe(3);
    expect(new Set(guilds.map(g=>g.leader)).size).toBe(3);
    expect(guilds.every(g=>g.home.kind==="Village"&&g.history&&g.rule)).toBe(true);
    for(const g of guilds)names.add(g.name);
  }
  expect(names.size).toBe(9);
  expect(chart(4).guilds.map(g=>[g.name,g.leader,g.home.name])).toEqual([
    ["The Bell Ringers","Mara Flint","Alderwick"],["The Brass Scales","Rolf Tanner","Briarmere"],
    ["The Ink Society","Ivo Reed","Highwick"]
  ]);
});

it("chooses by charter, honours both seasonal legs and rotates all six incidents",()=>{
  for(const seed of [4,17,42]){
    const {guilds,roads,sites}=chart(seed);
    for(const g of guilds){
      const tasks=new Set<string>();
      for(let round=0;round<6;round++){
        const day=1+(round+24)*g.interval;
        const a=guildActivity(g,roads,sites,day);
        tasks.add(a.task);
        expect(valueOfOffer(g.id,a)).toBeGreaterThan(valueOfOffer(g.id,a.declined));
        if(g.id==="rescue")expect(a.arrival-day).toBeLessThanOrEqual(3);
        if(g.id!=="profit")expect(a.net).toBeLessThan(a.declined.net);
        expect(a.arrival).toBe(planJourney(roads,g.home.id,a.target.id,day)!.arrival);
        expect(a.back).toBe(planJourney(roads,a.target.id,g.home.id,a.arrival+1)!.arrival);
        expect(a.back).toBeLessThanOrEqual(a.next);
        expect(a.reports).toHaveLength(3);
        expect(a.reports.every(r=>r.day<=day)).toBe(true);
        const returned=guildActivity(g,roads,sites,a.back);
        expect(returned.reports[0]).toMatchObject({day:a.back,target:a.target,task:a.task});
      }
      expect(tasks.size).toBe(6);
    }
  }
});

it("keeps a crew local if no route is open and withholds the result until return",()=>{
  const {guilds,sites}=chart(4);
  for(const g of guilds){
    const start=guildActivity(g,[],sites,1);
    expect(start).toMatchObject({target:g.home,status:"On site",reports:[],back:2});
    expect(guildActivity(g,[],sites,2).reports[0]?.day).toBe(2);
  }
});

it("rebuilds the same activity after reload without disturbing a quiet guild",()=>{
  const town=autoStart(ix,newTown(ix,heroNames,4));
  const save=(t:typeof town)=>exportSave(t,new Date(0));
  const raw=save(town);
  const {guilds,roads,sites}=chart(town.regionSeed);
  let watched=town,quiet=importSave(ix,raw);
  for(let i=0;i<32;i++){
    for(const g of guilds)guildActivity(g,roads,sites,watched.day);
    watched=rest(ix,watched,heroNames);
    quiet=rest(ix,quiet,heroNames);
  }
  expect(save(town)).toBe(raw);
  expect(save(watched)).toBe(save(quiet));
  const restored=importSave(ix,save(watched));
  const other=chart(restored.regionSeed);
  expect(other.guilds.map(g=>guildActivity(g,other.roads,other.sites,restored.day)))
    .toEqual(guilds.map(g=>guildActivity(g,roads,sites,watched.day)));
});
