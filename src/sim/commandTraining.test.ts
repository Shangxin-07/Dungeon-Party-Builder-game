import { expect, it } from "vitest";
import { heroNames, library } from "../content";
import { indexLibrary } from "./library";
import { commandBreakdown, commandOf, partyCommand } from "./leadership";
import { exportSave, importSave } from "./save";
import { autoStart, launch, launchAndWait, newTown, setLeader } from "./town";
import { commandCourse, trainCommand } from "./town/commandTraining";

const ix = indexLibrary(library);
function fixture(trips: number) {
  const t = autoStart(ix,newTown(ix,heroNames,1),["fighter","scout","mage","fighter"]);
  t.gold=850;
  t.buildings["training-yard"]=2;
  const h=t.roster.find(h=>h.id===t.party[0])!;
  h.lead={trips,points:60,streak:0,traits:[]};
  return {t,h,id:h.id};
}

it.each([[9,8],[10,9],[24,9],[25,10]])("credits %i previous trips without needing a course field", (n,total)=>{
  const {t,id}=fixture(n);
  const loaded=importSave(ix,exportSave(t,new Date(0)));
  expect(commandCourse(ix,loaded,id).rating.total).toBe(total);
});

it("earns practice on a real return and announces the new limit",()=>{
  const {t,id}=fixture(9);
  const back=launchAndWait(ix,setLeader(ix,t,id),heroNames);
  expect(commandCourse(ix,back,id).rating.practice).toBe(1);
  expect(back.news.some(n=>n.text.includes("Practice adds 1 command"))).toBe(true);
});

it("checks eligibility again on purchase and leaves the old state intact",()=>{
  const {t,id,h}=fixture(10);
  const buy=(town:typeof t)=>trainCommand(ix,town,id,"Marching Orders");
  expect(()=>buy({...t,gold:249})).toThrow(/Short of 1 gold/);
  expect(()=>buy({...t,damaged:["training-yard"]})).toThrow(/working Training Yard/);
  expect(()=>buy(launch(ix,t,heroNames))).toThrow(/return fit/);
  expect(()=>buy(fixture(9).t)).toThrow(/Lead 10 trips/);
  const trained=buy(t);
  expect(t.gold).toBe(850);
  expect(h.lead?.courses).toBeUndefined();
  expect(trained.gold).toBe(600);
  expect(()=>trainCommand(ix,trained,id,"Company Drill")).toThrow(/Lead 25 trips/);
  expect(()=>trainCommand(ix,t,id,"Company Drill")).toThrow(/Review/);
});

it("keeps both courses across saves and yard damage and caps the shared perk bonus",()=>{
  const {t,id,h}=fixture(25);
  h.perks=["watch-captain-1","watch-captain-2","rallying-voice","shield-captain"];
  h.lead!.traits.push({id:"inspiring",day:1,party:"A"});
  const one=trainCommand(ix,t,id,"Marching Orders");
  expect(()=>trainCommand(ix,one,id,"Marching Orders")).toThrow(/Review/);
  one.buildings["training-yard"]=1;
  expect(()=>trainCommand(ix,one,id,"Company Drill")).toThrow(/level 2/);
  one.buildings["training-yard"]=2;
  const two=trainCommand(ix,one,id,"Company Drill");
  expect(two.gold).toBe(0);
  expect(two.ledger.find(l=>l.kind==="services")?.amount).toBe(-850);
  two.damaged.push("training-yard");
  const loaded=importSave(ix,exportSave(two,new Date(0)));
  const veteran=loaded.roster.find(h=>h.id===id)!;
  expect(commandBreakdown(ix,veteran)).toMatchObject({base:8,practice:2,courses:2,perk:1,traits:1,total:14});
  expect(()=>trainCommand(ix,loaded,id,"Company Drill")).toThrow(/complete/);
});

it("leads ten with mixed alignments while preserving Doubted and opposing costs",()=>{
  const {t,id}=fixture(25);
  const trained=trainCommand(ix,trainCommand(ix,t,id,"Marching Orders"),id,"Company Drill");
  const lead=trained.roster.find(h=>h.id===id)!;
  lead.alignment="neutral";
  const party=[lead,...Array.from({length:9},(_,i)=>({...lead,id:"other"+i,alignment:i%2?"neutral":"evil"}))];
  expect(partyCommand(ix,party,id)).toMatchObject({used:11.5,command:12,over:0});
  lead.lead!.traits.push({id:"doubted",day:1,party:"A",left:3});
  expect(partyCommand(ix,party,id).over).toBe(0.5);
  expect(commandOf(ix,lead)).toBe(12);
  lead.alignment="good";
  expect(partyCommand(ix,party,id).used).toBe(16);
});
