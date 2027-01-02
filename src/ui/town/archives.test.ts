import {sketches} from "./Exhibit";
import {nextAdventure} from "./Adventures";
import {adventures,collectionTitle} from "../../sim/town/adventures";
import {sites} from "../../sim/town/archaeology";
import {expect,it} from "vitest";
import {heroNames} from "../../content";
import {ix} from "../game";
import {autoStart,newTown,rest,type TownState} from "../../sim/town";
import {appoint} from "../../sim/town/retirement";
import {credit,retire,savings} from "../../sim/town/settlement";
import {handoverBlock,office,passSeal,successors} from "../../sim/town/guildMaster";
import {exportSave,importSave} from "../../sim/save";
import {chronicle,collection,register} from "./archives";
import {townHistory} from "./remembrance";

const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,44),["fighter","cleric","fighter","mage"]);
  t.day=401;
  t.gold=600;
  t.buildings.blacksmith=1;
  const a=t.roster[0]!,b=t.roster[1]!;
  t.records[a.id]!.trips=120;
  t.records[b.id]!.trips=99;
  t.leadership={score:-2,history:[]};
  credit(t,a,42);
  return {t:retire(retire(t,a.id,"Blacksmith"),b.id),a,b};
}

it("passes the seal without erasing the guild, its promises or the predecessor’s history",()=>{
  const {t,a,b}=guild();
  const u=reload(passSeal(ix,t,a.id,"Blacksmith",undefined,false));
  expect(t.masters).toBeUndefined();
  expect(t.settlement!.retired[0]!.role).toBe("Blacksmith");
  expect(u.closed).toBeUndefined();
  expect(u.settlement!.retired[0]!.role).toBe("At home");
  expect(office(u,u.settlement!.retired[0]!)).toEqual({role:"Guild master",day:t.day});
  expect(savings(u,a)).toBe(42);
  expect(u.leadership).toEqual(t.leadership);
  expect(u.gold).toBe(t.gold);
  expect(u.seed).toBe(t.seed);
  expect(u.records[a.id]!.diary![0]!.words).toMatch(/guild seal/);
  expect(()=>appoint(u,a.id,"Blacksmith")).toThrow();
  expect(()=>passSeal(ix,u,b.id,"At home",a.id,false)).toThrow(/today/);
  const v=rest(ix,u,heroNames);
  expect(successors(v).map(r=>r.hero.id)).toEqual([b.id]);
  expect(()=>passSeal(ix,v,b.id,"At home",undefined,false)).toThrow(/Review/);
  const later=passSeal(ix,v,b.id,"At home",a.id,false);
  expect(office(later,later.settlement!.retired[0]!)).toEqual({role:"At home",day:v.day});
  const w=reload(appoint(later,a.id,"Blacksmith"));
  expect(w.masters).toHaveLength(2);
  expect(townHistory(w).some(e=>e.text===a.name+" passed the guild seal to "+b.name+".")).toBe(true);
  expect(w.settlement?.retired[0]?.role).toBe("Blacksmith");
});

it("makes the final handover a read-only ending and keeps optional old saves free of invented masters",()=>{
  const {t,a,b}=guild();
  expect(reload(t).masters).toBeUndefined();
  const u=reload(passSeal(ix,t,a.id,"Blacksmith",undefined,true));
  expect(u.closed).toBe("retired");
  expect(u.masters?.[0]).toEqual({id:a.id,day:t.day,from:"Blacksmith",name:a.name,ending:true});
  expect(()=>passSeal(ix,u,b.id,"At home",a.id,false)).toThrow();
  expect(chronicle(u).some(e=>e.day===t.day&&e.text.includes("guild seal"))).toBe(true);
  delete u.closed;
  expect(()=>reload(u)).toThrow(/succession/);
});

