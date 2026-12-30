import {expect,it} from "vitest";
import {timeFixture} from "../../scripts/timeFixture";
import {campaignNames} from "../content/names";
import {ix} from "../ui/game";
import {pause} from "../ui/town/advance";
import {rest} from "./town";
import {businesses,localOrder} from "./town/localWork";
import {spendingForecast} from "./town/spending";
import {fund} from "./town/ventures";
import {weeklyEconomy} from "./town/economy";

function staffed(){
  const t=timeFixture("mended");
  t.gold=0;
  delete t.economy;
  return localOrder(t,businesses(t)[0]!.shop.home,t.roster[0]!.id);
}

it("lets an available worker cover tonight's wages and rejects a departing worker's fees",()=>{
  const t=staffed();
  expect(pause(t)).toBeUndefined();
  expect(rest(ix,t,campaignNames).gold).toBe(2);
  t.roster[0]!.morale=0;
  const before=structuredClone(t);
  expect(pause(t)).toMatch(/pay/);
  expect(spendingForecast(ix,t)[0]).toMatchObject({income:0,wages:3,short:3,balance:0});
  expect(t).toEqual(before);
  let unpaid=0;
  const next=rest(ix,t,campaignNames,p=>unpaid=p.missed);
  expect(unpaid).toBe(3);
  expect(next.gold).toBe(0);
  expect(next.businesses![0]!.shifts).toBe(0);
  expect(weeklyEconomy(next)?.reconciled).toBe(true);
});

it("counts a contract only on its final night without settling it during the preview",()=>{
  const t=fund(timeFixture("mended"),"school");
  t.gold=0;
  delete t.economy;
  expect(pause(t)).toMatch(/pay/);
  t.day+=2;
  expect(pause(t)).toBeUndefined();
  expect(t.ventures?.active?.id).toBe("school");
  expect(rest(ix,t,campaignNames).gold).toBe(77);
});

it("resolves zero morale from nonpayment before Mend and Tavern recovery",()=>{
  const t=timeFixture("mended");
  t.gold=0;
  delete t.economy;
  const hero=t.roster[1]!;
  hero.morale=1;
  const next=rest(ix,t,campaignNames);
  expect(next.roster.some(h=>h.id===hero.id)).toBe(false);
  expect(next.departed.filter(h=>h.name===hero.name)).toHaveLength(1);
  expect(next.party).not.toContain(hero.id);
  expect(weeklyEconomy(next)?.reconciled).toBe(true);
});
