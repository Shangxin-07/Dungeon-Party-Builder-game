import {expect,it} from "vitest";
import {library,heroNames} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown} from "./town";
import {atForge,forge,offers} from "./town/forge";
import {commandCourse,trainCommand} from "./town/commandTraining";
import {tripXp} from "./town/homecoming";
import {xpForLevel} from "./levels";
import {partySlots} from "./town/read";

const ix=indexLibrary(library);
const guild=()=>autoStart(ix,newTown(ix,heroNames,45));

it("shares kill XP and rewards actual depth, even when the order names a deeper floor",()=>{
  function award(count:number,depth:number,kills:string[]){
    const t=guild();
    const party=t.roster.slice(0,count);
    expect(party).toHaveLength(count);
    for(const h of party)h.level=14;
    const result={party,deepestFloor:depth,kills,orders:{targetFloor:10}} as Parameters<typeof tripXp>[2];
    return tripXp(ix,t,result);
  }
  const kills=["banked-fire"];
  const shallow=award(2,1,[]);
  const deep=award(2,7,[]);
  expect(deep.xpEach).toBeCloseTo(shallow.xpEach*7);
  expect(award(1,1,kills).xpEach-shallow.xpEach).toBeCloseTo(2*(award(2,1,kills).xpEach-shallow.xpEach));
  const gain=Object.values(shallow.xp)[0]!;
  expect(gain).toBeGreaterThan(0);
  expect(gain*100).toBeLessThan(xpForLevel(ix,15)-xpForLevel(ix,14));
});

it("a fully upgraded Hall and a full treasury cannot buy command without practice",()=>{
  const t=guild();
  t.buildings["guild-hall"]=6;
  t.buildings["training-yard"]=2;
  t.gold=50000;
  expect(partySlots(ix,t)).toBe(12);
  const h=t.roster[0]!;
  h.lead={trips:9,points:0,streak:0,traits:[]};
  const course=commandCourse(ix,t,h.id).course!;
  expect(()=>trainCommand(ix,t,h.id,course.name)).toThrow(/10 trips/);
  h.lead.trips++;
  const next=trainCommand(ix,t,h.id,course.name);
  expect(next.gold).toBe(t.gold-course.price);
  expect(commandCourse(ix,next,h.id).blocked).toMatch(/25 trips/);
});

it("a masterwork requires rare stock and cannot be purchased twice from the same quote",()=>{
  const t=guild();
  t.buildings.blacksmith=2;
  t.gold=50000;
  t.materials={"iron-ore":6,"deep-silver":1};
  const ref=atForge(ix,t).find(r=>r.heroId&&r.slot==="weapon")!;
  const action="Commission a masterwork";
  const offer=()=>offers(ix,t,ref).find(q=>q.action===action)!;
  expect(offer().blocked).toBeTruthy();
  expect(()=>forge(ix,t,ref,action)).toThrow();
  t.materials["mithril-ore"]=1;
  const next=forge(ix,t,ref,action);
  expect(next.gold).toBe(t.gold-offer().gold);
  for(const id of Object.keys(offer().cost))expect(next.materials[id]??0).toBe(0);
  expect(()=>forge(ix,next,ref,action)).toThrow();
});
