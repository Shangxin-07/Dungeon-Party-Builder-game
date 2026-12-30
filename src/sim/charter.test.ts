import {expect,it} from "vitest";
import {ix} from "../ui/game";
import {timeFixture} from "../../scripts/timeFixture";
import {exportSave,importSave} from "./save";
import {charterQuote,setCharter} from "./town/charter";
import {ninthGateReserve,mendCost} from "./town/gateways";
import {eveningPay} from "./town/days";
import {retainer} from "./town/read";

it.each(["bound","mended"] as const)("pays civic duty before payroll after %s and matches the forecast",way=>{
  const t=timeFixture(way);
  const u=setCharter(t,true);
  expect(t.afterStone?.charter).toBeUndefined();
  const v=importSave(ix,exportSave(u,new Date(0)));
  const quote=charterQuote(ix,v);
  expect(quote.wages).toBeGreaterThan(0);
  expect(eveningPay(ix,u,true)).toEqual(eveningPay(ix,v));
  expect(v.ledger.find(l=>l.kind==="charter"&&l.day===v.day)?.amount).toBe(quote.total);
  const off=setCharter(t,false);
  eveningPay(ix,off);
  expect(v.gold-off.gold).toBe(quote.total);
  delete t.afterStone!.legacy;
  expect(()=>setCharter(t,true)).toThrow();
});

it("caps individual wages and excludes leave",()=>{
  const t=timeFixture("mended"),h=t.roster[0]!;
  const before=charterQuote(ix,t).wages;
  const pay=retainer(ix,h);
  h.pay+=100;
  expect(charterQuote(ix,t).wages).toBe(before-pay+12);
  t.personal!.away.push({id:h.id,kind:"friend",back:t.day+1,asked:false});
  expect(charterQuote(ix,t).wages).toBe(before-pay);
});

it("quotes the cost of a ninth gate repair after binding without spending anything",()=>{
  const t=timeFixture("bound"),gate=t.dungeon.stones[9]!;
  const way=ix.lib.hearts.at(-1)!.ways!.find(w=>w.id==="bound")!;
  const repair=mendCost(ix,gate);
  Object.assign(t.materials,repair.materials,way.materials);
  t.gold=way.gold+repair.gold-1;
  const before=structuredClone(t.materials);
  expect(ninthGateReserve(ix,t,way)).toContain("1 gold");
  expect(ninthGateReserve(ix,t,way)).toContain("2 sets of iron bands");
  expect(t.materials).toEqual(before);
  t.materials["iron-bands"]!+=2;
  t.gold++;
  expect(ninthGateReserve(ix,t,way)).toContain("Enough");
});
