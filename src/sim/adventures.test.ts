import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {autoStart,newTown,rest,type TownState} from "./town";
import {adventureFor,adventures,collectionTitle,finalFind,missingFinds,siteAdventures} from "./town/adventures";
import {dispatchOverland,previewOverland,roadMorning,validOverland,type Order} from "./town/overland";
import {regionV1} from "./town/region";
import {spendingForecast} from "./town/spending";

function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.day=152;
  t.gold=2000;
  return t;
}
const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
function order(id:string,careful=false):Order{
  return {job:"survey",adventure:{id,careful},destination:adventureFor(id)!.destination,avoidFords:false};
}

it("offers two linked objectives at every wilderness site, and a legend for each terrain",()=>{
  expect(adventures).toHaveLength(21);
  expect(new Set(adventures.map(a=>a.find)).size).toBe(21);
  expect(new Set(adventures.map(a=>a.id)).size).toBe(21);
  for(const site of regionV1(4).sites){
    const available=siteAdventures(site.id);
    if(site.kind==="Guild"||site.kind==="Village"){
      expect(available).toEqual([]);
      continue;
    }
    const [entry,deeper,legend]=available;
    expect(entry!.depth).toBe(1);
    expect(missingFinds(deeper!)).toEqual([entry]);
    if(site.id.endsWith("-3"))expect(missingFinds(legend!)).toHaveLength(6);
    else expect(legend).toBeUndefined();
  }
});

it("forecasts, pays and records a find only when the exploring crew returns",()=>{
  const t=guild(),o=order("thread");
  const {trip,shares}=previewOverland(ix,t,o);
  const start=t.materials["spider-silk"]??0;
  let u=dispatchOverland(ix,t,o);
  const before=exportSave(u,new Date(0));
  const forecast=spendingForecast(ix,u);
  expect(forecast.find(d=>d.day+1===trip.back)?.road).toBe(trip.fee-shares);
  expect(exportSave(u,new Date(0))).toBe(before);
  while(u.day<trip.back){
    expect(u.overland!.discoveries).toBeUndefined();
    expect(u.materials["spider-silk"]??0).toBe(start);
    u=rest(ix,reload(u),heroNames);
  }
  const d=reload(u).overland!.discoveries!;
  expect(d).toMatchObject([{...o.adventure,place:trip.place,names:trip.names,crew:trip.crew,back:trip.back}]);
  expect(u.materials["spider-silk"]).toBe(start+2);
  expect(u.records[t.party[0]!]!.diary?.some(n=>n.milestone&&n.words.includes("Shepherd’s whistle"))).toBe(true);
  expect(()=>dispatchOverland(ix,{...u,party:t.party},o)).toThrow(/Already recovered/);
  roadMorning(ix,u);
  expect(u.materials["spider-silk"]).toBe(start+2);
  expect(u.overland!.discoveries).toEqual(d);
});

it("keeps all discoveries through the twelfth report, without awarding shards or moving the dungeon",()=>{
  const t=guild(),initial=structuredClone(t.dungeon);
  for(const h of t.roster)h.level=11;
  let u=t;
  for(const a of adventures){
    const o=order(a.id,true);
    const {trip,block}=previewOverland(ix,u,o);
    expect(block).toBeUndefined();
    u=dispatchOverland(ix,u,o);
    expect(validOverland(ix,u)).toBe(true);
    expect(finalFind(u.overland?.discoveries)).toBeUndefined();
    u.day=trip.back;
    roadMorning(ix,u);
    expect(validOverland(ix,u)).toBe(true);
    u.party=[...t.party];
    for(const h of u.roster)h.fatigue=0;
  }
  expect(finalFind(u.overland?.discoveries)?.id).toBe(adventures.at(-1)!.id);
  roadMorning(ix,u);
  expect(u.news.filter(n=>n.text.startsWith(collectionTitle))).toHaveLength(1);
  expect(u.dungeon).toEqual(initial);
  expect(u.overland!.reports).toHaveLength(12);
  expect(u.overland!.discoveries!.map(d=>d.id)).toEqual(adventures.map(a=>a.id));
  expect(()=>dispatchOverland(ix,u,order("thread"))).toThrow(/Already recovered/);
  const first=u.overland!.discoveries![0]!;
  first.crew[0]="missing";
  expect(validOverland(ix,u)).toBe(false);
  u.overland!.discoveries!.shift();
  expect(validOverland(ix,u)).toBe(false);
});

it("credits experience, helpers and longer preparation without double booking a site",()=>{
  const t=guild();
  const novice=previewOverland(ix,t,order("wolves"));
  const prepared=previewOverland(ix,t,order("wolves",true));
  expect(prepared.adventure!.score).toBe(novice.adventure!.score+15);
  expect(prepared.adventure!.help).toBe(15);
  expect(prepared.trip.returning).toBe(novice.trip.returning+2);
  const sent=dispatchOverland(ix,t,order("wolves"));
  expect(()=>dispatchOverland(ix,sent,order("wolves"))).toThrow(/already assigned/);
  for(const h of t.roster)h.level=11;
  const veteran=previewOverland(ix,t,order("wolves"));
  expect(veteran.adventure!.score).toBe(novice.adventure!.score+20);
  expect(veteran.adventure!.days).toBe(1);
});

it("checks crew readiness and all earlier expeditions before opening a legendary site",()=>{
  const t=guild();
  expect(()=>dispatchOverland(ix,t,order("teeth"))).toThrow(/Pass the stone wolves/);
  expect(()=>dispatchOverland(ix,t,order("chorus"))).toThrow(/First complete/);
  let u=t;
  for(const a of adventures.filter(a=>a.destination.startsWith("mountains")&&!a.legendary)){
    u=dispatchOverland(ix,u,order(a.id,true));
    u.day=u.overland!.active[0]!.back;
    roadMorning(ix,u);
    u.party=[...t.party];
    for(const h of u.roster)h.fatigue=0;
  }
  expect(()=>dispatchOverland(ix,u,order("chorus"))).toThrow(/stronger/);
  for(const h of u.roster)h.level=11;
  expect(previewOverland(ix,u,order("chorus",true)).block).toBeUndefined();
});

it("rejects mixed jobs, backdated finds, forged claims, duplicate trophies and unsupported plans",()=>{
  const t=guild(),o=order("thread");
  for(const change of [{destination:"ruins-1"},{adventure:null},{field:{}},{job:"escort"},
    {local:{choice:"both",index:0}},{commission:{}},{adventure:{id:"skip",careful:true}}]){
    expect(()=>dispatchOverland(ix,t,{...o,...change} as Order)).toThrow(/overland order/);
  }
  const sent=dispatchOverland(ix,t,o);
  const a=sent.overland!.active[0]!;
  for(const change of [{adventure:{id:"queen",careful:false}},{adventure:{id:"thread",careful:true}},{fee:2000},{rating:0}]){
    const raw=JSON.parse(exportSave(sent,new Date(0)));
    Object.assign(raw.town.overland.active[0],change);
    expect(()=>importSave(ix,JSON.stringify(raw))).toThrow(/overland/);
  }
  sent.day=a.back;
  roadMorning(ix,sent);
  const d=sent.overland!.discoveries![0]!;
  for(const discoveries of [[],[d,d],[{...d,names:["dog"]}],[{...d,place:"fake"}],[{...d,back:a.back+1}],[{...d,left:a.back}]]){
    expect(validOverland(ix,{...sent,overland:{...sent.overland!,discoveries}})).toBe(false);
  }
});
