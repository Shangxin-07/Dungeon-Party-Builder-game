import {describe,expect,it} from "vitest";
import {heroNames} from "../../content";
import {autoStart,newTown,newRecord} from "../../sim/town";
import {bury,newBody,resurrect} from "../../sim/town/bodies";
import {tributeDay} from "../../sim/town/legacy";
import {exportSave,importSave} from "../../sim/save";
import {ix} from "../game";
import {funeralReadings,memorialCounts,remembrance,townHistory} from "./remembrance";

function loss(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  const h=t.roster.pop()!;
  t.party=t.roster.map(x=>x.id);
  t.gold=700;
  t.buildings.temple=1;
  t.buildings.graveyard=1;
  t.materials["bone-dust"]=10;
  t.memorial.push({heroId:h.id,name:h.name,classId:h.classId,fate:"dead",cause:"raid",
    day:1,floor:0,record:t.records[h.id]??newRecord(1)});
  const body=newBody(t,{...h,condition:"dead",hp:0},1,0);
  t.bodies.push(body);
  return {t,h,body};
}

describe("Graveyard and town history",()=>{
  it("keeps a namesake with no saved ID separate from the hero brought home",()=>{
    const {t,h}=loss();
    const old={name:h.name,classId:h.classId,day:1,floor:2,fate:"lost" as const,record:newRecord(1)};
    t.memorial.push(old);
    expect(memorialCounts(t)).toMatchObject({buried:0,missing:1,fallen:1});
    expect(remembrance(t,old)).toMatchObject({body:undefined,alignment:undefined,status:"Missing",close:[]});
    expect(remembrance(t,t.memorial[0]!).event).toBe("Died defending the town");
  });

  it("preserves the face, name, alignment and lantern visit after burial and reload",()=>{
    const {t,h,body}=loss();
    const u=bury(ix,t,body.id);
    const witness=u.roster[0]!;
    u.day=31;
    u.stories={threads:[],tributes:[{day:1,id:"memory",fallen:h.id,name:h.name,who:witness.id,
      words:"I kept the last apple.",floor:1,grieved:true,comforted:4,ending:"We stood the last watch."}]};
    tributeDay(ix,u,t);
    u.stories.memories=[];
    const saved=importSave(ix,exportSave(u,new Date(0)));
    const card=remembrance(saved,saved.memorial[0]!);
    expect(card).toMatchObject({surname:h.surname,alignment:h.alignment,body:undefined});
    expect(card.tributes[0]?.remembrance?.text).toContain("lantern by the grave");
    expect(memorialCounts(saved).buried).toBe(1);
    expect(townHistory(saved)[0]?.text).toContain(witness.name+" remembered "+h.name);
  });

  it("keeps the Temple return in history without leaving a false grave",()=>{
    const {t,h,body}=loss();
    const u=resurrect(ix,t,body.id);
    expect(memorialCounts(u)).toMatchObject({fallen:0,buried:0});
    expect(townHistory(u).some(e=>e.text.includes(h.name+" returned from the Temple"))).toBe(true);
  });

  it("records a civilian rescue and keeps an unreported seal out of the book",()=>{
    const {t}=loss();
    t.civilianLosses=[{day:2,address:"Mill Lane",fate:"taken",person:{id:"p",name:"Ada",
      relation:"Mira’s mother",connections:[]},rescued:{day:5,by:"Party A"}}];
    t.dungeon.stones[1]={stone:"seal-stone-diggings-cleansed",day:3,setting:"shut",level:1,
      damaged:false,strain:0,crew:["Secret"]};
    const history=townHistory(t);
    expect(history[0]?.text).toContain("Party A brought Ada home");
    expect(history.some(e=>e.text.includes("Secret"))).toBe(false);
    expect(memorialCounts(t).buried).toBe(0);
  });
});

describe("Funerals",()=>{
  it("keeps this loss separate from earlier tributes and other heroes",()=>{
    const {t,h}=loss();
    t.day=6;
    const m=t.memorial[0]!;
    m.day=5;
    const friend=t.roster[0]!;
    const tribute={day:5,id:"now",fallen:h.id,name:h.name,who:friend.id,words:"I kept a place.",floor:1};
    t.stories={threads:[],tributes:[{...tribute,id:"before",day:2,words:"Earlier life."},
      {...tribute,id:"namesake",fallen:"someone-else",words:"Other hero."},tribute]};
    t.records[h.id]!.diary=[{day:6,words:"Later.",milestone:true},
      {day:3,words:"First watch.",milestone:true},{day:2,words:"First watch.",milestone:false},
      {day:3,words:"Day 3 · FIRST   watch!",milestone:false},{day:3,words:"I saw the dawn.",milestone:false}];
    expect(funeralReadings(t,m)).toEqual([
      {source:friend.name,day:5,words:tribute.words},
      {source:h.name+"’s diary",day:3,words:"First watch."},
      {source:h.name+"’s diary",day:3,words:"I saw the dawn."},
    ]);
    expect(funeralReadings(t,{...m,fate:"lost"})).toEqual([]);
  });

  it("saves the chosen words independently and charges for burial only once",()=>{
    const {t,h,body}=loss();
    const reading={source:h.name+"’s diary",day:1,words:"I remember the light."};
    const u=bury(ix,t,body.id,{reading,inscription:"  Our first scout.  "});
    reading.words="Changed";
    const saved=importSave(ix,exportSave(u,new Date(0)));
    expect(saved.memorial[0]?.funeral).toMatchObject({
      inscription:"Our first scout.",reading:{words:"I remember the light."},
    });
    expect(saved.gold).toBe(t.gold-5);
    expect(t.bodies).toHaveLength(1);
    expect(()=>bury(ix,saved,body.id)).toThrow();
    expect(()=>resurrect(ix,saved,body.id)).toThrow();
  });

  it("can keep silence and leave a second body for the Temple",()=>{
    const {t,body}=loss();
    const second=t.roster.pop()!;
    const other=newBody(t,second,1,1);
    t.bodies.push(other);
    const u=bury(ix,t,body.id,{inscription:"  "});
    expect(u.memorial[0]?.funeral?.reading).toBeUndefined();
    expect(u.memorial[0]?.funeral?.inscription).toBeUndefined();
    expect(u.bodies.map(b=>b.id)).toEqual([other.id]);
    expect(resurrect(ix,u,other.id).memorial[0]?.buried).toBe(t.day);
  });
});
