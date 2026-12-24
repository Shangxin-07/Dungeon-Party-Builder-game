import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { heroNames, library } from "../content";
import { indexLibrary } from "./library";
import { autoStart, newTown, launchAndWait, type TownState } from "./town";
import { exportSave, importSave } from "./save";
import { endingPage, pageCount, shiftBoard, storyDay } from "./town/story";
import { storyStep } from "./town/progression";
import { checkCamp } from "./town/posts";
import { chooseEvening, eveningDay } from "./town/evenings";
import { connect, pageant, type Visit } from "./town/people";
import { visits } from "./town/visitHistory";
import { grant, leaveDay } from "./town/leave";
import { inviteAdult } from "./town/generations";
import { resolveReflection, tripOutlook } from "./town/convictions";
import { StoryLedger } from "../ui/tutorial/StoryLedger";
import { shelf } from "./town/books";

const ix=indexLibrary(library);
const guild=(seed=4)=>autoStart(ix,newTown(ix,heroNames,seed));
const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
const ledger=(town:TownState)=>renderToStaticMarkup(createElement(StoryLedger,{town,close:()=>{}}));

it("keeps the first shift after the camp opens, even after a roster change",()=>{
  const t=newTown(ix,heroNames,12,{camp:true});
  const first=t.roster[0]!.name;
  expect(ledger(t)).toContain(first);
  Object.assign(t.buildings,ix.lib.opening.unlock);
  checkCamp(ix,t);
  storyDay(ix,t);
  const u=reload(t);
  u.roster.shift();
  expect(shiftBoard(u)).toHaveLength(2);
  expect(shiftBoard(u)[0]).toContain(first);
  expect(shiftBoard(guild())).toEqual([]);
});

it("prioritises a near-complete set over an unrelated mapped lead and lists the missing hunt",()=>{
  const t=guild();
  t.shards["diggings-library"]={lead:1};
  t.materials["shard-warrens"]=2;
  for(const key of ["warrens-library","warrens-cache"])t.shards[key]={found:1};
  const step=storyStep(ix,t);
  expect(step.floor).toBe(2);
  expect(step.goal).toContain("2/3");
  expect(step.text).toMatch(/thin it out.*18 combined/);
  expect(step.missing).toHaveLength(1);
  t.materials["shard-warrens"]=3;
  expect(storyStep(ix,t).text).toContain("Forge");
});

it.each(["bound","mended"])("shows only the earned %s conclusion and the right earlier chapter",way=>{
  const t=guild();
  for(const h of library.hearts)
    t.dungeon.hearts[h.id]={reached:1,shut:{day:t.day,by:"A"}};
  storyDay(ix,t);
  expect(storyStep(ix,t).goal).toContain("last decision");
  t.dungeon.hearts.emberstone!.way={id:way,day:t.day};
  storyDay(ix,t);
  expect(pageCount(ix)).toBe(library.story.length-1);
  expect(endingPage(ix,t,library.hearts[0]!.id)?.id).toBe("the-heart-stilled");
  expect(endingPage(ix,t,"emberstone",way)?.id).toBe("emberstone-"+way);
  expect(endingPage(ix,t,"emberstone",way==="bound"?"mended":"bound")).toBeUndefined();
  expect(storyStep(ix,t).fold).toBe("foremans-pages");
});

it("directs a breach to mending before another hunt",()=>{
  const t=guild();
  t.dungeon.stones[1]={day:1,stone:"test",setting:"shut",damaged:true,strain:1,level:1};
  expect(storyStep(ix,t)).toMatchObject({floor:1,fold:"hearthstone",text:expect.stringContaining("Mend")});
});

it("uses actual trip facts without a rotating homecoming sign-off",()=>{
  const t=guild();
  t.party=t.roster.map(h=>h.id);
  const u=launchAndWait(ix,t,heroNames);
  const entries=u.roster.flatMap(h=>u.records[h.id]!.diary??[]).filter(e=>e.words.startsWith("Trip "));
  expect(entries.length).toBeGreaterThan(0);
  for(const e of entries) {
    expect(e.words).toContain("Floor 1");
    expect(e.words).not.toMatch(/We made it home|echo|above ground|Daylight again/);
  }
});

