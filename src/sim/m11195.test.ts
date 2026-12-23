import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { library, heroNames } from "../content";
import { Reflection, OutlookPreview } from "../ui/town/Outlook";
import { indexLibrary } from "./library";
import { getAi, type BattleView } from "./ai";
import { partyAlignment } from "./alignment";
import { autoStart, newTown, launchAndWait } from "./town";
import { exportSave, importSave } from "./save";
import { afterSafety, assess } from "./town/safety";
import { crewOutlook, resolveReflection, tripOutlook } from "./town/convictions";
import { caseTrust, respond } from "./town/investigations";
import { opinion, rememberMaster } from "./town/loyalty";
import { verdictWords } from "./town/voice";
import { doubt, motives } from "./priorities";

const ix = indexLibrary(library);
const guild = () => autoStart(ix,newTown(ix,heroNames,4));
const copy = (t:ReturnType<typeof guild>) => importSave(ix,exportSave(t,new Date(0)));

it("uses motivation then outlook to break a scout's tie, never overriding a finisher",()=>{
  const self={heroId:"s",side:"party",hp:20,derived:{maxHp:20},pack:[],character:{motivation:"gold",alignment:"evil"}};
  const a={uid:"a",hp:8,derived:{attack:5,armor:2,evasion:2,spellPower:1}};
  const b={uid:"b",hp:8,derived:{attack:9,armor:3,evasion:1,spellPower:1}};
  const view={self,ix,allies:[self],abilities:()=>[{id:"attack",tags:[]}],targets:()=>[a,b]} as unknown as BattleView;
  const target=()=>getAi("archer")(view);
  expect(target()).toMatchObject({target:"a"});
  self.character.motivation="comrades";
  expect(target()).toMatchObject({target:"b"});
  self.character.motivation="knowledge";
  self.character.alignment="neutral";
  expect(target()).toMatchObject({target:"a"});
  self.character.alignment="evil";
  expect(target()).toMatchObject({target:"b"});
  a.hp=1;
  expect(target()).toMatchObject({target:"a"});
});

it("lets an opposed friend soften one day without cancelling division or changing the bond",()=>{
  const t=guild(), party=t.roster, h=party[0]!, f=party[1]!;
  party.forEach((x,i)=>x.alignment=i<2?"good":"evil");
  const p=partyAlignment(ix,party);
  const link={id:f.id,name:f.name,returns:7,last:2,rescues:0,floor:1,relationship:"friends" as const};
  t.companions.bonds[h.id]=[link];
  const check=()=>crewOutlook(ix,t,party,p,h,3);
  expect(check().friend).toBeUndefined();
  const other=party[2]!;
  t.companions.bonds[h.id]!.push({...link,id:other.id,name:other.name});
  expect(check().facts).toEqual({partyDivided:3,alignmentClash:0,goodEvilFriction:2});
  expect(crewOutlook(ix,t,[h,f],p,h,3).facts.goodEvilFriction).toBe(3);
  expect(renderToStaticMarkup(createElement(OutlookPreview,{town:t,party}))).toContain("if "+other.name+" returns");
});

it("counts an entire rescue only once and remembers names, including a civilian",()=>{
  const t=guild(), h=t.roster[0]!, fallen=t.roster[2]!;
  h.alignment="evil";
  const recovery={rescued:[t.roster[1]!],bodies:[{id:"b",hero:fallen,gear:{},died:1,floor:1}]};
  tripOutlook(t,h,{goodDeeds:0,evilDeeds:1},recovery);
  expect(t.records[h.id]!.reflection).toBeUndefined();
  tripOutlook(t,h,undefined,recovery,"Jo");
  const reasons=copy(t).records[h.id]!.reflection!.reasons;
  expect(reasons).toHaveLength(1);
  for(const name of [t.roster[1]!.name,fallen.name,"Jo"]) expect(reasons[0]!.why).toContain(name);
});

