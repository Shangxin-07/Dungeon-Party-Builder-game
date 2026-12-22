import {expect,it} from "vitest";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {library,heroNames} from "../content";
import {indexLibrary} from "./library";
import {createRng} from "./rng";
import {autoStart,newTown,defence,repairCost} from "./town";
import {applyKills} from "./dungeon";
import {bandPower} from "./pressure";
import {resolveRaid,verdict} from "./raid";
import {exportSave,importSave} from "./save";
import {nightfall} from "./town/days";
import {buildersWork,repair} from "./town/buildings";
import {reserveItem,commission,heldItem,collectItem,specialist,prepare,fieldRepair,reservationMorning} from "./town/services";
import {assignBench,queueDays,queueBatch,cancelJob,installTools,workshopDay} from "./town/workshops";
import {forge} from "./town/forge";
import {Council,Watch} from "../ui/town/Council";
import {overnight} from "../ui/town/overnight";

const ix=indexLibrary(library);
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.gold=3000;
  t.day=101;
  t.dungeon.days=100;
  for(const f of t.dungeon.floors)f.population=30;
  t.dungeon.pressure={charge:9,waves:2,pending:{floor:5,allies:1,siege:true,due:100}};
  t.materials={timber:40,"iron-ore":40,"iron-bands":4,planks:6,"silk-cord":2,"beast-fang":16};
  Object.assign(t.buildings,{blacksmith:3,library:1});
  return t;
}
const load=(t:ReturnType<typeof guild>)=>importSave(ix,exportSave(t,new Date()));

it("grows unsuppressed attacks in four stages and responds to a patrol",()=>{
  const d=guild().dungeon;
  for(const [day,min,max,lo,hi] of [[21,6,12,14,18],[42,10,18,18,26],[72,15,25,26,38],[101,20,32,35,48]] as const){
    d.days=day-1;
    const m={floor:5,due:d.days,siege:true,allies:1};
    const v=bandPower(d,m),ordinary=bandPower(d,{...m,siege:false,allies:undefined});
    expect(v).toBeGreaterThanOrEqual(lo);
    expect(v).toBeLessThanOrEqual(hi);
    expect(ordinary).toBeGreaterThanOrEqual(min);
    expect(ordinary).toBeLessThanOrEqual(max);
    expect(bandPower(applyKills(d,{5:3}),m)).toBeLessThan(v);
  }
});

it("stacks each preparation once in either order and recalculates when a crew leaves",()=>{
  const t=guild();
  for(const first of ["brace","patrol"] as const){
    const second=first==="brace"?"patrol":"brace";
    const one=prepare(t,first);
    expect(renderToStaticMarkup(createElement(Watch,{town:one,act:()=>{}}))).toContain(first==="brace"?"Muster watch":"Brace gate");
    const both=load(prepare(one,second));
    expect(both.gold).toBe(t.gold-40);
    expect(both.materials.timber).toBe(37);
    expect(defence(ix,both)).toBe(defence(ix,t)+11);
    const away=new Set(t.roster.map(h=>h.id));
    expect(defence(ix,both,away)).toBe(defence(ix,t,away)+5);
    expect(()=>prepare(both,first)).toThrow();
    expect(()=>prepare(both,second)).toThrow();
    nightfall(ix,both,away);
    expect(both.precautions).toBeUndefined();
    expect(both.wallRecord?.Overrun).toBe(1);
    expect(both.wallRecord?.damaged).toBeGreaterThan(0);
  }
});

it("records intercepted war bands separately from walls holding",()=>{
  const t=guild(),before=structuredClone(t);
  t.dungeon=applyKills(t.dungeon,{5:30});
  nightfall(ix,t,new Set());
  expect(t.wallRecord?.Intercepted).toBe(1);
  expect(t.wallRecord?.Held).toBe(0);
  expect(overnight(ix,before,t)).toContain("intercepted");
});

it("distinguishes costly victories, including deaths, without mislabelling overruns",()=>{
  const t=guild();
  const raid=resolveRaid(ix,{day:101,climbed:10,strength:32,defence:20,home:[],gold:100,
    level:2,targets:["market"],attack:t.dungeon.pressure!.pending},createRng(1));
  expect(verdict(raid)).toBe("Overrun");
  expect(verdict({...raid,outcome:"repelled"})).toBe("Costly victory");
  expect(verdict({...raid,outcome:"repelled",damaged:[]})).toBe("Repelled");
  expect(verdict({...raid,outcome:"repelled",damaged:[],after:[{...t.roster[0]!,condition:"dead"}]})).toBe("Costly victory");
});

