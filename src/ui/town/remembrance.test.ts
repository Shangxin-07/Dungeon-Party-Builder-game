import {describe,expect,it} from "vitest";
import {heroNames} from "../../content";
import {autoStart,newTown,newRecord} from "../../sim/town";
import {bury,newBody,resurrect} from "../../sim/town/bodies";
import {tributeDay} from "../../sim/town/legacy";
import {exportSave,importSave} from "../../sim/save";
import {ix} from "../game";
import {memorialCounts,remembrance,townHistory} from "./remembrance";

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
