import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {PartyPanel} from "../ui/town/Party";
import {tales} from "./town/stories";
import {expect,it} from "vitest";
import {library,heroNames} from "../content";
import {campaignNames} from "../content/names";
import {indexLibrary} from "./library";
import {autoStart,newTown,addParty,launch,rest,type TownState} from "./town";
import {exportSave,importSave} from "./save";
import {draw} from "./town/episodes";
import {grant,leaveDay} from "./town/leave";
import {household,syncFamilies} from "./town/origins";
import {preoccupied} from "./town/mood";
import {tieBetween} from "./ties";
import {pickAvailable,filedAway,saveParty} from "./town/parties";
import {investigateReturn,respond} from "./town/investigations";
import {conversations} from "../ui/tutorial/conversations";
import {growTogether} from "./town/legacy";

const ix=indexLibrary(library);
const guild=()=>autoStart(ix,newTown(ix,heroNames,1));
const copy=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
const tick=(t:TownState)=>leaveDay(ix,t,()=>{throw Error("Unexpected exit");});

it("spreads the opening origins and varies the first favour without spending campaign rolls",()=>{
  const openings=new Set<number>();
  for(let seed=1;seed<=30;seed++){
    const t=newTown(ix,campaignNames,seed);
    expect(new Set(t.recruits.map(h=>h.backstory)).size).toBe(t.recruits.length);
    const before=t.seed;
    const deck=Array.from({length:10},()=>draw(t,"leave-friend",5));
    openings.add(deck[0]!);
    expect(new Set(deck.slice(0,5)).size).toBe(5);
    expect(deck[4]).not.toBe(deck[5]);
    expect(t.seed).toBe(before);
    expect(draw(copy(t),"leave-friend",5)).toBe(draw(t,"leave-friend",5));
  }
  expect(openings.size).toBe(5);
  expect(campaignNames.length).toBeGreaterThan(500);
  expect(campaignNames).not.toContain("Kaylee");
});

it("shares an emergency and its outcome across siblings, even after a save",()=>{
  const t=guild();
  const a=t.roster[0]!;
  a.surname="Hill";a.backstory="farmhand";
  const b=t.roster.slice(1).find(h=>{
    h.surname=a.surname;h.backstory="farmhand";
    return tieBetween(ix,a,h)?.tie.id==="siblings";
  })!;
  expect(b).toBeDefined();
  expect(tieBetween(ix,a,{...b,backstory:"miners-child"})?.tie.id).not.toBe("siblings");
  delete t.families;
  syncFamilies(ix,t);
  t.day=30;t.records[a.id]!.trips=3;
  tick(t);
  const role=t.personal!.need!.relative!;
  expect(["mother","father"]).toContain(role);
  expect(preoccupied(t,b)).toBe(true);
  const u=copy(grant(t,a.id,"family"));
  expect(preoccupied(u,b)).toBe(true);
  u.day=u.personal!.away[0]!.back;
  tick(u);
  expect(household(u,b.id)?.kin[role]?.state).toBe("farewell");
  t.day+=5;tick(t);
  expect(household(copy(t),b.id)?.kin[role]?.state).toBe("deceased");
});

it("gives returning heroes twelve days before a new leave request",()=>{
  const t=guild(),h=t.roster[0]!;
  t.day=26;t.records[h.id]!.trips=3;
  const u=grant(t,h.id,"exam");
  u.day=u.personal!.away[0]!.back;tick(u);
  u.day+=4;tick(u);
  expect(u.personal!.need).toBeUndefined();
  u.day+=8;tick(u);
  expect(u.personal!.need?.id).toBe(h.id);
});

it("keeps a saved crew and its leader intact during temporary cover",()=>{
  const t=guild(),id=t.party[0]!;
  t.leader=id;
  const u=grant(addParty(ix,t),id,"friend");
  expect(filedAway(u,0)).toBe(true);
  expect(()=>saveParty(ix,u,0)).toThrow(/on leave until day/);
  const draft=pickAvailable(ix,u,0);
  expect(draft.party).toEqual(t.party.slice(1));
  expect(draft.leader).toBeUndefined();
  expect(draft.parties[0]!.leader).toBe(id);
  expect(draft.parties[0]!.heroes).toEqual(t.party);
});

it("a pair already on file builds a bond without asking for their existing assignment",()=>{
  let t=addParty(ix,guild());
  for(let i=0;i<2;i++){
    t=launch(ix,t,heroNames);
    while(t.outings.length)t=rest(ix,t,heroNames);
  }
  expect(Object.values(t.companions.bonds).flat().some(b=>b.returns>=2)).toBe(true);
  expect(t.companions.requests).toHaveLength(0);
});

it("staggers a double falling out without losing the second relationship",()=>{
  const t=guild(),[a,b,c]=t.roster;
  a!.alignment="evil";
  for(const friend of [b!,c!]){
    friend.alignment="good";
    for(const [x,y] of [[a!,friend],[friend,a!]] as const)
      (t.companions.bonds[x.id]??=[]).push({id:y.id,name:y.name,returns:4,last:t.day,floor:1,rescues:0});
  }
  const count=()=>t.companions.bonds[a!.id]!.filter(b=>b.relationship==="rivals").length;
  growTogether(ix,t,t.roster);
  expect(count()).toBe(1);
  t.day++;growTogether(ix,t,t.roster);
  expect(count()).toBe(2);
});

it("surfaces a lead, pauses it during a family crisis, then prompts again on discovery",()=>{
  const t=guild(),h=t.roster[0]!;
  const lead=(u:TownState)=>conversations(ix,u).find(m=>m.investigation);
  investigateReturn(t,h,new Set([1]));
  expect(lead(t)?.hero?.id).toBe(h.id);
  t.day=30;t.records[h.id]!.trips=3;tick(t);
  expect(conversations(ix,t)[0]?.leave?.kind).toBe("family");
  expect(lead(t)).toBeUndefined();
  const u=grant(t,h.id,"family");
  u.day=u.personal!.away[0]!.back;tick(u);
  u.day+=5;
  expect(lead(u)?.investigation?.floor).toBe(1);
  const v=respond(u,1,h.id,"accept");
  expect(lead(v)).toBeUndefined();
  investigateReturn(v,v.roster[0]!,new Set([1]));
  expect(lead(v)?.investigation?.found).toBe(v.day);
});

it("renders only this crew’s promises and personal leads in the builder",()=>{
  const t=guild(),a=t.roster[0]!,b=t.roster[1]!;
  t.stories={threads:[{who:a.id,name:a.name,key:"farm",stage:"offer"}]};
  t.companions.requests.push({who:a.id,friend:b.id,id:"pair",name:b.name,day:1,reason:"Together",state:"accepted"});
  const view=()=>renderToStaticMarkup(createElement(PartyPanel,{town:t,openGear:()=>{},act:()=>{},onLaunch:()=>{}}));
  t.party=[b.id];
  expect(view()).not.toContain(tales.farm.title);
  expect(view()).not.toContain("Promised · "+a.name);
  t.party=[a.id,b.id];
  expect(view()).toContain(tales.farm.title);
  expect(view()).toContain("Promised · "+a.name);
});
