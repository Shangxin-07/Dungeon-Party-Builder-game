import {opinionOfMaster,recordService} from "./town/loyalty";
import {bandPower} from "./pressure";
import {townReserve} from "./town/reserves";
import {fieldReturn,decideFind,sites,treatments,type Treatment} from "./town/archaeology";
import {hireRelief,stationNight,stationPlan,stationOrder} from "./town/stationRaid";
import {applyKills} from "./dungeon";
import {ransom,breach,recoverCivilian} from "./town/breach";
import {households} from "./town/safety";
import {contactPlan,reachHome,stationLifeDay,surfaceTie} from "./town/stationLife";
import {homeLimit,settleBelow} from "./town/stationHomes";
import {residentDay} from "./town/residents";
import {availableSupply,shift} from "./town/stationDuties";
import {dispatchJourney,journeyPlan,rescueArrival,setLowerCage} from "./town/cage";
import {checkSignals,sendRelief} from "./town/stationLinks";
import {returnWindow} from "./town/career";
import {quitters,nightfall} from "./town/days";
import {defenceParts} from "./town/read";
import {dailyLimit,keepSupplies} from "./town/stationServices";
import {settleResidents} from "./town/residents";
import {placeResident,folkIdle,jobName} from "./town/folk";
import {holdStairs,stairWatch} from "./town/stationDuties";
import {buyCare,recoveryQuote} from "./town/recovery";
import {availability,facilities,projects,setStationService,stationCare,surfaceAlternative,type Facility} from "./town/stationServices";
import {gearId,stateFor} from "./equipment";
import {healingNights} from "./town/read";
import {nextLoad,scheduleParts,buildStore,freightDay,freightQuote,sendFreight,setLamps,storeStatus} from "./town/freight";
import {setCage,shaftRisk} from "./town/cage";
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

// M13.181–185 · older charters have no freight fields.
function charter(){
  const t=changeFoothold(ix,held(),"found");
  t.gold=8000;
  t.materials={planks:30,"iron-bands":20,"deep-silver":3,glowcap:12};
  return t;
}
it("reserves just the cargo on dispatch and returns the same stock once across reloads",()=>{
  const start=load(charter());
  expect(storeStatus(ix,start)).toMatchObject({used:0,free:8});
  const loadout={planks:3,glowcap:1};
  let t=load(sendFreight(ix,start,"down","hand",loadout));
  expect(start.materials.planks).toBe(30);
  expect(t.materials.planks).toBe(27);
  expect(t.gold).toBe(start.gold);
  expect(storeStatus(ix,t)).toMatchObject({used:0,incoming:4,free:4});
  expect(()=>sendFreight(ix,t,"down","hand",loadout)).toThrow(/on the way/);
  t=rest(ix,t,heroNames);
  expect(t.foothold?.shipment?.daysLeft).toBe(2);
  t=setGateway(ix,t,5,"open");
  freightDay(ix,t);
  expect(t.foothold?.shipment?.daysLeft).toBe(2);
  t=setGateway(ix,load(t),5,"shut");
  freightDay(ix,t);
  freightDay(ix,t);
  freightDay(ix,t);
  expect(t.foothold?.stock).toEqual(loadout);
  t=sendFreight(ix,t,"up","hand",loadout);
  expect(storeStatus(ix,t).used).toBe(0);
  const before=t.materials.planks!;
  t=load(t);
  for(let i=0;i<4;i++)freightDay(ix,t);
  expect(t.materials.planks).toBe(before+3);
  expect(t.foothold?.shipment).toBeUndefined();
});

it("blocks unavailable, invalid, oversized and unfunded loads",()=>{
  const t=charter();
  const invalid:Record<string,number>[]=[{},{glowcap:-1},{planks:1.5},{planks:NaN},{planks:5},{"iron-ore":1},{"deep-silver":4}];
  for(const cargo of invalid)
    expect(()=>sendFreight(ix,t,"down","hand",cargo)).toThrow();
  expect(()=>sendFreight(ix,t,"up","hand",{planks:1})).toThrow();
  expect(()=>sendFreight(ix,t,"down","cage",{planks:1})).toThrow(/Mine Cage/);
  t.buildings["mine-cage"]=3;
  t.gold=0;
  expect(()=>sendFreight(ix,t,"down","cage",{planks:1})).toThrow(/gold/);
  t.gold=100;
  expect(()=>sendFreight(ix,t,"down","cage",{planks:9})).toThrow(/8 spaces/);
  expect(()=>sendFreight(ix,setCage(t,"sealed"),"down","cage",{planks:1})).toThrow(/sealed/);
  t.damaged.push("mine-cage");
  expect(()=>sendFreight(ix,t,"down","cage",{planks:1})).toThrow(/Repair/);
});

it("books one real ride, honours the last winch trip and ends shaft exposure after dispatch night",()=>{
  const t=charter();
  t.buildings["mine-cage"]=3;
  t.cage={trips:9,mode:"operational"};
  const cargo={planks:5,"iron-bands":2};
  expect(freightQuote(ix,t,"down","cage",cargo)).toMatchObject({gold:20,limit:12,days:2});
  let u=sendFreight(ix,t,"down","cage",cargo);
  expect(u.gold).toBe(t.gold-20);
  expect(u.cage?.trips).toBe(10);
  u=setCage(u,"sealed");
  expect(shaftRisk(u)).toBe(1);
  u.day++;
  freightDay(ix,u);
  expect(shaftRisk(u)).toBe(0);
  freightDay(ix,u);
  expect(u.foothold?.stock).toEqual(cargo);
  expect(()=>sendFreight(ix,setCage(u,"operational"),"up","cage",cargo)).toThrow(/service/);
});

it("builds both tiers from delivered supplies, paying once and pausing at a breach",()=>{
  let t=charter();
  t.buildings["mine-cage"]=5;
  const first={planks:5,"iron-bands":2,glowcap:1};
  t=sendFreight(ix,t,"down","cage",first);
  expect(()=>buildStore(ix,t)).toThrow(/Needed below/);
  freightDay(ix,t);
  expect(storeStatus(ix,t).free).toBe(0);
  const before=t.gold;
  t=buildStore(ix,t);
  expect(t.gold).toBe(before-1500);
  expect(storeStatus(ix,t).used).toBe(1);
  expect(()=>buildStore(ix,t)).toThrow(/Already/);
  t.dungeon.stones[5]!.damaged=true;
  freightDay(ix,t);
  expect(t.foothold?.construction?.daysLeft).toBe(4);
  t=load(t);
  t.dungeon.stones[5]!.damaged=false;
  for(let i=0;i<4;i++)freightDay(ix,t);
  expect(storeStatus(ix,t).free).toBe(23);
  t=sendFreight(ix,t,"down","cage",{planks:12,"iron-bands":4});
  freightDay(ix,t);
  t=sendFreight(ix,t,"down","cage",{"iron-bands":1,"deep-silver":2});
  freightDay(ix,t);
  expect(()=>buildStore(ix,{...t,gold:3199})).toThrow(/1 gold/);
  t=buildStore(ix,t);
  for(let i=0;i<7;i++)freightDay(ix,t);
  expect(storeStatus(ix,t).free).toBe(47);
  expect(()=>buildStore(ix,t)).toThrow(/fully upgraded/);
});

