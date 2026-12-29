import {storyReturn,chapterChoice,chapterText,personalDay} from "./town/stories";
import {succession,retireAt,veteranGoal} from "./town/settlement";
import {dreams} from "./town/settlement";
import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,hire,newTown} from "./town";
import {callFriend,credit,retire,savings,settlementDay,spend,toggleCare,venueVisit} from "./town/settlement";
import {payDay} from "./town/pay";

import {newRecord} from "./town/state";
import {exportSave,importSave} from "./save";
const ix=indexLibrary(library);
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,1));
  t.camp=false;t.gold=500;
  t.buildings["guild-hall"]=1;
  const h=t.roster[0]!,x=t.roster[1]!;
  for(const [p,q] of [[h,x],[x,h]] as const){
    t.records[p.id]={...newRecord(t.day),trips:retireAt(t,p)};
    t.companions.bonds[p.id]=[{id:q.id,name:q.name,last:t.day,floor:1,returns:3,rescues:0}];
  }
  return {t,h,x};
}
it("only credits money actually paid and never takes a bet from the guild",()=>{
  const {t,h,x}=guild();
  h.owed=8;t.gold=3;
  payDay(ix,t);
  expect(savings(t,h)).toBe(3);
  expect(h.owed).toBe(5);
  t.buildings.tavern=1;credit(t,x,4);
  venueVisit(ix,t,h,x,0);
  expect([savings(t,h),savings(t,x),t.gold]).toEqual([6,1,0]);
});
it("forms friendships and gives personal gifts",()=>{
  const {t,h,x}=guild();t.buildings.tavern=1;
  venueVisit(ix,t,h,x,3);
  expect(t.companions.bonds[x.id]![0]!.relationship).toBe("friends");
  credit(t,h,8);spend(ix,t,h);
  expect(savings(t,h)).toBe(4);
  expect(t.gold).toBe(500);
});
it("fills an empty slot without replacing issued gear or charging the treasury",()=>{
  const {t,h}=guild();
  h.classId="fighter";h.equipment={weapon:"axe"};
  credit(t,h,500);
  spend(ix,t,h);
  expect(h.equipment.weapon).toBe("axe");
  expect(Object.values(h.equipment)).toContain("chainmail");
  expect(savings(t,h)).toBe(500-ix.item("chainmail").value);
  expect(t.gold).toBe(500);
});
it("announces a new ambition once, without forcing a retirement",()=>{
  const {t,h}=guild();
  const previous=structuredClone(t);
  previous.records[h.id]!.trips=9;
  t.records[t.roster[1]!.id]!.trips=9;
  settlementDay(ix,t,previous);
  settlementDay(ix,t,structuredClone(t));
  expect(t.stories?.memories?.filter(m=>m.title==="After the pit")).toHaveLength(1);
  expect(t.roster).toContain(h);
});
it("pairs study a known monster and can avoid the forbidden folio",()=>{
  const {t,h,x}=guild();t.buildings.library=1;
  const id=library.monsters[0]!.id;t.records[h.id]!.seen=[id];
  venueVisit(ix,t,h,x,0);
  expect(t.research.monsters[id]).toBe(15);
  const u=toggleCare(t);
  venueVisit(ix,u,u.roster[0]!,u.roster[1]!,0);
  expect(u.research.monsters[id]).toBe(23);
});
it("sparring leads to teaching, rivalry or a short injury",()=>{
  for(const roll of [1,2,5]){
    const {t,h,x}=guild();t.buildings["training-yard"]=1;
    venueVisit(ix,t,h,x,roll);
    if(roll===5)expect(h.injuries[0]?.days).toBe(1);
    else expect(t.companions.bonds[x.id]![0]!.relationship).toBe(roll===1?"mentor":"rivals");
  }
});
it("each veteran can introduce a recruit only once and the tie survives signing",()=>{
  const {t,h}=guild();
  const u=callFriend(ix,t,h.id,heroNames);
  const guest=u.recruits[0]!;
  expect(u.evenings!.visitor!.until).toBe(t.day+4);
  u.roster.pop();
  const hired=hire(ix,u,guest.id);
  expect(hired.companions.bonds[guest.id]![0]!.id).toBe(h.id);
  expect(hired.evenings?.visitor).toBeUndefined();
  expect(()=>callFriend(ix,hired,h.id,heroNames)).toThrow();
});
it("retirement releases work and kit, persists, and depends on repairs",()=>{
  const {t,h}=guild();t.buildings.blacksmith=1;
  h.pack=["bandages"];t.research.desks=[{hero:h.id}];
  t.party=[h.id];t.leader=h.id;
  t.parties=[{name:"First",heroes:[h.id],leader:h.id,porters:[],orders:t.orders}];
  h.owed=3;
  expect(()=>retire(t,h.id,"Blacksmith")).toThrow();
  delete h.owed;
  const u=importSave(ix,exportSave(retire(t,h.id,"Blacksmith"),new Date()));
  expect(u.roster).toHaveLength(t.roster.length-1);
  expect(u.research.desks).toHaveLength(0);
  expect(u.parties[0]?.heroes).toEqual([]);
  expect(u.stash).toContain("bandages");
  expect(u.settlement?.retired[0]?.hero.name).toBe(h.name);
  u.day+=7;u.damaged.push("blacksmith");
  const before=u.materials["iron-bands"]??0;
  settlementDay(ix,u);
  expect(u.materials["iron-bands"]??0).toBe(before);
  u.day+=7;u.damaged=[];settlementDay(ix,u);
  expect(u.materials["iron-bands"]).toBeGreaterThan(before);
});

