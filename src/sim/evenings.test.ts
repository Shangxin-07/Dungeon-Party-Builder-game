import {draw} from "./town/episodes";
import {describe,it,expect} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown,launch,rest,hire,hirePrice,type TownState} from "./town";
import {eveningDay,chooseEvening,pauseReason} from "./town/evenings";
import {rememberMaster,opinion} from "./town/loyalty";
import {exportSave,importSave} from "./save";
import {heroSheet} from "./hero";
const ix=indexLibrary(library);
const copy=(t:TownState)=>importSave(ix,exportSave(t,new Date()));
function ready(place="tavern"){
  const t=autoStart(ix,newTown(ix,heroNames,1));
  t.buildings[place]=1;
  // Select the fencing manual in this fixture, independent of campaign order.
  if(place==="library")for(let i=0;i<5;i++){
    (t.sceneCounts??={})["shelf-0"]=i;
    if(draw(structuredClone(t),"shelf-0",5)===0)break;
  }
  for(const h of t.roster)t.records[h.id]!.trips=2;
  const [a,b]=t.roster;
  for(const [x,y] of [[a!,b!],[b!,a!]] as const)
    t.companions.bonds[x.id]=[{id:y.id,name:y.name,last:t.day,floor:1,returns:2,rescues:0}];
  t.gold=500;
  return t;
}
const open=(t:TownState)=>{eveningDay(ix,t,heroNames);return t.evenings!.pending!};
describe("Town life",()=>{
  it("offers a shared table once, keeps rolls stable and requires the guests to be present",()=>{
    const t=ready(),seed=t.seed,e=open(t);
    expect(e.kind).toBe("tavern");
    expect(t.seed).toBe(seed);
    const saved=copy(t);
    expect(saved.evenings).toEqual(t.evenings);
    const out=launch(ix,t,heroNames);
    expect(pauseReason(out,e)).toBeTruthy();
    expect(chooseEvening(ix,out,e.day,0)).toBe(out);
    const u=chooseEvening(ix,saved,e.day,0);
    expect(u.gold).toBe(488);
    expect(u.companions.bonds[e.who]![0]?.drinks).toBe(1);
    expect(chooseEvening(ix,u,e.day,0)).toBe(u);
    expect(chooseEvening(ix,{...t,gold:0},e.day,0).gold).toBe(0);
  });
  it("distinguishes brawls from repairable fires and never damages a venue without a choice",()=>{
    const t=ready(),e=open(t);
    e.roll=1;
    expect(chooseEvening(ix,t,e.day,2).damaged).toContain("tavern");
    expect(chooseEvening(ix,t,e.day,1).damaged).not.toContain("tavern");
    e.roll=15;
    expect(chooseEvening(ix,t,e.day,2).evenings!.log[0]!.text).toContain("brawl");
    t.day+=3;
    open(t);
    expect(t.evenings?.pending).toBeUndefined();
    expect(t.damaged).not.toContain("tavern");
  });
  it("keeps the crooked Guild Hall sign for three days",()=>{
    const t=ready(),e=open(t);
    t.roster.find(h=>h.id===e.who)!.alignment="good";
    e.roll=65;
    const u=copy(chooseEvening(ix,t,e.day,2));
    expect(u.evenings?.paint?.sign).toBe("GUILD HALLL");
    u.day+=3;open(u);
    expect(u.evenings?.paint).toBeUndefined();
  });
  it("sends barrels into the Diggings without making population negative",()=>{
    const t=ready(),e=open(t);
    t.roster.find(h=>h.id===e.who)!.alignment="neutral";
    e.roll=90;
    t.dungeon.floors[0]!.population=1;
    const u=chooseEvening(ix,t,e.day,2);
    expect(u.dungeon.floors[0]!.population).toBe(0);
    expect(t.dungeon.floors[0]!.population).toBe(1);
    t.dungeon.floors[0]!.population=0;
    expect(chooseEvening(ix,t,e.day,2).dungeon.floors[0]!.population).toBe(0);
  });
  it("queues a barrel scare for an away crew and leaves the expedition intact",()=>{
    const t=ready(),e=open(t);
    t.roster.find(h=>h.id===e.who)!.alignment="neutral";
    e.roll=40;
    const party=t.party.filter(id=>id!==e.who && id!==e.other);
    const out=launch(ix,{...t,party},heroNames);
    let u=copy(chooseEvening(ix,out,e.day,2));
    expect(u.outings[0]?.barrelScare).toBe(true);
    expect(u.outings[0]?.result).toEqual(copy(out).outings[0]?.result);
    for(let i=0;i<5 && u.outings.length;i++)u=rest(ix,u,heroNames);
    expect(u.news.filter(n=>n.text.includes("ducked a falling"))).toHaveLength(1);
  });
  it("cycles everyone's hair without modifying saved identities or equipment",()=>{
    const t=ready(),e=open(t);
    t.roster.find(h=>h.id===e.who)!.alignment="evil";
    e.roll=60;
    const u=copy(chooseEvening(ix,t,e.day,2));
    const donors=u.evenings!.wigs!.donors;
    expect(new Set(Object.values(donors).map(x=>x.id))).toEqual(new Set(t.roster.map(h=>h.id)));
    for(const h of t.roster)expect(donors[h.id]!.id).not.toBe(h.id);
    u.day+=2;open(u);
    expect(u.evenings?.wigs).toBeUndefined();
  });
  it("records research, delayed lessons and curses without stacking the technique",()=>{
    const t=ready("library");
    const id=library.monsters[0]!.id;
    t.records[t.roster[0]!.id]!.seen=[id];
    const e=open(t);
    expect(e.kind).toBe("library");
    expect(chooseEvening(ix,t,e.day,0).research.monsters[id]).toBe(12);
    const lesson=copy(chooseEvening(ix,t,e.day,1));
    const reader=(u:TownState)=>u.roster.find(h=>h.id===e.who)!;
    expect(reader(lesson).technique).toBeFalsy();
    lesson.day+=2;open(lesson);
    expect(heroSheet(ix,reader(lesson)).derived.attack).toBe(heroSheet(ix,reader(t)).derived.attack+1);
    e.roll=5;
    const cursed=copy(chooseEvening(ix,t,e.day,2));
    cursed.day+=2;open(cursed);
    expect(reader(cursed).fatigue).toBe(30);
    open(cursed);
    expect(reader(cursed).fatigue).toBe(30);
  });
  it("rotates speakers and prevents repeated living ink bonuses",()=>{
    const t=ready("library"),e=open(t);
    e.roll=100;
    const read=chooseEvening(ix,t,e.day,2);
    const reader=read.roster.find(h=>h.id===e.who)!;
    expect(reader.livingInk).toBe(true);
    read.day+=8;
    const next=open(read);
    expect(next.who).not.toEqual(e.who);
    expect(next.title).not.toBe(e.title);
    next.who=e.who;
    next.roll=100;
    const again=chooseEvening(ix,read,next.day,2);
    expect(again.roster.find(h=>h.id===e.who)!.stats.INT).toBe(reader.stats.INT);
  });
  it("keeps a referral through recruit refresh and links both people only on hire",()=>{
    const t=ready();t.companions.bonds={};
    const e=open(t);
    expect(e.kind).toBe("invite");
    const invited=chooseEvening(ix,t,e.day,0);
    expect(invited.roster).toHaveLength(t.roster.length);
    const u=rest(ix,copy(invited),heroNames);
    const guest=u.recruits.find(h=>h.id===e.guest!.id)!;
    expect(hirePrice(ix,u,guest)).toBe(ix.lib.town.hireCost-20);
    const v=hire(ix,u,guest.id,"fighter");
    expect(v.evenings?.visitor).toBeUndefined();
    expect(v.companions.bonds[e.who]![0]?.connection).toBe(e.relation);
    expect(v.companions.bonds[guest.id]![0]?.id).toBe(e.who);
    expect(opinion(v,e.who).score).toBe(1);
    u.day=e.day+5;open(u);
    expect(u.recruits.some(x=>x.id===guest.id)).toBe(false);
  });
  it("lets a loyal hero give supplies or help later",()=>{
    const t=ready();t.companions.bonds={};
    for(const r of Object.values(t.records))r.trips=1;
    rememberMaster(t,t.roster[0]!.id,1,"Kept promise");
    const e=open(t);
    expect(e.kind).toBe("gift");
    expect(chooseEvening(ix,t,e.day,1).stash.length).toBe(t.stash.length+2);
    const u=chooseEvening(ix,t,e.day,0);
    u.day+=2;open(u);
    expect(u.materials.timber).toBe((t.materials.timber??0)+4);
  });
});

it("rotates supper terms and honours the saved prices and rest effects",()=>{
  const menus=new Set<string>();
  for(let i=0;i<4;i++){
    const t=ready();
    (t.sceneCounts??={})["tavern-menu"]=i;
    const e=open(t);
    menus.add(e.choices.join("/"));
    for(const h of t.roster)h.fatigue=12;
    const saved=copy(t);
    const paid=chooseEvening(ix,saved,e.day,0);
    expect(paid.gold).toBe(500-e.cost!);
    const free=chooseEvening(ix,saved,e.day,1);
    expect(free.gold).toBe(500);
    expect(free.roster.find(x=>x.id===e.who)!.fatigue).toBe(12-[0,4,3,5][i]!);
  }
  expect(menus.size).toBe(4);
});