it("only spends a glowcap on useful relief and never takes it from town",()=>{
  let t=charter();
  t.foothold!.stock={glowcap:1};
  expect(welcomeCrew(ix,t,"A",7,20)).toBe(8);
  t=load(setLamps(t,true));
  expect(welcomeCrew(ix,t,"B",7,8)).toBe(8);
  expect(t.foothold!.stock!.glowcap).toBe(1);
  expect(welcomeCrew(ix,t,"C",7,20)).toBe(12);
  expect(welcomeCrew(ix,t,"D",7,20)).toBe(8);
  expect(t.materials.glowcap).toBe(12);
});

// M13.186–190 · one construction crew, three optional services.
function fitted(id:Facility){
  const t=charter();
  t.foothold!.storeLevel=1;
  t.foothold!.stock={planks:4,glowcap:4,"iron-bands":4};
  t.foothold!.facilities={[id]:{enabled:true,uses:0}};
  return t;
}

for(const id of facilities)it("constructs "+id+" from local stock, once, with opt-in service",()=>{
  const t=charter(),project=projects[id];
  expect(()=>buildStore(ix,t,id)).toThrow(/dry store/);
  t.foothold!.storeLevel=1;
  expect(()=>buildStore(ix,t,id)).toThrow(/Needed below/);
  t.foothold!.stock={...project.materials};
  let u=load(buildStore(ix,t,id));
  expect(u.gold).toBe(t.gold-project.gold);
  expect(storeStatus(ix,u).used).toBe(0);
  expect(()=>buildStore(ix,u)).toThrow(/Already building/);
  u=changeFoothold(ix,u,"pause");
  freightDay(ix,u);
  expect(u.foothold?.construction?.daysLeft).toBe(project.days);
  u=changeFoothold(ix,u,"resume");
  for(let i=0;i<project.days;i++)freightDay(ix,u);
  expect(availability(u,id)).toBe("Off");
  expect(u.foothold?.storeLevel).toBe(1);
  expect(()=>buildStore(ix,u,id)).toThrow(/Already built/);
  const active=load(setStationService(u,id,true));
  expect(availability(active,id)).toBe("Out of supplies");
  expect(availability(setStationService(active,id,false),id)).toBe("Off");
});

it("keeps a bunk free until it saves a rest night and shares daily capacity across crews",()=>{
  const t=fitted("barracks");
  const [a,b,c]=t.roster;
  a!.fatigue=50;
  b!.fatigue=38;
  c!.fatigue=56;
  expect(stationCare(ix,t,"A",6,[a!])).toEqual([]);
  expect(stationCare(ix,t,"A",5,[b!])).toEqual([]);
  expect(stationCare(ix,t,"A",6,[a!,b!])).toHaveLength(1);
  expect([a!.fatigue,b!.fatigue]).toEqual([50,28]);
  expect(stationCare(ix,t,"B",8,[c!])[0]).toContain("Used today");
  expect(c!.fatigue).toBe(56);
  expect(t.foothold!.facilities!.barracks!.busy).toBe(1);
  const v=load(t);
  expect(availability(v,"barracks")).toBe("Used today");
  v.foothold!.storeLevel=2;
  expect(stationCare(ix,v,"B",8,[v.roster[2]!])).toHaveLength(1);
  expect(v.foothold!.stock!.planks).toBe(2);
  expect(availability(v,"barracks")).toBe("Used today");
  v.day++;
  expect(availability(v,"barracks")).toBe("Ready");
});

it("treats one longest injury at the current healing rate and leaves minor cases to town",()=>{
  const t=fitted("infirmary");
  t.buildings.temple=2;
  t.specialisations={temple:"infirmary"};
  const h=t.roster[0]!,other=t.roster[1]!;
  const id=library.injuries[0]!.id;
  h.injuries=[{id,days:1}];
  expect(stationCare(ix,t,"A",6,[h])).toEqual([]);
  other.injuries=[{id,days:8}];
  const nights=healingNights(ix,t,8);
  expect(stationCare(ix,t,"A",6,[h,other])).toHaveLength(1);
  expect(healingNights(ix,t,other.injuries[0]!.days)).toBe(nights-1);
  expect(h.injuries[0]!.days).toBe(1);
  expect(t.foothold!.stock!.glowcap).toBe(3);
  expect(t.services?.prayer).toBeUndefined();
});

it("repairs only the returning crew’s two worst pieces and respects the surface armoury quote",()=>{
  const t=fitted("workshop");
  t.buildings.blacksmith=2;
  t.specialisations={blacksmith:"armoury"};
  const sword={...stateFor(ix.item("sword")),quality:3,rune:"haste",inscription:"Pit Warden"};
  for(const [i,wear] of [7,11,10,12].entries())t.roster[i]!.equipment.weapon=gearId({...sword,wear});
  const crew=t.roster.slice(0,3);
  t.dungeon.stones[5]!.damaged=true;
  expect(stationCare(ix,t,"A",7,crew)).toEqual([]);
  t.dungeon.stones[5]!.damaged=false;
  expect(stationCare(ix,t,"A",7,crew)[0]).toContain("21 gold");
  expect(t.roster.slice(0,4).map(h=>stateFor(ix.item(h.equipment.weapon!)).wear)).toEqual([7,0,0,12]);
  expect(t.roster[1]!.equipment.weapon).toBe(gearId(sword));
  expect(t.foothold!.stock!["iron-bands"]).toBe(3);
  expect(t.gold).toBe(8000);
  expect(surfaceAlternative(t,"workshop")).toContain("1 gold");
  t.damaged.push("blacksmith");
  expect(surfaceAlternative(t,"workshop")).toContain("2 gold");
});

it("records repairs in the saved debrief without changing the expedition or spending town stock",()=>{
  const t=fitted("workshop");
  const h=t.roster.find(x=>t.party.includes(x.id))!;
  h.equipment.weapon=gearId({...stateFor(ix.item("sword")),wear:9});
  t.orders.targetFloor=6;
  const plain=launchAndWait(ix,setStationService(t,"workshop",false),heroNames);
  const served=load(launchAndWait(ix,t,heroNames));
  expect(served.lastTrip!.result).toEqual(plain.lastTrip!.result);
  expect(served.lastTrip!.stationCare?.[0]).toContain(h.name);
  expect(served.materials).toEqual(plain.materials);
  expect(served.foothold!.stock!["iron-bands"]).toBe(3);
  expect(served.roster.find(x=>x.id===h.id)!.equipment.weapon).toBe("sword");
});

