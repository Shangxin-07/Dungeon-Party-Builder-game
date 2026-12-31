import {expect,it} from "vitest";
import {fieldCharter,fieldPosting,partners} from "./town/fieldBoard";
import {regionV1} from "./town/region";
import {regionalGuilds} from "./town/regionalGuilds";
import {planJourney,roadNetwork} from "./town/roads";
import {villages} from "./town/villages";

it("gives each charter a distinct field scout and Pit medic alongside its existing leader",()=>{
  for(let seed=0;seed<64;seed++){
    const halls=regionalGuilds(seed,villages(regionV1(seed)));
    const names=halls.flatMap(g=>{
      const {guild,scout,medic}=partners(seed,g.id);
      expect(guild).toEqual(g);
      return [guild.leader,scout,medic];
    });
    expect(new Set(names).size).toBe(9);
  }
});

it("fixes a posting through its last day and offers the same scout’s next job at a different site",()=>{
  for(const seed of [4,17,42]){
    const region=regionV1(seed),roads=roadNetwork(region);
    for(const week of [1,2,3,4,5,6,9,22,35,48,53]){
      const id=(["profit","profit","rescue","rescue","research","research"] as const)[(week-1)%6]!;
      const {guild,scout}=partners(seed,id);
      const start=week*7-6;
      const p=fieldPosting(seed,start);
      expect(fieldCharter(week)).toBe(id);
      expect(p).toMatchObject({week,until:week*7,kind:week%2?"rescue":"joint",guild,scout,job:"survey",fee:week%2?44:64});
      const site=region.sites.find(s=>s.id===p.destination)!;
      expect(["Mountains","Forest","Ruins"]).toContain(site.kind);
      expect(site.name).toBe(p.place);
      expect(p.brief).toContain(scout);
      expect(p.outcome).toContain(scout);
      for(let day=start;day<=p.until;day++){
        const player=planJourney(roads,"home",p.destination,day)!;
        if(p.kind==="rescue"){
          expect(fieldPosting(seed,day)).toEqual({...p,partnerArrival:day,partnerBack:0});
          if(day===start){
            const back=planJourney(roads,p.destination,"home",player.arrival+1)!;
            expect(back.arrival).toBeLessThanOrEqual(p.until+7);
          }
        }else{
          const partnerArrival=planJourney(roads,guild.home.id,p.destination,day)!.arrival;
          const meet=Math.max(player.arrival,partnerArrival);
          const partnerBack=planJourney(roads,p.destination,guild.home.id,meet+1)!.arrival;
          expect(fieldPosting(seed,day)).toEqual({...p,partnerArrival,partnerBack});
        }
      }
    }
  }
});

it("delays the scout’s return when the player takes a slower approach",()=>{
  const fast=fieldPosting(4,50);
  const detour=fieldPosting(4,50,true);
  expect(fast).toMatchObject({partnerArrival:59,partnerBack:67});
  expect(detour).toEqual({...fast,partnerBack:74});
});

it("rotates six stories per kind globally and for each scout, with no adjacent site repeats",()=>{
  const posts=Array.from({length:36},(_,week)=>fieldPosting(4,1+week*7));
  for(let i=1;i<posts.length;i++)expect(posts[i]!.destination).not.toBe(posts[i-1]!.destination);
  for(const kind of ["rescue","joint"]){
    const jobs=posts.filter(p=>p.kind===kind);
    for(let i=0;i<3;i++){
      const cycle=jobs.slice(i*6,i*6+6);
      const byScout=jobs.filter(p=>p.scout===jobs[i]!.scout);
      expect(new Set(cycle.map(p=>p.title)).size).toBe(6);
      expect(new Set(byScout.map(p=>p.title))).toEqual(new Set(cycle.map(p=>p.title)));
    }
  }
});