it.each([true,false])("recalls the decision once when new evidence arrives (change %s)",accept=>{
  const t=guild(),h=t.roster[0]!;
  h.alignment="evil";
  for(const name of ["Petra","Sol","Yara"])tripOutlook(t,h,undefined,undefined,name);
  const u=reload(resolveReflection(t,h.id,accept));
  const hero=u.roster[0]!,r=u.records[h.id]!;
  u.day=r.reflectAfter!;
  tripOutlook(u,hero,undefined,undefined,"Tara");
  u.day++;
  tripOutlook(u,hero,undefined,undefined,"Jo");
  const notes=r.diary!.filter(e=>e.words.includes("Yara")&&e.words.includes("Tara"));
  expect(notes).toHaveLength(1);
  expect(notes[0]!.words).toContain(accept?"changed my mind":"stood by my answer");
});

it("gives fifteen distinct volumes with working choices and remembers the earlier reader",()=>{
  let t=guild();
  t.buildings.library=1;
  t.records[t.roster[0]!.id]!.trips=1;
  const titles=new Set<string>(), labels=new Set<string>();
  for(let n=0;n<15;n++){
    t.day+=12;
    (t.sceneCounts??={}).lastFavour=t.day; // Isolate Library offers from unrelated gifts.
    eveningDay(ix,t,heroNames);
    const e=t.evenings!.pending!;
    expect(e.kind).toBe("library");
    titles.add(e.title);
    labels.add(e.choices.join("|"));
    if(n>=5)expect(e.text).toContain(t.evenings!.readings![e.volume!-5]!.title);
    for(let c=0;c<3;c++) {
      const u=chooseEvening(ix,t,t.day,c);
      expect(u.evenings?.pending).toBeUndefined();
      expect(u.evenings?.readings?.[e.volume!]?.choice).toBe(e.choices[c]!.split(" · ")[0]);
      expect(chooseEvening(ix,u,t.day,c)).toBe(u);
    }
    t=reload(chooseEvening(ix,t,t.day,1));
  }
  expect(titles.size).toBe(15);
  expect(labels.size).toBe(15);
  expect(ledger(t)).toContain(shelf[9]!.title);
});

it.each(["granted","missed"] as const)("follows a %s graduation to the same adult and remembers the frame",outcome=>{
  let t=guild(1);
  const id=t.roster[0]!.id;
  const v:Visit={day:1,scene:pageant,kind:"pastime",outcome:"granted",returned:2};
  connect(t,id,v);
  const child=t.people![v.personId!]!;
  const day=child.life!.born+18*365;
  const grad:Visit={...v,day,follow:{event:"graduation",day:1,decision:"granted"},outcome,
    returned:outcome==="granted"?day+1:undefined};
  t.personal={away:[],requests:{[id]:[v,grad]},next:99999,serial:1,events:[],visits:{},bereaved:{},care:0};
  t.day=day+31;
  const tick=()=>leaveDay(ix,t,()=>{throw Error("unexpected exit")});
  const missing=reload(t);
  missing.people![child.id]!.absence={state:"missing",day};
  leaveDay(ix,missing,()=>{throw Error("unexpected exit")});
  expect(missing.personal!.following).toBeUndefined();
  tick();
  expect(t.personal!.following).toMatchObject({personId:child.id,follow:{event:"frame",decision:outcome}});
  t=reload(grant(t,id,"pastime"));
  t.day++;
  tick();
  t.day+=6;
  tick();
  expect(visits(t,id).at(-1)?.letter).toContain(child.name);
  expect(ledger(t)).toContain("Perfectly level");
  const applicant=inviteAdult(ix,t,child.id).recruits[0]!;
  expect(applicant.roots?.memory).toContain("helped me hang");
});
