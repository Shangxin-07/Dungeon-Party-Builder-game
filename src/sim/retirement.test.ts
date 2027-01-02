import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {exportSave,importSave} from "./save";
import {autoStart,newTown,type TownState} from "./town";
import {weeklyEconomy} from "./town/economy";
import {expeditionMentor} from "./town/homecoming";
import {appoint,careerBlock,buyVeteranHome,careerSince,housing,payVeteran,pension,weeklyWage} from "./town/retirement";
import {credit,deferService,dreams,retire,retireAt,retireBlock,roles,savings,settlementDay,veteranGoal} from "./town/settlement";
import {makeHero} from "./town/start";
import {newRecord} from "./town/state";
import {coachReturn,pupils,takePupil} from "./town/succession";
import {claimBrooch,writeWill} from "./town/wills";

const ix=indexLibrary(library);
const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,1),["fighter","mage","cleric","fighter"]);
  t.day=569;t.gold=1000;t.buildings.blacksmith=t.buildings.tavern=1;
  t.afterStone={start:426,finish:468,way:"mended",legacy:"school",entries:[{day:426,text:"Peace"}],
    watches:[],pensions:[],visits:[],secure:0};
  t.land={grants:1,population:5};
  return t;
}

it("retires 21 overdue veterans after every guild appointment is taken, through a save and reload",()=>{
  let t=guild();
  while(t.roster.length<25){
    const h=makeHero(ix,t,heroNames,"fighter");
    t.roster.push(h);t.records[h.id]=newRecord(1);
  }
  for(const h of t.roster)t.records[h.id]!.trips=200;
  const ids=t.roster.map(h=>h.id);
  for(const [i,role] of roles.entries())t=retire(t,ids[i]!,role);
  settlementDay(ix,t);
  const chosen=dreams(t);
  for(const role of roles){
    const goals=t.roster.filter(h=>chosen[h.id]===role).slice(0,6).map(h=>veteranGoal(t,h,role));
    expect(new Set(goals).size).toBe(6);
  }
  for(const id of ids.slice(3,-1)){
    const h=t.roster.find(h=>h.id===id)!;
    expect(retireBlock(t,h,"Blacksmith")).toBe("Post filled");
    expect(retireBlock(t,h)).toBeUndefined();
    const u=retire(t,id);
    expect(t.roster).toContain(h);
    t=u.settlement!.retired.length===7?reload(u):u;
  }
  const result=reload(t);
  const ordinary=result.settlement!.retired.filter(r=>r.role==="At home");
  expect(ordinary).toHaveLength(21);
  for(const first of [0,6,12])expect(new Set(ordinary.slice(first,first+6).map(r=>r.gift)).size).toBe(6);
  expect(result.roster.map(h=>h.id)).toEqual([ids.at(-1)]);
  expect(()=>retire(result,ids.at(-1)!)).toThrow();
  expect(result.memorial).toHaveLength(0);
  expect(result.gold).toBe(1000);
});

it("moves new targets later while preserving prior qualification and never withdrawing an earned retirement",()=>{
  const t=guild(),h=t.roster[0]!,r=t.records[h.id]!;
  const target=retireAt(t,h);
  expect(target).toBeGreaterThanOrEqual(40);
  r.trips=target-1;
  expect(retireAt(deferService(t,h.id,"stop"),h)).toBe(target);
  r.trips=target-20;
  expect(retireBlock(t,h)).toContain("Needs");
  r.retirementPrompt={phase:"ready",day:430};
  expect(retireBlock(t,h)).toBeUndefined();
  settlementDay(ix,t);
  delete r.retirementPrompt;
  h.motivation="glory";
  const u=reload(t);
  expect(retireAt(u,u.roster[0]!)).toBe(target-20);
  u.roster[0]!.owed=3;
  expect(retireBlock(u,u.roster[0]!)).toMatch(/outstanding/);
});

it("matches a handover to the outgoing officer and starts a fresh weekly clock",()=>{
  const t=guild(),a=t.roster[0]!,b=t.roster[1]!;
  t.records[a.id]!.trips=t.records[b.id]!.trips=128;
  credit(t,a,31);
  const u=retire(retire(t,a.id,"Blacksmith"),b.id);
  expect(()=>appoint(u,b.id,"Blacksmith")).toThrow();
  expect(()=>appoint(u,b.id,"Blacksmith","stale")).toThrow();
  u.day+=3;
  let v=reload(appoint(u,b.id,"Blacksmith",a.id));
  expect(v.settlement!.retired.map(r=>r.role)).toEqual(["At home","Blacksmith"]);
  expect(savings(v,a)).toBe(31);
  expect(careerSince(v.settlement!.retired[1]!)).toBe(v.day);
  const bands=v.materials["iron-bands"]??0;
  v.day+=4;settlementDay(ix,v);
  expect(v.materials["iron-bands"]??0).toBe(bands);
  v.day+=3;settlementDay(ix,v);
  expect(v.materials["iron-bands"]).toBeGreaterThan(bands);
  v=reload(appoint(v,b.id,"At home"));
  expect(appoint(v,a.id,"Blacksmith").settlement!.retired[0]!.role).toBe("Blacksmith");
  v.settlement!.retired[1]!.changes![0]!.day=v.day+1;
  expect(()=>reload(v)).toThrow(/retirement/);
});

