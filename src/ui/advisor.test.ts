import { describe, expect, it } from "vitest";
import { heroNames, library } from "../content";
import { indexLibrary } from "../sim/library";
import { exportSave, importSave } from "../sim/save";
import { autoStart, haulSale, launch, newTown, rest, type TripReport } from "../sim/town";
import { clerkName, conversations, ledgerFor, note } from "./tutorial/conversations";
import { rollValue } from "../sim/loot";
import { createRng } from "../sim/rng";
import { openClasses } from "../sim/training";
import { coverage, roleOptions, crewLine, rotation, fileRotation, payrollAfter, restDays, joining } from "./town/rotation";
import { pendingSales } from "./town/Debrief";

const ix=indexLibrary(library);
const guild=()=>autoStart(ix,newTown(ix,heroNames,159));
describe("Guild conversations",()=>{
  it("keeps the clerk, journal and dismissals through a new day and export",()=>{
    const t=guild();
    const entry={day:t.day,id:"hello",name:"Edwin",title:"Test",text:"Read me"};
    t.advisor=note(ledgerFor(t),entry,true);
    const copy=importSave(ix,exportSave(rest(ix,t,heroNames),new Date()));
    expect(copy.advisor).toEqual(t.advisor);
    expect(clerkName(copy.advisor!.seed)).toBe(clerkName(t.advisor.seed));
    delete copy.advisor;
    expect(ledgerFor(copy).journal).toEqual([]);
  });
  it("opens with the gate and never spends a game roll on advice",()=>{
    const t=newTown(ix,heroNames,159,{camp:true});
    const snapshot=JSON.stringify(t);
    expect(conversations(ix,t)[0]?.action?.target).toBe("building-gate");
    expect(JSON.stringify(t)).toBe(snapshot);
  });
  it("respects chatter settings, cools requests and thanks a hero after building",()=>{
    const t=guild(), h=t.roster[0]!;
    h.favourite="tavern";
    t.buildings.tavern=0;
    const want=conversations(ix,t).find(m=>m.hero===h && m.priority==="chatter")!;
    expect(want.text).toContain("Tavern");
    expect(conversations(ix,t,false).some(m=>m.id===want.id)).toBe(false);
    t.advisor=note(ledgerFor(t),{...want,name:h.name,day:t.day},true);
    expect(conversations(ix,t).some(m=>m.id===want.id)).toBe(false);
    t.day+=7;
    expect(conversations(ix,t).some(m=>m.id===want.id)).toBe(true);
    t.buildings.tavern=1;
    expect(conversations(ix,t).some(m=>m.id==="thanks-"+want.id)).toBe(true);
  });
  it("keeps urgent messages above chapters and doesn't give absent heroes dialogue",()=>{
    const t=launch(ix,guild(),heroNames);
    t.story[library.story[0]!.id]=1;
    t.day=t.outings[0]!.expected+ix.lib.rescue.overdueDays;
    const lines=conversations(ix,t);
    expect(lines[0]?.priority).toBe("urgent");
    expect(lines.some(m=>m.priority==="story")).toBe(true);
    expect(lines.every(m=>!m.hero || !t.outings[0]!.heroes.includes(m.hero.id))).toBe(true);
  });
  it("keeps unread pages in order and puts a payroll crisis first",()=>{
    const t=guild();
    const [first,second]=library.story;
    t.story[second!.id]=2;
    t.story[first!.id]=1;
    t.gold=0;
    const lines=conversations(ix,t);
    expect(lines[0]?.id).toBe("pay");
    expect(lines.filter(m=>m.id.startsWith("page-")).map(m=>m.title)).toEqual([first!.title,second!.title]);
  });
  it("keeps the first crew on task when sending them now covers the payroll",()=>{
    const t=guild();
    t.guildOpened=t.day;
    t.gold=0;
    const pay=conversations(ix,t).find(m=>m.id==="pay");
    expect(pay?.priority).toBe("guide");
    expect(pay?.text).toContain("0 gold due tonight");
    t.party=[];
    expect(conversations(ix,t)[0]?.priority).toBe("urgent");
  });
  it("reserves unpaid shares before calculating available wages",()=>{
    const t=guild();
    t.roster[0]!.owed=17;
    t.gold=17;
    expect(conversations(ix,t)[0]?.id).toBe("pay");
    t.gold=203;
    expect(conversations(ix,t).find(m=>m.id==="reserve")?.text).toContain("17 in outstanding shares");
  });
  it("shows the first shard until acknowledged and preserves the campaign link",()=>{
    const t=guild();
    t.shards["diggings-bearer"]={found:1};
    const s=conversations(ix,t).find(m=>m.id==="first-shard")!;
    expect(s.action?.fold).toBe("hearthstone");
    t.advisor=note(ledgerFor(t),{...s,name:"Mira",day:1},true);
    t.day=30;
    expect(conversations(ix,t).some(m=>m.id===s.id)).toBe(false);
  });
});
describe("Two crews and early loot",()=>{
  it("checks actual training options and counts multiclass clerics",()=>{
    const t=guild();
    for (const h of t.roster) { h.classes={fighter:1}; h.classId="fighter"; }
    const h=t.roster[0]!;
    h.classes.cleric=1;
    expect(coverage(ix,t).clerics).toBe(1);
    const candidate={...h,untrained:true};
    expect(roleOptions(ix,t,candidate).includes("cleric")).toBe(openClasses(ix,h.stats).includes("cleric"));
    t.roster[1]!.classes.cleric=1;
    expect(roleOptions(ix,t,candidate)).not.toContain("cleric");
  });
  it("limits surface jackpots without changing deeper values or the next roll",()=>{
    const a=createRng(42), b=createRng(42);
    for(let i=0;i<100;i++){
      expect(rollValue(ix.item("gem"),a,1)).toBeLessThanOrEqual(53);
      rollValue(ix.item("gem"),b);
      expect(rollValue(ix.item("gem"),a,2)).toBe(rollValue(ix.item("gem"),b));
      expect(rollValue(ix.item("coins"),a,1)).toBe(rollValue(ix.item("coins"),b));
    }
    expect(a.state()).toBe(b.state());
  });
});
describe("Party rotation and earnings",()=>{
  it("suggests disjoint parties, preserves current orders and never duplicates a saved team",()=>{
    const t=guild();
    const team=t.roster.slice(0,4);
    t.roster=[...team,...team.map(h=>({...h,id:h.id+"b"}))];
    t.orders.targetFloor=4;
    const teams=rotation(ix,t)!;
    expect(teams.map(c=>c.length)).toEqual([4,4]);
    expect(new Set(teams.flat().map(h=>h.id)).size).toBe(8);
    const saved=fileRotation(ix,t,teams);
    expect(saved.party).toEqual(t.party);
    expect(saved.orders.targetFloor).toBe(4);
    expect(saved.parties.slice(-2).every(p=>p.orders.targetFloor===1)).toBe(true);
    expect(fileRotation(ix,saved,teams).parties).toEqual(saved.parties);
    expect(crewLine(ix,t,teams[0]!)).toContain("Rested");
  });
  it("previews morale, recovery time and wages for those left behind",()=>{
    const t=guild(), [a,b]=t.roster;
    a!.alignment="good";b!.alignment="evil";t.party=[a!.id];
    expect(joining(ix,t,b!)?.issue).toBe(true);
    a!.fatigue=82;
    expect(restDays(ix,a!)).toBe(3);
    t.party=t.roster.map(h=>h.id);
    expect(payrollAfter(ix,t)).toBe(0);
  });
  it("counts only this trip's selected sales",()=>{
    const t=guild();
    const item={id:"mine",from:"A",day:1,item:"chainmail",value:60,estimate:60};
    t.haul=[item,{...item,id:"other"}];
    const report={receipts:{pending:["mine"],sales:0}} as TripReport;
    expect(pendingSales(t,report,{})).toBe(haulSale(ix,t,item));
    expect(pendingSales(t,report,{mine:"keep"})).toBe(0);
  });
});
