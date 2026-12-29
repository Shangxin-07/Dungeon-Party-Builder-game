import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { heroNames,library } from "../content";
import { indexLibrary } from "./library";
import { exportSave,importSave } from "./save";
import { autoStart,newTown,rest,type TownState } from "./town";
import { hire, hirePorter } from "./town/roster";
import { candidates, growingUp, inheritBrooch, inviteAdult } from "./town/generations";
import { grant } from "./town/leave";
import { freshRecruits } from "./town/start";
import { newBody,resurrect } from "./town/bodies";
import { retire, retireAt } from "./town/settlement";
import { inheritTrail } from "./town/investigations";
import { residents } from "./town/civilians";
import { households } from "./town/safety";
import { heroPassives } from "./hero";
import { tieBetween } from "./ties";
import { Inheritance } from "../ui/town/Generations";
import { connect, pageant, type Visit } from "./town/people";

const ix=indexLibrary(library);
const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
function family(missed=false){
  const t=autoStart(ix,newTown(ix,heroNames,1));
  t.gold=5000;
  t.buildings["guild-hall"]=2;
  const parent=t.roster[0]!;
  const scene:Visit={kind:"pastime",day:1,scene:pageant,outcome:missed?"missed":"granted",returned:missed?undefined:2};
  connect(t,parent.id,scene);
  const id=scene.personId!;
  t.personal={away:[],next:9999,visits:{},serial:1,bereaved:{},events:[],care:0,requests:{[parent.id]:[scene]}};
  const child=t.people![id]!;
  t.day=child.life!.born+18*365;
  return {t,id,parent,child};
}
function joined(){
  const {t,id,parent}=family();
  const u=hire(ix,inviteAdult(ix,t,id),id);
  return {t:u,id,owner:parent.id};
}
it("announces the apprenticeship and adult application once at the right ages",()=>{
  const {t,child,id,parent}=family();
  const adult=t.day;
  t.day=adult-5*365;
  growingUp(t);
  expect(child.apprentice).toBe(t.day);
  t.day=adult-1;
  expect(inviteAdult(ix,t,id)).toBe(t);
  t.day=adult;
  growingUp(t);
  expect(candidates(t)).toContain(child);
  const u=reload(t);
  growingUp(u);
  expect(u.records[parent.id]!.diary!.filter(d=>d.words.includes("has asked about joining"))).toHaveLength(1);
});

it("preserves graduation leave before one adult application across the year boundary",()=>{
  const {t,child,id,parent}=family();
  t.day=365;
  child.life!.born=366-18*365;
  growingUp(t);
  expect(child.application).toBeUndefined();
  const birthday=reload(rest(ix,reload(t),heroNames));
  expect(birthday.personal?.following).toMatchObject({personId:id,id:parent.id,follow:{event:"graduation"}});
  expect(birthday.people![id]!.application).toBeUndefined();
  expect(birthday.calendar!.entries.filter(e=>e.title==="Birthdays"&&
    e.text.includes(child.name+" turned 18"))).toHaveLength(1);
  let u=reload(grant(birthday,parent.id,"pastime"));
  const back=u.personal!.away.find(a=>a.id===parent.id)!.back;
  while(u.day<back){
    expect(u.people![id]!.application).toBeUndefined();
    u=rest(ix,u,heroNames);
  }
  const next=rest(ix,reload(u),heroNames);
  expect(next.people![id]).toMatchObject({owner:parent.id,application:back,name:child.name});
  expect(next.records[parent.id]!.diary!.filter(d=>d.words.includes(child.name)&&
    d.words.includes("has asked about joining"))).toHaveLength(1);
});