it("counts only genuine unmet demand without changing patients or using surface supplies",()=>{
  const t=fitted("infirmary");
  t.foothold!.stock!.glowcap=0;
  const h=t.roster[0]!;
  expect(stationCare(ix,t,"A",6,[h])).toEqual([]);
  h.injuries=[{id:library.injuries[0]!.id,days:9}];
  expect(stationCare(ix,t,"A",6,[h])[0]).toContain("Out of supplies");
  expect(h.injuries[0]!.days).toBe(9);
  expect(load(t).foothold!.facilities!.infirmary).toMatchObject({uses:0,short:1});
  expect(t.materials.glowcap).toBe(12);
});

it("compares actual upgraded surface care with independent underground recovery",()=>{
  const t=fitted("barracks");
  t.buildings.tavern=2;
  const guest=t.roster[0]!;
  guest.fatigue=38;
  const bath=recoveryQuote(ix,t,"inn");
  expect(bath.changes.find(c=>c.before.id===guest.id)?.after.fatigue).toBe(8);
  expect(surfaceAlternative(t,"barracks")).toContain("−30");
  stationCare(ix,t,"A",6,[guest]);
  expect(guest.fatigue).toBe(28);
  expect(buyCare(ix,t,"inn").gold).toBe(t.gold-bath.price);

  const u=fitted("infirmary");
  u.buildings.temple=1;
  const patient=u.roster[0]!;
  patient.injuries=[{id:library.injuries[0]!.id,days:8}];
  stationCare(ix,u,"A",7,[patient]);
  const after=patient.injuries[0]!.days;
  const treated=buyCare(ix,u,"prayer",patient.id);
  expect(treated.roster[0]!.injuries[0]!.days).toBe(after-2);
  expect(treated.gold).toBe(u.gold-110);
});

// M13.191–195 · named, reversible shifts
function staffed(){
  const t=fitted("barracks");
  t.folk={count:2,food:12,jobs:{}};
  settleResidents(ix,t);
  return t;
}

it("reserves a real settler across closures and reloads without double booking",()=>{
  const t=staffed();
  const [a,b]=t.folk.residents!;
  const u=placeResident(ix,t,a!.hero.id,"station:watch");
  expect(folkIdle(t)).toBe(2);
  expect(folkIdle(u)).toBe(1);
  expect(jobName(ix,"station:watch")).toContain("Stair watch");
  expect(()=>placeResident(ix,u,b!.hero.id,"station:watch")).toThrow();
  expect(()=>placeResident(ix,u,a!.hero.id,"station:barracks")).toThrow();
  expect(()=>placeResident(ix,u,b!.hero.id,"station:workshop")).toThrow();
  const v=load(changeFoothold(ix,u,"pause"));
  expect(stairWatch(ix,v)).toBe(0);
  expect(()=>placeResident(ix,v,b!.hero.id,"station:barracks")).toThrow();
  expect(stairWatch(ix,changeFoothold(ix,v,"resume"))).toBe(2);
  expect(folkIdle(placeResident(ix,v,a!.hero.id))).toBe(2);
});

it("pays only for threatened nights, using the forecast bonus and respecting the reserve",()=>{
  const t=staffed(),r=t.folk.residents![0]!;
  r.lessons={"post:lookout":4};
  const u=keepSupplies(placeResident(ix,t,r.hero.id,"station:watch"),true);
  u.foothold!.stock!.planks=2;
  const bonus=defenceParts(ix,u,new Set()).watch;
  expect(bonus).toBe(3);
  expect(holdStairs(u,30,33,bonus)).toBeUndefined();
  expect(u.foothold!.stock!.planks).toBe(2);
  expect(holdStairs(u,31,33,bonus)).toContain(r.hero.name);
  expect(u.foothold!.stock!.planks).toBe(1);
  expect(stairWatch(ix,load(u))).toBe(0);
  const v=keepSupplies(u,false);
  expect(stairWatch(ix,v)).toBe(3);
  v.dungeon.stones[5]!.damaged=true;
  expect(stairWatch(ix,v)).toBe(0);
});

for(const expert of [false,true])it("charges only non-specialists for the extra shift · expert "+expert,()=>{
  const t=staffed(),r=t.folk.residents![0]!;
  if(expert)r.lessons={"workshop:sawmill":4};
  const u=placeResident(ix,t,r.hero.id,"station:barracks");
  expect(dailyLimit(u,"barracks")).toBe(2);
  const [a,b]=u.roster;
  a!.fatigue=b!.fatigue=38;
  u.foothold!.stock!.planks=expert?1:2;
  stationCare(ix,u,"A",6,[a!]);
  expect(availability(u,"barracks")).toBe("Ready");
  stationCare(ix,u,"B",6,[b!]);
  expect(b!.fatigue).toBe(28);
  expect(u.foothold!.stock!.planks).toBe(0);
  expect(u.foothold!.facilities!.barracks!.saved??0).toBe(Number(expert));
  const v=placeResident(ix,placeResident(ix,u,r.hero.id),r.hero.id,"station:barracks");
  expect(availability(v,"barracks")).toBe("Used today");
  v.day++;
  expect(availability(v,"barracks")).toBe("Out of supplies");
});

it("protects the final supply from lamps and services without stopping normal rest",()=>{
  const t=keepSupplies(setLamps(fitted("infirmary"),true),true);
  t.foothold!.stock!.glowcap=1;
  expect(welcomeCrew(ix,t,"A",6,20)).toBe(8);
  expect(availability(t,"infirmary")).toBe("Last unit reserved");
  expect(t.foothold!.stock!.glowcap).toBe(1);
});

it("uses the forecast stair watch at nightfall and records its actual cost",()=>{
  const t=staffed();
  t.day=101;
  t.dungeon.days=100;
  t.dungeon.floors[1]!.population=30;
  t.dungeon.pressure={charge:8,waves:2,pending:{floor:2,due:100,siege:true}};
  const r=t.folk.residents![0]!;
  const u=placeResident(ix,t,r.hero.id,"station:watch");
  const parts=defenceParts(ix,u,new Set());
  nightfall(ix,u,new Set());
  expect(u.pit.at(-1)?.watch?.parts).toEqual(parts);
  expect(u.foothold!.lastWatch).toEqual({day:101,name:r.hero.name,bonus:2});
  expect(u.foothold!.stock!.planks).toBe(3);
});

function linked(){
  const t=fitted("barracks");
  t.buildings["mine-cage"]=5;
  t.foothold!.signal=true;
  t.foothold!.lowerCage={enabled:true,trips:0};
  t.dungeon.stones[6]={...t.dungeon.stones[5]!};
  t.orders.targetFloor=7;
  return t;
}

