import {careLine} from "./town/childCare";
import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {identity,namedSex,type Sex} from "./identity";
import {autoStart,newTown,hire,rest,type TownState} from "./town";
import {familyOptions,familyMorning,startFamily} from "./town/births";
import {families,type Relationship} from "./town/relationships";
import {familyTree} from "./town/familyTree";
import {inviteAdult,growingUp} from "./town/generations";
import {hashText} from "./rng";

const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
function couple(a:Sex="male",b:Sex="female"){
  const t=autoStart(ix,newTown(ix,heroNames,3));
  t.day=210;
  t.gold=5000;
  t.buildings["guild-hall"]=3;
  const x=t.roster[0]!,y=t.roster[1]!;
  x.identity=identity(x.id,x.name,a);
  y.identity=identity(y.id,y.name,b);
  const r:Relationship={ids:[x.id,y.id],names:[x.name,y.name],events:[
    {day:30,stage:"courting",text:"Walk"},{day:60,stage:"partners",text:"Keys"},{day:120,stage:"married",text:"Wedding"}]};
  t.relationships=[r];
  return {t,r,x,y};
}

it("keeps names and relationships on upgrade without replacing old portraits",()=>{
  expect(["Bob","Fred","Ada","Sela"].map(n=>namedSex(n,n))).toEqual(["male","male","female","female"]);
  const {t,r}=couple();
  for(const h of t.roster)delete h.identity;
  const old=reload({...t,version:65});
  expect(old.roster.every(h=>h.identity?.legacy)).toBe(true);
  expect(old.relationships).toEqual([r]);
  old.roster[0]!.identity!.skin=12;
  expect(()=>reload(old)).toThrow(/identity/);
});

it.each(["female","male"] as const)("lets two %s parents adopt without transferring biological traits",sex=>{
  const {t,r}=couple(sex,sex);
  expect(startFamily(t,r.ids,"birth")).toBe(t);
  const u=reload(startFamily(t,r.ids,"adoption"));
  expect(u.familyPlans![0]!.carrying).toBeUndefined();
  u.day+=90;
  familyMorning(u);
  growingUp(u);
  const v=reload(u);
  const id=v.familyPlans![0]!.children![0]!;
  expect(v.people![id]!.resemblance).toBeUndefined();
  expect(familyTree(v,id).links.filter(x=>x.role==="adoptive parent")).toHaveLength(2);
  expect(familyOptions(v,r)).toBeUndefined();
});

it("tracks a pregnancy on the mother and delivers twins exactly once through a real morning",()=>{
  const {t,r,x}=couple("female","male");
  while(hashText("family/"+r.ids.join("/")+"/"+t.day+"/twins")%32)t.day++;
  const u=startFamily(t,r.ids,"birth");
  expect(t.familyPlans).toBeUndefined();
  expect(u.familyPlans![0]!.carrying).toBe(x.id);
  expect(startFamily(u,r.ids,"adoption")).toBe(u);
  u.day+=279;
  familyMorning(u);
  expect(u.familyPlans![0]!.children).toBeUndefined();
  const v=reload(rest(ix,reload(u),heroNames));
  familyMorning(v);
  const kids=v.familyPlans![0]!.children!;
  expect(kids).toHaveLength(2);
  expect(new Set(kids.map(id=>v.people![id]!.name)).size).toBe(2);
  const [a,b]=kids as [string,string];
  expect(familyTree(v,a).links.find(row=>row.id===b)?.role).toBe("sibling");
  expect(families(v,new Map())(a,b)).toBe(true);
  expect(v.people![a]!.life!.born).toBe(v.day);
  const absent=structuredClone(v);
  absent.memorial.push({heroId:x.id,day:v.day,classId:x.classId,floor:1,fate:"lost",name:x.name,record:v.records[x.id]!});
  growingUp(absent);
  expect(careLine(absent,absent.people![a]!)).toContain("In the care of "+r.names[1]+" (parent)");
  const bad=structuredClone(v);
  bad.familyPlans![0]!.carrying=r.ids[1];
  expect(()=>reload(bad)).toThrow(/family/);
  v.day+=730;
  expect(familyOptions(v,r)).toBeDefined();
});

it("checks age, kinship, loss and damaged plans",()=>{
  const {t,r,x,y}=couple();
  y.civilian={home:"there",trade:"smith",born:t.day-46*365};
  expect(startFamily(t,r.ids,"birth")).toBe(t);
  delete y.civilian;
  x.contacts={[y.id]:"cousin"};
  expect(startFamily(t,r.ids,"birth")).toBe(t);
  delete x.contacts;
  const u=startFamily(t,r.ids,"birth");
  u.memorial.push({heroId:y.id,day:t.day,classId:y.classId,floor:1,fate:"dead",name:y.name,record:t.records[y.id]!});
  familyMorning(u);
  expect(u.familyPlans![0]!.cancelled).toBe(t.day);
  u.familyPlans![0]!.due++;
  expect(()=>reload(u)).toThrow(/family/);
});

it("carries a child through training, signing and parenthood without losing either grandparent",()=>{
  const {t,r,x,y}=couple();
  const u=startFamily(t,r.ids,"birth");
  u.day+=280;
  familyMorning(u);
  const id=u.familyPlans![0]!.children![0]!,p=u.people![id]!;
  for(const age of [0,10,13,15,16,18]){
    u.day=p.life!.born+age*365;
    growingUp(u);
  }
  expect([x.identity!.face,y.identity!.face]).toContain(p.identity!.face);
  expect(p.school?.qualified).toBe(u.day);
  const v=reload(hire(ix,inviteAdult(ix,reload(u),id),id));
  const parent=v.roster.find(h=>h.id===id)!,partner=v.roster[2]!;
  expect(parent.identity).toEqual(p.identity);
  const marriage:Relationship={ids:[id,partner.id],names:[parent.name,partner.name],events:
    r.events.map(e=>({...e,day:e.day+v.day}))};
  v.relationships!.push(marriage);
  v.day+=210;
  const next=startFamily(v,marriage.ids,"adoption");
  next.day+=90;
  familyMorning(next);
  const grand=reload(next),kid=grand.familyPlans![1]!.children![0]!;
  const related=families(grand,new Map());
  expect(related(kid,x.id)).toBe(true);
  expect(related(kid,y.id)).toBe(true);
  expect(familyTree(grand,id).links.filter(row=>row.branch==="Parents")).toHaveLength(2);
  expect(familyTree(grand,id).links.some(row=>row.id===kid)).toBe(true);
});