it("opens school seats, teaches across classes, then records a second pupil without dropping the first",()=>{
  const t=guild(),a=t.roster[0]!,b=t.roster[1]!,c=t.roster[2]!;
  t.records[a.id]!.trips=128;
  a.level=5;
  const retired=retire(t,a.id);
  expect(expeditionMentor(retired,b)).toBeUndefined();
  retired.afterStone!.legacy="cottages";
  expect(()=>appoint(retired,a.id,"School instructor")).toThrow();
  retired.afterStone!.legacy="school";
  const u=takePupil(appoint(retired,a.id,"School instructor"),a.id,b.id);
  const student=u.roster.find(h=>h.id===b.id)!;
  expect(expeditionMentor(u,student)?.id).toBe(a.id);
  const teacher=u.settlement!.retired[0]!;
  expect(teacher.pupil?.lessons).toBe(1);
  coachReturn(ix,u,student);coachReturn(ix,u,student);
  expect(teacher.pupil?.finished).toBe(u.day);
  expect(pupils(u,teacher)).not.toContain(student);
  const v=reload(takePupil(u,a.id,c.id));
  expect(v.settlement!.retired[0]!.alumni?.[0]?.id).toBe(b.id);
  expect(v.settlement!.retired[0]!.pupil?.id).toBe(c.id);
});

it("reconciles civilian earnings, a pension and home instalments without buying more legacy picks",()=>{
  const t=guild(),h=t.roster[0]!;
  t.records[h.id]!.trips=100;
  t.records[h.id]!.ambitions={goals:{home:{started:551,last:553,amount:10}},changes:[]};
  let u=retire(t,h.id,"Tradesperson");
  u.day+=7;settlementDay(ix,u);
  expect(savings(u,h)).toBe(weeklyWage("Tradesperson"));
  expect(()=>buyVeteranHome(u,h.id)).toThrow();
  u=reload(payVeteran(u,h.id));
  expect(u.afterStone?.pensions).toEqual([]);
  expect(housing(u,h.id).cost).toBe(50);
  u=reload(buyVeteranHome(u,h.id));
  expect(weeklyEconomy(u)?.reconciled).toBe(true);
  expect(housing(u,h.id).description).toBe("Own home");
  expect(u.gold).toBe(t.gold-pension);
  expect(savings(u,h)).toBe(pension+weeklyWage("Tradesperson")-50);
  expect(()=>payVeteran(u,h.id)).toThrow();
  expect(()=>buyVeteranHome(u,h.id)).toThrow();
  t.afterStone!.pensions.push(h.id);
  expect(()=>payVeteran(retire(t,h.id),h.id)).toThrow();
});

it("keeps a living benefactor’s brooch unique through civilian work, succession and reload",()=>{
  const t=guild(),a=t.roster[0]!,b=t.roster[1]!,c=t.roster[2]!;
  t.records[a.id]!.trips=120;
  a.legacy={stage:3,sets:{},relic:{day:20,name:"Last shift",trips:30,kills:50}};
  const u=retire(writeWill(t,a.id,b.id,c.id),a.id);
  expect(claimBrooch(u,c.id,a.id,"bequest")).toBe(u);
  const v=reload(appoint(claimBrooch(u,b.id,a.id,"bequest"),a.id,"Advisor"));
  expect(claimBrooch(v,c.id,a.id,"bequest")).toBe(v);
  expect(v.settlement!.retired[0]!.hero.legacy!.relic).toBeUndefined();
  expect(v.roster.filter(h=>h.inherited).map(h=>h.id)).toEqual([b.id]);
});

it("labels ongoing service separately from the veteran’s fixed retirement threshold",()=>{
  const t=guild(),h=t.roster[0]!;
  t.records[h.id]!.trips=88;
  t.settlement={retired:[],wallets:{},called:[],visits:0,qualified:{[h.id]:41}};
  expect(veteranGoal(t,h,"Innkeeper")).toContain("Next service milestone at 123 trips");
  expect(retireAt(t,h)).toBe(41);
  expect(retireBlock(t,h)).toBeUndefined();
});

it("explains which epilogue still blocks the regional post and how far it has progressed",()=>{
  const t=guild(),id=t.roster[0]!.id;
  expect(careerBlock(t,id,"Regional representative")).toBeUndefined();
  delete t.afterStone!.finish;
  t.day=t.afterStone!.start+17;
  expect(careerBlock(t,id,"Regional representative")).toBe("Finish The Long Peace · 17/42 nights");
  t.afterStone!.way="bound";
  expect(careerBlock(t,id,"Regional representative")).toBe("Finish The Kiln watch · 17/42 nights");
});
