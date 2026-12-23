import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { heroNames, library } from "../content";
import { indexLibrary } from "./library";
import { exportSave, importSave } from "./save";
import { autoStart, newTown, rest, launchAndWait, type TownState } from "./town";
import { assess, households, protect, safetySummary } from "./town/safety";
import { breach, captive, recoverCivilian } from "./town/breach";
import { residents } from "./town/civilians";
import { Safety } from "../ui/town/Safety";

const ix = indexLibrary(library);
const fresh = () => autoStart(ix, newTown(ix, heroNames, 4));
const reload = (t: TownState) => importSave(ix, exportSave(t, new Date(0)));
const panel = (town: TownState) => renderToStaticMarkup(createElement(Safety, {town, act:()=>{}}));

it("warns before the siege, then names one actual victim in the report", () => {
  const t = fresh();
  t.day = 42;
  t.dungeon.days = 41;
  t.dungeon.floors[1]!.population = 35;
  t.dungeon.pressure = {charge:9,waves:2,pending:{floor:2,allies:3,siege:true,due:41}};
  t.buildings.watchtower = 1;
  expect(panel(t)).toContain("Danger to civilians");
  const u = rest(ix, reload(t), heroNames);
  expect(u.civilianLosses).toHaveLength(1);
  const loss = u.civilianLosses![0]!;
  expect(safetySummary(u.pit.at(-1)!.safety!)).toContain(loss.person.name);
  expect(residents(u).find(x=>x.id===loss.person.id)?.status).toBe(loss.fate==="taken"?"missing":"deceased");
  expect(reload(u).civilianLosses).toEqual(u.civilianLosses);
  expect(t.civilianLosses).toBeUndefined();
});

it("spares protected homes, narrow breaches and defenders who win", () => {
  let t = fresh();
  t.gold = 500;
  breach(t, assess(t,11), "overrun");
  breach(t, assess(t,24), "repelled");
  for (const g of households(t)) t = protect(t,g.home,"wagon");
  breach(t, assess(t,24), "overrun");
  expect(t.civilianLosses).toBeUndefined();
});

it("keeps a captive missing through reload and failed searches, then records the return once", () => {
  const t = fresh();
  breach(t, assess(t,12), "unopposed");
  const u = reload(t), id = captive(u)!.person.id;
  expect(panel(u)).toContain("Rescue "+captive(u)!.person.name);
  const trip = {left:t.day+1,name:"Party B",result:{outcome:"returned" as const, orders:t.orders,floorKills:{1:1}}};
  recoverCivilian(u,{...trip,left:t.day});
  recoverCivilian(u,{...trip,result:{...trip.result,outcome:"retreated"}});
  recoverCivilian(u,{...trip,result:{...trip.result,floorKills:{}}});
  recoverCivilian(u,{...trip,result:{...trip.result,orders:{...t.orders,targetFloor:2}}});
  expect(households(u).flatMap(g=>g.people).some(p=>p.id===id)).toBe(false);
  u.day += 2;
  recoverCivilian(u,trip);
  recoverCivilian(u,{...trip,name:"Party A"});
  expect(reload(u).civilianLosses![0]!.rescued?.by).toBe("Party B");
  expect(residents(u).find(x=>x.id===id)?.status).toBe("alive");
  breach(u, assess(u,24), "overrun");
  expect(u.civilianLosses).toHaveLength(1);
});

it("completes a rescue via real expedition orders and homecoming", () => {
  const t = fresh();
  breach(t, assess(t,12), "overrun");
  t.day++;
  const u = launchAndWait(ix,reload(t),heroNames);
  expect(u.lastTrip!.result.outcome).toBe("returned");
  expect(u.civilianLosses![0]!.rescued?.day).toBe(u.day);
});

it("keeps a taken visitor off the hiring list and restores the same visitor", () => {
  const t = fresh(), h=t.roster[0]!;
  const guest = {...h,id:"visitor",name:"Linn"};
  t.evenings = {last:1,recent:[],speakers:[],log:[],
    visitor:{hero:guest,until:3,from:h.id,name:h.name,relation:"friend"}};
  t.recruits.unshift(guest);
  const r = assess(t,12);
  r.reached = r.reached.slice(0,1);
  breach(t,r,"overrun");
  expect(t.evenings.visitor).toBeUndefined();
  expect(t.recruits.some(h=>h.id===guest.id)).toBe(false);
  const u = reload(t);
  u.day += 5;
  recoverCivilian(u,{left:2,name:"A",result:{outcome:"returned",floorKills:{1:2},orders:u.orders}});
  expect(u.evenings?.visitor?.hero.id).toBe(guest.id);
  expect(u.recruits.filter(h=>h.id===guest.id)).toHaveLength(1);
});

it("keeps a fatality permanent and never kills a child", () => {
  const t = fresh();
  for (; t.day < 90; t.day++) {
    const u = structuredClone(t);
    breach(u,assess(u,18),"overrun");
    const loss = u.civilianLosses![0]!;
    if (loss.fate !== "killed") continue;
    expect(captive(reload(u))).toBeUndefined();
    expect(residents(reload(u)).find(x=>x.id===loss.person.id)?.status).toBe("deceased");
    t.people![loss.person.id]!.life!.born = t.day-8*365;
    breach(t,assess(t,18),"overrun");
    expect(captive(t)?.person.id).toBe(loss.person.id);
    return;
  }
  throw new Error("No fatal breach exercised");
});

it("cancels the affected request and mail without deleting unrelated correspondence", () => {
  const t = fresh();
  const r = assess(t,12);
  const person = r.reached[0]!.people[0]!;
  const id = person.connections[0]!;
  r.reached = [{...r.reached[0]!,people:[person]}];
  t.personal = {away:[],next:1,serial:0,visits:{},bereaved:{},care:0,events:[],
    need:{kind:"friend",personId:person.id,id,due:5,later:0,next:1},
    requests:{[id]:[{day:1,kind:"friend",scene:0,personId:person.id}]}};
  t.records[id]!.letters = [{due:7,requestDay:1,words:"Cancelled"},{due:8,requestDay:2,words:"Kept"}];
  breach(t,r,"overrun");
  expect(t.personal.need).toBeUndefined();
  expect(t.personal.requests![id]![0]!.outcome).toBe("cancelled");
  expect(t.records[id]!.letters.map(l=>l.words)).toEqual(["Kept"]);
});
