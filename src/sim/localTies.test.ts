import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {autoStart,newTown,rest,type TownState} from "./town";
import {commission} from "./town/commissionBoard";
import {fieldPosting} from "./town/fieldBoard";
import {influence,localTie,type LocalChoice} from "./town/localTies";
import {dispatchOverland,previewOverland,roadMorning,type Order} from "./town/overland";

const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
const village="village-1";
const escort:Order={job:"escort",destination:village,avoidFords:false};
const extra=(choice:LocalChoice,index=0):Order=>({...escort,local:{choice,index}});
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.gold=3000;
  Object.assign(t.buildings,{gate:4,palisade:5});
  return t;
}
function advance(t:TownState,day:number){
  while(t.day<day)t=reload(rest(ix,t,heroNames));
  return t;
}
function posting(t:TownState,mode:"bid"|"share"="bid"):Order{
  const {week,job,destination}=commission(t.regionSeed,t.day);
  return {job,destination,commission:{week,mode,discount:0},avoidFords:false};
}

it.each([["keeper",2,-1],["neighbour",-1,2],["both",1,1]] as const)(
  "books the full stay and remembers the actual crew for %s", (choice,trust,reputation)=>{
    const t=guild(),reserve=t.party.splice(2);
    const plain=previewOverland(ix,t,escort).trip;
    const order=extra(choice);
    const {trip,local}=previewOverland(ix,t,order);
    const days=choice==="both"?2:1;
    expect(local.after).toEqual({trust,reputation});
    expect(trip).toMatchObject({back:plain.back+days,expenses:plain.expenses+days*2,fee:plain.fee,
      fatigue:plain.fatigue+days*2,returning:plain.returning+days});
    const sent=reload(dispatchOverland(ix,t,order));
    expect(sent.gold).toBe(t.gold-trip.expenses);
    expect(t.localTies).toBeUndefined();
    sent.party=reserve;
    const away=advance(sent,trip.back-1);
    expect(away.localTies).toBeUndefined();
    const home=advance(away,trip.back);
    expect(home.guildTies).toBeUndefined();
    expect(Object.keys(home.localTies!)).toEqual([village]);
    const link=localTie(home,village);
    expect(link).toMatchObject({trust,reputation,count:1});
    expect(link.lastChoice).toMatchObject({day:trip.back,crew:trip.crew,names:["Garth","Bram"],choice,index:0});
    expect(link.lastChoice!.text).toMatch(/Hilda/);
    expect(link.lastChoice!.text).toMatch(/Enid/);
    expect(link.lastChoice!.text).not.toMatch(/Ulric|Quill/);
    expect(home.overland!.reports[0]!.outcome).toContain(link.lastChoice!.text);
    expect(advance(home,trip.back+1).localTies).toEqual(home.localTies);
    expect(()=>previewOverland(ix,home,order)).toThrow(/local requests/);
  });

it("projects the actual order of returns to the same village without borrowing influence early",()=>{
  const t=guild(),reserve=t.party.splice(2);
  const sent=dispatchOverland(ix,t,extra("both"));
  sent.party=reserve;
  const survey:Order={job:"survey",destination:"forest-2",avoidFords:false};
  const {local,trip}=previewOverland(ix,sent,survey);
  expect(local.village.site.id).toBe(village);
  expect(influence(local.before)).toBe(0);
  expect(local.prior).toMatchObject({trust:1,reputation:1});
  expect(local.after).toEqual({trust:1,reputation:2});
  const home=advance(dispatchOverland(ix,sent,survey),trip.back);
  expect(localTie(home,village)).toMatchObject(local.after);
  expect(localTie(home,village).history.map(h=>h.kind)).toEqual(["survey","both"]);
  expect(localTie(home,village).count).toBe(1);
});

it("keeps the bid calculation even when a different crew later changes the local scores",()=>{
  const t=guild(),reserve=t.party.splice(2);
  const sent=dispatchOverland(ix,t,extra("both"));
  sent.party=reserve;
  const u=advance(sent,8);
  const offer=posting(u);
  const d=previewOverland(ix,u,offer).decision!;
  expect(d).toMatchObject({influence:3,result:"won"});
  expect(d.message).toContain("3 local influence from Briarmere");
  expect(previewOverland(ix,u,posting(u,"share")).decision?.influence).toBeUndefined();
  const won=dispatchOverland(ix,u,offer);
  const home=advance(won,won.overland!.active[0]!.back);
  expect(localTie(home,village)).toMatchObject({trust:2,reputation:1});
  home.party=t.party;
  const again=dispatchOverland(ix,home,escort);
  const later=advance(again,again.overland!.active[0]!.back);
  expect(influence(localTie(later,village))).toBe(6);
  expect(later.overland!.decisions![0]).toEqual(d);
  for(const tampered of [0,-3,4,6,undefined]){
    const copy=structuredClone(later);
    copy.overland!.decisions![0]!.influence=tampered;
    expect(()=>reload(copy)).toThrow(/overland/);
  }
});

