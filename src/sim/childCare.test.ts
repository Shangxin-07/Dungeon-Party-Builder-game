import {hire} from "./town/roster";
import {preference,relationshipDay} from "./town/relationships";
import {it,expect} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {autoStart,newTown,type TownState} from "./town";
import {exportSave,importSave,migrateTown} from "./save";
import {connect,pageant,type Visit} from "./town/people";
import {adopted,carer,childLetter,relatives,updateCare} from "./town/childCare";
import {growingUp,inviteAdult} from "./town/generations";
import {leaveDay} from "./town/leave";
import {newBody,resurrect} from "./town/bodies";
import {residents} from "./town/civilians";
import {ransom} from "./town/breach";

const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
function show(){
  const t=autoStart(ix,newTown(ix,heroNames,1));
  t.gold=5000;
  t.day=20;
  const h=t.roster[0]!;
  const v:Visit={kind:"pastime",day:10,scene:pageant,outcome:"granted",returned:14};
  connect(t,h.id,v,true);
  const p=t.people![v.personId!]!,parent=t.people![p.parent!]!;
  t.personal={away:[],next:9999,visits:{},serial:1,bereaved:{},events:[],care:0,requests:{[h.id]:[v]}};
  t.records[h.id]!.letters=[{due:20,words:"A pressed leaf.",requestDay:10}];
  return {t,h,p,parent,v};
}

it("uses the guardian at delivery and preserves the delivered letter after ransom",()=>{
  const {t,h,p,parent,v}=show();
  parent.absence={state:"missing",day:t.day};
  t.civilianLosses=[{day:t.day,person:{id:parent.id,name:parent.name,relation:"friend",connections:[h.id]},address:"Market",fate:"taken"}];
  growingUp(t);
  leaveDay(ix,t,()=>{});
  expect(v.letter).toContain("From "+p.name+", my godchild");
  expect(v.letter).toContain("Guardian · "+h.name);
  t.day+=100;
  growingUp(t);
  expect(adopted(p)).toBe(false);
  const u=reload(ransom(t)),back=u.people![p.id]!;
  expect(carer(u,back)?.id).toBe(parent.id);
  expect(back.care?.map(e=>e.kind)).toEqual(["guardian","returned"]);
  expect(u.personal!.requests![h.id]![0]!.letter).toBe(v.letter);
  expect(childLetter(u,back,"New letter")).toContain(parent.name);
});

it.each(["missing","deceased"] as const)("suppresses a %s child's pending reply",state=>{
  const {t,p,v}=show();
  p.absence={state,day:t.day};
  leaveDay(ix,t,()=>{});
  expect(v.letter).toBeUndefined();
  expect(carer(t,p)).toBeUndefined();
});

it("requires agreement and 90 days of confirmed loss before adoption, then remembers both parents",()=>{
  const {t,h,p,parent}=show();
  parent.absence={state:"missing",day:t.day};
  growingUp(t);
  t.day=120;
  parent.absence={state:"deceased",day:t.day};
  t.day=209;
  growingUp(t);
  expect(adopted(p)).toBe(false);
  const other=reload(t);
  other.advisor!.seed=2;
  other.day=210;
  growingUp(other);
  expect(adopted(other.people![p.id]!)).toBe(false);
  t.day=210;
  growingUp(t);
  const u=reload(t),kid=u.people![p.id]!;
  expect(adopted(kid)).toBe(true);
  expect(kid.parent).toBe(parent.id);
  expect(carer(u,kid)?.role).toBe("adoptive parent");
  expect(relatives(u,kid)).toEqual(expect.arrayContaining([
    expect.objectContaining({id:parent.id,status:"deceased"}),
    expect.objectContaining({role:"grandmother"})
  ]));
  expect(residents(u).find(x=>x.id===p.id)?.relation).toContain("adopted child of "+h.name);
  u.day=kid.life!.born+18*365;
  expect(carer(u,kid)).toBeUndefined();
  const recruit=inviteAdult(ix,u,kid.id).recruits.find(r=>r.id===kid.id);
  expect(recruit?.roots).toMatchObject({relation:"adopted child",sponsor:h.id});
  expect(recruit?.roots?.memory).toContain("adopted me");
});

