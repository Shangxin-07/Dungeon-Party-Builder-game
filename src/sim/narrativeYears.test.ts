import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {autoStart,newTown,type TownState} from "./town";
import {calendarMorning} from "./town/calendar";
import {draw} from "./town/episodes";
import {eveningDay} from "./town/evenings";
import {familyEmergency,illnessRisk,respite} from "./town/familyLoss";
import {feasts} from "./town/festivals";
import {investigateReturn,pitch,respond} from "./town/investigations";
import {rememberMaster} from "./town/loyalty";
import {grant,leaveDay,thoughts} from "./town/leave";
import {household,syncFamilies} from "./town/origins";
import {latest,preference,relationshipDay} from "./town/relationships";
import {pursuits} from "./town/threads";
import {previewLine,takeLine,takePath} from "./town/variation";
import {tradeDates} from "./town/weather";
import {DAYS_PER_YEAR} from "./town/year";

const guild=()=>autoStart(ix,newTown(ix,heroNames,4));
const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
const tick=(t:TownState)=>leaveDay(ix,t,()=>{throw Error("Unexpected departure");});

it("previews stories without spending a path, saves the prefix and avoids boundary repeats",()=>{
  let t=guild();
  const cards=["a","b","c","d","e","f"];
  let previous="";
  for(let year=0;year<10;year++){
    const seen=new Set<string>();
    for(let i=0;i<6;i++){
      const before=structuredClone(t);
      const line=previewLine(t,"demo",cards);
      expect(t).toEqual(before);
      if(i===3)t=reload(t);
      t.seed++;
      const seed=t.seed;
      takePath(t,"another");
      expect(takeLine(t,"demo",cards)).toBe(line);
      expect(line).not.toBe(previous);
      expect(t.seed).toBe(seed);
      seen.add(line);
      previous=line;
    }
    expect(seen.size).toBe(6);
  }
});

it("keeps twelve different courtships and their decisions across years, quarrels and reloads",()=>{
  let t=guild();
  const openings=new Set<string>(),partners=new Set<string>(),vows=new Set<string>();
  const partings=new Set<string>(),repairs=new Set<string>();
  for(let i=0;i<12;i++){
    const first=35+i*364;
    const a="pair-"+i;
    const b=Array.from({length:200},(_,n)=>a+"-"+n)
      .find(id=>preference(t,a,id)===3&&preference(t,id,a)===3)!;
    expect(b).toBeTruthy();
    for(const [id,peer] of [[a,b],[b,a]] as const){
      const template=t.roster[0]!;
      t.roster.push({...structuredClone(template),id,name:id,surname:id});
      t.records[id]={...structuredClone(t.records[template.id]!),joined:first-30};
      t.companions.bonds[id]=[{id:peer,name:peer,returns:5,last:first-1,relationship:"friends",floor:2,rescues:0,
        social:{tables:2,first:first-8,last:first-1,firstEvent:"supper",latest:"supper"}}];
    }
    function meet(offset:number){
      t.day=first+offset;
      relationshipDay(ix,t);
      return latest(t.relationships!.at(-1)!);
    }
    openings.add(meet(0).text);
    const bond=t.companions.bonds[a]![0]!;
    bond.relationship="rivals";
    meet(7);
    bond.relationship="friends";
    meet(14);
    const repaired=t.records[a]!.diary![0]!.words.split("Made peace · ")[1]!;
    expect(repaired).toBeTruthy();
    if(i<6)repairs.add(repaired);
    const partner=meet(28);
    expect(partner.stage).toBe("partners");
    t=reload(t);
    const wedding=meet(84);
    expect(wedding.stage).toBe("married");
    if(i<8){
      partners.add(partner.text);
      vows.add(wedding.text);
    }
    t.companions.bonds[a]![0]!.relationship="estranged";
    for(const offset of [91,98,105])expect(meet(offset).stage).toBe("married");
    t=reload(t);
    const part=meet(112);
    expect(part.stage).toBe("separated");
    if(i<6)partings.add(part.text.slice(part.text.indexOf(" ")));
    expect(meet(119).stage).toBe("separated");
  }
  expect([openings.size,partners.size,vows.size,partings.size,repairs.size]).toEqual([12,8,8,6,6]);
  expect(reload(t).relationships).toEqual(t.relationships);
});

it("rotates every feast and trade day through six years independently of diary eviction",()=>{
  let t=guild();
  const events=new Map<string,Set<string>>();
  function keep(title:string,text:string){
    if(!events.has(title))events.set(title,new Set());
    events.get(title)!.add(text);
  }
  const trade=tradeDates(1);
  for(let day=1;day<=6*DAYS_PER_YEAR;day++){
    t.day=day;
    calendarMorning(t);
    const before=t.calendar?.entries.slice();
    calendarMorning(t);
    expect(t.calendar?.entries).toEqual(before);
    for(const e of t.calendar?.entries.filter(e=>e.day===day)??[]){
      if(e.who)keep(e.title,e.text.split(" “")[0]!.split(" ").slice(1).join(" "));
    }
    for(const f of trade)if((day-f.day)%DAYS_PER_YEAR===0){
      keep(f.title,t.news.find(e=>e.day===day&&e.text.startsWith(f.title))!.text);
    }
    if(day%DAYS_PER_YEAR===0)t=reload(t);
  }
  for(const event of [...trade,...feasts])expect(events.get(event.title)?.size,event.title).toBe(6);
});