it("shares builders, pauses the line and commissions the second cage switched off",()=>{
  const t=fitted("barracks");
  expect(()=>buildStore(ix,t,"lowerCage")).toThrow(/signal line/);
  t.foothold!.stock!["deep-silver"]=1;
  const u=buildStore(ix,t,"signal");
  expect(()=>buildStore(ix,u,"workshop")).toThrow(/Already building/);
  const v=load(changeFoothold(ix,u,"pause"));
  freightDay(ix,v);
  expect(v.foothold!.construction!.daysLeft).toBe(3);
  const w=changeFoothold(ix,v,"resume");
  for(let i=0;i<3;i++)freightDay(ix,w);
  expect(w.foothold!.signal).toBe(true);
  expect(()=>buildStore(ix,w,"lowerCage")).toThrow(/surface cage/);
  w.buildings["mine-cage"]=5;
  w.foothold!.stock={planks:10,"iron-bands":8,"deep-silver":4};
  const built=buildStore(ix,w,"lowerCage");
  for(let i=0;i<8;i++)freightDay(ix,built);
  expect(built.gold).toBe(2850);
  expect(built.foothold!.lowerCage).toEqual({enabled:false,trips:0});
  expect(()=>buildStore(ix,built,"lowerCage")).toThrow(/Already built/);
});

it("books both winches once and matches the route, fare and search clock on launch",()=>{
  const t=linked();
  expect(journeyPlan(ix,t)).toMatchObject({lift:6,cost:72,transfer:true});
  expect(rescueArrival(ix,t,7)).toBe(t.day);
  const u=launch(ix,t,heroNames);
  expect(u.outings[0]!.expected).toBe(returnWindow(ix,t).due);
  expect(u.outings[0]!.result.log.some(e=>e.text.includes("second Mine Cage"))).toBe(true);
  expect(u.gold).toBe(t.gold-72);
  expect(u.cage!.trips).toBe(1);
  expect(load(u).foothold!.lowerCage!.trips).toBe(1);
  expect(t.foothold!.lowerCage!.trips).toBe(0);
});

it("never jumps an open gate or the target, never charges freight a transfer fare",()=>{
  const t=linked();
  t.dungeon.stones[7]={...t.dungeon.stones[6]!};
  expect(journeyPlan(ix,t,9).lift).toBe(7);
  expect(journeyPlan(ix,t,7).lift).toBe(6);
  expect(journeyPlan(ix,t,6).transfer).toBe(false);
  expect(freightQuote(ix,t,"up","cage",{planks:1}).gold).toBe(32);
  t.dungeon.stones[6]!.setting="open";
  expect(journeyPlan(ix,t,9).lift).toBe(5);
  t.dungeon.stones[6]!.setting="trickle";
  expect(journeyPlan(ix,changeFoothold(ix,t,"pause")).lift).toBe(5);
  expect(journeyPlan(ix,setCage(t,"sealed")).lift).toBe(0);
  t.gold=71;
  expect(dispatchJourney(ix,t,7)).toMatchObject({cost:32,lift:5,transfer:false});
  expect(t.foothold!.lowerCage!.trips).toBe(0);
});

it("services the lower winch separately and protects reserved bands",()=>{
  const t=linked();
  t.foothold!.lowerCage!.trips=9;
  dispatchJourney(ix,t,7);
  expect(journeyPlan(ix,t).lift).toBe(5);
  t.foothold!.stock!["iron-bands"]=2;
  expect(()=>setLowerCage(ix,keepSupplies(t,true),"service")).toThrow();
  const u=setLowerCage(ix,t,"service");
  expect(u.cage!.trips).toBe(1);
  expect(u.foothold!.stock!["iron-bands"]).toBe(0);
  expect(journeyPlan(ix,u).lift).toBe(6);
});

it("relays distress once, never reveals a hidden party or changes an active search",()=>{
  const t=linked();
  t.foothold!.stock!.glowcap=2;
  const site={id:"site",floor:7,room:1,day:t.day,items:[],bodies:[],trapped:[{hero:t.roster.pop()!,until:t.day}]};
  for(const extra of [{visitor:"search"},{outing:"hidden"},{unknown:true},{floor:5}]){
    t.sites=[{...site,...extra}];
    checkSignals(ix,t);
    expect(t.foothold!.messages).toBeUndefined();
    expect(()=>sendRelief(ix,t,site.id)).toThrow();
  }
  t.sites=[site];
  checkSignals(ix,t);
  checkSignals(ix,t);
  expect(t.foothold!.messages).toHaveLength(1);
  expect(()=>sendRelief(ix,keepSupplies(t,true),site.id)).toThrow();
  expect(()=>sendRelief(ix,changeFoothold(ix,t,"pause"),site.id)).toThrow();
  const u=load(sendRelief(ix,t,site.id));
  expect(u.sites[0]!.trapped[0]!.until).toBe(t.day+2);
  expect(u.foothold!.stock!.glowcap).toBe(0);
  expect(()=>sendRelief(ix,u,site.id)).toThrow(/already sent/);
});

it("moves a willing specialist exactly once, keeping the duty and freeing a surface bed",()=>{
  const t=staffed(),r=t.folk.residents![0]!;
  t.foothold!.signal=true;
  r.lessons={"workshop:sawmill":4};
  const u=placeResident(ix,t,r.hero.id,"station:barracks");
  expect(()=>settleBelow(ix,u,"barracks",r.hero.id)).toThrow(/shift/);
  residentDay(ix,u);
  expect(()=>settleBelow(ix,keepSupplies(u,true),"barracks",r.hero.id)).toThrow(/spare/);
  const v=load(settleBelow(ix,u,"barracks",r.hero.id));
  expect(v.gold).toBe(u.gold-650);
  expect(v.foothold!.stock).toMatchObject({planks:0,glowcap:2});
  expect(v.folk.count).toBe(1);
  expect(v.folk.jobs).toEqual({});
  expect(shift(v,"barracks").expert).toBe(true);
  expect(dailyLimit(v,"barracks")).toBe(2);
  expect(()=>placeResident(ix,v,v.folk.residents![0]!.hero.id,"station:barracks")).toThrow();
  expect(()=>settleBelow(ix,v,"barracks",r.hero.id)).toThrow();
  expect(shift(v,"barracks").worker?.hero.name).toBe(r.hero.name);
  v.folk.count++;
  settleResidents(ix,v);
  expect(v.folk.residents!.some(x=>x.hero.id===r.hero.id||x.hero.name===r.hero.name)).toBe(false);
});

it("counts only active visits and gates further settlement by renown",()=>{
  const t=staffed(),[a,b]=t.folk.residents!;
  t.foothold!.signal=true;
  const u=placeResident(ix,placeResident(ix,t,a!.hero.id,"station:watch"),b!.hero.id,"station:barracks");
  u.foothold!.paused=true;
  residentDay(ix,u);
  u.foothold!.paused=false;
  for(let i=0;i<2;i++){u.day++;residentDay(ix,u);}
  expect(()=>settleBelow(ix,u,"watch",a!.hero.id)).toThrow(/shift/);
  u.day++;
  residentDay(ix,u);
  const v=settleBelow(ix,u,"watch",a!.hero.id);
  v.foothold!.stock!.planks=5;
  expect(()=>settleBelow(ix,v,"barracks",b!.hero.id)).toThrow(/120 renown/);
  expect([0,120,200,300].map(renown=>homeLimit({...t,renown}))).toEqual([1,2,3,4]);
  v.renown=120;
  const w=settleBelow(ix,v,"barracks",b!.hero.id);
  w.renown=0;
  expect(stairWatch(ix,w)).toBe(2);
  expect(w.folk.count).toBe(0);
  expect(stairWatch(ix,changeFoothold(ix,w,"pause"))).toBe(0);
  expect(shift(load(w),"barracks").worker?.hero.id).toBe(b!.hero.id);
});

