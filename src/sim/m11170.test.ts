import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { heroNames, library } from "../content";
import { indexLibrary } from "./library";
import { exportSave, importSave } from "./save";
import { autoStart, newTown, type TownState } from "./town";
import { grant, leaveDay, thoughts, needWords } from "./town/leave";
import { recoverCivilian } from "./town/breach";
import { households } from "./town/safety";
import { opinion } from "./town/loyalty";
import { trust } from "./town/companions";
import { FamilyHistory } from "../ui/town/FamilyHistory";
import { preoccupied } from "./town/mood";

const ix = indexLibrary(library);
const reload = (t: TownState) => importSave(ix, exportSave(t,new Date(0)));
function town(fate: "taken" | "killed" = "killed") {
  const t = autoStart(ix,newTown(ix,heroNames,4));
  const home = households(t)[0]!;
  const person = home.people[0]!;
  t.civilianLosses = [{day:9,person,address:home.address,fate,reactions:{}}];
  t.personal = {away:[],next:999,serial:0,visits:{},bereaved:{},care:0,events:[]};
  t.people![person.id]!.absence = {state:fate==="taken"?"missing":"deceased",day:9};
  return t;
}
function morning(t:TownState,day:number) {
  t.day = day;
  leaveDay(ix,t,()=>{throw Error("unexpected departure")});
}
const loss = (t:TownState) => t.civilianLosses![0]!;
const hero = (t:TownState) => t.roster.find(h=>loss(t).person.connections.includes(h.id))!;
const reaction = (t:TownState) => loss(t).reactions![hero(t).id]!;
function rescue(t:TownState,crew:string[] = []) {
  t.day=13;
  recoverCivilian(t,{left:11,name:"Blue Crew",result:{outcome:"returned",floorKills:{1:2},orders:t.orders}},crew);
}

it("hears a loss once per sibling, on their own return",()=>{
  const t=town(), h=hero(t), sibling=t.roster.find(x=>x.id!==h.id)!;
  loss(t).person.connections.push(sibling.id);
  t.personal!.away.push({id:sibling.id,kind:"pastime",back:13,asked:true});
  morning(t,10);
  expect(preoccupied(t,h)).toBe(true);
  expect(loss(t).reactions![sibling.id]).toBeUndefined();
  const morale=h.morale;
  const u=reload(t);
  morning(u,13);
  expect(loss(u).reactions![sibling.id]!.heard).toBe(13);
  expect(u.roster.find(x=>x.id===h.id)!.morale).toBe(morale);
  expect(loss(u).reactions![h.id]!.heard).toBe(10);
});

it("keeps hope alive and combines the news if the hero was away until rescue",()=>{
  const t=town("taken"), h=hero(t);
  t.personal!.away.push({id:h.id,kind:"pastime",back:16,asked:true});
  morning(t,10);
  rescue(t);
  expect(reaction(t)).toBeUndefined();
  morning(t,16);
  expect(reaction(t)).toMatchObject({heard:16,reunion:16});
  expect(t.records[h.id]!.diary!.some(d=>d.words.includes("two messages")&&d.words.includes("Blue Crew"))).toBe(true);
});

it("waits for a real rescue before asking to reconnect and recognises the returning rescuer",()=>{
  const t=town("taken"), h=hero(t), friend=t.roster.find(x=>x.id!==h.id)!;
  morning(t,10);
  expect(thoughts(t,h)).toContain(loss(t).person.name);
  morning(t,12);
  expect(t.personal!.following).toBeUndefined();
  rescue(t,[friend.id]);
  morning(t,13);
  morning(t,15);
  const b=t.companions.bonds[h.id]!.find(x=>x.id===friend.id)!;
  expect(b.support?.reason).toContain(loss(t).person.name);
  expect(b.returns).toBe(0);
  expect(trust(b)).toBe(1);
  morning(t,17);
  expect(t.personal!.following!.recovery!.night).toBe(9);
  expect(renderToStaticMarkup(createElement(FamilyHistory,{town:t,h}))).toContain("Blue Crew");
});

it.each([true,false])("remembers the decision after a month, granted %s",granted=>{
  let t=town();
  const id=hero(t).id;
  morning(t,10);
  morning(t,14);
  const q=t.personal!.following!;
  expect(q.personId).toBe(loss(t).person.id);
  expect(needWords(hero(t),q,t)).toContain(loss(t).person.name);
  const before=opinion(t,id).score;
  if(granted)t=grant(t,id,q.kind);
  t=reload(t);
  morning(t,granted?15:19);
  expect(reaction(t).choice).toBe(granted?"granted":"missed");
  expect(opinion(t,id).score).toBe(before+(granted?1:-1));
  expect(t.records[id]!.letters?.length??0).toBe(0);
  expect(t.personal!.bereaved[id]).toBeUndefined();
  morning(t,38);
  const u=reload(t);
  morning(u,39);
  expect(reaction(u).remembered).toBe(38);
  const memories=u.records[id]!.diary!.filter(d=>d.words.includes(loss(t).address)&&d.words.includes("laughing"));
  expect(memories).toHaveLength(1);
  expect(memories[0]!.words).toContain(granted?"gave me":"wish");
  expect(memories[0]!.milestone).toBe(true);
});

it("preserves existing friendships and gives comfort only once",()=>{
  const t=town(), h=hero(t), friend=t.roster.find(x=>x.id!==h.id)!;
  t.companions.bonds[h.id]=[{id:friend.id,name:friend.name,returns:7,rescues:0,last:6,floor:2,relationship:"friends"}];
  morning(t,10);
  morning(t,12);
  const morale=h.morale;
  morning(t,13);
  expect(h.morale).toBe(morale);
  expect(reaction(t).supported).toBe(friend.name);
  expect(t.companions.bonds[h.id]![0]).toMatchObject({returns:7,relationship:"friends",support:{day:12}});
});

it("persists a captive's appeals and recovers trust only once at reunion",()=>{
  const t=town("taken"), id=hero(t).id;
  morning(t,10);
  const start=opinion(t,id).score;
  morning(t,14);
  expect(reaction(t).appeal).toBe(1);
  morning(t,23);
  const u=reload(t);
  morning(u,24);
  expect(opinion(u,id).score).toBe(start-1);
  morning(u,39);
  expect(opinion(u,id).score).toBe(start-2);
  recoverCivilian(u,{left:39,name:"Blue Crew",result:{outcome:"returned",floorKills:{1:2},orders:u.orders}},[id]);
  morning(u,40);
  morning(u,41);
  expect(opinion(u,id).score).toBe(start);
  expect(reaction(u).reunion).toBe(40);
});
