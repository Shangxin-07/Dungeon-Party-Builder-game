import {expect,it} from "vitest";
import {library,heroNames} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown} from "./town";
import {importSave,exportSave} from "./save";
import {payrollReserve,spendingNote,commission,heldItem,operations,pendingTrade,placeTrade,quietWeek,reservationMorning,reserveItem,tradeOffer} from "./town/services";
import {payDay} from "./town/pay";
import {repairBatch} from "./town/forge";
import {gearId,stateFor} from "./equipment";

const ix=indexLibrary(library);
function guild(day=22){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.gold=3000;
  t.day=day;
  t.buildings.market=1;
  t.buildings.blacksmith=2;
  t.fieldwork={returns:{5:1},reports:[]};
  return t;
}
const load=(t:ReturnType<typeof guild>)=>importSave(ix,exportSave(t,new Date(0)));

for(const day of [28,35,42])for(const kind of ["fitted","materials"] as const){
  it("fulfils "+kind+" once across a change of trader on day "+day,()=>{
    const t=guild(day),q=tradeOffer(ix,t,kind);
    const u=load(placeTrade(ix,t,kind,q.shop.week));
    expect(u.gold).toBe(t.gold-q.price);
    expect(()=>reserveItem(ix,u)).toThrow();
    expect(()=>commission(ix,u,"purchase")).toThrow();
    u.day+=2;
    reservationMorning(ix,u);
    expect(pendingTrade(ix,u)?.label).toBe(q.label);
    expect(tradeOffer(ix,u,kind).blocked).toMatch(/delivery/);
    const v=reserveItem(ix,u);
    v.damaged.push("market");
    v.day++;
    reservationMorning(ix,v);
    reservationMorning(ix,v);
    expect(v.specialOrder).toBeUndefined();
    expect(heldItem(ix,v)).toBeDefined();
    if(q.item){
      expect(v.stash.filter(i=>i===q.item)).toHaveLength(1);
      expect(stateFor(ix.item(q.item))).toMatchObject({quality:3,material:q.shop.finish,rune:q.shop.rune});
    }else expect(v.materials[q.shop.material]).toBe((t.materials[q.shop.material]??0)+q.shop.quantity);
  });
  it("covers a week without income after "+kind+" on day "+day,()=>{
    const t=guild(day);
    t.roster[0]!.owed=28;
    t.roster[0]!.equipment.weapon=gearId({...stateFor(ix.item("sword")),wear:8});
    const budget=quietWeek(ix,t),q=tradeOffer(ix,t,kind);
    expect(budget.repairs).toBe(16);
    // On the billing night upkeep protects another seven days after payroll.
    const extra=kind==="materials"?budget.wages/7:0;
    t.gold=budget.total+q.price+extra;
    const u=repairBatch(ix,placeTrade(ix,t,kind,q.shop.week),"worn",budget.repairs);
    for(let i=0;i<7;i++){
      payDay(ix,u);
      operations(ix,u);
      u.day++;
      reservationMorning(ix,u);
    }
    expect(u.gold).toBe(budget.wages/7);
    expect(u.ledger.find(l=>l.kind==="operations"&&l.day===day)?.amount).toBe(-budget.maintenance+budget.wages/7-extra);
    expect(u.roster.every(h=>!h.owed)).toBe(true);
  });
}
it("requires a return, gold, a current offer and a working Market",()=>{
  const t=guild();
  t.fieldwork!.returns={};
  expect(()=>placeTrade(ix,t,"materials",3)).toThrow(/floor 3/);
  t.fieldwork!.returns={3:1};
  expect(()=>placeTrade(ix,t,"materials",4)).toThrow(/changed/);
  t.gold=239;
  expect(()=>placeTrade(ix,t,"materials",3)).toThrow(/Short/);
  t.gold++;
  t.damaged.push("market");
  expect(()=>placeTrade(ix,t,"materials",3)).toThrow(/Market/);
  expect(t.gold).toBe(240);
});

it("rejects corrupt delivery details before opening services",()=>{
  const t=placeTrade(ix,guild(),"materials",3);
  t.specialOrder!.week=-1;
  expect(()=>load(t)).toThrow(/invalid specialist order/);
});

it("separates full payroll and arrears from the broader quiet-week reserve",()=>{
  const t=guild();
  const reserve=payrollReserve(ix,t);
  t.roster[0]!.owed=37;
  const week=quietWeek(ix,t);
  expect(payrollReserve(ix,t)).toBe(reserve+37);
  expect(week.total).toBeGreaterThan(reserve+37);
  t.gold=1200+reserve+36;
  expect(spendingNote(ix,t,1200)).toContain("1 gold short");
  t.gold++;
  expect(spendingNote(ix,t,1200)).toContain("Payroll covered");
  t.gold=1200+week.total;
  expect(spendingNote(ix,t,1200)).toContain("0 gold spare");
  expect(t.gold).toBe(1200+week.total);
});
