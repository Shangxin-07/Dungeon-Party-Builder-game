import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "./game";
import {addParty,autoStart,hire,hirePorter,launch,launchAndWait,newTown,pickParty,rosterSize} from "../sim/town";
import {makeRecruit} from "../sim/town/start";
import {departureRisks} from "../sim/town/career";
import {crewKey,rotationAdvice,rotationChoices,reliefPool} from "./town/rotationAdvice";

function guild(){
  let t=autoStart(ix,newTown(ix,heroNames,4));
  t.gold=2000;
  t.roster[3]!.equipment={...t.roster[1]!.equipment};
  for(const i of [0,1])t=addParty(ix,{...t,party:t.roster.filter((_,n)=>n%2===i).map(h=>h.id)});
  return t;
}

it("rotates by recent duty before fatigue and leaves the active draft untouched",()=>{
  const t=guild();
  t.roster[0]!.fatigue=10;
  expect(rotationAdvice(ix,t).next?.slot).toBe(1);
  t.trips=launchAndWait(ix,pickParty(ix,t,1),heroNames).trips;
  const before=structuredClone(t);
  expect(rotationAdvice(ix,t).next?.slot).toBe(0);
  expect(t).toEqual(before);
});

it("explains recovery and leave, respects the selected crews and suspends rotation for rescue",()=>{
  const t=guild();
  t.roster[0]!.fatigue=95;
  t.personal={away:[{id:t.roster[1]!.id,kind:"friend",asked:true,back:8}],next:9,serial:0,visits:{},bereaved:{},care:0,events:[]};
  const plan=rotationAdvice(ix,t);
  expect(plan.next).toBeUndefined();
  expect(plan.rows[0]?.blocks.join()).toContain("full rest to day");
  expect(plan.rows[1]?.blocks.join()).toContain("on leave until day 8");
  t.rotationPair=[crewKey(t.parties[1]!.heroes)];
  t.roster[0]!.fatigue=0;
  expect(rotationAdvice(ix,t).rows).toHaveLength(1);
  t.parties.push({...t.parties[0]!,heroes:t.roster.map(h=>h.id)});
  expect(rotationChoices(t)[2]?.reason).toContain("Shares heroes");
  t.rotationPair=[];
  t.orders.rescue="search";
  expect(rotationAdvice(ix,t).next).toBeUndefined();
});

it("favours a crew that leaves the Blacksmith running and accounts for civilian cover",()=>{
  const t=guild();
  t.buildings.blacksmith=1;
  t.workshops.blacksmith={workers:[t.roster[0]!.id],queue:[{id:"j1",recipe:"iron-bands",done:0}]};
  expect(rotationAdvice(ix,t).next?.slot).toBe(1);
  expect(rotationAdvice(ix,t).rows[0]?.duties.join()).toContain("Blacksmith");
  t.folk.jobs["workshop:blacksmith"]=1;
  const delays=rotationAdvice(ix,t).rows[0]!.duties;
  expect(delays).toEqual([expect.stringMatching(/Blacksmith.*slows without.*day 2 → 3/)]);
  expect(departureRisks(ix,pickParty(ix,t,0))).toContain(delays[0]);
});

it("holds a crew for an imminent siege with the same warning as departure",()=>{
  const t=guild();
  t.dungeon.floors[1]!.population=35;
  t.dungeon.pressure={charge:0,waves:2,pending:{floor:2,siege:true,due:t.dungeon.days,firstEstimate:{day:t.day,strength:25}}};
  const plan=rotationAdvice(ix,t);
  const warning=departureRisks(ix,pickParty(ix,t,0)).find(x=>x.startsWith("Siege"));
  expect(warning).toBeTruthy();
  expect(plan.rows[0]?.blocks).toContain(warning);
  expect(plan.next).toBeUndefined();
});

it("fits two crews of four plus two travelling porters without counting them as replacements",()=>{
  let t=autoStart(ix,newTown(ix,heroNames,4));
  t.gold=2000;
  for(let i=0;i<6;i++){
    const h=makeRecruit(ix,t,heroNames);
    t.recruits.push(h);
    t=i<4?hire(ix,t,h.id):hirePorter(ix,t,h.id);
  }
  expect(t.roster.length).toBe(rosterSize(ix,t));
  t=addParty(ix,t);
  t=addParty(ix,{...t,party:t.roster.slice(4,8).map(h=>h.id),porters:[]});
  expect(reliefPool(ix,t)).toHaveLength(0);
  const out=launch(ix,pickParty(ix,t,0),heroNames);
  expect(out.outings[0]?.heroes).toHaveLength(4);
  expect(out.outings[0]?.porters).toHaveLength(2);
  expect(rotationAdvice(ix,out).rows[0]?.blocks.join()).toContain("expected back day");
});