it("makes severe reconstruction consume days and distinct resources on both paths",()=>{
  const t=guild();
  t.damaged=["blacksmith"];
  const minor=repairCost(ix,t,"blacksmith");
  t.damageGrade={blacksmith:3};
  expect(repairCost(ix,t,"blacksmith")).toBeGreaterThan(minor);
  const paid=repair(ix,t,"blacksmith");
  expect(paid.gold).toBe(t.gold-repairCost(ix,t,"blacksmith"));
  const supplies=load(fieldRepair(ix,t,"blacksmith"));
  expect(supplies.gold).toBe(t.gold);
  expect(supplies.materials.timber).toBe(13);
  expect(supplies.materials["iron-ore"]).toBe(22);
  for(const x of [paid,supplies]){
    expect(()=>repair(ix,x,"blacksmith")).toThrow();
    expect(()=>fieldRepair(ix,x,"blacksmith")).toThrow();
    const away=new Set(x.roster.map(h=>h.id));
    for(let day=0;day<3;day++)buildersWork(ix,x,away);
    expect(x.damaged).toContain("blacksmith");
    buildersWork(ix,x,away);
    expect(x.damaged).toEqual([]);
    expect(x.damageGrade?.blacksmith).toBeUndefined();
  }
});

it("preserves the held stock across a trader change, without duplicating purchases",()=>{
  const t=guild(), offer=specialist(ix,t);
  const r=load(reserveItem(ix,t));
  expect(t.gold-r.gold).toBe(Math.ceil(offer.price/5));
  expect(()=>reserveItem(ix,r)).toThrow();
  expect(()=>commission(ix,r,"purchase")).toThrow();
  r.day=heldItem(ix,r)!.until;
  expect(specialist(ix,r).item).not.toBe(offer.item);
  const bought=commission(ix,r,"purchase");
  const done=collectItem(ix,bought);
  expect(done.gold).toBe(t.gold-offer.price-specialist(ix,r).price);
  expect(done.stash.filter(x=>x===offer.item)).toHaveLength(1);
  expect(()=>collectItem(ix,done)).toThrow();
  expect(()=>commission(ix,done,"purchase")).toThrow();
});

it("shows the comparison and payroll, then expires unpaid stock after the inclusive deadline",()=>{
  const t=guild();
  const view=renderToStaticMarkup(createElement(Council,{town:t,act:()=>{}}));
  expect(view).toContain("Compare with equipped gear");
  expect(view).toContain("full days of wages");
  const r=reserveItem(ix,t);
  r.day=r.reservation!.until+1;
  expect(()=>collectItem(ix,r)).toThrow();
  reservationMorning(ix,r);
  expect(r.reservation).toBeUndefined();
  expect(r.gold).toBeLessThan(t.gold);
});

it("prices each job, refunds a cancelled repeat and produces materials faster with tools",()=>{
  const t=guild();
  const assigned=assignBench(ix,t,t.roster[0]!.id,"blacksmith");
  expect(()=>queueBatch(ix,assigned,"blacksmith","fold-fangs",4)).toThrow();
  const q=queueBatch(ix,assigned,"blacksmith","fold-fangs",3);
  expect(q.gold).toBe(t.gold-135);
  const two=cancelJob(ix,q,"blacksmith",q.workshops.blacksmith!.queue[0]!.id);
  expect(two.gold).toBe(t.gold-90);
  const speed=queueDays(ix,two,"blacksmith",new Set())[0]!;
  const improved=load(installTools(ix,two,"blacksmith"));
  expect(()=>installTools(ix,improved,"blacksmith")).toThrow();
  expect(queueDays(ix,improved,"blacksmith",new Set())[0]).toBeCloseTo(speed/1.5);
  for(let n=0;n<10;n++)workshopDay(ix,improved,new Set());
  expect(improved.materials["fang-steel"]).toBe(2);
});

it("keeps a premium treatment and the existing rune on the same item",()=>{
  const t=guild(),item=specialist(ix,t).item;
  t.stash=[item];
  Object.assign(t.materials,{"fang-steel":2,"ash-salt":3,"votive-silver":2});
  const upgraded=load(forge(ix,t,{item},"Temper · oathbound"));
  expect(upgraded.gold).toBe(2150);
  expect(ix.item(upgraded.stash[0]!).gear).toMatchObject({material:"oathbound",rune:ix.item(item).gear!.rune});
});
