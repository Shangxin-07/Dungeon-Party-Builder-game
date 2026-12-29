import {chooseEvening} from "./town/evenings";
import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown,dismiss,type TownState} from "./town";
import {coachReturn,takePupil,lessonSkill,writeFormer} from "./town/succession";
import {retire,retireAt,settlementDay} from "./town/settlement";
import {exportSave,importSave} from "./save";
const ix=indexLibrary(library);
const load=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
function fixture(){
  const t=autoStart(ix,newTown(ix,heroNames,1));
  const [h,x,y]=t.roster;
  t.records[h!.id]!.trips=retireAt(t,h!);
  t.buildings.blacksmith=1;
  return {t,h:h!,x:x!,y:y!};
}

it("accounts for career stage, deep service and resurrection without forcing retirement",()=>{
  const {t,h}=fixture();
  h.motivation="knowledge";h.morale=60;
  const target=retireAt(t,h);
  h.level=5;
  expect(retireAt(t,h)).toBe(target-3);
  t.records[h.id]!.deepest=5;
  t.records[h.id]!.returnsFromDeath=[{day:70,died:69}];
  expect(retireAt(t,h)).toBe(Math.max(12,target-7));
  expect(t.roster).toContain(h);
});

it("continues field lessons after retirement, respects repairs and teaches only once",()=>{
  const {t,h,x,y}=fixture();
  t.companions.bonds[x.id]=[{id:h.id,name:h.name,relationship:"mentor",lessons:2,returns:2,rescues:0,last:1,floor:1}];
  const retired=retire(t,h.id,"Blacksmith");
  const u=load(takePupil(retired,h.id,x.id)),p=u.settlement!.retired[0]!.pupil!;
  const student=u.roster.find(a=>a.id===x.id)!;
  expect(retired.settlement?.retired[0]?.pupil).toBeUndefined();
  expect(()=>takePupil(u,h.id,y.id)).toThrow();
  u.damaged.push("blacksmith");
  coachReturn(ix,u,student);
  expect(p.lessons).toBe(2);
  u.damaged=[];
  coachReturn(ix,u,student);
  coachReturn(ix,u,student);
  expect(p.lessons).toBe(3);
  expect(p.finished).toBe(u.day);
  expect(load(u).settlement!.retired[0]!.pupil!.keepsake).toContain("brass touchmark");
  expect(student.lessons).toEqual([lessonSkill(h)]);
  expect(u.companions.bonds[x.id]![0]?.learned).toBe(lessonSkill(h));
  expect(load(u).records[h.id]?.diary?.[0]?.words).toContain(x.name);
});

it("allows a new pupil after dismissal and keeps the former pupil’s reply separate",()=>{
  const {t,h,x,y}=fixture();
  let u=takePupil(retire(t,h.id,"Advisor"),h.id,x.id);
  u=takePupil(dismiss(ix,u,x.id),h.id,y.id);
  expect(u.settlement!.retired[0]!.pupil!.lessons).toBe(0);
  u=load(writeFormer(u,x.id));
  expect(()=>writeFormer(u,x.id)).toThrow();
  u.day+=2;
  settlementDay(ix,u);
  expect(u.records[x.id]!.dismissedHero!.reply).toBeUndefined();
  u.day++;
  settlementDay(ix,u);
  expect(load(u).records[x.id]!.dismissedHero!.reply?.day).toBe(u.day);
  expect(u.roster.some(a=>a.id===x.id)).toBe(false);
});

it("remembers a veteran's choice about the private pages of a field book after reload",()=>{
  const {t,h}=fixture();
  t.evenings={log:[],last:t.day,recent:[],speakers:[],pending:{day:t.day,kind:"gift",favour:"journal",
    who:h.id,roll:1,title:"The margins",text:"Copy the routes?",choices:["Copy","Keep private"]}};
  const shared=chooseEvening(ix,load(t),t.day,0);
  expect(shared.records[h.id]!.diary?.[0]?.words).toContain("copies of the routes");
  const kept=chooseEvening(ix,load(t),t.day,1);
  expect(kept.records[h.id]!.diary?.some(x=>x.words.includes("Nobody asked"))).toBe(true);
  expect(chooseEvening(ix,kept,t.day,0)).toBe(kept);
});
