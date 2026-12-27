import { expect, it } from "vitest";
import { heroNames, library } from "../content";
import { crewTactics, familiarLinks } from "./crewTactics";
import { DEFAULT_ORDERS, type StandingOrders } from "./expedition";
import { indexLibrary } from "./library";
import { exportSave, importSave } from "./save";
import { addParty, autoStart, launch, newTown, pickParty, setOrders } from "./town";
import { departureRisks } from "./town/career";
import { rememberCrew } from "./town/companions";
import { sameOrders } from "./town/parties";

const ix=indexLibrary(library);
const orders:StandingOrders={...DEFAULT_ORDERS,formation:"line",signal:"mark"};
function fixture() {
  const t=autoStart(ix,newTown(ix,heroNames,1),["fighter","scout","mage","fighter"]);
  const party=t.party.map(id=>t.roster.find(h=>h.id===id)!);
  party.forEach((h,i)=>{h.row=i<2?"front":"back";});
  const outing=launch(ix,t,heroNames).outings[0]!;
  function returned(n:number, team=party.slice(0,3)) {
    rememberCrew(ix,t,{...outing,id:"practice"+n,heroes:team.map(h=>h.id),
      result:{...outing.result,party:team,roomsVisited:1,outcome:"returned"}});
  }
  return {t,party,returned};
}

it("lets three regulars signal a substitute after three shared returns, once per outing",()=>{
  const {t,party,returned}=fixture();
  const plan=()=>crewTactics(party,orders,familiarLinks(t,t.party));
  returned(1); returned(2); returned(2);
  expect(plan().ready).toBe(false);
  expect(crewTactics(party,orders,familiarLinks(t,t.party,1)).ready).toBe(true);
  expect(departureRisks(ix,setOrders(ix,t,orders)).join(" ")).toContain("Call targets needs 3");
  returned(3);
  const active=plan();
  expect(active.regulars).toEqual(party.slice(0,3));
  expect(active.effects[party[3]!.id]).toEqual([{type:"modifyStat",stat:"accuracy",amount:1}]);
  expect(active.effects[party[0]!.id]?.map(e=>e.type==="modifyStat" && e.stat)).toEqual(["armor","accuracy"]);
  expect(active.blocked).toEqual([]);
  expect(crewTactics(party,DEFAULT_ORDERS,familiarLinks(t,t.party)).effects).toEqual({});
});

it("keeps the original quorum through losses and checks rows again at each fight",()=>{
  const {t,party,returned}=fixture();
  for(let i=1;i<=3;i++) returned(i);
  const links=familiarLinks(t,t.party);
  const survivors=party.slice(1);
  expect(crewTactics(survivors,orders,links).blocked).toHaveLength(2);
  expect(crewTactics(survivors,orders,links).effects).toEqual({});
  const loose:StandingOrders={...orders,formation:"loose",signal:"quick"};
  expect(crewTactics(survivors,loose,links).effects[party[2]!.id]).toEqual([
    {type:"modifyStat",stat:"evasion",amount:1}]);
  expect(crewTactics(party,loose,links).effects[party[2]!.id]).toHaveLength(2);
  expect(crewTactics(party.slice(2),loose,links).effects).toEqual({});
  expect(crewTactics([party[0]!],orders,{}).ready).toBe(false);
});

it("files both choices, loads them and records the effects in an actual fight",()=>{
  const {t,returned}=fixture();
  for(let i=1;i<=3;i++) returned(i);
  const saved=addParty(ix,setOrders(ix,t,orders));
  const loaded=importSave(ix,exportSave(saved,new Date(0)));
  const picked=pickParty(ix,setOrders(ix,loaded,DEFAULT_ORDERS),saved.parties.length-1);
  expect(sameOrders(picked.orders,orders)).toBe(true);
  expect(sameOrders(picked.orders,{...orders,signal:"quick"})).toBe(false);
  expect(sameOrders(picked.orders,{...orders,formation:"loose"})).toBe(false);
  const out=launch(ix,picked,heroNames);
  expect(out.outings[0]!.result.log.some(e=>e.text.includes("Call targets · +1 accuracy"))).toBe(true);
  expect(out.orders.formation).toBeUndefined();
  expect(out.orders.signal).toBeUndefined();
  expect(out.parties.at(-1)!.orders).toMatchObject(orders);
});
