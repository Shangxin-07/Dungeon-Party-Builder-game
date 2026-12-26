import {expect,it} from "vitest";
import {heroNames} from "../content";
import {createHero} from "../sim/hero";
import {commandWarnings,partyCommand} from "../sim/leadership";
import {createRng} from "../sim/rng";
import {addParty,autoStart,launch,launchAndWait,newTown,nextCommand,pickParty} from "../sim/town";
import {departureRisks} from "../sim/town/career";
import {coreNews} from "../sim/town/core";
import {opinionOfMaster,negotiate} from "../sim/town/loyalty";
import {reportedCrew,desertionLine} from "../sim/town/rollCall";
import {exportSave,importSave} from "../sim/save";
import {ix} from "./game";
import {coverTerms,crewLine} from "./town/rotation";
import {reportLine,casualties} from "./town/casualties";

const guild=()=>autoStart(ix,newTown(ix,heroNames,4));

function fighter(name:string,stat=10){
  const h=createHero(ix,{id:name,name,classId:"fighter"},createRng(1));
  h.stats={...h.stats,CHA:stat,WIL:stat};
  h.alignment="good";
  h.morale=80;
  return h;
}

it("uses the filed 6/7 leader even when the highest Leadership would exceed command",()=>{
  const t=guild();
  const chosen=fighter("Chosen",17),other=fighter("Other",20);
  other.alignment="evil";
  t.roster=[chosen,other,...Array.from({length:4},(_,i)=>fighter("Hand"+i))];
  t.party=t.roster.map(h=>h.id);
  t.leader=chosen.id;
  const filed=addParty(ix,t,"A"),slot=filed.parties.length-1;
  const picked=pickParty(ix,filed,slot);
  expect(partyCommand(ix,picked.roster).over).toBeGreaterThan(0);
  expect(nextCommand(ix,picked)).toMatchObject({used:6,command:7,over:0});
  expect(crewLine(ix,filed,picked.roster,"filed",filed.parties[slot]!.leader)).not.toContain("over command");
  expect(departureRisks(ix,picked).join(" ")).not.toContain("desert");
  expect(commandWarnings(ix,t.roster,other.id).join(" ")).toContain("Try Chosen");
});

it("explains Bjarne’s risk at 7.5/8 and leaves morale and traits untouched",()=>{
  const t=guild(),lead=fighter("Captain",20);
  lead.alignment="neutral";
  lead.lead={trips:1,points:0,streak:0,traits:[{id:"doubted",left:3,day:1,party:"A"}]};
  const b=fighter("Bjarne");
  b.alignment="evil";
  t.roster=[lead,b,...Array.from({length:4},(_,i)=>fighter("Hand"+i))];
  t.party=t.roster.map(h=>h.id);
  t.leader=lead.id;
  const before=structuredClone(t);
  const text=departureRisks(ix,t).join(" ");
  expect(text).toContain("7.5/8");
  expect(text).toContain("Doubted for 3 more trips");
  expect(text).not.toContain("over command");
  expect(text).toContain("Bjarne 3.8%");
  expect(t).toEqual(before);
});

it("caps individual desertion at 35% per check even with high morale",()=>{
  const lead=fighter("Leader",12);
  const b=fighter("Baird");
  b.alignment="evil";
  const party=[lead,b,...Array.from({length:8},(_,i)=>fighter("Hand"+i))];
  const c=partyCommand(ix,party,lead.id);
  expect(c.over).toBe(5);
  expect(c.desert[b.id]).toBe(.35);
  expect(commandWarnings(ix,party,lead.id).join(" ")).toContain("Baird 35%");
});

it("leads with Baird, counts ten out and preserves the ending after the report rolls off",()=>{
  const t=guild();
  const o=launch(ix,t,heroNames).outings[0]!;
  const trip=launchAndWait(ix,t,heroNames).lastTrip!;
  const b=fighter("Baird");
  const r=trip.result;
  r.party=Array.from({length:9},(_,i)=>fighter("Witness"+i));
  r.outcome="returned";
  r.orders={...r.orders,targetFloor:5,core:true};
  r.core={heart:"hearthstone",day:1,shut:true};
  r.deserters=[{id:b.id,name:b.name,hero:b,home:false,floor:5,room:1,saw:1,left:1,back:1,from:"hearthborn"}];
  expect(reportLine(trip)).toMatch(/^Lost after deserting · Baird .*9 of 10 home.*Hearthstone shut off/);
  coreNews(ix,t,{...o,result:r});
  const saved=importSave(ix,exportSave(t,new Date(0)));
  const ending=saved.endings!.hearthstone!;
  expect(ending.roll).toHaveLength(9);
  expect(desertionLine(ending.attendance!)).toContain("9 of 10 home");
  const partial={...trip,account:{by:"Another",floor:2,room:1}};
  expect(reportedCrew(partial)).toBeUndefined();
  expect(casualties(partial)).toBe("");
  r.deserters[0]!.home=true;
  expect(reportLine(trip)).toContain("returned alone · Baird (floor 5) · 10 of 10 home");
  r.porters=[{id:"p",name:"Porter",home:true}];
  expect(reportedCrew(trip)).toMatchObject({home:11,total:11});
});

it("quotes Ylva’s refusal at the saved depth before making a substitution",()=>{
  const t=guild(),h=t.roster[0]!;
  h.name="Ylva";
  t.party=[];
  t.gold=108;
  opinionOfMaster(t,h.id).score=-5;
  t.orders.targetFloor=5;
  expect(coverTerms(t,h)).toContain("Trust -5 · refuses floor 5 without 135 gold for this trip · short 27 gold");
  expect(t.party).toEqual([]);
  expect(coverTerms({...t,orders:{...t.orders,targetFloor:2}},h)).toBe("Trust -5");
  const paid=negotiate({...t,party:[h.id],gold:135},h.id);
  expect(paid.gold).toBe(0);
  expect(coverTerms(paid,h)).toContain("advance paid");
});
