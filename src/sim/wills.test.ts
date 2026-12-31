import {it,expect} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {autoStart,newTown,equip,unequip,sell,launch,type TownState} from "./town";
import {newBody,resurrect,bury} from "./town/bodies";
import {retire,retireAt} from "./town/settlement";
import {salvageStash} from "./town/haul";
import {historyOf,nameWeapon,reservedFor} from "./town/itemHistory";
import {claimBrooch,offersFor,writeWill} from "./town/wills";
import {homecoming} from "./town/homecoming";
import {gearOptions} from "../ui/town/gearComparison";

const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
function family(){
  const t=autoStart(ix,newTown(ix,heroNames,1),["fighter","scout","mage","fighter"]);
  t.gold=5000;t.day=40;
  t.buildings.graveyard=t.buildings.temple=t.buildings.blacksmith=1;
  t.materials["bone-dust"]=50;
  const [a,b,c,d]=t.roster.map(h=>h.id) as [string,string,string,string];
  const h=t.roster[0]!;
  h.equipment.weapon="sword";
  h.legacy={stage:3,sets:{},relic:{day:20,name:"Copper rose",trips:4,kills:15,bonus:"accuracy"}};
  t.records[a]!.bequest={relic:{...h.legacy.relic!}};
  return {t,a,b,c,d};
}
function fall(t:TownState,id:string){
  const h=t.roster.splice(t.roster.findIndex(x=>x.id===id),1)[0]!;
  t.party=t.party.filter(x=>x!==id);
  h.condition="dead";h.hp=0;
  const body=newBody(t,h,t.day,1);
  t.bodies.push(body);
  t.memorial.push({heroId:id,name:h.name,day:t.day,record:t.records[id]!,classId:h.classId,floor:1,fate:"dead"});
  return body.id;
}

it("allows amendments and withdrawal at home and rejects stale or impossible choices",()=>{
  const {t,a,b,c}=family();
  for(const [first,next] of [[a,b],[b,b],[b,"gone"],["gone",b]])expect(writeWill(t,a,first,next)).toBe(t);
  const u=reload(writeWill(t,a,b,c));
  expect(t.records[a]!.will).toBeUndefined();
  expect(writeWill(u,a,b,c)).toBe(u);
  const v=writeWill(u,a,c);
  expect(v.records[a]!.will?.primary.id).toBe(c);
  expect(writeWill(v,a).records[a]!.will).toBeUndefined();
  const away=launch(ix,u,heroNames);
  expect(writeWill(away,a,c)).toBe(away);
  v.records[a]!.will!.primary.id=a;
  expect(()=>reload(v)).toThrow(/will/);
});

it("reserves the original named blade, then preserves each handover including a return",()=>{
  const {t,a,b,c,d}=family();
  const u=writeWill(nameWeapon(ix,t,a,"weapon","sword","First Watch"),a,b,c);
  const blade=u.roster[0]!.equipment.weapon!;
  u.records[a]!.trips=retireAt(u,u.roster[0]!);
  const v=reload(retire(u,a,"Advisor"));
  expect(reservedFor(v,ix.item(blade))?.id).toBe(b);
  expect(()=>sell(ix,v,blade)).toThrow(/Reserved/);
  expect(()=>salvageStash(ix,v,blade)).toThrow(/Reserved/);
  expect(()=>equip(ix,v,d,blade)).toThrow(/Reserved/);
  expect(gearOptions(ix,v,v.roster.find(h=>h.id===c)!,"weapon").some(o=>o.itemId===blade)).toBe(false);
  let next=equip(ix,v,b,blade);
  for(const [from,to] of [[b,c],[c,b]] as const)next=equip(ix,unequip(ix,next,from,"weapon"),to,blade);
  const r=historyOf(reload(next),ix.item(blade))!;
  expect(r.transfers?.map(x=>[x.from.id,x.to.id,x.inherited])).toEqual([[a,b,true],[b,c,false],[c,b,false]]);
  expect(next.roster.filter(h=>h.equipment.weapon===blade)).toHaveLength(1);
  expect(next.stash).not.toContain(blade);
});