it.each([true,false])("keeps the pageant decision, identity and stats across applications, missed %s",missed=>{
  const {t,id,parent,child}=family(missed);
  const first=inviteAdult(ix,t,id);
  const applicant=first.recruits[0]!;
  expect(applicant.roots!.memory).toContain(missed?"empty seat":"waved");
  expect(inviteAdult(ix,first,id)).toBe(first);
  const u=reload(first);
  freshRecruits(ix,u,heroNames);
  u.day++;
  const again=inviteAdult(ix,u,id);
  expect(again.recruits[0]!.stats).toEqual(applicant.stats);
  const v=reload(hire(ix,again,id));
  const h=v.roster.find(x=>x.id===id)!;
  expect(h.name).toBe(child.name);
  expect(h.civilian).toEqual(child.life);
  expect(tieBetween(ix,h,parent)?.tie.id).toBe("family");
  expect(residents(v).some(p=>p.id===id)).toBe(false);
  expect(households(v).flatMap(g=>g.people).some(p=>p.id===id)).toBe(false);
  expect(inviteAdult(ix,v,id)).toBe(v);
  expect(v.families!.find(f=>f.members.includes(id))!.kin).toEqual({});
});

it("blocks missing applicants, pending visits and stale hires including porters",()=>{
  const {t,id,child,parent}=family();
  t.personal!.need={id:parent.id,kind:"pastime",due:t.day+1,next:t.day,later:0,personId:id};
  expect(inviteAdult(ix,t,id)).toBe(t);
  delete t.personal!.need;
  const u=inviteAdult(ix,t,id);
  u.people![id]!.absence={state:"missing",day:u.day};
  expect(()=>hire(ix,u,id)).toThrow(/unavailable/);
  expect(()=>hirePorter(ix,u,id)).toThrow(/unavailable/);
  child.absence={state:"deceased",day:t.day};
  expect(inviteAdult(ix,t,id)).toBe(t);
});

it("passes a retired sponsor’s unfinished trail without replacing the recruit’s own",()=>{
  const {t,id,owner}=joined();
  const r=t.records[owner]!;
  r.trips=retireAt(t,t.roster.find(h=>h.id===owner)!);
  r.unfinishedTrail={stage:1,name:t.roster[0]!.name,backstory:"hunter"};
  const retired=retire(t,owner,"Advisor");
  const h=retired.roster.find(x=>x.id===id)!;
  expect(renderToStaticMarkup(createElement(Inheritance,{town:retired,h,act:()=>{}}))).toContain("Continue");
  const v=reload(inheritTrail(retired,owner,id));
  expect(v.records[owner]!.unfinishedTrail!.heir).toBe(id);
  expect(v.records[id]!.unfinishedTrail).toBeUndefined();
});

it("moves a brooch once and preserves its wearer through resurrection",()=>{
  const {t,id,owner}=joined();
  const parent=t.roster.shift()!;
  parent.condition="dead";
  parent.hp=0;
  parent.legacy={sets:{},stage:3,relic:{name:"A copper rose",bonus:"accuracy",day:20,trips:12,kills:17}};
  t.party=t.party.filter(x=>x!==owner);
  t.bodies.push(newBody(t,parent,t.day,1));
  const entry={heroId:owner,day:t.day,floor:1,record:t.records[owner]!,name:parent.name,classId:parent.classId};
  t.memorial.push({...entry,fate:"lost"});
  expect(inheritBrooch(t,id)).toBe(t);
  t.memorial[0]!.fate="dead";
  const v=reload(inheritBrooch(t,id));
  expect(inheritBrooch(v,id)).toBe(v);
  v.buildings.temple=1;
  v.materials["bone-dust"]=50;
  const u=reload(resurrect(ix,v,v.bodies[0]!.id));
  const heir=u.roster.find(x=>x.id===id)!;
  expect(heir.inherited).toEqual(parent.legacy.relic);
  expect(heroPassives(ix,heir)).toContainEqual({type:"modifyStat",stat:"accuracy",amount:1});
  expect(u.roster.find(x=>x.id===owner)!.legacy!.relic).toBeUndefined();
  expect(u.records[owner]!.bequest!.heir).toBe(id);
});
