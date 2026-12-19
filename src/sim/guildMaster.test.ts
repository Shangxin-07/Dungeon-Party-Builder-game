import {it,expect} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown,cantLaunch,launch} from "./town";
import {bargain,objection,wordSpreads,project,firstImpression} from "./town/leadership";
import {opinion} from "./town/loyalty";
import {exportSave,importSave} from "./save";
const ix=indexLibrary(library);
function risky(){
  const t=autoStart(ix,newTown(ix,heroNames,1));
  t.party=[t.roster[0]!.id];
  t.orders.retreat={kind:"never"};
  t.roster[0]!.pack=[];
  t.gold=100;
  return t;
}
it("prevents a repeat of Kell's solo order and exempts rescue missions",()=>{
  const t=risky();
  const h=t.roster[0]!,x=t.roster[1]!;
  h.hp=1;
  t.companions.bonds[h.id]=[{id:x.id,name:x.name,last:t.day,floor:1,returns:2,rescues:1}];
  expect(objection(ix,t)?.support).toContain(x.name);
  expect(cantLaunch(ix,t)).toContain("refuses");
  expect(bargain(ix,t)).toBe(t);
  expect(()=>launch(ix,t,heroNames)).toThrow(/refuses/);
  t.orders.mission="rescue";
  expect(objection(ix,t)).toBeUndefined();
  delete t.orders.mission;
  t.party.push(x.id);
  expect(objection(ix,t)).toBeUndefined();
});
it("charges only once and only for the agreed departure",()=>{
  const t=risky(),price=objection(ix,t)!.price;
  const u=importSave(ix,exportSave(bargain(ix,t),new Date()));
  expect(u.gold).toBe(100);
  expect(launch(ix,u,heroNames).gold).toBe(100-price);
  u.orders.targetFloor++;
  expect(objection(ix,u)?.agreed).toBe(false);
});
it("shares news with friends and gives future recruits the reputation and project effects",()=>{
  const t=risky(),[a,b,c]=t.roster;
  t.companions.bonds[b!.id]=[{id:a!.id,name:a!.name,last:1,floor:1,returns:3,rescues:0,relationship:"friends"}];
  wordSpreads(t,a!.id,-2,"Broke a promise");
  expect(opinion(t,b!.id).score).toBe(-1);
  firstImpression(ix,t,c!);
  expect(opinion(t,c!.id).score).toBe(-1);
  const before=t.materials.timber??0;
  for(let i=0;i<2;i++)project(t,a!,"farm","Plant the last sack");
  expect(t.materials.timber).toBe(before+3);
  expect(t.leadership?.score).toBe(0);
});
