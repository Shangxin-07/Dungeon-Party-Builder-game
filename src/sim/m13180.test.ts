import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {addNewFloors} from "./dungeon";
import {indexLibrary} from "./library";
import {importSave,exportSave} from "./save";
import {autoStart,hirePorter,launch,launchAndWait,newTown,setGateway,forwardCamp,rest} from "./town";
import {changeFoothold,footholdStatus,welcomeCrew} from "./town/foothold";
import {fatigueCost} from "./fatigue";

const ix=indexLibrary(library);
const fresh=()=>autoStart(ix,newTown(ix,heroNames,4));
function held(way="cleansed"){
  const t=fresh();
  t.dungeon.hearts.hearthstone={reached:1,shut:{day:1,by:"A"}};
  addNewFloors(ix,t.dungeon);
  t.dungeon.stones[5]={stone:"seal-stone-old-delve-"+way,day:1,setting:"shut",strain:0,level:1,damaged:false};
  t.digs[5]={"forward-camp":{level:1}};
  t.gold=2000;
  t.materials={planks:15,"iron-bands":5};
  t.dungeon.floors.forEach(f=>f.population=0);
  return t;
}
const load=(t:ReturnType<typeof fresh>)=>importSave(ix,exportSave(t,new Date(0)));

it("requires the Hearthstone, a secure floor and a completed forward camp",()=>{
  expect(footholdStatus(ix,fresh()).visible).toBe(false);
  expect(()=>changeFoothold(ix,fresh(),"found")).toThrow(/Hearthstone/);
  const t=held();
  delete t.digs[5];
  expect(()=>changeFoothold(ix,t,"found")).toThrow(/forward camp/);
  delete t.dungeon.stones[5];
  expect(()=>changeFoothold(ix,t,"found")).toThrow(/Seal the stairs/);
});

for(const way of ["cleansed","bound"])it("charges once over a "+way+" stone and preserves the independent camp",()=>{
  const t=held(way);
  expect(load(t).foothold).toBeUndefined();
  expect(()=>changeFoothold(ix,{...t,gold:1199},"found")).toThrow(/1 gold/);
  expect(()=>changeFoothold(ix,{...t,materials:{}},"found")).toThrow(/planks/);
  const u=load(changeFoothold(ix,t,"found"));
  expect(t.gold).toBe(2000);
  expect(u.gold).toBe(800);
  expect(u.materials).toEqual({planks:3,"iron-bands":2});
  expect(()=>changeFoothold(ix,u,"found")).toThrow();
  const paused=load(changeFoothold(ix,u,"pause"));
  expect(forwardCamp(ix,paused)).toEqual(forwardCamp(ix,t));
  expect(welcomeCrew(ix,paused,"B",7,20)).toBe(0);
  const v=changeFoothold(ix,paused,"resume");
  expect(v.gold).toBe(u.gold);
  expect(v.materials).toEqual(u.materials);
  expect(footholdStatus(ix,v).active).toBe(true);
});

it("suspends service through breach, an open gate or overpopulation and resumes automatically",()=>{
  let t=changeFoothold(ix,held(),"found");
  t.dungeon.stones[5]!.damaged=true;
  expect(welcomeCrew(ix,t,"B",7,9)).toBe(0);
  t.dungeon.stones[5]!.damaged=false;
  t=setGateway(ix,t,5,"open");
  expect(footholdStatus(ix,t).active).toBe(false);
  t=setGateway(ix,t,5,"trickle");
  const limit=footholdStatus(ix,t).limit;
  t.dungeon.floors[4]!.population=limit+1;
  expect(welcomeCrew(ix,t,"B",7,9)).toBe(0);
  t.dungeon.floors[4]!.population=limit;
  expect(welcomeCrew(ix,t,"A",5,20)).toBe(0);
  expect(welcomeCrew(ix,t,"A",6,0)).toBe(0);
  expect(welcomeCrew(ix,t,"A",6,3)).toBe(3);
  expect(welcomeCrew(ix,t,"B",7,20)).toBe(8);
  expect(load(t).foothold).toMatchObject({visits:2,last:{crew:"B",depth:7,relief:8}});
  expect(t.news.filter(n=>n.text.includes("first lamp"))).toHaveLength(1);
});

it("lets both guilds run the same expedition and applies relief only on return",()=>{
  const t=held();
  t.orders.targetFloor=6;
  const plain=launchAndWait(ix,t,heroNames);
  const served=launchAndWait(ix,changeFoothold(ix,t,"found"),heroNames);
  const trip=served.lastTrip!;
  expect(trip.result.deepestFloor).toBe(6);
  expect(trip.result).toEqual(plain.lastTrip!.result);
  expect(plain.lastTrip!.footholdRelief).toBeUndefined();
  const cost=fatigueCost(ix,trip.result);
  expect(trip.footholdRelief).toBe(Math.min(8,cost.travel+cost.exploration));
  expect(trip.footholdRelief).toBeGreaterThan(0);
  for(const id of t.party)expect(trip.fatigue![id]).toBe(cost.total-trip.footholdRelief!);
  expect(rest(ix,load(served),heroNames).foothold?.visits).toBe(1);
});

it("checks the station on arrival for both heroes and porters across a saved trip",()=>{
  const start=rest(ix,held(),heroNames);
  const t=hirePorter(ix,start,start.recruits.find(h=>h.untrained)!.id);
  const porter=t.porters[0]!;
  expect(porter).toBeTruthy();
  t.orders.targetFloor=6;
  const away=load(launch(ix,changeFoothold(ix,t,"found"),heroNames));
  const finish=(town:typeof away)=>{
    for(let i=0;i<12&&town.outings.length;i++)town=rest(ix,town,heroNames);
    return town.lastTrip!;
  };
  const closed=finish(setGateway(ix,away,5,"open"));
  const active=finish(away);
  expect(closed.footholdRelief).toBeUndefined();
  expect(active.footholdRelief).toBeGreaterThan(0);
  for(const id of [...t.party,porter])
    expect(closed.fatigue![id]!-active.fatigue![id]!).toBe(active.footholdRelief);
});