// M13.206–210 · permanent residents, family contacts and separation
function settled(pair=false){
  let t=staffed();
  t.foothold!.signal=true;
  t.foothold!.stock={planks:10,glowcap:5};
  t.renown=120;
  const [first,second]=t.folk.residents!;
  first!.hero.backstory="temple-orphan";
  for(const [r,id] of [[first!,"watch"],[second!,"barracks"]] as const){
    r.hero.morale=60;
    r.serviceShifts={["station:"+id]:3};
  }
  t=settleBelow(ix,placeResident(ix,t,first!.hero.id,"station:watch"),"watch",first!.hero.id);
  if(pair)t=settleBelow(ix,placeResident(ix,t,second!.hero.id,"station:barracks"),"barracks",second!.hero.id);
  return t;
}
const watchHome=(t:ReturnType<typeof settled>)=>t.foothold!.homes!.watch!;
function nights(t:ReturnType<typeof settled>,n:number){
  for(let i=0;i<n;i++){t.day++;stationLifeDay(ix,t);}
}

it("upgrades old homes once with a named, compatible contact and a fresh grace period",()=>{
  const t=settled(),home=watchHome(t);
  delete home.life;
  t.families=t.families!.filter(f=>!f.members.includes(home.resident.hero.id));
  delete t.people![home.resident.hero.id+"/surface"];
  t.day+=120;
  const v=load(t),p=surfaceTie(v,watchHome(v)).person!;
  expect(p.role).toBe("temple guardian");
  expect(p.life?.home).toBeTruthy();
  expect(surfaceTie(load(v),watchHome(v)).person).toEqual(p);
  nights(v,13);
  expect(watchHome(v).resident.hero.morale).toBe(60);
  nights(v,1);
  const after=watchHome(v).resident.hero.morale;
  expect(after).toBeLessThan(60);
  stationLifeDay(ix,v);
  expect(watchHome(v).resident.hero.morale).toBe(after);
});

it("pauses replies through closures and continues the same household story after reload",()=>{
  const t=settled(),v=reachHome(ix,t,"watch","letter");
  expect(watchHome(t).life?.posted).toBeUndefined();
  nights(v,1);
  const shut=changeFoothold(ix,v,"pause");
  nights(shut,2);
  expect(watchHome(shut).resident.hero.morale).toBe(60);
  nights(shut,1);
  expect(watchHome(shut).resident.hero.morale).toBeLessThan(60);
  expect(watchHome(shut).life?.replyIn).toBe(1);
  expect(()=>reachHome(ix,shut,"watch","visit")).toThrow();
  const w=changeFoothold(ix,load(shut),"resume");
  nights(w,1);
  expect(watchHome(w).life!.memories[0]!.text).toContain("brass bell");
  expect(()=>reachHome(ix,w,"watch","visit")).toThrow();
  nights(w,2);
  const u=reachHome(ix,w,"watch","letter");
  nights(u,2);
  expect(watchHome(u).life!.memories[0]!.text).toContain("missing tongue");
  expect(watchHome(u).life!.isolated).toBe(0);
});

it("softens isolation with company, bounds the log and keeps unstaffed services open",()=>{
  const alone=settled(),both=settled(true);
  nights(alone,28);nights(both,28);
  expect(watchHome(alone).resident.hero.morale).toBeLessThan(watchHome(both).resident.hero.morale);
  nights(both,300);
  expect(watchHome(both).life!.memories).toHaveLength(6);
  expect(stairWatch(ix,both)).toBe(0);
  expect(dailyLimit(both,"barracks")).toBe(1);
  expect(availability(both,"barracks")).toBe("Ready");
  expect(both.foothold!.homes!.barracks).toBeDefined();
});

it("shows the actual cost of a day upstairs and restores the job on return",()=>{
  const t=settled(true);
  const strength=stairWatch(ix,t);
  expect(strength).toBe(2);
  const u=load(reachHome(ix,t,"watch","visit"));
  expect(u.gold).toBe(t.gold-40);
  expect(stairWatch(ix,u)).toBe(0);
  expect(defenceParts(ix,u,new Set(),u.dungeon.days+1).watch).toBe(strength);
  expect(watchHome(u).resident.hero.morale).toBe(78);
  expect(()=>reachHome(ix,u,"watch","letter")).toThrow();
  expect(()=>reachHome(ix,{...u,gold:39},"barracks","visit")).toThrow();
  nights(u,1);
  expect(stairWatch(ix,u)).toBe(strength);
  const b=u.foothold!.homes!.barracks!;
  b.resident.hero.morale=25;
  expect(dailyLimit(u,"barracks")).toBe(1);
  const w=reachHome(ix,u,"barracks","visit");
  expect(dailyLimit(w,"barracks")).toBe(1);
  nights(w,1);
  expect(dailyLimit(w,"barracks")).toBe(2);
});

it("cancels mail on a real abduction and recognises the same person after rescue",()=>{
  const t=reachHome(ix,settled(),"watch","letter"),h=watchHome(t);
  const p=surfaceTie(t,h).person!;
  t.homes![p.life!.home]!.local=true;
  const group=households(t).find(g=>g.home===p.life!.home)!;
  breach(t,{day:t.day,gap:12,reached:[group],exposed:1,protectedCount:0},"overrun");
  nights(t,2);
  expect(h.life!.replyIn).toBeUndefined();
  expect(h.life!.letters).toBe(0);
  expect(surfaceTie(t,h).status).toBe("missing");
  recoverCivilian(t,{left:t.day,name:"B",result:{outcome:"returned",floorKills:{1:1},orders:{...t.orders,targetFloor:1}}});
  nights(t,1);
  expect(h.life!.memories[0]!.text).toContain(p.name+" is safe");
  p.absence={state:"deceased",day:t.day};
  nights(t,5);
  expect(h.life!.memories.filter(m=>m.text.includes("died"))).toHaveLength(1);
  expect(contactPlan(ix,t,h).letter).toContain("No reply");
  expect(reachHome(ix,t,"watch","visit").foothold!.messages![0]!.text).toContain("guild kept a seat");
});

function threatened(){
  const t=settled();
  t.day=250;
  t.dungeon.days=249;
  t.dungeon.floors[4]!.population=20;
  stationNight(ix,t);
  expect(t.foothold!.raid).toMatchObject({floor:5,due:253,strength:8});
  return t;
}

