import {expect,it} from "vitest";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {LostPanel} from "../ui/Lost";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {autoStart,newTown,type TownState} from "./town";
import {newBody} from "./town/bodies";
import {callMedic,guildRescuePlan} from "./town/guildRescue";
import {earnFavour,partners,tie} from "./town/guildTies";
import {opinion} from "./town/loyalty";
import {planRescue} from "./town/parties";
import {findHero,maxHp} from "./town/read";

const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
function stranded(floor=1){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  const hero=t.roster.shift()!,helper=t.roster[0]!;
  t.party=t.party.filter(id=>id!==hero.id);
  hero.condition="downed";
  hero.hp=0;
  t.sites.push({id:"s1",day:t.day,heard:t.day,floor,room:2,bodies:[],items:[],trapped:[{hero,until:t.day}]});
  t.lossReports=[{id:"o1",day:t.day,party:"Party A",account:"A porter brought news.",people:[
    {id:hero.id,name:hero.name,alignment:hero.alignment,classId:hero.classId,state:"trapped"}
  ]}];
  earnFavour(t,"rescue",[helper.id],[helper.name],"Hawk Wood");
  return {t,hero,helper,site:t.sites[0]!};
}

it("spends one favour for the chosen survivor and credits only the visiting medic",()=>{
  const {t,hero,site}=stranded();
  const other=t.roster.pop()!,dead=t.roster.pop()!;
  t.party=t.roster.map(h=>h.id);
  site.trapped.unshift({hero:other,until:t.day+1});
  dead.condition="dead";
  site.bodies.push(newBody(t,dead,t.day,site.floor));
  site.items.push({item:"bandages",keep:true,value:1,estimate:1});
  t.lossReports![0]!.people.push({id:other.id,name:other.name,alignment:other.alignment,classId:other.classId,state:"trapped"});
  // The first floor stays free even with an operational cage.
  t.buildings["mine-cage"]=2;
  const original=reload(t);
  const before=structuredClone(original);
  const {guild,medic,scout}=partners(t.regionSeed,"rescue");
  expect(guildRescuePlan(ix,original,site.id)?.cost).toBe(0);
  const after=reload(callMedic(ix,original,site.id,hero.id,guild.id));
  expect(original).toEqual(before);
  const home=findHero(after,hero.id)!;
  expect(home).toMatchObject({condition:"ok",mana:0,hp:Math.max(1,Math.round(maxHp(ix,hero)*ix.lib.rescue.rescuedHpPercent/100)),
    pack:hero.pack,equipment:hero.equipment,identity:hero.identity});
  expect(after.sites[0]).toEqual({...site,trapped:[site.trapped[0]]});
  expect(after.party).toEqual(t.party);
  expect(after.stash).toEqual(t.stash);
  expect(after.cage).toEqual(t.cage);
  expect(after.ledger).toEqual(t.ledger);
  expect(after.companions.bonds).toEqual(t.companions.bonds);
  expect(after.trips).toEqual(t.trips);
  expect(opinion(after,hero.id).score).toBe(3);
  const report=after.lossReports![0]!;
  expect(report.people[0]!.resolved).toContain(medic);
  expect(report.people[1]!.resolved).toBeUndefined();
  expect(report.read).toBeFalsy();
  const saved=tie(after,guild.id);
  expect(saved.aid).toBe(false);
  expect(saved.history[0]).toMatchObject({crew:[],survivor:{id:hero.id,name:hero.name}});
  expect(saved.history[0]!.text).toContain(medic);
  expect(saved.history[0]!.text).not.toContain(scout);
  expect(after.records[hero.id]!.diary!.some(d=>d.words.includes(medic))).toBe(true);
  expect(()=>callMedic(ix,after,site.id,other.id,guild.id)).toThrow(/favour/);
});