it("checks the nominee, office, expedition status and saved succession order",()=>{
  const {t,a}=guild();
  expect(()=>passSeal(ix,t,a.id,"At home",undefined,true)).toThrow(/Review/);
  expect(()=>passSeal(ix,t,t.roster[0]!.id,"At home",undefined,true)).toThrow(/Review/);
  expect(handoverBlock(ix,{...t,overland:{active:[null!],visits:[],reports:[]}})).toContain("road crew");
  expect(handoverBlock(ix,{...t,outings:[null!]})).toContain("expedition");
  const u=passSeal(ix,t,a.id,"Blacksmith",undefined,false);
  const term=u.masters![0]!;
  for(const broken of [{day:t.day+1},{day:1},{id:"unknown"},{name:"Another officer"}]){
    expect(()=>reload({...u,masters:[{...term,...broken}]})).toThrow(/succession/);
  }
  expect(()=>reload({...u,day:t.day+1,masters:[term,{...term,day:t.day+1}]})).toThrow(/succession/);
});

it("reads only recorded field witnesses, return dates, family IDs and the last brooch receipt",()=>{
  const {t,a,b}=guild();
  const c=t.roster[0]!;
  t.people={...t.people,namesake:{id:"namesake",role:"friend",name:a.name}};
  t.excavations={5:{floor:5,day:30,id:a.id,name:"A named finder",crew:"Old crew",room:3,
    words:"I found this.",decision:{day:38,choice:"leave"}}};
  const first={day:90,from:{id:a.id,name:a.name},to:{id:b.id,name:b.name}};
  const last={day:110,from:first.to,to:{id:c.id,name:c.name}};
  const relic={name:"Oak brooch",trips:4,kills:10,day:70};
  t.records[b.id]!.received={relic,chain:[first],heir:c.id,heirName:c.name,day:last.day};
  t.records[c.id]!.received={relic,chain:[first,last]};
  const d={id:"thread",destination:"forest-1",place:"Named forest",left:100,back:201,crew:[c.id],names:["The witness"],careful:false};
  t.overland={active:[],reports:[],visits:[],discoveries:[d,{...d,id:"well",back:490}]};
  const before=structuredClone(t);
  expect(collection(t).finds[0]?.f.decision?.choice).toBe("leave");
  expect(collection(t).brooches).toHaveLength(1);
  expect(collection(t).journeys.map(x=>x.story.find)).toEqual(["Shepherd’s whistle"]);
  const book=chronicle(t);
  expect(book.filter(r=>r.text.startsWith(relic.name))).toHaveLength(2);
  expect(book.some(r=>r.day===30&&r.text.includes("A named finder"))).toBe(true);
  expect(book.some(r=>r.day===201&&r.text.includes("The witness"))).toBe(true);
  expect(book.every((e,i)=>e.day<=t.day&&(!i||e.day<=book[i-1]!.day))).toBe(true);
  expect(register(t).get(a.id)).toBe(a.name);
  expect(register(t).get("namesake")).toBe(a.name);
  expect(t).toEqual(before);
});

it("keeps a sketch for each exhibit and recognises the last regional return after the reports have expired",()=>{
  const {t,a}=guild();
  const ids=[...adventures.map(x=>x.id),...Object.keys(sites),"brooch"];
  expect(ids.every(id=>!!sketches[id])).toBe(true);
  const discoveries=adventures.map((x,i)=>({id:x.id,destination:x.destination,place:"Named site",left:30+i*10,back:36+i*10,
    crew:[a.id],names:[a.name],careful:false}));
  t.overland={discoveries,active:[],reports:[],visits:[]};
  expect(chronicle(t).filter(e=>e.text.startsWith(collectionTitle))).toEqual([
    {day:discoveries.at(-1)!.back,text:collectionTitle+" · "+a.name,source:"Museum"}
  ]);
  // Every first visit is finished. The last legendary objective is still available.
  discoveries.pop();
  expect(nextAdventure(t.overland).id).toBe("chorus");
  expect(chronicle(t).some(e=>e.text.startsWith(collectionTitle))).toBe(false);
  discoveries.splice(2);
  expect(nextAdventure(t.overland).id).toBe("fever");
});