it("keeps a travelling heir first and opens the alternate after departure",()=>{
  const {t,a,b,c}=family();
  const u=writeWill(t,a,b,c);
  fall(u,a);
  const away=launch(ix,u,heroNames);
  expect(claimBrooch(away,c,a,"bequest")).toBe(away);
  expect(claimBrooch(away,b,a,"bequest")).toBe(away);
  fall(u,b);
  expect(claimBrooch(u,c,a,"bequest").roster.find(x=>x.id===c)!.inherited?.name).toBe("Copper rose");
});

it("moves a brooch twice through burial and resurrection without cloning it or losing trip counts",()=>{
  const {t,a,b,c}=family();
  let u=writeWill(writeWill(t,a,b),b,c);
  const body=fall(u,a);
  u=reload(bury(ix,u,body));
  u=reload(claimBrooch(u,b,a,"bequest"));
  expect(claimBrooch(u,b,a,"bequest")).toBe(u);
  u=launch(ix,u,heroNames);
  homecoming(ix,u,u.outings[0]!);
  expect(u.records[b]!.received!.relic.trips).toBe(5);
  const second=fall(u,b);
  u=reload(claimBrooch(u,c,b,"received"));
  expect(u.records[c]!.received!.chain.map(s=>s.from.id)).toEqual([a,b]);
  u=reload(resurrect(ix,u,second));
  expect(u.roster.filter(h=>h.inherited).map(h=>h.id)).toEqual([c]);
  expect(u.roster.find(h=>h.id===c)?.inherited?.trips).toBe(5);
  expect(claimBrooch(u,b,a,"bequest")).toBe(u);
});

it("keeps personal and inherited brooches distinct and honours either parent without a will",()=>{
  const {t,a,b,c,d}=family();
  t.people={...t.people,[b]:{id:b,name:"Child",role:"son",owner:c,parent:c,parents:[c,a]}};
  fall(t,a);
  const v=claimBrooch(t,b,a,"bequest");
  expect(v.roster[0]!.inherited?.name).toBe("Copper rose");
  const u=writeWill(v,b,c,d);
  u.roster[0]!.legacy={stage:3,sets:{},relic:{name:"Key",day:40,trips:0,kills:0}};
  const body=fall(u,b);
  expect(offersFor(u,u.roster[0]!).map(x=>x.relic.name)).toEqual(["Key","Copper rose"]);
  const w=claimBrooch(u,c,b,"bequest");
  expect(claimBrooch(w,c,b,"received")).toBe(w);
  const x=claimBrooch(w,d,b,"received");
  expect(x.roster.map(h=>h.inherited?.name)).toEqual(["Key","Copper rose"]);
  expect(resurrect(ix,x,body).roster.at(-1)?.legacy?.relic).toBeUndefined();
});

it("recovers the original transfer from a v66 save and rejects a broken chain",()=>{
  const {t,a,b,c}=family();
  const parent=t.roster[0]!;
  const body=fall(t,a);
  const heir=t.roster[0]!;
  heir.roots={sponsor:a,name:parent.name,origin:"Home",relation:"son",memory:"The gate"};
  const past=claimBrooch(t,b,a,"bequest");
  delete past.records[b]!.received;
  const migrated=reload({...past,version:66});
  expect(migrated.records[b]!.received?.chain[0]?.from.id).toBe(a);
  expect(resurrect(ix,migrated,body).roster.at(-1)?.legacy?.relic).toBeUndefined();
  migrated.records[b]!.received!.chain[0]!.to.id=c;
  expect(()=>reload(migrated)).toThrow(/heirloom/);
});

it("restores a living owner's rights before a claim and never grants while missing",()=>{
  const {t,a,b}=family();
  const u=writeWill(t,a,b);
  const body=fall(u,a);
  u.memorial[0]!.fate="lost";
  expect(claimBrooch(u,b,a,"bequest")).toBe(u);
  u.memorial[0]!.fate="dead";
  const revived=reload(resurrect(ix,u,body));
  expect(claimBrooch(revived,b,a,"bequest")).toBe(revived);
  expect(revived.roster.at(-1)?.legacy?.relic?.name).toBe("Copper rose");
});
