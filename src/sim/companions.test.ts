import {compensation,opinion,rememberMaster,passedOver} from "./town/loyalty";
import {dismiss} from "./town/roster";
import {departureRisks} from "./town/career";
import {describe,expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown,launch,rest,type TownState} from "./town";
import {crewPlan,settlePromise,answer,rememberCrew,waitingFor,trust,reconcile} from "./town/companions";
import {exportSave,importSave} from "./save";
import {suggestSwap} from "../ui/town/Companions";
import {conversations,note,ledgerFor} from "../ui/tutorial/conversations";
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
    expect(opinion(t,c!.id).score).toBe(2);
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
  it("tracks independent crews, row changes and substitutions without losing trust",()=>{
    const t=guild(), o=launch(ix,t,heroNames).outings[0]!;
    const [a,b,c,d]=o.party;
    for(const h of t.roster) h.morale=50;
    const crews=[[a!,b!],[c!,d!]];
    for(let n=0;n<6;n++){
      const party=crews[n%2]!;
      rememberCrew(ix,t,{...o,id:"trip"+n,heroes:party.map(h=>h.id),
        result:{...o.result,party,roomsVisited:1,outcome:"returned"}});
    }
    const ids=[b!.id,a!.id];
    expect(crewPlan(ix,copy(t),ids).boost).toHaveLength(2);
    expect(crewPlan(ix,t,[c!.id,d!.id]).count).toBe(3);
    expect(crewPlan(ix,t,[a!.id,c!.id]).count).toBe(0);
    expect(t.companions.bonds[a!.id]![0]!.returns).toBe(3);
    const out=launch(ix,{...t,party:ids},heroNames);
    expect(out.outings[0]!.party.map(h=>h.morale)).toEqual([51,51]);
    expect(out.outings[0]!.result.log.some(e=>e.text.includes("Trusted cover"))).toBe(true);
    t.roster.find(h=>h.id===a!.id)!.injuries.push({id:library.injuries[0]!.id,days:1});
    expect(crewPlan(ix,t,ids).boost).toEqual([]);
    expect(crewPlan(ix,t,ids).cover).toEqual({});
  });
  it("attributes a battlefield revival to the healer only on return",()=>{
    const t=guild(),o=launch(ix,t,heroNames).outings[0]!;
    const [a,b]=o.party;
    const combat=o.result.log.find(e=>e.combat)!;
    o.result.log.push({...combat,floor:2,combat:{...combat.combat!,kind:"revived",actor:a!.id,target:b!.id}});
    rememberCrew(ix,t,o);
    expect(t.companions.bonds[b!.id]!.find(x=>x.id===a!.id)?.revived?.floor).toBe(2);
    expect(t.companions.bonds[a!.id]!.find(x=>x.id===b!.id)?.revived).toBeUndefined();
  });
  function broken(){
    const t=twice(),q=t.companions.requests[0]!;
    t.roster.find(h=>h.id===q.who)!.motivation="glory";
    t.party=t.party.filter(id=>id!==q.friend);
    return copy(trip(answer(t,q.id,"accepted")));
  }
  it("repairs an actual broken promise, or settles it exactly once",()=>{
    const t=broken(),q=t.companions.requests[0]!;
    expect(q.state).toBe("apart");
    expect(conversations(ix,t,false).some(s=>s.request===q && s.priority==="urgent")).toBe(true);
    expect(q.price).toBeGreaterThan(0);
    const settled=settlePromise({...t,gold:q.price!},q.id);
    expect(settled.gold).toBe(0);
    expect(copy(settled).companions.decisions?.at(-1)?.text).toContain("Paid "+q.price+" gold");
    expect(settlePromise(settled,q.id)).toBe(settled);
    const paired={...t,party:[...t.party,q.friend]};
    expect(trip(paired).companions.requests[0]?.state).toBe("apart");
    const repaired=trip(answer(paired,q.id,"accepted"));
    expect(repaired.companions.requests[0]?.state).toBe("together");
    expect(repaired.roster.some(h=>h.id===q.who)).toBe(true);
  });
  it("gives final notice even with chatter off and honours the full deadline",()=>{
    let t=broken();
    const q=t.companions.requests[0]!;
    t.gold=500;
    expect(q.mayLeave).toBe(true);
    for(let i=0;i<5;i++) t=rest(ix,t,heroNames);
    expect(t.day).toBe(q.deadline);
    expect(t.roster.some(h=>h.id===q.who)).toBe(true);
    expect(conversations(ix,t,false).some(s=>s.title==="Final notice")).toBe(true);
    t=rest(ix,t,heroNames);
    expect(t.roster.some(h=>h.id===q.who)).toBe(false);
    expect(t.companions.requests[0]?.state).toBe("expired");
    const card=copy(t).companions.exits!.at(-1)!;
    expect(card.hero.id).toBe(q.who);
    expect(card.reason).toContain(q.name);
    expect(card.trips).toBeGreaterThan(0);
    expect(conversations(ix,t,false).some(x=>x.id.startsWith("crew-exit-"))).toBe(true);
  });
  it("pauses on the last day of recovery, then lets a disappointed hero stay",()=>{
    let t=broken();
    const q=t.companions.requests[0]!;
    q.mayLeave=false;
    q.deadline=t.day;
    t.roster.find(h=>h.id===q.friend)!.injuries.push({id:library.injuries[0]!.id,days:1});
    t=rest(ix,t,heroNames);
    expect(t.companions.requests[0]?.deadline).toBe(t.day);
    expect(t.companions.requests[0]?.state).toBe("apart");
    t=rest(ix,t,heroNames);
    expect(t.roster.some(h=>h.id===q.who)).toBe(true);
    expect(t.companions.master?.[q.who]?.score).toBe(-3);
    expect(t.companions.bonds[q.who]!.find(x=>x.id===q.friend)?.doubts).toBeUndefined();
  });
  it("ties a scholar’s request to an explored floor and warns about a shallow target",()=>{
    const t=guild(),o=launch(ix,t,heroNames).outings[0]!;
    const party=o.party.slice(0,2);
    for (const h of party) h.motivation="knowledge";
    for (let n=0;n<3;n++) {
      const trip={...o,id:"study"+n,result:{...o.result,party,deepestFloor:2}};
      if(n===1) trip.result.party=[...party,{...o.party[2]!,condition:"dead"}];
      rememberCrew(ix,t,trip);
    }
    const q=t.companions.requests[0]!;
    expect(q.target).toBe(2);
    expect(departureRisks(ix,answer(t,q.id,"accepted")).join(" ")).toContain("floor 2");
  });
  it("keeps loyalty independent from friendships, including older histories",()=>{
    const t=twice(),q=t.companions.requests[0]!;
    const b=t.companions.bonds[q.who]![0]!;
    b.doubts=2;
    const old=copy(copy(t));
    expect(opinion(old,q.who).score).toBe(-2);
    expect(trust(old.companions.bonds[q.who]![0]!)).toBe(b.returns);
    const done=trip(answer(t,q.id,"accepted"));
    expect(opinion(done,q.who).score).toBe(1);
    expect(opinion(t,q.who).score).toBe(0);
  });
  it("remembers repeated offences and asks for proof instead of accepting another promise",()=>{
    const t=twice(),q=t.companions.requests[0]!;
    const m=rememberMaster(t,q.who,-3,"Earlier breach");
    m.breaches=1;
    const split={...t,party:t.party.filter(id=>id!==q.friend)};
    const u=trip(answer(split,q.id,"accepted"));
    const r=u.companions.requests[0]!;
    expect(r.deadline).toBe(u.day+4);
    expect(r.mayLeave).toBe(true);
    expect(opinion(copy(u),q.who).breaches).toBe(2);
    const h=u.roster.find(x=>x.id===q.who)!;
    const other=u.roster.find(x=>x.id!==q.friend && x.id!==q.who)!;
    const o=launch(ix,t,heroNames).outings[0]!;
    u.companions.requests=[];
    u.companions.bonds={[h.id]:[{id:other.id,name:other.name,rescues:0,returns:4,last:u.day,floor:1}]};
    rememberCrew({...ix,lib:{...ix.lib,ties:[]}},u,{...o,id:"another",result:{...o.result,party:[h]}});
    const proof=u.companions.requests[0]!;
    expect(proof.friend).toBe(other.id);
    expect(proof.proof).toBe(true);
    expect(answer(u,proof.id,"accepted")).toBe(u);
  });
  it("charges one opportunity for a routine trip with no apology",()=>{
    const t=broken(),q=t.companions.requests[0]!;
    const u=trip({...t,party:[...t.party,q.friend]});
    expect(u.companions.requests[0]!.deadline!-u.day).toBe(4);
    expect(opinion(u,q.who).score).toBe(-2);
  });
  it("quotes a fixed price based on means, motives, experience and previous offences",()=>{
    const t=broken(),q=t.companions.requests[0]!,h=t.roster[0]!;
    expect(compensation({...h,motivation:"comrades"},900,1)).toBeNull();
    expect(compensation({...h,motivation:"glory"},900,2)).toBeNull();
    expect(compensation({...h,motivation:"gold",level:3},200,2)).toBe(85);
    expect(settlePromise({...t,gold:500},q.id).gold).toBe(500-q.price!);
    q.price=null;
    expect(settlePromise(t,q.id)).toBe(t);
  });
  it("lets a close friend react when someone leaves and remembers favouritism",()=>{
    const t=twice(),q=t.companions.requests[0]!,h=t.roster.find(x=>x.id===q.who)!;
    t.companions.bonds[h.id]!.find(b=>b.id===q.friend)!.returns=17;
    for(let i=0;i<6;i++) passedOver(t,h);
    expect(opinion(t,h.id).score).toBe(-1);
    const u=copy(dismiss(ix,t,q.friend));
    expect(opinion(u,h.id).score).toBe(-2);
    expect(conversations(ix,u,false).some(x=>x.hero?.id===h.id && x.text.includes("17 times"))).toBe(true);
  });
  it("suggests a swap without removing the requester or splitting another promise",()=>{
    const t=twice(),q=t.companions.requests[0]!;
    t.party=t.party.filter(id=>id!==q.friend);
    const [a,b]=t.party.filter(id=>id!==q.who);
    const pick=suggestSwap(t,q)!;
    expect(pick.incoming).toBe(q.friend);
    expect(pick.out).not.toBe(q.who);
    expect(t.party).not.toContain(q.friend);
    t.companions.requests.push({...q,id:"other",who:a!,friend:b!,state:"accepted"});
    expect(suggestSwap(t,q)).toBeUndefined();
  });
  it("keeps one acknowledgement across intervening advice",()=>{
    const t=guild();
    const line={day:2,id:"crew-test-reply",title:"Understood",name:"Wat",text:"Fine."};
    const book=note(note(ledgerFor(t),line),{...line,id:"other"});
    expect(note(book,{...line,day:3}).journal).toHaveLength(2);
  });
  it("voices the same request differently and names a real companion",()=>{
    const t=twice(),q=t.companions.requests[0]!,h=t.roster.find(x=>x.id===q.who)!;
    const words=(alignment:string,classId:string)=>companionWords({...h,alignment,classId},q);
    expect(words("evil","mage")).toContain("Put "+q.name);
    expect(words("good","cleric")).toContain("please");
    expect(words("neutral","scout")).toContain("take point");
  });
});