it("caps both scores and keeps the last extra assignment through routine history turnover",()=>{
  let t=guild();
  const party=[...t.party];
  function home(o:Order){
    t.party=party;
    t=dispatchOverland(ix,t,o);
    t.day=t.overland!.active[0]!.back;
    roadMorning(ix,t);
    for(const h of t.roster)h.fatigue=0;
    t=reload(t);
  }
  for(let index=0;index<6;index++)home(extra("both",index));
  const link=localTie(t,village);
  expect(new Set(link.history.map(h=>h.text)).size).toBe(6);
  expect(link).toMatchObject({trust:3,reputation:3,count:6});
  expect(influence(link)).toBe(6);
  for(let i=0;i<13;i++)home(escort);
  const later=localTie(t,village);
  expect(later.history).toHaveLength(8);
  expect(later.lastChoice).toEqual(link.lastChoice);
  expect(t.overland!.reports.every(r=>!r.local)).toBe(true);
  for(let index=6;index<13;index++)home(extra("keeper",index));
  const cold=localTie(t,village);
  expect(cold).toMatchObject({trust:3,reputation:-3,count:13});
  expect(influence(cold)).toBe(-6);
  expect(cold.lastChoice!.index).toBe(12);
});

it("rejects mixed assignments, invalid terms and broken memory histories",()=>{
  const t=guild(),plan=extra("keeper");
  const f=fieldPosting(t.regionSeed,t.day);
  const bad:Order[]=[extra("neighbour",1),{...plan,job:"survey",destination:"forest-1"},
    {...posting(t),local:plan.local},{...plan,job:f.job,destination:f.destination,field:{week:f.week,guild:f.guild.id}}];
  for(const order of bad)expect(()=>dispatchOverland(ix,t,order)).toThrow(/local requests/);
  const u=dispatchOverland(ix,t,plan);
  for(const patch of [{choice:"both"},{choice:"neighbour"},{choice:"other"},{index:1},{index:0.5}]){
    const copy=structuredClone(u);
    Object.assign(copy.overland!.active[0]!.local!,patch);
    expect(()=>reload(copy)).toThrow(/overland/);
  }
  const home=advance(u,u.overland!.active[0]!.back);
  for(const change of [
    (t:TownState)=>t.overland!.reports[0]!.local!.choice="both",
    (t:TownState)=>t.localTies![village]!.history[0]!.day--,
    (t:TownState)=>t.localTies![village]!.history[0]!.crew[0]="invented"
  ]){
    const bad=structuredClone(home);
    change(bad);
    expect(()=>reload(bad)).toThrow(/overland|relationships/);
  }
  for(const patch of [{text:"Someone else did the work."},{day:99},{destination:"village-2"},{names:[]},{trust:-2},{reputation:7},
    {choice:"both"},{index:42},{text:""},{beforeTrust:1},{kind:"missing"}]){
    const copy=structuredClone(home);
    Object.assign(copy.localTies![village]!.history[0]!,patch);
    expect(()=>reload(copy)).toThrow(/village relationships/);
  }
});

it("preserves a v74 award and earlier visits, counting only the return still due",()=>{
  const raw=readFileSync(new URL("./fixtures/saves/v74.json",import.meta.url),"utf8");
  const u=reload(importSave(ix,raw));
  const old=JSON.parse(raw).town;
  expect(u.localTies).toBeUndefined();
  expect(u.overland).toEqual(old.overland);
  expect(u.regionLife).toEqual(old.regionLife);
  const trip=u.overland!.active[0]!;
  const back=advance(u,trip.back);
  expect(Object.keys(back.localTies!)).toEqual([trip.destination]);
  expect(back.overland!.decisions).toEqual(old.overland.decisions);
  expect(back.overland!.reports[0]).toMatchObject(trip);
});
