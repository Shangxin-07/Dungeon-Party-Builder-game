import {expect,it} from "vitest";
import {timeFixture} from "../../scripts/timeFixture";
import {ix} from "../ui/game";
import {campaignNames} from "../content/names";
import {beginEndeavour,chapterMorning} from "./town/afterStone";
import {businesses,localOrder} from "./town/localWork";
import {gatewayLimit} from "./dungeon";
import {storyStep} from "./town/progression";
import {rest,type TownState} from "./town";
import {exportSave,importSave} from "./save";

const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));

it("offers a voluntary goal after choosing a legacy and counts distinct days of paid work",()=>{
  const base=timeFixture("mended");
  const pending=structuredClone(base);
  delete pending.afterStone!.legacy;
  expect(()=>beginEndeavour(pending)).toThrow();
  let t=beginEndeavour(base);
  expect(base.afterStone!.endeavour).toBeUndefined();
  expect(()=>beginEndeavour(t)).toThrow();
  t=rest(ix,t,campaignNames);
  expect(t.afterStone!.endeavour?.credit).toBe(0);
  const [first,second]=businesses(t);
  t=localOrder(t,first!.shop.home,t.roster[1]!.id,3);
  t=localOrder(t,second!.shop.home,t.roster[0]!.id,0);
  t=rest(ix,t,campaignNames);
  expect(t.businesses?.filter(b=>b.last?.day===t.day-1)).toHaveLength(2);
  expect(t.afterStone!.endeavour?.credit).toBe(1);
  expect(storyStep(ix,t).text).toContain("1 / 14 working days");
  t=reload(t);
  const original=t.afterStone!.finish;
  for(let i=0;i<25&&!t.afterStone!.endeavour?.finish;i++)t=rest(ix,t,campaignNames);
  const earned=reload(t).afterStone!;
  expect(earned.endeavour).toEqual({credit:14,start:base.day,finish:t.day});
  expect(earned.finish).toBe(original);
  expect(earned.entries.at(-1)?.text).toContain("A living from the town");
  expect(rest(ix,t,campaignNames).afterStone!.entries).toEqual(earned.entries);
});

it("keeps the original Kiln watch intact through a damaged gate, a repair and a completed relief",()=>{
  let t=beginEndeavour(timeFixture("bound"));
  const start=t.day,secure=t.afterStone!.secure;
  for(let i=0;i<31;i++){
    const gate=t.dungeon.stones[9]!;
    gate.damaged=i===2;
    gate.setting=i===3?"open":"trickle";
    gate.strain=i===4?Math.ceil(.7*gatewayLimit(ix,gate)):0;
    t.day++;
    chapterMorning(ix,t);
    if(i===10)t=reload(t);
  }
  const c=reload(t).afterStone!;
  expect(c.secure).toBe(secure);
  expect(c.endeavour).toEqual({credit:28,start,finish:start+31});
  expect(c.entries.at(-1)?.text).toContain("The relief watch");
  expect(()=>beginEndeavour(t)).toThrow();
});

it("rejects backdated, impossible and premature credit",()=>{
  const t=beginEndeavour(timeFixture("mended"));
  for(const invalid of [{start:t.day-1,credit:0},{start:t.day,credit:1},{start:t.day,credit:0,finish:t.day},
    {start:t.day,credit:-1},{start:t.day,credit:14}]){
    t.afterStone!.endeavour=invalid;
    expect(()=>reload(t)).toThrow(/Emberstone chapter/);
  }
});