it("warns only on neglected approaches, even late, and calls off a stopped column",()=>{
  const t=settled();
  t.day=410;
  t.dungeon.days=409;
  t.dungeon.floors[5]!.population=22;
  stationNight(ix,t);
  expect(t.foothold!.raid).toBeUndefined();
  t.dungeon.stones[5]!.damaged=true;
  stationNight(ix,t);
  expect(t.foothold!.raid?.floor).toBe(6);
  t.dungeon.stones[5]!.damaged=false;
  stationNight(ix,t);
  expect(t.foothold!.raid).toBeUndefined();
  const u=threatened();
  u.dungeon=applyKills(u.dungeon,{5:3});
  expect(stationPlan(ix,u).attack).toBe(0);
  stationNight(ix,u);
  expect(u.foothold!.raid).toBeUndefined();
  expect(u.foothold!.cut).toBeUndefined();
});

it("honours the local forecast, cancels double spending and protects reserved supplies",()=>{
  const t=threatened();
  const f=t.foothold!;
  f.keepLast=true;
  f.stock!.planks=2;
  expect(()=>stationOrder(ix,t,"brace")).toThrow(/spare/);
  f.stock!.planks=3;
  const u=load(stationOrder(ix,t,"brace"));
  expect(u.foothold!.stock!.planks).toBe(1);
  expect(()=>stationOrder(ix,u,"brace")).toThrow();
  expect(stationPlan(ix,u).defence).toBeGreaterThanOrEqual(8);
  u.day=253;
  nightfall(ix,u,new Set());
  expect(u.foothold!.incident!.text).toContain("landing held");
  expect(u.foothold!.raid).toBeUndefined();
});

it("halts freight and requires a real escort for stranded residents after reload",()=>{
  const t=threatened();
  const name=t.foothold!.homes!.watch!.resident.hero.name;
  t.day=253;
  stationNight(ix,t);
  t.dungeon.floors[4]!.population=0;
  const u=load(t);
  expect(u.foothold!.stranded).toEqual([t.foothold!.homes!.watch!.resident.hero.id]);
  expect(()=>stationOrder(ix,u,"repair")).toThrow(/Rescue/);
  expect(()=>stationOrder(ix,u,"evacuate")).toThrow(/escort/);
  u.foothold!.shipment={direction:"down",cargo:{planks:1},route:"hand",daysLeft:2};
  freightDay(ix,u);
  expect(u.foothold!.shipment.daysLeft).toBe(2);
  u.orders.targetFloor=5;
  const v=launchAndWait(ix,u,heroNames);
  expect(v.foothold!.evacuated).toBe(true);
  expect(v.foothold!.incident!.text).toContain(name);
  expect(v.foothold!.cut).toBeUndefined();
  expect(v.foothold!.shipment!.daysLeft).toBe(2);
  v.dungeon.floors[4]!.population=0;
  const w=stationOrder(ix,v,"return");
  freightDay(ix,w);
  expect(w.foothold!.shipment!.daysLeft).toBe(1);
});

it("evacuates before the raid without losing a home or accumulating separation",()=>{
  const u=stationOrder(ix,threatened(),"evacuate");
  expect(()=>stationOrder(ix,u,"return")).toThrow(/raid/);
  u.day=253;
  stationNight(ix,u);
  expect(u.foothold!.stranded).toBeUndefined();
  expect(u.foothold!.cut).toBe(true);
  u.materials={planks:2,"iron-bands":1};
  const v=stationOrder(ix,u,"repair");
  expect(v.materials).toEqual({});
  expect(()=>stationOrder(ix,v,"repair")).toThrow();
  nights(v,30);
  expect(v.foothold!.homes!.watch!.resident.hero.morale).toBe(60);
  v.dungeon.floors[4]!.population=0;
  expect(shift(stationOrder(ix,v,"return"),"watch").onDuty).toBe(true);
});

it("credits a real room on the ordered floor, even without a charter",()=>{
  const t=held();
  t.orders.targetFloor=6;
  const u=load(launchAndWait(ix,t,heroNames));
  const f=u.excavations![6]!;
  expect(Object.keys(u.excavations!)).toEqual(["6"]);
  expect(u.lastTrip!.fieldFind).toEqual({floor:6,followup:false});
  expect(u.lastTrip!.result.log.some(e=>e.kind==="room"&&e.floor===6&&e.room===f.room)).toBe(true);
  expect(u.records[f.id]!.diary!.some(e=>e.words.includes(f.words))).toBe(true);
  const v=load(decideFind(u,6,"mend"));
  expect(f.decision).toBeUndefined();
  expect(()=>decideFind(v,6,"leave")).toThrow();
  const w=launchAndWait(ix,v,heroNames);
  expect(w.lastTrip!.fieldFind).toEqual({floor:6,followup:true});
  expect(w.excavations![6]!.later?.id).toBe(f.id);
});

it("requires exploration, a successful return and a new departure after the decision",()=>{
  const t=held();
  t.orders.targetFloor=6;
  const r=launchAndWait(ix,t,heroNames).lastTrip!.result;
  for(const trip of [{...r,log:[]},{...r,outcome:"retreated" as const},
    {...r,orders:{...r.orders,rescue:"lost"}},{...r,log:r.log.filter(e=>e.floor!==6)}]){
    expect(fieldReturn(t,trip,"A",1,t.roster)).toBeUndefined();
  }
  expect(t.excavations).toBeUndefined();
  fieldReturn(t,r,"A",1,t.roster);
  expect(fieldReturn(t,r,"B",1,t.roster)).toBeUndefined();
  const f=t.excavations![6]!;
  const away=launch(ix,t,heroNames);
  expect(()=>decideFind(away,6,"show")).toThrow(/return/);
  t.roster=t.roster.filter(h=>h.id!==f.id);
  expect(()=>decideFind(t,6,"keep")).toThrow(/finder/);
  const u=decideFind(t,6,"show");
  expect(fieldReturn(u,r,"B",u.day-1,u.roster)).toBeUndefined();
  expect(fieldReturn(u,r,"B",u.day,u.roster)?.followup).toBe(true);
  expect(u.excavations![6]!.later?.id).not.toBe(f.id);
  expect(fieldReturn(u,r,"C",u.day,u.roster)).toBeUndefined();
});

it("keeps all six accounts distinct across alignments and choices",()=>{
  const t=held();
  t.orders.targetFloor=6;
  const r=launchAndWait(ix,t,heroNames).lastTrip!.result;
  const lines=new Set<string>();
  for(const [key,site] of Object.entries(sites)){
    const floor=Number(key);
    const trip={...r,orders:{...r.orders,targetFloor:floor},log:r.log.map(e=>({...e,floor}))};
    for(const alignment of ["good","neutral","evil"] as const){
      const hero={...t.roster[0]!,alignment};
      const u=structuredClone(t);
      fieldReturn(u,trip,"A",1,[hero]);
      const f=u.excavations![floor]!;
      for(const choice of Object.keys(treatments) as Treatment[]){
        const v=decideFind(u,floor,choice);
        fieldReturn(v,trip,"B",v.day,[hero]);
        const line=v.records[hero.id]!.diary![0]!.words;
        expect(line).toContain(site.returns[choice]);
        lines.add(f.words+line);
      }
    }
  }
  expect(lines.size).toBe(90);
});

