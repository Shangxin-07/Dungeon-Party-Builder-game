import {it,expect} from "vitest";
import {timeFixture} from "../../scripts/timeFixture";
import {ix} from "../ui/game";
import {exportSave,importSave,migrateTown} from "./save";
import type {TownState} from "./town";
import {businesses,localOrder,workDay} from "./town/localWork";
import {friendsApart} from "./town/bondHistory";
import {invitations,inviteNeighbour,shareTable,rememberReturn} from "./town/social";
import {venueVisit} from "./town/settlement";
import {weeklyEconomy} from "./town/economy";

const save=(t:TownState)=>exportSave(t,new Date(0));
const reload=(t:TownState)=>importSave(ix,save(t));

function shop(way:"bound"|"mended"="mended"){
  let t=timeFixture(way);
  const {home,owner}=businesses(t)[0]!.shop;
  const a=t.roster[0]!.id,b=t.roster[2]!.id;
  t=localOrder(t,home,a,0);
  workDay(t);
  t.day++;
  t=localOrder(t,home,b,0);
  workDay(t);
  return {t,owner,a,b};
}

it.each(["bound","mended"] as const)("lets a named employer introduce two crews after %s",way=>{
  const {t,a,b,owner}=shop(way);
  const before=save(t);
  const via="local/"+owner;
  expect(invitations(ix,t,t.roster[0]!)).toContainEqual(expect.objectContaining({via,outcome:"introduce"}));
  const u=shareTable(ix,t,a,b,via);
  expect(save(t)).toBe(before);
  expect(u.companions.bonds[a]![0]).toMatchObject({id:b,returns:0,floor:0,social:{tables:1}});
  expect(u.companions.bonds[b]![0]!.social!.firstEvent).toContain(t.people![owner]!.name);
  expect(weeklyEconomy(u)?.reconciled).toBe(true);
  expect(()=>shareTable(ix,u,b,a,"pair")).toThrow(/Next table/);
  const v=reload(u);
  v.day+=7;
  const w=shareTable(ix,v,b,a,"pair");
  for(const id of [a,b])expect(w.companions.bonds[id]![0]).toMatchObject({relationship:"friends",returns:0,social:{tables:2}});
  expect(w.seed).toBe(t.seed);
});

it("keeps a civilian's first shift and a later reunion without meeting absent people",()=>{
  const {t,a,owner}=shop();
  t.day+=30;
  const u=reload(inviteNeighbour(t,a,owner));
  expect(u.records[a]!.contacts![0]).toMatchObject({id:owner,days:2,firstEvent:expect.stringContaining("Guarding"),reunion:expect.stringContaining("31 days")});
  u.day+=7;
  const v=inviteNeighbour(u,a,owner);
  expect(v.records[a]!.contacts![0]!.days).toBe(3);
  v.day+=7;
  v.people![owner]!.absence={day:v.day,state:"missing"};
  expect(()=>inviteNeighbour(v,a,owner)).toThrow();
  expect(invitations(ix,v,v.roster[0]!)).toHaveLength(0);
  expect(reload(v).records[a]!.contacts![0]!.days).toBe(3);
});

function commonFriend(){
  const t=timeFixture("bound");
  const [a,b,c]=t.roster.map(h=>h.id) as [string,string,string];
  for(const [id,peer] of [[a,c],[c,a],[b,c],[c,b]] as const){
    (t.companions.bonds[id]??=[]).push({id:peer,name:t.roster.find(h=>h.id===peer)!.name,
      relationship:"friends",floor:3,returns:6,rescues:0,last:t.day-32,apart:4});
  }
  return {t,a,b,c};
}

it("introduces rivals through a mutual friend without advancing a truce",()=>{
  const {t,a,b,c}=commonFriend();
  const u=shareTable(ix,t,a,b,"hero/"+c);
  expect(u.companions.bonds[c]!.every(x=>!x.apart&&x.social?.reunion?.includes("32 days"))).toBe(true);
  u.day+=7;
  const v=shareTable(ix,u,b,a,"pair");
  expect(v.companions.bonds[b]!.find(x=>x.id===a)?.relationship).toBe("rivals");
  v.day+=7;
  const w=reload(shareTable(ix,v,a,b,"pair"));
  const rivalry=w.companions.bonds[b]!.find(x=>x.id===a)!;
  expect(rivalry.truce).toBe(0);
  expect(rivalry.social?.latest).toContain("rematch");
  expect(rivalry.returns).toBe(0);
});

it("rejects stale hosts, injuries, estrangement and abandoned bonds",()=>{
  const {t,a,b,c}=commonFriend();
  t.roster[2]!.injuries=[{id:ix.lib.injuries[0]!.id,days:1}];
  expect(()=>shareTable(ix,t,a,b,"hero/"+c)).toThrow();
  expect(()=>shareTable(ix,t,a,c,"pair")).toThrow();
  t.roster[2]!.injuries=[];
  t.companions.bonds[c]![0]!.abandoned=true;
  expect(()=>shareTable(ix,t,a,c,"pair")).toThrow();
  for(const x of t.companions.bonds[b]!)x.relationship="estranged";
  expect(()=>shareTable(ix,t,b,c,"pair")).toThrow();
});

it("uses actual evenings to date separation and preserves the last expedition",()=>{
  const {t,a,c}=commonFriend();
  const links=[t.companions.bonds[a]![0]!,t.companions.bonds[c]![0]!];
  t.buildings.tavern=1;
  expect(venueVisit(ix,t,t.roster[0]!,t.roster[2]!,2)).toBe(true);
  const last=t.day;
  for(const x of links){x.close=1;x.apart=5;expect(x.last).toBe(last-32);}
  t.day=last+44;
  friendsApart(t);
  expect(links[0]!.relationship).toBe("friends");
  t.day++;
  friendsApart(t);
  expect(links[0]!.relationship).toBe("estranged");
  expect(links[0]!.history![0]!.text).toContain("45 days");
});

it("recalls the last evening on a later trip and refuses malformed history",()=>{
  const {t,a,c}=commonFriend();
  const u=shareTable(ix,t,a,c,"pair");
  const b=u.companions.bonds[a]![0]!;
  u.day+=36;
  rememberReturn(u,b,4);
  expect(b.history![0]!.text).toContain("36 days");
  expect(b.social!.reunion).toContain("floor 4");
  b.social!.tables=-1;
  expect(()=>reload(u)).toThrow(/social/);
});

it("recovers only attended visits from v60, including archived entries",()=>{
  const t=timeFixture("mended");
  const id=t.roster[0]!.id,personId=businesses(t)[0]!.shop.owner;
  t.visitArchive={text:[],byHero:{[id]:[
    {kind:"friend",scene:0,personId,day:55,returned:57},
    {kind:"friend",scene:0,personId,day:80,outcome:"missed"},
    {kind:"friend",scene:0,personId,day:105,returned:107}
  ]}};
  const u=migrateTown(ix,{...t,version:60})!;
  expect(u.records[id]!.contacts).toMatchObject([{id:personId,days:2,first:57,last:107}]);
  expect(reload(u).records[id]!.contacts).toEqual(u.records[id]!.contacts);
  expect(t.records[id]!.contacts).toBeUndefined();
});
