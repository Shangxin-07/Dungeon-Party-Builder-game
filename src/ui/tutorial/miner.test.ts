import {describe,expect,it} from "vitest";
import {heroNames,library} from "../../content";
import {indexLibrary} from "../../sim/library";
import {newTown} from "../../sim/town";
import {campHint} from "./guide";
import {conversations} from "./conversations";

const ix=indexLibrary(library);
function camp(offers:string[],minority="good"){
  const t=newTown(ix,heroNames,1,{camp:true});
  t.buildings.gate=t.buildings.palisade=1;
  t.gold=90;
  t.roster.forEach((h,i)=>h.alignment=i===3?minority:"neutral");
  t.posts.salvage=t.roster.slice(0,3).map(h=>h.id);
  t.posts.seam=[t.roster[3]!.id];
  t.recruits=offers.map((alignment,i)=>({...t.roster[i]!,id:"r"+i,alignment,name:["Ada","Bram","Cass"][i]!}));
  return t;
}
describe("Fifth miner guidance",()=>{
  it("points both guide modes to Neutral even when Evil and Good come first",()=>{
    const t=camp(["evil","good","neutral"]);
    const hint=campHint(ix,t);
    expect(hint.text).toContain("3 Neutral, 1 Good");
    expect(hint.text).toContain("Cass (Neutral)");
    expect(hint.text).toContain("3 of 4");
    expect(hint.target).toBe("#camp-hire-r2");
    expect(conversations(ix,t).find(s=>s.title===hint.title)?.action?.target).toBe("camp-hire-r2");
  });
  it("falls back to Good and updates when today's offers change",()=>{
    const t=camp(["evil","good"]);
    expect(campHint(ix,t).target).toBe("#camp-hire-r1");
    expect(campHint(ix,t).text).toContain("Bram (Good)");
    t.recruits.pop();
    expect(campHint(ix,t).target).toBe("#recruits-heading");
    expect(campHint(ix,t).text).not.toContain("Ada");
  });
  it("mirrors the fallback for an Evil roster and avoids taking sides in a split camp",()=>{
    const t=camp(["good","evil"],"evil");
    expect(campHint(ix,t).target).toBe("#camp-hire-r1");
    t.roster[0]!.alignment="good";
    expect(campHint(ix,t).target).toBe("#recruits-heading");
  });
});