it("keeps the final seal and heart supplies out of automatic freight",()=>{
  const t=changeFoothold(ix,held(),"found");
  t.dungeon.hearts.coalstone={reached:1,shut:{day:1,by:"A"}};
  addNewFloors(ix,t.dungeon);
  const keep=townReserve(ix,t).glowcap!;
  expect(keep).toBeGreaterThanOrEqual(18);
  t.materials.glowcap=keep+1;
  expect(nextLoad(ix,t,"hand",{glowcap:4})).toEqual({glowcap:1});
  t.supplyPolicy={mode:"free",town:{},below:{}};
  expect(nextLoad(ix,t,"hand",{glowcap:4})).toEqual({glowcap:4});
});

it("resumes a scheduled project across saves and protects delivered parts from services",()=>{
  const t=changeFoothold(ix,held(),"found");
  t.materials["iron-bands"]=100;
  t.materials.planks=15;
  const plan=scheduleParts(ix,t,"hand");
  expect(plan.foothold?.shipment?.cargo.planks).toBe(4);
  const v=load(plan);
  for(let i=0;i<6;i++)freightDay(ix,v);
  expect(v.foothold?.delivery).toBeUndefined();
  expect(v.foothold?.stock?.planks).toBe(5);
  expect(availableSupply(v,"planks")).toBe(0);
  expect(v.materials.planks).toBe(10);
});

it("buys a time-limited landing watch without stacking contracts",()=>{
  const t=changeFoothold(ix,held(),"found");
  t.foothold!.storeLevel=1;
  const v=hireRelief(ix,t);
  expect(stationPlan(ix,v).defence).toBe(stationPlan(ix,t).defence+3);
  expect(()=>hireRelief(ix,v)).toThrow();
  v.day+=14;
  expect(stationPlan(ix,v).relief).toBe(0);
});

it("grows late sieges without invalidating an announced date or a successful patrol",()=>{
  const d=fresh().dungeon;
  d.days=150;
  const f=d.floors[0]!;
  f.population=40;
  const siege=(due:number)=>bandPower(d,{floor:1,due,siege:true});
  const early=siege(151),late=siege(400);
  expect(late).toBeGreaterThan(early);
  d.days=399;
  expect(siege(400)).toBe(late);
  f.lastCull=399;
  expect(siege(400)).toBeLessThan(late);
});

it("gives a hero on notice time to rebuild trust before quitting",()=>{
  const t=fresh(),h=t.roster[0]!;
  const m=opinionOfMaster(t,h.id);
  m.score=-15;
  quitters(ix,t);
  expect(m.leavingOn).toBe(t.day+14);
  recordService(t,h.id,true,2);
  expect(m.leavingOn).toBeUndefined();
  t.day+=14;
  expect(quitters(ix,t)).not.toContain(h.name);
});

it("can bring the same missing relative home by ransom only once after a month",()=>{
  const t=settled(),p=surfaceTie(t,watchHome(t)).person!;
  t.homes![p.life!.home]!.local=true;
  const group=households(t).find(g=>g.home===p.life!.home)!;
  breach(t,{day:t.day,gap:12,reached:[group],exposed:1,protectedCount:0},"overrun");
  t.gold=1200;
  expect(ransom(t)).toBe(t);
  t.day+=30;
  const v=ransom(t);
  expect(v.gold).toBe(600);
  expect(surfaceTie(v,watchHome(v)).status).not.toBe("missing");
  expect(ransom(v)).toBe(v);
});

import {deliveryWait} from "./town/freight";
import {maxHp} from "./town/read";

it("identifies protected bands and resumes when the reserve is released",()=>{
  const t=charter();
  t.supplyPolicy={mode:"custom",town:{"iron-bands":20},below:{}};
  const u=scheduleParts(ix,t,"hand");
  for(let i=0;i<3;i++)freightDay(ix,u);
  expect(deliveryWait(ix,u)).toMatch(/iron bands.*20 protected/i);
  u.supplyPolicy!.mode="free";
  freightDay(ix,u);
  expect(u.foothold?.shipment?.cargo["iron-bands"]).toBe(2);
});

it("saves a glowcap for the infirmary and treats significant wounds without wasting supplies",()=>{
  const t=setLamps(fitted("infirmary"),true),h=t.roster[0]!;
  t.foothold!.stock!.glowcap=1;
  expect(welcomeCrew(ix,t,"Crew",8,30)).toBe(8);
  h.hp=maxHp(ix,h)-1;
  expect(stationCare(ix,t,"Crew",8,[h])).toEqual([]);
  h.hp=10;
  expect(stationCare(ix,t,"Crew",8,[h])[0]).toContain("HP");
  expect(h.hp).toBe(maxHp(ix,h));
  expect(t.foothold!.stock!.glowcap).toBe(0);
});

import {orderPlan,runNow} from "./town/delegation";
import {freightBatches,nextDeparture,waitingDays,raiseFreightTarget} from "./town/freightPlan";
import {queueBatch,workshopDay} from "./town/workshops";

it("accounts for protected stock and queued jobs, then dispatches after winch service",()=>{
  let t=charter();
  t.buildings.blacksmith=1;
  t.buildings["mine-cage"]=5;
  t.cage={mode:"operational",trips:10};
  t.materials["iron-ore"]=10;
  t.supplyPolicy={mode:"custom",town:{"iron-bands":21},below:{}};
  t=scheduleParts(ix,t,"cage");
  expect(freightBatches(ix,t)[0]).toMatchObject({gap:3,queued:0,count:2,output:4});
  t=queueBatch(ix,t,"blacksmith","iron-bands",1);
  expect(freightBatches(ix,t)[0]).toMatchObject({gap:3,queued:2,count:1});
  t=queueBatch(ix,t,"blacksmith","iron-bands",1);
  expect(freightBatches(ix,t)[0]?.count).toBe(0);
  t.day+=7;
  t=load(t);
  expect(waitingDays(t)).toBe(7);
  expect(nextDeparture(ix,t)).toBeUndefined();
  t=setCage(t,"service");
  t.workshops.blacksmith!.workers=[t.roster[0]!.id];
  const snapshot=JSON.stringify(t);
  const eta=nextDeparture(ix,t);
  expect(JSON.stringify(t)).toBe(snapshot);
  expect(eta).toBeGreaterThan(t.day);
  for(let i=0;i<10&&!t.foothold!.shipment;i++){
    t.day++;
    workshopDay(ix,t,new Set());
    freightDay(ix,t);
  }
  expect(t.day).toBe(eta);
  expect(t.foothold!.shipment?.cargo["iron-bands"]).toBe(2);
  expect(t.materials["iron-bands"]).toBe(22);
  expect(waitingDays(t)).toBe(0);
});

