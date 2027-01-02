import {expect,it} from "vitest";
import {timeFixture} from "../../scripts/timeFixture";
import {setCharter} from "../sim/town/charter";
import {businesses,localOrder} from "../sim/town/localWork";
import {ordersFor} from "../sim/town/delegation";
import {spendingForecast} from "../sim/town/spending";
import {ix} from "./game";
import {payrollNotice} from "./town/overviewStatus";

it("uses projected civic cover and work instead of last week's fees to suggest new shifts",()=>{
  const t=timeFixture("mended");
  const before=structuredClone(t);
  const nights=spendingForecast(ix,t,ordersFor(t));
  expect(payrollNotice(t)).toMatchObject({balance:nights.at(-1)!.balance,open:2});
  expect(t).toEqual(before);
  const covered=setCharter(t,true);
  expect(payrollNotice(covered)).toBeUndefined();
  const worker=t.roster[0]!;
  const assigned=localOrder(t,businesses(t)[0]!.shop.home,worker.id,0);
  expect(payrollNotice(assigned)).toBeUndefined();
  expect(payrollNotice(setCharter(assigned,true))).toBeUndefined();
  expect(payrollNotice({...assigned,closed:"retired"})).toBeUndefined();
});

it("flags the first missed wage before businesses open, even if later receipts cover it",()=>{
  const t=timeFixture("mended");
  delete t.afterStone!.finish;
  delete t.afterStone!.legacy;
  t.gold=0;
  t.folk.count=30;
  t.buildings.farm=3;
  t.buildings.cottages=3;
  const notice=payrollNotice(t);
  expect(notice?.open).toBe(0);
  expect(notice?.first?.day).toBe(t.day);
  expect(notice?.balance).toBeGreaterThan(0);
});