it("charges the quoted fare once, honours the last day and clears an empty site",()=>{
  const {t,hero,site}=stranded(2);
  expect(guildRescuePlan(ix,t,site.id)?.block).toBeTruthy();
  expect(()=>callMedic(ix,t,site.id,hero.id,"rescue")).toThrow(/range/);
  t.buildings["mine-cage"]=1;
  const {block,cost}=guildRescuePlan(ix,t,site.id)!;
  expect(block).toBeUndefined();
  expect(cost).toBe(5);
  expect(()=>callMedic(ix,{...t,gold:cost-1},site.id,hero.id,"rescue")).toThrow(/range/);
  expect(()=>callMedic(ix,{...t,damaged:["mine-cage"]},site.id,hero.id,"rescue")).toThrow(/range/);
  expect(tie(t,"rescue").aid).toBe(true);
  const planned=planRescue(ix,t,site.id);
  const u=reload(callMedic(ix,planned,site.id,hero.id,"rescue"));
  expect(u.gold).toBe(t.gold-cost);
  expect(u.ledger.find(row=>row.kind==="passage")!.amount).toBe(-cost);
  expect(u.cage?.trips).toBe(1);
  expect(u.sites).toEqual([]);
  expect(u.orders.rescue).toBeUndefined();
  expect(u.lossReports![0]!.read).toBe(true);
  expect(u.roster.filter(h=>h.id===hero.id)).toHaveLength(1);
  expect(()=>callMedic(ix,u,site.id,hero.id,"rescue")).toThrow();
});

it("keeps hidden and reserved losses private and declines duplicate or stale requests",()=>{
  for(const state of [{outing:"o1"},{visitor:"o2"},{unknown:true}]){
    const {t,hero,site}=stranded();
    Object.assign(site,state);
    expect(guildRescuePlan(ix,t,site.id)).toBeUndefined();
    expect(()=>callMedic(ix,t,site.id,hero.id,"rescue")).toThrow();
    expect(tie(t,"rescue").aid).toBe(true);
  }
  const {t,hero,site,helper}=stranded();
  expect(()=>callMedic(ix,t,site.id,hero.id,"profit")).toThrow();
  expect(()=>callMedic(ix,t,site.id,helper.id,"rescue")).toThrow();
  expect(()=>callMedic(ix,{...t,day:t.day+1},site.id,hero.id,"rescue")).toThrow();
  expect(()=>callMedic(ix,{...t,roster:[...t.roster,hero]},site.id,hero.id,"rescue")).toThrow();
  hero.condition="dead";
  expect(()=>callMedic(ix,t,site.id,hero.id,"rescue")).toThrow();
  expect(tie(t,"rescue").aid).toBe(true);
});

it("keeps the offer visible when nobody is fit to launch a rescue",()=>{
  const {t,hero,site}=stranded();
  t.roster=[];
  t.party=[];
  const panel=()=>renderToStaticMarkup(createElement(LostPanel,{town:t,act:()=>{}}));
  expect(panel()).toContain("Ask "+partners(t.regionSeed,"rescue").medic+" to rescue "+hero.name);
  expect(panel()).not.toContain("Use Next day to wait");
  site.unknown=true;
  expect(panel()).not.toContain("Call in a rescue favour");
  site.unknown=false;
  const back=reload(callMedic(ix,t,site.id,hero.id,"rescue"));
  expect(back.roster.map(h=>h.id)).toEqual([hero.id]);
});

it("clears an empty rescue but leaves a recovery order for loose gear",()=>{
  const {t,hero,site}=stranded();
  site.items.push({item:"bandages",keep:true,value:1,estimate:1});
  for(const mission of ["rescue","recover"] as const){
    const planned=planRescue(ix,t,site.id,mission);
    const back=reload(callMedic(ix,planned,site.id,hero.id,"rescue"));
    expect(back.sites[0]!.items).toEqual(site.items);
    expect(back.orders.rescue).toBe(mission==="recover"?site.id:undefined);
  }
});