it("weights actual birth dates, never rerolls an annual illness and excludes children",()=>{
  const t=guild(),h=t.roster[0]!;
  h.backstory="farmhand";
  delete t.families;
  syncFamilies(ix,t);
  const f=household(t,h.id)!;
  const k=f.kin.sister!;
  f.kin={sister:k};
  const sister=t.people![k.personId!]!;
  expect([17,28,42,55,69,80,90].map(illnessRisk)).toEqual([0,1,8,35,90,200,400]);
  const totals:number[]=[];
  for(const age of [17,27,67,85]){
    sister.life!.born=1-age*DAYS_PER_YEAR;
    let count=0;
    for(let seed=0;seed<1000;seed++){
      t.advisor!.seed=seed;
      t.day=1;
      const picked=familyEmergency(t,f,false);
      if(picked)count++;
      t.day=DAYS_PER_YEAR;
      expect(familyEmergency(t,f,false)).toBe(picked);
    }
    totals.push(count);
  }
  expect(totals[0]).toBe(0);
  expect(totals[1]).toBeLessThan(8);
  expect(totals[2]).toBeGreaterThan(50);
  expect(totals[3]).toBeGreaterThan(300);
});

it.each([true,false])("protects every sibling for two years after a family crisis (leave granted %s)",granted=>{
  let t=guild();
  const [a,b]=t.roster.map(h=>h.id) as [string,string];
  t.roster[0]!.backstory="farmhand";
  delete t.families;
  syncFamilies(ix,t);
  t.families=t.families!.filter(f=>!f.members.includes(b));
  household(t,a)!.members.push(b);
  t.records[a]!.trips=3;
  t.day=30;
  tick(t);
  const role=t.personal!.need!.relative!;
  if(granted)t=grant(t,a,"family");
  t.day+=5;
  tick(t);
  const end=t.day;
  t.personal!.next=end+respite+1;
  t=reload(t);
  const family=household(t,b)!;
  expect(family.kin[role]!.state).toBe(granted?"farewell":"deceased");
  t.day=end+89;
  tick(t);
  expect(t.sceneCounts?.["remembrance/"+a]).toBeUndefined();
  t.day++;
  tick(t);
  t.day++;
  tick(t);
  for(const id of [a,b])expect(t.records[id]!.diary!.filter(e=>e.words.startsWith("Remembering my "+role))).toHaveLength(1);
  t.day=end+respite-1;
  expect(familyEmergency(t,family,true)).toBeUndefined();
  t.day++;
  const next=familyEmergency(t,family,true);
  expect(next).toBeTruthy();
  expect(next).not.toBe(role);
});

it.each(["good","neutral","evil"])("carries six %s investigations from the first clue to the decision",alignment=>{
  let t=guild();
  const id=t.roster[0]!.id;
  t.roster[0]!.alignment=alignment;
  const routes=new Set<number>(),pitches=new Set<string>(),endings=new Set<string>();
  for(let floor=1;floor<=6;floor++){
    const rooms=new Set([floor]);
    investigateReturn(t,t.roster[0]!,rooms);
    const route=t.sceneCounts!["case/"+floor]!;
    routes.add(route);
    t=reload(respond(t,floor,id,"accept"));
    const h=t.roster[0]!;
    investigateReturn(t,h,rooms);
    const q=t.investigations!.at(-1)!;
    pitches.add(pitch(h,t,q));
    t=respond(t,floor,id,alignment==="good"?"share":alignment==="evil"?"sell":"study");
    const history=t.investigations!.at(-1)!.history.join(" ");
    for(const scene of pursuits[route]!)expect(history).toContain(scene);
    endings.add(t.investigations!.at(-1)!.history.at(-1)!.split(pursuits[route]![2])[0]!);
  }
  expect([routes.size,pitches.size,endings.size]).toEqual([6,6,6]);
});

it("describes the tracks of an Ore Golem in a library book",()=>{
  const t=guild(),h=t.roster[0]!;
  t.buildings.library=1;
  t.records[h.id]!.trips=1;
  t.records[h.id]!.seen=["ore-golem"];
  for(let i=0;i<5;i++){
    t.sceneCounts={book:i,"shelf-0":i};
    if(draw(structuredClone(t),"shelf-0",5)===1)break;
  }
  eveningDay(ix,t,heroNames);
  expect(t.evenings?.pending?.text).toContain("tracks of an Ore Golem");
});

it("rejects invalid story cursors and future remembrances without changing legacy counts",()=>{
  const t=guild();
  t.sceneCounts={"legacy":-1};
  expect(reload(t).sceneCounts).toEqual(t.sceneCounts);
  for(const invalid of [-1,1.5]){
    t.sceneCounts={"variation/courting":invalid};
    expect(()=>reload(t)).toThrow(/story history/);
  }
  t.sceneCounts={"remembrance/h1":t.day+1};
  expect(()=>reload(t)).toThrow(/story history/);
});

it("keeps each new trust remark in the hero panel until the next change of opinion",()=>{
  let t=guild();
  const id=t.roster[0]!.id,remarks=new Set<string>();
  for(let i=0;i<6;i++){
    t.day=1+i*15;
    rememberMaster(t,id,i===0?3:1,"Kept a promise");
    t.day+=2;
    tick(t);
    const spoken=t.personal!.events.find(e=>e.id===id&&e.title==="What I think of you");
    expect(spoken?.day).toBe(t.day);
    t=reload(t);
    expect(thoughts(t,t.roster[0]!)).toBe(spoken!.words);
    remarks.add(spoken!.words);
  }
  expect(remarks.size).toBe(6);
});
