import {newBody,resurrect} from "./town/bodies";
import {expect,it} from "vitest";
import {timeFixture} from "../../scripts/timeFixture";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {exportSave,importSave,migrateTown} from "./save";
import {rest,type TownState} from "./town";
import {latest,preference,relationshipDay,relationshipsOf} from "./town/relationships";

const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
function choose(t:TownState,a:string,b:string,x:number,y:number){
  for(let seed=1;seed<=10000;seed++){
    t.advisor!.seed=seed;
    if(preference(t,a,b)===x&&preference(t,b,a)===y)return;
  }
  throw Error("No matching campaign");
}
function friends(x=3,y=3){
  const t=timeFixture("bound");
  t.day=350;
  const a=t.roster[0]!,b=t.roster[1]!;
  for(const [h,p] of [[a,b],[b,a]] as const)
    t.companions.bonds[h.id]=[{id:p.id,name:p.name,relationship:"friends",last:340,returns:5,floor:1,rescues:0}];
  choose(t,a.id,b.id,x,y);
  return {t,a,b};
}
function meet(t:TownState,day:number){
  t.day=day;
  relationshipDay(ix,t);
  return t.relationships?.map(r=>latest(r).stage);
}

it("starts in rest, shares milestones across both records and keeps them through a reload",()=>{
  const {t,a,b}=friends();
  t.day--;
  const u=rest(ix,t,heroNames);
  expect(t.relationships).toBeUndefined();
  expect(u.relationships?.[0]?.events[0]?.stage).toBe("courting");
  const v=reload(u);
  expect(meet(v,371)).toEqual(["courting"]);
  expect(meet(v,378)).toEqual(["partners"]);
  expect(meet(v,427)).toEqual(["partners"]);
  expect(meet(v,434)).toEqual(["married"]);
  const w=reload(v);
  expect(relationshipsOf(w,a.id)[0]).toBe(relationshipsOf(w,b.id)[0]);
  for(const h of [a,b])expect(w.records[h.id]?.diary?.[0]?.words).toContain("Married");
});

it.each([[0,3,undefined],[3,0,undefined],[1,3,"separated"],[3,2,"partners"]] as const)(
  "respects each person's choice (%i, %i)",(x,y,result)=>{
    const {t}=friends(x,y);
    meet(t,350);
    meet(t,378);
    expect(meet(t,560)?.[0]).toBe(result);
  });

it("checks birthdays, kin, sponsors and reciprocal friendship before starting",()=>{
  const {t,a,b}=friends();
  a.civilian={born:351-18*365,home:"here",trade:"cooper"};
  expect(meet(t,350)).toBeUndefined();
  a.contacts={[b.id]:"cousin"};
  expect(meet(t,357)).toBeUndefined();
  delete a.contacts;
  a.roots={sponsor:b.id,name:b.name,relation:"daughter",origin:"home",memory:"school"};
  expect(meet(t,364)).toBeUndefined();
  delete a.roots;
  const f=t.families!.find(f=>f.members.includes(a.id))!;
  f.members.push(b.id);
  expect(meet(t,371)).toBeUndefined();
  f.members.pop();
  const bond=t.companions.bonds[b.id]![0]!;
  bond.returns=1;
  expect(meet(t,378)).toBeUndefined();
  bond.returns=4;
  expect(meet(t,385)).toEqual(["courting"]);
});

it("pauses in absence, allows repair, then ends a marriage after sustained conflict",()=>{
  const {t,a,b}=friends();
  meet(t,350);
  b.condition="dead";
  expect(meet(t,378)).toEqual(["courting"]);
  b.condition="ok";
  meet(t,385);
  expect(meet(t,441)).toEqual(["married"]);
  const bond=t.companions.bonds[a.id]![0]!;
  bond.relationship="rivals";
  meet(t,448);
  bond.relationship="friends";
  meet(t,455);
  expect(t.relationships![0]!.strained).toBeUndefined();
  bond.relationship="estranged";
  for(const d of [462,469,476])expect(meet(t,d)).toEqual(["married"]);
  const u=reload(t);
  expect(meet(u,483)).toEqual(["separated"]);
  expect(meet(u,700)).toEqual(["separated"]);
});

it("keeps a town contact's identity through disappearance, loss and return",()=>{
  const {t,a}=friends();
  t.companions.bonds={};
  const id=a.id+"/friend-1",name="Mira";
  t.people![id]={id,name,role:"friend",owner:a.id,life:{born:351-365*18,home:id,trade:"miller"}};
  t.homes![id]={local:true,address:"12 Mill Lane"};
  t.records[a.id]!.contacts=[{id,name,first:300,last:340,days:3,firstEvent:"supper",latest:"supper"}];
  choose(t,a.id,id,3,3);
  expect(meet(t,350)).toBeUndefined();
  expect(meet(t,357)).toEqual(["courting"]);
  t.people![id]!.absence={state:"missing",day:360};
  expect(meet(t,385)).toEqual(["courting"]);
  delete t.people![id]!.absence;
  expect(meet(t,392)).toEqual(["partners"]);
  t.people![id]!.absence={state:"deceased",day:393};
  expect(meet(t,393)).toEqual(["loss"]);
  delete t.people![id]!.absence;
  expect(meet(t,560)).toEqual(["loss"]);
  expect(relationshipsOf(reload(t),id)).toHaveLength(1);
});

it("migrates without inventing couples and rejects overlapping or impossible histories",()=>{
  const {t}=friends();
  expect(migrateTown(ix,{...t,version:61})!.relationships).toBeUndefined();
  meet(t,350);
  const r=t.relationships![0]!,other=structuredClone(r);
  other.ids[1]=t.roster[2]!.id;
  t.relationships!.push(other);
  expect(()=>reload(t)).toThrow(/relationship history/);
  t.relationships!.pop();
  r.events.push({day:t.day,stage:"married",text:"skipped partnership"});
  expect(()=>reload(t)).toThrow(/relationship history/);
});

it("observes a death recorded only by the partner’s household",()=>{
  const {t,a}=friends();
  t.companions.bonds={};
  const kin=t.families!.find(f=>!f.members.includes(a.id)&&f.kin.sister)?.kin.sister;
  const id=kin!.personId!;
  const p=t.people![id]!;
  p.life!.born=-8500;
  t.homes![p.life!.home]!.local=true;
  t.records[a.id]!.contacts=[{id,name:p.name,first:300,last:340,days:3,firstEvent:"market",latest:"market"}];
  choose(t,a.id,id,3,3);
  expect(meet(t,350)).toEqual(["courting"]);
  kin!.state="deceased";
  expect(meet(t,351)).toEqual(["loss"]);
});

it("keeps the death in both histories even with an immediate Temple revival",()=>{
  const {t,a,b}=friends();
  meet(t,350);
  meet(t,378);
  meet(t,434);
  t.day++;
  t.roster.shift();
  t.party=t.party.filter(id=>id!==a.id);
  a.condition="dead";
  a.hp=0;
  t.memorial.push({heroId:a.id,day:t.day,floor:2,fate:"dead",record:t.records[a.id]!,name:a.name,classId:a.classId});
  const body=newBody(t,a,t.day,2);
  t.bodies.push(body);
  t.buildings.temple=1;
  t.gold=5000;
  t.materials["bone-dust"]=50;
  const u=reload(resurrect(ix,t,body.id));
  expect(relationshipsOf(u,a.id)[0]).toBe(relationshipsOf(u,b.id)[0]);
  expect(meet(u,560)).toEqual(["loss"]);
});
