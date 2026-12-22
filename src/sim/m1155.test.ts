import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { heroNames, library } from "../content";
import { GuildDesk } from "../ui/town/GuildDesk";
import { runeHits } from "./equipment";
import { indexLibrary } from "./library";
import { treasureValue } from "./loot";
import { breach } from "./raid";
import { exportSave, importSave } from "./save";
import { autoStart, forecast, launch, newTown, riseDays } from "./town";
import { draw, episodes } from "./town/episodes";
import { forge, offers } from "./town/forge";
import { kitOut, kitReserve } from "./town/gear";
import { blocked } from "./town/leave";
import { recordLoss } from "./town/lossReport";
import { risingNight } from "./town/read";
import { recallGuest } from "./town/settlement";
import { chapterChoice } from "./town/stories";

const ix=indexLibrary(library);
const guild=()=>autoStart(ix,newTown(ix,heroNames,4));
function sent(){
  const t=guild();
  t.party=t.roster.slice(0,4).map(h=>h.id);
  return launch(ix,t,heroNames);
}

it("keeps silent losses private and renders confirmed return casualties after saving",()=>{
  const t=sent(),o=t.outings[0]!,h=o.party[0]!;
  const portrait={id:h.id,name:h.name,classId:h.classId,alignment:h.alignment};
  o.result.log=[
    {kind:"room",text:"Below",room:1,floor:5},
    {kind:"combat",room:1,floor:4,text:"Cold damage",combat:{kind:"damage",round:1,
      hp:{uid:h.id,hp:0,max:10},text:"Cold damage"}}
  ];
  recordLoss(t,o,[{...portrait,state:"missing"}]);
  expect(t.lossReports![0]!.account).not.toContain("Cold");
  recordLoss(t,o,[{...portrait,state:"dead"}],4);
  const town=importSave(ix,exportSave(t,new Date()));
  expect(town.lossReports).toHaveLength(1);
  expect(town.records[h.id]?.diary?.[0]?.words).toContain("Cold damage");
  const html=renderToStaticMarkup(createElement(GuildDesk,{town,act:()=>{}}));
  expect(html).toContain("On the way back · Floor 4");
  expect(html).toContain("Acknowledge");
  expect(html).toContain("Payroll");
});

it("counts recovery time from the later of news and death",()=>{
  const t=guild();
  expect(risingNight(ix,t,74,79)).toBe(79+riseDays(ix,t));
  expect(risingNight(ix,t,81,79)).toBe(81+riseDays(ix,t));
});

it("estimates pressure from returned trips without consulting hidden kills",()=>{
  const t=sent(),o=t.outings[0]!;
  t.buildings.watchtower=1;
  t.trips=[{day:1,back:2,party:o.party,seed:1,goldEarned:0,kills:{},raids:[],result:{...o.result,dayKills:{0:{1:8}}}}];
  const before=forecast(ix,t);
  expect(before[0]?.samples).toBe(1);
  o.result.dayKills={0:{1:999}};
  expect(forecast(ix,t)).toEqual(before);
  expect(breach(12,11,14,2).rank).toBe(0);
  expect(breach(12,11,16,1).rank).toBe(1);
  expect(breach(12,11,17,2).rank).toBe(2);
  expect(breach(12,12,18,2).rank).toBe(0);
});

it("only trims treasure found on the two measured floors",()=>{
  for(const id of ["coins","longsword","iron-ore","gem"]){
    expect([1,2,3,4,5].map(f=>treasureValue(ix.item(id),100,f)))
      .toEqual(id==="gem"?[100,100,81,70,100]:[100,100,100,100,100]);
  }
});

it("honours payroll reserves and outstanding shares during automatic purchases",()=>{
  const t=guild(),h=t.roster[0]!;
  h.owed=25;
  t.reserveDays=2;
  t.stash=[];
  h.pack=[];
  h.equipment={};
  t.gold=kitReserve(ix,t);
  expect(t.gold).toBeGreaterThanOrEqual(25);
  expect(kitOut(ix,t,h.id).gold).toBe(t.gold);
  expect(kitOut(ix,{...t,reserveDays:0,gold:500},h.id).gold).toBeLessThan(500);
});

it("rechecks workshop costs and preserves a rune through a custom finish",()=>{
  const t=guild();
  t.gold=500;
  t.buildings.blacksmith=2;
  const ref={item:"dagger-rune-dawn"};
  t.stash=[ref.item];
  t.materials={"iron-ore":5,timber:3};
  const job=offers(ix,t,ref).find(x=>x.action.startsWith("Counterbalance"))!;
  const u=forge(ix,t,ref,job.action);
  expect(u.gold).toBe(225);
  expect(ix.item(u.stash[0]!).enchantment?.id).toBe("dawn");
  expect(()=>forge(ix,{...t,materials:{}},ref,job.action)).toThrow();
});

it("separates unmatched hits from bonus damage that ended a fight",()=>{
  const log=[false,true].map(matched=>({combat:{kind:"damage" as const,round:1,text:"",
    runeStrike:{wielder:"Ed",matched,name:"Dawnfire"},hp:{uid:"1",hp:0,max:5},
    enchantment:matched?{name:"Dawnfire",amount:1}:undefined}}));
  expect(runeHits(log)[0]?.[1]).toEqual({hits:2,matches:1,extra:1,finishes:1});
});

it("preserves the same acquaintance for one more invitation",()=>{
  const t=guild(),h=t.roster[0]!,guest=newTown(ix,heroNames,55).recruits[0]!;
  t.buildings["guild-hall"]=3;
  t.evenings={recent:[],last:0,speakers:[],log:[],contacts:[{hero:guest,from:h.id,name:h.name,relation:"old friend",until:1}]};
  const u=recallGuest(ix,t,guest.id);
  expect(u.evenings?.visitor?.hero).toEqual(guest);
  expect(u.evenings?.contacts).toHaveLength(0);
  expect(recallGuest(ix,u,guest.id)).toBe(u);
});

it("cycles leave scenes across save boundaries and spaces family emergencies",()=>{
  const t=guild(),h=t.roster[0]!;
  const n=episodes.friend.length;
  const first=draw(t,"leave-friend",n);
  const u=importSave(ix,exportSave(t,new Date()));
  expect(new Set([first,...Array.from({length:n-1},()=>draw(u,"leave-friend",n))]).size).toBe(n);
  t.day=40;
  t.personal={away:[],care:0,events:[],next:1,serial:0,visits:{[h.id]:{family:10}},bereaved:{}};
  expect(blocked(t,h,"family")).toBe("Available day 70");
});

it("requires funds before paying survivors and charges once",()=>{
  const t=guild(),h=t.roster[0]!;
  t.stories={threads:[{who:h.id,name:h.name,key:"pay",stage:"done",chapter:"found"}]};
  t.gold=39;
  expect(chapterChoice(ix,t,h.id,"give")).toBe(t);
  t.gold=40;
  const u=chapterChoice(ix,t,h.id,"give");
  expect(u.gold).toBe(0);
  expect(chapterChoice(ix,u,h.id,"give")).toBe(u);
});