it("lets a surviving spouse step in until the Temple restores a parent",()=>{
  const {t,h,p}=show();
  const spouse=t.roster[1]!;
  p.role="daughter";
  p.parent=h.id;
  t.day=140;
  t.relationships=[{ids:[h.id,spouse.id],names:[h.name,spouse.name],events:[
    {day:35,stage:"courting",text:"Walk"},{day:63,stage:"partners",text:"Keys"},
    {day:119,stage:"married",text:"Vows"},{day:140,stage:"loss",text:"Loss"}]}];
  t.roster.shift();
  t.party=t.party.filter(id=>id!==h.id);
  h.condition="dead";
  h.hp=0;
  t.memorial.push({heroId:h.id,day:t.day,floor:2,fate:"dead",record:t.records[h.id]!,name:h.name,classId:h.classId});
  const body=newBody(t,h,t.day,2);
  t.bodies.push(body);
  t.buildings.temple=1;
  t.materials["bone-dust"]=50;
  growingUp(t);
  expect(carer(t,p)?.id).toBe(spouse.id);
  t.day++;
  const u=reload(resurrect(ix,t,body.id));
  const kid=u.people![p.id]!;
  expect(kid.care?.map(e=>e.kind)).toEqual(["guardian","returned"]);
  expect(carer(u,kid)?.id).toBe(h.id);
  leaveDay(ix,u,()=>{});
  expect(u.personal!.requests![h.id]![0]!.letter).toContain("In the care of "+h.name);
});

it("uses available extended family and never assigns a missing or deceased carer",()=>{
  const {t,h,p}=show();
  p.role="daughter";
  p.parent=h.id;
  t.memorial.push({heroId:h.id,day:t.day,floor:1,fate:"lost",record:t.records[h.id]!,name:h.name,classId:h.classId});
  const kin=t.families![0]!.kin;
  kin.mother!.state="deceased";
  kin.brother!.state="missing";
  updateCare(t,p);
  expect(carer(t,p)?.role).toBe("aunt");
  for(const k of Object.values(kin))k.state="missing";
  updateCare(t,p);
  expect(childLetter(t,p,"Hello")).toContain("town school");
});

it("records each school milestone once and carries it into the adult application",()=>{
  const {t,p}=show();
  for(const age of [11,13,16,18]){
    t.day=p.life!.born+age*365;
    growingUp(t);
    growingUp(t);
  }
  expect(p.care?.map(e=>e.kind)).toEqual(["setback","scholarship"]);
  expect(p.apprentice).toBe(p.life!.born+13*365);
  expect(inviteAdult(ix,reload(t),p.id).recruits[0]?.roots?.memory).toContain("scholarship");
});

it("migrates without inventing care events and rejects impossible adoptions",()=>{
  const {t,h,p}=show();
  expect(migrateTown(ix,{...t,version:62})!.people![p.id]!.care).toBeUndefined();
  p.care=[{day:t.day,kind:"adopted",carer:h.id,text:"No prior guardian"}];
  expect(()=>reload(t)).toThrow(/childhood history/);
});

it("keeps a former guardian out of courtship after the child joins the guild",()=>{
  const {t,p}=show();
  const guardian=t.roster[1]!;
  p.care=[{kind:"guardian",day:t.day,carer:guardian.id,text:"A safe place."}];
  t.day=p.life!.born+18*365;
  t.buildings["guild-hall"]=2;
  const u=hire(ix,inviteAdult(ix,t,p.id),p.id);
  const recruit=u.roster.find(h=>h.id===p.id)!;
  u.day=Math.ceil((u.day+35)/7)*7;
  for(const [a,b] of [[recruit,guardian],[guardian,recruit]] as const)
    u.companions.bonds[a.id]=[{id:b.id,name:b.name,relationship:"friends",last:u.day,returns:5,floor:1,rescues:0}];
  for(let seed=1;seed<=100;seed++){
    u.advisor!.seed=seed;
    if(preference(u,p.id,guardian.id)&&preference(u,guardian.id,p.id))break;
  }
  relationshipDay(ix,u);
  expect(u.relationships).toBeUndefined();
  delete u.people![p.id]!.care;
  relationshipDay(ix,u);
  expect(u.relationships).toHaveLength(1);
});