it("spreads early ambitions across roles and remembers them after roster changes",()=>{
  const {t,h}=guild();
  t.roster.forEach(p=>{p.favourite="tavern";});
  const goals=dreams(t);
  expect(new Set(t.roster.slice(0,3).map(p=>goals[p.id])).size).toBe(3);
  settlementDay(ix,t);
  t.roster.reverse();
  h.favourite="library";
  expect(dreams(t)).toEqual(goals);
});

it("passes a map separately from the successor's own quest and restores a vacant party",()=>{
  const {t,h,x}=guild();
  t.stories={threads:[{who:h.id,name:h.name,key:"farm",stage:"done",chapter:"lead"},
    {who:x.id,name:x.name,key:"kin",stage:"offer"}]};
  t.parties=[{heroes:[h.id],name:"First",porters:[],orders:t.orders}];
  expect(retireAt(t,h)).toBeGreaterThan(10);
  const u=importSave(ix,exportSave(retire(t,h.id,"Advisor",x.id),new Date()));
  const v=succession(u,0,x.id);
  expect(v.parties[0]?.former?.[0]?.replacement).toBe(x.name);
  storyReturn(v,[v.roster.find(p=>p.id===x.id)!],3);
  expect(v.stories!.threads[0]!.chapter).toBe("search");
  storyReturn(v,[v.roster.find(p=>p.id===x.id)!],4);
  expect(v.stories!.threads[0]!.chapter).toBe("found");
  expect(chapterText(v.stories!.threads[0]!)).toContain(h.name+" told me");
  const w=chapterChoice(ix,v,h.id,"keep");
  expect(w.stash).toContain("legacy-farm");
  expect(w.stories!.threads[1]!.stage).toBe("offer");
  expect(succession(w,0).settlement?.archives?.[0]?.name).toBe("First");
});
it("a retired hero's open quest doesn't stop others getting quests",()=>{
  const {t,h}=guild();
  t.buildings.blacksmith=1;
  t.stories={threads:[{who:h.id,name:h.name,key:"bell",stage:"offer"}]};
  const u=retire(t,h.id,"Blacksmith");
  personalDay(ix,u,new Set());
  expect(u.stories!.threads[0]!.stage).toBe("offer");
  storyReturn(u,u.roster.filter(x=>!x.porter),3);
  expect(u.stories!.threads.length).toBe(2);
  expect(u.stories!.threads[1]!.who).not.toBe(h.id);
});

it("lets veterans set new goals without pushing retirement further away",()=>{
  const {t,h}=guild();
  const n=retireAt(t,h);
  const goals=new Set();
  for(const term of [1,2,3]){
    t.records[h.id]!.trips=n*term;
    goals.add(veteranGoal(t,h,"Advisor"));
    expect(retireAt(t,h)).toBe(n);
  }
  expect(goals.size).toBe(3);
  expect(veteranGoal(t,h,"Advisor")).toContain("Long service");
});
