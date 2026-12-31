import {expect,it} from "vitest";
import {advanceCareer,careerProgress,careerTitle,startCareer,validCareer,type HallCareer} from "./town/hallCareer";
import {regionV1} from "./town/region";
import {guildActivity,regionalGuilds} from "./town/regionalGuilds";
import {roadNetwork} from "./town/roads";
import {villages} from "./town/villages";

function chart(seed:number){
  const region=regionV1(seed);
  return {sites:region.sites,roads:roadNetwork(region),guilds:regionalGuilds(seed,villages(region))};
}

it.each([4,17,42])("counts only actual returns on map %i across all four seasons",seed=>{
  const {sites,roads,guilds}=chart(seed);
  for(const g of guilds){
    const c=startCareer(g,roads,sites,1);
    const titles=new Set([careerTitle(g.id,c)]);
    const expected={jobs:0,people:0,evidence:0,net:0};
    for(let day=1;day<=365;day+=g.interval){
      const a=guildActivity(g,roads,sites,day);
      expect(c.next).toBe(a.back);
      expect(advanceCareer(g,roads,sites,a.back-1,c)).toBeUndefined();
      expect(c).toMatchObject(expected);
      if(a.back>365)break;
      const result=advanceCareer(g,roads,sites,a.back,c);
      expect(result).toMatchObject({target:a.target,task:a.task,back:a.back});
      expected.jobs++;
      expected.people+=a.people;
      expected.evidence+=a.evidence;
      expected.net+=a.net;
      expect(c).toMatchObject(expected);
      const stored=structuredClone(c);
      expect(advanceCareer(g,roads,sites,a.back,c)).toBeUndefined();
      expect(c).toEqual(stored);
      expect(validCareer(g.id,c,1,a.back)).toBe(true);
      if(!titles.has(careerTitle(g.id,c)))expect(c.ranks.at(-1)).toBe(a.back);
      titles.add(careerTitle(g.id,c));
    }
    expect(validCareer(g.id,c,1,365)).toBe(true);
    expect(c.ranks).toHaveLength(3);
    expect(titles.size).toBe(4);
    expect(careerProgress(g.id,c)).toContain("Highest rank");
  }
});

it("settles the previous job when a new muster begins on the same day",()=>{
  const {sites,roads,guilds}=chart(1);
  const g=guilds.find(g=>g.id==="research")!;
  const previous=guildActivity(g,roads,sites,49);
  expect(previous.back).toBe(65);
  const current=guildActivity(g,roads,sites,65);
  const c=startCareer(g,roads,sites,65);
  expect(c.next).toBe(65);
  expect(careerProgress(g.id,c)).toBe("0 records filed · 14 for Survey company");
  const result=advanceCareer(g,roads,sites,65,c);
  expect(result?.task).toBe(previous.task);
  expect(result?.task).not.toBe(current.task);
  expect(c).toMatchObject({jobs:1,next:current.back,evidence:previous.evidence});
  expect(validCareer(g.id,c,65,65)).toBe(true);
});

it("starts mid-campaign without backfilling, and counts a local call after a long gap",()=>{
  const {sites,guilds}=chart(4);
  const g=guilds.find(g=>g.id==="rescue")!;
  const c=startCareer(g,[],sites,13);
  expect(c.next).toBe(14);
  expect(advanceCareer(g,[],sites,300,c)).toBeUndefined();
  expect(c).toMatchObject({jobs:0,next:302,ranks:[]});
  expect(advanceCareer(g,[],sites,302,c)?.target).toEqual(g.home);
  expect(c.jobs).toBe(1);
  expect(validCareer(g.id,c,13,302)).toBe(true);
});

it("rejects impossible totals, duplicate promotions and invalid return dates",()=>{
  const {sites,roads,guilds}=chart(4);
  const g=guilds.find(g=>g.id==="rescue")!;
  const c=startCareer(g,roads,sites,1);
  for(let day=1;day<=365;day++)advanceCareer(g,roads,sites,day,c);
  expect(c).toMatchObject({jobs:30,people:180,ranks:[20,102,246]});
  for(const patch of [{people:1},{people:245},{jobs:-1},{jobs:1.5},{net:1000},{evidence:1},
    {next:365},{next:400},{ranks:[20,102]},{ranks:[2,102,246]},{ranks:[20,20,246]},
    {ranks:[20,102,370]},{ranks:null}]){
    expect(validCareer(g.id,{...c,...patch} as HallCareer,1,365)).toBe(false);
  }
});
