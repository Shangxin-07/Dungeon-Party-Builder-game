import {departureRisks} from "./town/career";
import {describe,expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown,launch,rest,type TownState} from "./town";
import {answer,rememberCrew,waitingFor,trust,reconcile} from "./town/companions";
import {exportSave,importSave} from "./save";
import {conversations} from "../ui/tutorial/conversations";
import {companionWords} from "../ui/tutorial/voices";

const ix=indexLibrary(library);
const guild=()=>autoStart(ix,newTown(ix,heroNames,1));
const copy=(t:TownState)=>importSave(ix,exportSave(t,new Date()));
function back(t:TownState){
  for(let d=0;d<5 && t.outings.length;d++) t=rest(ix,t,heroNames);
  return t;
}
const trip=(t:TownState)=>back(launch(ix,t,heroNames));
const twice=()=>trip(trip(guild()));
describe("Personal memories",()=>{
  it("learns only at homecoming and saves pending promises in flight",()=>{
    const t=guild(), out=launch(ix,t,heroNames);
    expect(out.companions.heard).toEqual([]);
    const home=back(out);
    expect(home.companions.requests).toHaveLength(0);
    const again=trip(home);
    const q=again.companions.requests[0]!;
    expect(q.state).toBe("open");
    const accepted=answer(again,q.id,"accepted");
    expect(q.state).toBe("open");
    expect(accepted.party).toEqual(again.party);
    const away=launch(ix,accepted,heroNames);
    expect(away.companions.requests[0]?.answered).toBeUndefined();
    const returned=back(copy(away));
    expect(returned.companions.requests[0]?.state).toBe("together");
    expect(copy(returned).companions).toEqual(returned.companions);
  });
  it("upgrades a version 28 save without inventing earlier relationships",()=>{
    const file=JSON.parse(exportSave(guild(),new Date()));
    delete file.town.companions;
    file.version=file.town.version=28;
    const loaded=importSave(ix,JSON.stringify(file));
    expect(loaded.companions.bonds).toEqual({});
    expect(trip(loaded).companions.heard).toHaveLength(1);
  });
  it("records concurrent returns by outing id without double counting, and remembers loss",()=>{
    const t=guild(), o=launch(ix,t,heroNames).outings[0]!;
    const [a,b,c,d]=o.party;
    const first={...o,result:{...o.result,party:[a!,b!]}};
    const second={...o,id:"other",result:{...o.result,party:[c!,{...d!,condition:"dead" as const}]}};
    rememberCrew(ix,t,first);
    rememberCrew(ix,t,second);
    rememberCrew(ix,t,first);
    expect(t.companions.bonds[a!.id]).toMatchObject([{id:b!.id,returns:1}]);
    expect(t.companions.bonds[c!.id]).toMatchObject([{id:d!.id,lost:t.day,returns:0}]);
    expect(t.companions.requests).toHaveLength(0);
  });
  it("remembers a request after the journal expires, even with the pair reversed",()=>{
    const t=twice(), q=t.companions.requests[0]!;
    const o=launch(ix,t,heroNames).outings[0]!;
    o.result.party=[q.friend,q.who].map(id=>t.roster.find(h=>h.id===id)!);
    q.answered=t.day;
    t.day+=16;
    rememberCrew(ix,t,o);
    expect(t.companions.requests).toHaveLength(0);
  });
  it("makes gratitude directional without altering the town RNG",()=>{
    const t=guild(), before=t.seed, o=launch(ix,t,heroNames).outings[0]!;
    const [a,b,c]=o.party;
    o.result.party=[a!,b!];
    o.result.rescued=[c!];
    rememberCrew(ix,t,o);
    expect(trust(t.companions.bonds[c!.id]![0]!)).toBeGreaterThan(1);
    expect(t.companions.bonds[a!.id]?.some(x=>x.id===c!.id)).toBe(false);
    expect(t.seed).toBe(before);
  });
  it("keeps story choices separate from combat and recognises a broken promise on return",()=>{
    const t=twice(), q=t.companions.requests[0]!;
    const split={...t,party:t.party.filter(id=>id!==q.friend)};
    const promised=answer(split,q.id,"accepted");
    expect(departureRisks(ix,promised).join(" ")).toContain("promised");
    const yes=launch(ix,promised,heroNames);
    const no=launch(ix,answer(split,q.id,"declined"),heroNames);
    expect(no.outings[0]!.result).toEqual(yes.outings[0]!.result);
    expect(back(yes).companions.requests[0]?.state).toBe("apart");
    expect(back(no).companions.requests[0]?.state).toBe("declined");
  });
  it("defers reminders and pauses for unavailable companions",()=>{
    const t=twice(), q=t.companions.requests[0]!;
    const later=answer(t,q.id,"later");
    const asks=(u:TownState)=>conversations(ix,u,false).some(s=>s.id===q.id);
    expect(asks(later)).toBe(false);
    later.day+=2;
    expect(asks(later)).toBe(true);
    const away=launch(ix,{...later,party:later.party.filter(id=>id!==q.who)},heroNames);
    expect(waitingFor(away,q)).toContain("away");
    expect(asks(away)).toBe(false);
    later.roster=later.roster.filter(h=>h.id!==q.friend);
    reconcile(later);
    expect(later.companions.requests).toHaveLength(0);
  });
  it("voices the same request differently and names a real companion",()=>{
    const t=twice(),q=t.companions.requests[0]!,h=t.roster.find(x=>x.id===q.who)!;
    const words=(alignment:string,classId:string)=>companionWords({...h,alignment,classId},q);
    expect(words("evil","mage")).toContain("Put "+q.name);
    expect(words("good","cleric")).toContain("please");
    expect(words("neutral","scout")).toContain("take point");
  });
});
