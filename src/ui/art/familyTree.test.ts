import {expect,it} from "vitest";
import {heroNames} from "../../content";
import {temperament} from "../../sim/temperament";
import {autoStart,newTown,hire} from "../../sim/town";
import {familyTree} from "../../sim/town/familyTree";
import {growingUp,inviteAdult} from "../../sim/town/generations";
import {connect,pageant,type Visit} from "../../sim/town/people";
import {exportSave,importSave} from "../../sim/save";
import {ix} from "../game";
import {faceOf} from "./Portrait";

function family(seed:number){
  const t=autoStart(ix,newTown(ix,heroNames,seed));
  t.buildings["guild-hall"]=2;
  t.gold=5000;
  const parent=t.roster[0]!;
  const v:Visit={day:1,kind:"pastime",scene:pageant};
  connect(t,parent.id,v,true);
  const p=t.people![v.personId!]!;
  p.role="daughter";
  p.parent=parent.id;
  t.day=p.life!.born+18*365;
  return {t,parent,p};
}

it("composes distinct faces and lets both inherited and independent temperaments reach the roster",()=>{
  const outcomes=new Set<boolean>();
  for(let seed=1;seed<=32;seed++){
    const {t,parent,p}=family(seed);
    parent.portraitVariant=7;
    growingUp(t);
    const first=inviteAdult(ix,t,p.id);
    const h=first.recruits[0]!;
    const trait=h.roots!.resemblance!.trait;
    outcomes.add(!!trait);
    expect(temperament(h)).toEqual(trait?temperament(parent):temperament({id:h.id,name:h.name}));
    const a=faceOf(h),b=faceOf(parent);
    expect(a.head).toBe(b.head);
    expect([a.beard,a.colour]).not.toEqual([b.beard,b.colour]);
    const signed=hire(ix,first,p.id);
    const loaded=importSave(ix,exportSave(signed,new Date(0)));
    const adult=loaded.roster.find(x=>x.id===p.id)!;
    expect(temperament(adult)).toEqual(temperament(h));
    expect(faceOf(adult)).toMatchObject({head:a.head,colour:a.colour});
    expect(faceOf({...adult,name:h.name+", Risen"},true)).toEqual({...faceOf(adult),risen:true});
    expect(familyTree(loaded,p.id).links.find(r=>r.id===parent.id)?.role).toBe("parent");
    expect(familyTree(loaded,parent.id).links.find(r=>r.id===p.id)?.role).toBe("daughter");
  }
  expect(outcomes.size).toBe(2);
});

it("preserves existing applicants and rejects a switched source or a mismatched portrait",()=>{
  const {t,p}=family(1);
  p.application=t.day;
  const old=importSave(ix,exportSave({...t,version:64},new Date(0)));
  growingUp(old);
  expect(inviteAdult(ix,old,p.id).recruits[0]!.portraitVariant).toBeUndefined();
  delete p.application;
  growingUp(t);
  const u=inviteAdult(ix,t,p.id);
  u.recruits[0]!.portraitVariant=8;
  expect(()=>importSave(ix,exportSave(u,new Date(0)))).toThrow(/family resemblance/);
  p.resemblance!.parent=p.id;
  expect(()=>importSave(ix,exportSave(t,new Date(0)))).toThrow(/family resemblance/);
});

it("follows the sponsor separately from the birth family and keeps the memorial face",()=>{
  const {t,p,parent}=family(3);
  p.role="friend’s child";
  p.parent=parent.id+"/friend-0";
  growingUp(t);
  const tree=familyTree(t,p.id);
  expect(tree.links.find(r=>r.id===parent.id)).toMatchObject({role:"godparent",branch:"Other connections"});
  expect(tree.focus.resemblance?.parent).toBe(p.parent);
  const u=hire(ix,inviteAdult(ix,t,p.id),p.id);
  const h=u.roster.pop()!;
  u.memorial.push({heroId:h.id,name:h.name,classId:h.classId,portraitVariant:h.portraitVariant,
    day:u.day,floor:1,fate:"dead",record:u.records[h.id]!});
  const row=familyTree(u,parent.id).links.find(r=>r.id===p.id)!;
  expect(row.status).toBe("deceased");
  expect(faceOf(row.portrait)).toEqual(faceOf(h));
});
