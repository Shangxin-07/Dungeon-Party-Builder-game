import {expect,it} from "vitest";
import {heroNames} from "../content";
import {openClasses} from "../sim/training";
import {addParty,autoStart,hirePrice,launch,newTown,waitUntilBack} from "../sim/town";
import {makeRecruit} from "../sim/town/start";
import {haggler,maxHp,healingNights,cantLaunch} from "../sim/town/read";
import {ix} from "./game";
import {fillVacancy,vacancies} from "./town/crewPlan";
import {crewReadiness} from "./town/overviewStatus";
import {overnight} from "./town/overnight";

function fixture(){
  const start=autoStart(ix,newTown(ix,heroNames,1));
  start.party=start.roster.slice(0,3).map(h=>h.id);
  const t=addParty(ix,start);
  t.recruits.push(makeRecruit(ix,t,heroNames));
  t.gold=500;
  return t;
}
it("charges only signing and preserves the other file, the expedition draft and its orders",()=>{
  const t=fixture();
  const h=t.recruits[0]!;
  const fee=hirePrice(ix,t,h);
  const role=openClasses(ix,h.stats)[0]!;
  const next=fillVacancy(t,1,h,role);
  expect(next.parties[1]!.heroes).toEqual([h.id]);
  expect(next.parties[0]).toEqual(t.parties[0]);
  expect(next.party).toEqual(t.party);
  expect(next.orders).toEqual(t.orders);
  expect(next.roster.at(-1)?.classId).toBe(role);
  expect(next.gold).toBe(t.gold-fee);
  expect(next.stash).toEqual(t.stash);
  expect(t.recruits).toHaveLength(1);
});
it("assigns a guild member without charging or silently overwriting a full crew",()=>{
  const t=fixture();
  const h=t.roster[3]!;
  const next=fillVacancy(t,0,h);
  expect(next.gold).toBe(t.gold);
  expect(vacancies(next,0)).toEqual([]);
  expect(()=>fillVacancy(next,0,t.recruits[0]!,"mage")).toThrow();
  expect(()=>fillVacancy(next,1,h)).toThrow();
  expect(next.recruits).toHaveLength(1);
});
it("does not call a wounded hero fully rested or name an absent market representative",()=>{
  const t=fixture();
  const h=t.roster[0]!;
  h.hp=Math.floor(maxHp(ix,h)*.47);
  expect(crewReadiness(ix,t,0,[h])).toContain("0/1");
  const out=launch(ix,t,heroNames);
  const haggle=haggler(ix,out).hero;
  expect(t.party).not.toContain(haggle?.id);
  expect(()=>fillVacancy(out,0,t.roster[3]!)).toThrow();
});
it("explains the overnight cash change before selling a shared haul",()=>{
  let t=fixture();
  for(let i=0;i<2;i++){
    t.party=t.roster.slice(2*i,2*i+2).map(h=>h.id);
    t=launch(ix,t,heroNames,i?"Party B":"Party A");
  }
  const back=waitUntilBack(ix,t,heroNames);
  expect(back.haul.length).toBeGreaterThan(0);
  expect(overnight(ix,t,back)).toContain("unsold");
});
it("uses the same healing rate for the launch blocker and the injury estimate",()=>{
  const t=fixture();
  t.buildings.apothecary=1;
  t.roster[0]!.injuries=[{id:"broken-arm",days:10}];
  expect(healingNights(ix,t,10)).toBe(5);
  expect(cantLaunch(ix,t)).toContain("5 more days");
});
