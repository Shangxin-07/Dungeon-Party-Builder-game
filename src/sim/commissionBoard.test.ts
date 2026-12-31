import {expect,it} from "vitest";
import {commission} from "./town/commissionBoard";
import {accepts} from "./town/overland";
import {regionV1} from "./town/region";
import {regionalGuilds} from "./town/regionalGuilds";
import {planJourney,roadNetwork} from "./town/roads";
import {villages} from "./town/villages";

it("keeps weekly terms and charter rivals fixed while the departure forecast follows the roads",()=>{
  const region=regionV1(4),roads=roadNetwork(region);
  const guilds=regionalGuilds(4,villages(region));
  const cycle=[["escort","profit",64],["medicine","rescue",56],["survey","research",52]] as const;
  for(const week of [1,2,3,9,22,35,48,53]){
    const [job,charter,fee]=cycle[(week-1)%3]!;
    const rival=guilds.find(g=>g.id===charter)!;
    const first=week*7-6;
    const posting=commission(4,first);
    expect(posting).toMatchObject({week,until:week*7,job,fee,rival});
    expect(Number.isInteger(posting.rivalSkill)).toBe(true);
    expect(posting.rivalSkill).toBeGreaterThanOrEqual(50);
    expect(posting.rivalSkill).toBeLessThanOrEqual(80);
    for(let day=first;day<=posting.until;day++){
      const rivalArrival=planJourney(roads,rival.home.id,posting.destination,day)!.arrival;
      expect(commission(4,day)).toEqual({...posting,rivalArrival});
    }
  }
  // The spring thaw shortens this week's trip even though the offer is unchanged.
  expect(commission(4,57).rivalArrival-57).toBeGreaterThan(commission(4,63).rivalArrival-63);
});

it("rotates all six briefs and all suitable destinations independently for each job",()=>{
  for(const seed of [4,17,42]){
    const {sites}=regionV1(seed);
    for(const [i,job] of (["escort","medicine","survey"] as const).entries()){
      const eligible=sites.filter(s=>accepts(job,s));
      const postings=Array.from({length:18},(_,turn)=>commission(seed,1+i*7+turn*21));
      for(const p of postings){
        expect(eligible.find(s=>s.id===p.destination)?.name).toBe(p.place);
      }
      for(const key of ["title","brief","partnerWork","destination"] as const){
        const count=key==="destination"?eligible.length:6;
        for(let k=0;k+count<=postings.length;k+=count){
          expect(new Set(postings.slice(k,k+count).map(p=>p[key])).size).toBe(count);
        }
      }
    }
  }
});

it("leaves time to clear mountain passes even on the last day of the posting",()=>{
  const roads=roadNetwork(regionV1(42));
  for(let day=21;day<=365*6;day+=21){
    const {destination}=commission(42,day);
    const out=planJourney(roads,"home",destination,day)!;
    const back=planJourney(roads,destination,"home",out.arrival+2)!;
    expect([...out.legs,...back.legs].every(l=>!l.reasons.includes("Winter snow closes the pass"))).toBe(true);
  }
});
