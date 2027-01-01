import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import {timeFixture} from "../../scripts/timeFixture";
import {campaignNames} from "../content/names";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {rest,type TownState} from "./town";
import {commission} from "./town/commissionBoard";
import {weeklyEconomy} from "./town/economy";
import {fieldPosting} from "./town/fieldBoard";
import {tie} from "./town/guildTies";
import {dispatchOverland,previewOverland,type Order} from "./town/overland";
import {toggleParty} from "./town/parties";

const raw=readFileSync(new URL("./fixtures/saves/v78.json",import.meta.url),"utf8");
const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));

it("recovers the unbooked v78 delivery without changing the pledge, stock or either inbound wagon",()=>{
  const old=JSON.parse(raw).town;
  let t=reload(importSave(ix,raw));
  expect(t.trade).toEqual(old.trade);
  expect(t.appeals).toEqual(old.appeals);
  expect(t.overland).toEqual(old.overland);
  expect(t.gold).toBe(old.gold);
  expect(t.folk.food).toBe(6);
  for(let day=305;day<=314;day++){
    if(day>305)t=reload(rest(ix,t,campaignNames));
    expect(weeklyEconomy(t)).toMatchObject({reconciled:true,shipped:day<=312?10:0,sent:day<=312?8:0});
    expect(t.folk.food).toBe(day<314?6:14);
    expect(!!t.appeals![0]!.outcome).toBe(day>=309);
    expect(t.overland!.reports.length).toBe(day>=308?1:0);
  }
  expect(t.trade!.active).toBeUndefined();
  expect(t.trade!.history[0]!.deliveries.map(d=>d.day)).toEqual([305,314]);
});

it("does not infer a second shipment from a manifest already reflected in opening stock",()=>{
  const file=JSON.parse(raw);
  const row=file.town.economy.at(-1);
  row.food-=10;
  file.town.economy=[row];
  const t=importSave(ix,JSON.stringify(file));
  expect(weeklyEconomy(t)).toMatchObject({reconciled:true,sent:8,shipped:0});
  t.economy!.at(-1)!.shipped=-1;
  expect(()=>reload(t)).toThrow(/weekly accounts/);
});

it.each([[4,298],[7,302]])("projects earlier guild returns in dispatch order on map %i", (regionSeed,firstBack)=>{
  let t=timeFixture("mended");
  delete t.regionLife;
  t.regionSeed=regionSeed;
  while(t.day<295)t=rest(ix,t,campaignNames);
  const reserve=t.party.slice(2);
  for(const id of reserve)t=toggleParty(ix,t,id);
  const p=commission(regionSeed,t.day);
  const bid:Order={job:p.job,destination:p.destination,avoidFords:false,commission:{week:p.week,mode:"bid",discount:20}};
  expect(previewOverland(ix,t,bid).decision!.result).toBe("won");
  t=reload(dispatchOverland(ix,t,bid));
  expect(t.overland!.active[0]!.back).toBe(firstBack);
  t=toggleParty(ix,t,reserve[0]!);
  const f=fieldPosting(regionSeed,t.day);
  const rescue:Order={job:f.job,destination:f.destination,avoidFords:false,field:{week:f.week,guild:f.guild.id}};
  const preview=previewOverland(ix,t,rescue);
  expect(preview.block).toBeUndefined();
  expect(preview.trip.back).toBe(302);
  expect(preview.guild).toEqual({pending:1,after:{score:1,aid:true}});
  t=reload(dispatchOverland(ix,t,rescue));
  expect(tie(t,"profit")).toMatchObject({score:0,aid:false});
  while(t.day<302)t=reload(rest(ix,t,campaignNames));
  expect(tie(t,"profit")).toMatchObject(preview.guild!.after);
  expect(tie(t,"profit").history.map(e=>e.kind)).toEqual(["rescue","outbid"]);
});
