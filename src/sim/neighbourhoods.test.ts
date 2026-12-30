import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import {timeFixture} from "../../scripts/timeFixture";
import {ix} from "../ui/game";
import {campaignNames} from "../content/names";
import {exportSave,importSave} from "./save";
import {rest,type TownState} from "./town";
import {census,grantLand,landNight,landPlan} from "./town/expansion";
import {weeklyEconomy} from "./town/economy";
import {businesses,localOrder} from "./town/localWork";
import {households,protect} from "./town/safety";
import {improveHousing,moveHousehold,neighbourhoods,oldStreets} from "./town/neighbourhoods";

const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
function start(way:"mended"|"bound"="mended"){
  const t=timeFixture(way);
  Object.assign(t.buildings,{cottages:1,farm:1});
  return grantLand(ix,t,"Mill Lane");
}

it.each(["mended","bound"] as const)("moves a working family intact after %s",way=>{
  const t=start(way);
  const {home}=businesses(t)[0]!.shop;
  const staffed=localOrder(t,home,t.roster[0]!.id);
  const before=protect(rest(ix,staffed,campaignNames),home,"wagon");
  const from=before.homes![home]!.address;
  const moved=reload(moveHousehold(before,home,0,"1 Mill Lane"));
  expect(before.homes![home]!.address).toBe(from);
  expect(moved.gold).toBe(before.gold-10);
  expect(moved.people).toEqual(before.people);
  expect(moved.families).toEqual(before.families);
  expect(moved.businesses).toEqual(before.businesses);
  expect(moved.folk).toEqual(before.folk);
  expect(census(moved)).toEqual(census(before));
  expect(households(moved).find(g=>g.home===home)).toMatchObject({address:"1 Mill Lane",route:"wagon"});
  const next=rest(ix,moved,campaignNames);
  expect(next.businesses![0]).toMatchObject({savings:4,till:2,shifts:2});
  const back=reload(moveHousehold(next,home,oldStreets,from));
  expect(back.homes![home]).toMatchObject({address:from,moves:[
    {day:before.day,from,to:"1 Mill Lane"},{day:next.day,from:"1 Mill Lane",to:from}
  ]});
  expect(weeklyEconomy(back)?.reconciled).toBe(true);
});

it("holds doors, rejects stale quotes and releases a door on a cross-district move",()=>{
  const t=start();
  t.land!.population=20;
  const u=grantLand(ix,t,"River Bank");
  const [a,b]=[...neighbourhoods(u).families.keys()];
  const first=moveHousehold(u,a!,0,"1 Mill Lane");
  expect(()=>moveHousehold(first,b!,0,"1 Mill Lane")).toThrow(/address/);
  const full=moveHousehold(first,b!,0,"2 Mill Lane");
  expect(neighbourhoods(full).districts[0]!.vacant).toBe("");
  const moved=reload(moveHousehold(full,a!,1,"1 River Bank"));
  expect(neighbourhoods(moved).districts[0]!.vacant).toBe("1 Mill Lane");
  const again=moveHousehold(moved,a!,0,"1 Mill Lane");
  expect(reload(again).homes![a!]!.moves).toHaveLength(3);
});

it("improves quality in steps and caps arrivals without amplifying losses",()=>{
  const t=start();
  const u=improveHousing(t,0,0);
  expect(()=>improveHousing(u,0,0)).toThrow(/offer/);
  expect(landPlan(ix,u).change).toBe(2);
  const v=reload(improveHousing(u,0,1));
  expect(neighbourhoods(v).districts[0]!.tier.doors).toBe(6);
  expect(v.gold).toBe(t.gold-360);
  expect(()=>improveHousing(v,0,2)).toThrow();
  landNight(ix,v);
  expect(v.land!.population).toBe(3);
  v.land!.population=24;
  landNight(ix,v);
  expect(v.land!.population).toBe(25);
  v.damaged.push("farm");
  expect(landPlan(ix,v).change).toBe(-1);
  expect(weeklyEconomy(v)?.reconciled).toBe(true);
});

it("checks price, unlocks, households and imported records",()=>{
  const t=start();
  const home=businesses(t)[0]!.shop.home;
  expect(()=>improveHousing(t,1,0)).toThrow();
  expect(()=>moveHousehold(t,"missing",0,"1 Mill Lane")).toThrow();
  const u=moveHousehold(t,home,0,"1 Mill Lane");
  u.homes![home]!.address="9 Mill Lane";
  expect(()=>reload(u)).toThrow(/moves/);
  t.gold=0;
  expect(()=>moveHousehold(t,home,0,"1 Mill Lane")).toThrow(/gold/);
  expect(()=>improveHousing(t,0,0)).toThrow(/gold/);
  t.land!.quality=[3];
  expect(()=>reload(t)).toThrow(/land/);
});

it("keeps a format-56 grant and its named households on upgrade",()=>{
  const raw=readFileSync(new URL("./fixtures/saves/v56-land.json",import.meta.url),"utf8");
  const t=importSave(ix,raw);
  expect(t.land).toEqual({grants:1,population:0});
  expect(t.homes).toEqual(JSON.parse(raw).town.homes);
  expect(neighbourhoods(t).districts[0]!.tier.name).toBe("Basic");
  const id=businesses(t)[0]!.shop.home;
  expect(reload(moveHousehold(t,id,0,"1 Mill Lane")).homes![id]!.address).toBe("1 Mill Lane");
});
