import {it,expect} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {autoStart,newTown,rest,type TownState} from "./town";
import {inviteAdult} from "./town/generations";
import {hire} from "./town/roster";
import {defer,grant,leaveDay} from "./town/leave";
import {returnHero} from "./town/homecoming";
import {connect,pageant,type Visit} from "./town/people";
import {archive,visits} from "./town/visitHistory";
import {DAYS_PER_YEAR} from "./town/year";

const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));

function birthday(){
  const t=autoStart(ix,newTown(ix,heroNames,1));
  t.gold=5000;
  Object.assign(t.buildings,{"guild-hall":2,gate:4,palisade:5,watchtower:5});
  const id=t.roster[0]!.id;
  const show:Visit={kind:"pastime",scene:pageant,day:1,outcome:"granted",returned:3,deferred:1};
  connect(t,id,show);
  const kid=show.personId!,p=t.people![kid]!;
  t.day=p.life!.born+18*DAYS_PER_YEAR-1;
  p.care=[{kind:"scholarship",day:p.life!.born+16*DAYS_PER_YEAR,text:"The books are paid for."}];
  const requests=[show];
  for(let day=30;day<=720;day+=30)requests.push({kind:"friend",scene:0,day,outcome:"granted",returned:day+1});
  t.personal={away:[],next:9999,visits:{},serial:25,bereaved:{},events:[],care:0,lastFollow:t.day-2,requests:{[id]:requests}};
  archive(t,id);
  const adult=rest(ix,reload(t),heroNames);
  expect(adult.personal!.following).toBeUndefined();
  expect(adult.people![kid]!.application).toBe(adult.day);
  return {t:reload(hire(ix,inviteAdult(ix,adult,kid),kid)),id,kid};
}

it.each(["grant","defer","miss"] as const)("keeps a delayed graduation after signing · %s",choice=>{
  const start=birthday(),{id,kid}=start;
  let t=start.t;
  const joined=structuredClone(t.roster.find(h=>h.id===kid)!);
  expect(joined.roots!.memory).toContain("whether I should save a seat");
  const advance=(days:number)=>{
    for(let i=0;i<days;i++)t=rest(ix,t,heroNames);
  };
  advance(4);
  expect(t.personal!.following).toMatchObject({id,personId:kid,follow:{event:"graduation"}});
  expect(visits(t,id).at(-1)?.title).toContain("scholarship letter");
  if(choice==="defer"){
    t=reload(defer(t,id));
    advance(1);
  }
  if(choice==="miss")advance(5);
  else{
    t=grant(t,id,"pastime");
    advance(1);
  }
  const grad=visits(t,id).at(-1)!;
  expect(grad.outcome).toBe(choice==="miss"?"missed":"granted");
  expect(grad.report?.includes("waited for leave")).toBe(choice==="defer");
  // An old expedition snapshot must not undo the new account.
  returnHero(t,joined);
  t=reload(t);
  const memory=()=>t.roster.find(h=>h.id===kid)!.roots!.memory;
  expect(memory()).toContain(choice==="defer"?"kept a seat free":choice==="miss"?"Work got in the way":"was there when");
  expect(t.records[kid]!.diary?.some(e=>e.words===joined.roots!.memory)).toBe(true);
  advance(choice==="miss"?25:30);
  expect(t.personal!.following).toMatchObject({id,personId:kid,follow:{event:"frame",decision:grad.outcome}});
  t=grant(t,id,"pastime");
  advance(7);
  t=reload(t);
  expect(memory()).toContain("helped me hang");
  expect(visits(t,id).at(-1)?.letter).toContain("Perfectly level");
  expect(visits(t,id).filter(v=>v.follow?.event==="graduation")).toHaveLength(1);
});

it("waits for the graduate to be home and cancels an invitation if they leave the roster",()=>{
  const {t,id,kid}=birthday();
  t.day+=4;
  t.personal!.away.push({id:kid,kind:"pastime",back:t.day+4,asked:false});
  const tick=()=>leaveDay(ix,t,()=>{throw Error("unexpected departure")});
  tick();
  expect(t.personal!.following).toBeUndefined();
  t.personal!.away=[];
  t.day++;
  tick();
  expect(t.personal!.following?.personId).toBe(kid);
  const due=t.personal!.following!.due;
  t.personal!.away.push({id:kid,kind:"pastime",back:t.day+4,asked:false});
  expect(grant(t,id,"pastime")).toBe(t);
  t.day++;
  tick();
  expect(t.personal!.following!.due).toBe(due+1);
  t.personal!.away=[];
  t.roster=t.roster.filter(h=>h.id!==kid);
  t.day++;
  tick();
  expect(visits(t,id).at(-1)?.outcome).toBe("cancelled");
  expect(t.personal!.following).toBeUndefined();
});
