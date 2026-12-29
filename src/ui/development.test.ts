import {expect,it} from "vitest";
import {heroNames} from "../content";
import {addParty,autoStart,dismiss,hirePorter,newTown} from "../sim/town";
import {makeRecruit} from "../sim/town/start";
import {retire,retireAt} from "../sim/town/settlement";
import {exportSave,importSave} from "../sim/save";
import {ix} from "./game";
import {fillVacancy,openings} from "./town/crewPlan";
import {coverDraft,crewKey,reserveStatus} from "./town/rotationAdvice";
import {applyPlans} from "./town/trainingPlans";

function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,1));
  t.gold=500;
  t.party=t.roster.slice(0,3).map(h=>h.id);
  t.leader=t.party[0]!;
  t.rotationPair=[crewKey(t.party)];
  return addParty(ix,t);
}

it.each(["retired","dismissed","fallen"])("fills the right %s place and preserves orders",reason=>{
  const t=guild(),h=t.roster[0]!,reserve=t.roster[3]!;
  t.buildings.blacksmith=1;
  t.records[h.id]!.trips=retireAt(t,h);
  const before=reason==="retired"?retire(t,h.id,"Blacksmith"):dismiss(ix,t,h.id);
  if(reason==="fallen")before.memorial.push({heroId:h.id,name:h.name,classId:h.classId,day:1,floor:1,fate:"dead",record:t.records[h.id]!});
  expect(openings(before,0)[0]).toMatchObject({id:h.id,name:h.name,reason});
  const after=fillVacancy(before,0,reserve,undefined,h.id);
  expect(openings(after,0)).toEqual([]);
  expect(after.rotationPair).toEqual([crewKey(after.parties[0]!.heroes)]);
  expect(after.party).toEqual(before.party);
  expect(after.parties[0]!.orders).toEqual(t.parties[0]!.orders);
  expect(after.parties[0]!.heroes).toContain(reserve.id);
  expect(after.parties[0]!.leader).toBeUndefined();
  expect(()=>fillVacancy(after,0,reserve,undefined,h.id)).toThrow();
});

it("keeps one-trip cover separate from porters and leaves the saved party alone",()=>{
  const base=guild(),applicant=makeRecruit(ix,base,heroNames);
  base.recruits.push(applicant);
  const t=hirePorter(ix,base,applicant.id);
  const absent=t.roster[0]!,reserve=t.roster[3]!;
  absent.fatigue=90;
  expect(reserveStatus(ix,t,absent).status).toMatch(/day/);
  const file=structuredClone(t.parties);
  const draft=coverDraft(ix,t,0,reserve)!;
  expect(draft.party).toContain(reserve.id);
  expect(draft.party).not.toContain(absent.id);
  const carry=coverDraft(ix,t,0,t.roster.find(h=>h.porter)!)!;
  expect(carry.porters).toContain(applicant.id);
  expect(carry.party).not.toContain(applicant.id);
  expect(t.parties).toEqual(file);
  expect(draft.parties).toEqual(file);
});

it("persists opt-in policies, respects manual choices and stops at milestone perks",()=>{
  const t=guild(),[a,b,c]=t.roster;
  if(!a||!b||!c)throw Error();
  for(const h of [a,b,c]){
    h.level=5;
    h.classes={[h.classId]:4};
    h.levelUps=[{level:5,offers:[],freeStat:false}];
  }
  expect(applyPlans(t)).toBe(t);
  t.trainingPlans={[a.id]:"class",[b.id]:"preferred"};
  const trained=applyPlans(importSave(ix,exportSave(t,new Date(0))));
  expect(trained.roster[0]!.levelUps[0]?.classId).toBe(a.classId);
  expect(trained.roster[1]!.levelUps[0]?.classId).toBe(b.classId);
  expect(trained.roster[2]!.levelUps[0]?.classId).toBeUndefined();
  expect(applyPlans(trained)).toBe(trained);
});