it("credits a protected home only when reached, known and witnessed from town",()=>{
  const t=guild(), h=t.roster[0]!;
  t.roster.forEach(x=>x.alignment="neutral");
  const groups=[{home:"a",address:"Mill Row",route:"shelter" as const,
    people:[{name:"Rob",id:"x",connections:[h.id],relation:"child"}]}];
  afterSafety(ix,t,assess(t,0,groups));
  afterSafety(ix,t,assess(t,12,groups),new Set([h.id]));
  afterSafety(ix,t,assess(t,12,[{...groups[0]!,route:undefined}]));
  expect(t.records[h.id]!.reflection).toBeUndefined();
  afterSafety(ix,t,assess(t,12,groups));
  expect(t.records[h.id]!.reflection?.reasons[0]!.why).toContain("Rob");
  expect(t.records[t.roster[1]!.id]!.reflection).toBeUndefined();
});

it.each(["good","evil"])("remembers a Neutral compromise for a %s dissenter",start=>{
  const ex=indexLibrary({...library,rooms:library.rooms.filter(r=>["event","rest"].includes(r.behaviour)),
    events:library.events.filter(e=>e.id==="pit-pony")});
  const t=guild(), h=t.roster[0]!;
  t.party=t.roster.map(x=>x.id);
  t.roster.forEach(x=>x.alignment=x===h?start:"neutral");
  const u=launchAndWait(ex,t,heroNames);
  expect(u.records[h.id]!.reflection?.toward).toBe("neutral");
  expect(u.records[h.id]!.reflection?.reasons[0]!.why).toContain("harness");
  expect(u.records[t.roster[1]!.id]!.reflection).toBeUndefined();
});

it("lets a trusted investigator disagree once after being backed, in same-day decision order",()=>{
  let t=guild();
  const h=t.roster[0]!;
  h.alignment="evil";
  rememberMaster(t,h.id,4,"Kept my word");
  t.investigations=[1,2,3].map(floor=>({floor,opened:1,found:2,name:h.name,owner:h.id,origin:h.name,history:[]}));
  t=respond(t,3,h.id,"sell");
  expect(caseTrust(t,h,"share").delta).toBe(0);
  t=copy(respond(t,1,h.id,"share"));
  expect(opinion(t,h.id).score).toBe(5);
  expect(t.investigations![0]!.agreed).toBe(false);
  expect(t.investigations![0]!.history.at(-1)).toContain("The listening dead");
  expect(caseTrust(t,h,"study").delta).toBe(-1);
  expect(opinion(respond(t,2,h.id,"study"),h.id).score).toBe(4);
});

it.each([true,false])("retains the explanation through reload and the cooldown (change %s)",accept=>{
  const t=guild(), h=t.roster[0]!;
  h.alignment="evil";
  for(const n of ["Ann","Bea","Cal"]) tripOutlook(t,h,undefined,undefined,n);
  const u=copy(resolveReflection(t,h.id,accept)), hero=u.roster[0]!;
  const html=renderToStaticMarkup(createElement(Reflection,{town:u,h:hero,act:()=>{}}));
  expect(html).toContain("settled until day "+(u.day+(accept?35:45)));
  expect(html).toContain("Ann");
  u.day+=accept?34:44;
  tripOutlook(u,hero,undefined,undefined,"Kit");
  expect(u.records[h.id]!.reflection).toBeUndefined();
  u.day++;
  tripOutlook(u,hero,undefined,undefined,"Kit");
  expect(u.records[h.id]!.reflection?.reasons).toHaveLength(1);
  expect(u.records[h.id]!.verdict?.reasons).toHaveLength(3);
});

it("distinguishes all five temperaments and four motives within each outlook",()=>{
  const h=guild().roster[0]!;
  for(const alignment of ["good","neutral","evil"]){
    h.alignment=alignment;
    expect(new Set(motives.map(motivation=>doubt({alignment,motivation}))).size).toBe(4);
    const words=new Set<string>();
    for(let i=0;i<200;i++) for(const changed of [false,true])
      words.add(verdictWords({...h,id:"hero"+i},changed));
    expect(words.size).toBe(10);
  }
});