it("starts an old schedule's clock on load progress and resets it between loads",()=>{
  let t=charter();
  t.supplyPolicy={mode:"custom",town:{"iron-bands":20},below:{}};
  t=scheduleParts(ix,t,"hand");
  delete t.foothold!.delivery!.waitingSince;
  t.day+=30;
  expect(waitingDays(t)).toBe(0);
  for(let i=0;i<3;i++){t.day++;freightDay(ix,t)}
  expect(waitingDays(t)).toBe(0);
  t.day++;freightDay(ix,t);
  expect(waitingDays(t)).toBe(1);
});

it("keeps hand freight on its quoted clock and checks weather again for the next scheduled load",()=>{
  const t=charter();
  t.day=6;
  t.supplyPolicy={mode:"free",town:{},below:{}};
  const cargo={planks:4};
  expect(freightQuote(ix,t,"down","hand",cargo)).toMatchObject({days:2,gold:0});
  const u=load(scheduleParts(ix,t,"hand"));
  expect(u.foothold!.shipment!.daysLeft).toBe(2);
  u.day++;
  expect(freightQuote(ix,u,"down","hand",cargo).days).toBe(4);
  freightDay(ix,u);
  expect(u.foothold!.shipment!.daysLeft).toBe(1);
  u.day++;
  freightDay(ix,u);
  expect(u.foothold!.stock!.planks).toBe(4);
  expect(u.foothold!.shipment!.daysLeft).toBe(4);
  expect(u.news.some(n=>n.text.includes("Blizzard")&&n.text.includes("Due day 12"))).toBe(true);
});

it("quotes and charges one discounted cage freight booking and honours the Lantern Relay",()=>{
  const t=charter();
  t.buildings["mine-cage"]=5;
  t.day=152;
  const cargo={planks:1};
  expect(freightQuote(ix,t,"down","cage",cargo)).toMatchObject({days:1,gold:30});
  const u=sendFreight(ix,t,"down","cage",cargo);
  expect(u.gold).toBe(t.gold-30);
  expect(u.cage?.trips).toBe(1);
  t.day=335;
  const q=freightQuote(ix,t,"down","hand",cargo);
  expect(q.note).toContain("Lantern Relay");
  expect(sendFreight(ix,t,"down","hand",cargo).foothold!.shipment!.daysLeft).toBe(2);
});

it("warns once as the landing approaches suspension, then reports an actual closure separately",()=>{
  let t=setGateway(ix,changeFoothold(ix,held(),"found"),5,"trickle");
  t.dungeon.floors[4]!.population=37;
  t.dungeon.floors[5]!.population=15;
  expect(footholdStatus(ix,t).warning).toBeUndefined();
  t=rest(ix,t,heroNames);
  expect(footholdStatus(ix,t)).toMatchObject({active:true,population:40,limit:48});
  const warning=footholdStatus(ix,t).warning!;
  expect(warning).toMatch(/40 monsters.*above 48/);
  expect(t.news).toContainEqual({day:t.day,text:warning,tone:"bad"});
  expect(footholdStatus(ix,changeFoothold(ix,t,"pause")).warning).toBeUndefined();
  for(let i=0;i<2;i++)t=rest(ix,t,heroNames);
  expect(t.news.filter(n=>n.text.includes("Hunt now"))).toHaveLength(1);
  t=rest(ix,t,heroNames);
  expect(footholdStatus(ix,t)).toMatchObject({active:false,population:49});
  expect(footholdStatus(ix,t).warning).toBeUndefined();
  expect(t.news.at(-1)?.text).toMatch(/suspended.*48/);
});

it("records a resident resting due to low morale as a routine notice",()=>{
  const t=settled();
  watchHome(t).resident.hero.morale=35;
  nights(t,14);
  expect(shift(t,"watch").off).toBe("Resting");
  expect(load(t).news.find(n=>n.text.includes("resting on floor 5"))).toMatchObject({routine:"reminder",tone:"bad"});
});

function blockedFreight(){
  const t=charter();
  t.supplyPolicy={mode:"custom",town:{"iron-bands":38},below:{}};
  t.materials["iron-bands"]=38;
  t.materials["iron-ore"]=4;
  t.buildings.blacksmith=1;
  t.workshops.blacksmith={workers:[t.roster[0]!.id],queue:[]};
  t.delegation={wear:0,reserve:500,weekLimit:0,targets:{},production:{
    blacksmith:{recipe:"iron-bands",target:12},sawmill:{recipe:"planks",target:6},
  }};
  const scheduled=scheduleParts(ix,t,"hand");
  // Let the first four planks reach the station. The next load needs bands.
  for(let i=scheduled.foothold!.shipment!.daysLeft;i>0;i--)freightDay(ix,scheduled);
  return scheduled;
}

it("raises only the conflicting standing target and keeps the 38 protected bands in town",()=>{
  const t=blockedFreight();
  expect(freightBatches(ix,t)[0]?.conflict).toEqual({current:12,target:40,adjustable:true});
  const next=load(raiseFreightTarget(ix,t,"iron-bands"));
  expect(t.delegation?.production?.blacksmith?.target).toBe(12);
  expect(next.delegation).toMatchObject({reserve:500,weekLimit:0,production:{sawmill:{target:6},blacksmith:{target:40}}});
  expect(next.gold).toBe(t.gold);
  expect(next.materials).toEqual(t.materials);
  expect(freightBatches(ix,next)[0]?.conflict).toBeUndefined();
  const work=runNow(ix,next);
  for(let i=0;i<4&&!work.foothold!.shipment;i++){
    workshopDay(ix,work,new Set());
    freightDay(ix,work);
  }
  expect(work.materials["iron-bands"]).toBe(38);
  expect(work.foothold?.shipment?.cargo["iron-bands"]).toBe(2);
});

it("keeps automatic holds, identifies a stalled bench and never replaces an unrelated order",()=>{
  const t=blockedFreight();
  t.delegation!.paused=true;
  t.workshops.blacksmith!.workers=[];
  const u=raiseFreightTarget(ix,t,"iron-bands");
  expect(u.delegation?.paused).toBe(true);
  const plan=orderPlan(ix,u,{...u.delegation!,paused:false});
  expect(plan.production.find(p=>p.id==="blacksmith")).toMatchObject({reason:"Needs a worker",stalled:true});
  t.delegation!.production!.blacksmith!.recipe="iron-sword";
  expect(()=>raiseFreightTarget(ix,t,"iron-bands")).toThrow();
});

it("avoids redundant raises and impossible targets",()=>{
  const t=blockedFreight();
  const covered=queueBatch(ix,t,"blacksmith","iron-bands",1);
  expect(freightBatches(ix,covered)[0]?.conflict).toBeUndefined();
  expect(()=>raiseFreightTarget(ix,covered,"iron-bands")).toThrow();
  t.supplyPolicy!.town={"iron-bands":99};
  expect(freightBatches(ix,t)[0]?.conflict?.adjustable).toBe(false);
  expect(()=>raiseFreightTarget(ix,t,"iron-bands")).toThrow();
});
