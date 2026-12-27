import {expect,it} from "vitest";
import {library} from "../content";
import {indexLibrary} from "./library";
import {createRng} from "./rng";
import {DEFAULT_ORDERS,runExpedition,type ExpeditionEvent} from "./expedition";
import {frontier} from "./frontier";
import {frontierCrew} from "../../scripts/frontierCrew";
import {floorCounts,recordFloor} from "../../scripts/floorTrials";

const ix=indexLibrary(library);
function trial() {
  const crew=frontierCrew(ix,createRng(1),4,1,"new");
  return runExpedition(ix,crew,DEFAULT_ORDERS,1);
}

it("holds equipment and starting recruits fixed when comparing two more levels",()=>{
  for(let floor=1; floor<=10; floor++) {
    const {size}=frontier(floor);
    const team=(level:number)=>frontierCrew(ix,createRng(floor),size,level,"new",floor);
    const entry=team(floor), known=team(floor+2);
    expect(known).toHaveLength(size);
    expect(known.map(h=>[h.name,h.equipment,h.pack])).toEqual(entry.map(h=>[h.name,h.equipment,h.pack]));
    expect(known.every(h=>h.level===floor+2)).toBe(true);
  }
});

it("keeps losses on solo escapes separate from deaths and full returns",()=>{
  const result=trial();
  const h=result.party.pop()!;
  result.deserters=[{id:h.id,name:h.name,hero:h,home:false,left:1,back:2,saw:1,from:"goblin",room:1,floor:1}];
  const row=floorCounts();
  recordFloor(ix,row,result,4,1);
  expect(row).toMatchObject({sent:1,returned:1,visited:1,success:0,deathTrips:0,desertionTrips:1,lostAlone:1});
  result.party[0]!.condition="dead";
  recordFloor(ix,row,result,4,2);
  expect(row).toMatchObject({sent:2,dead:1,deathTrips:1,lostAlone:2});
});

it("uses homecoming injury rolls for survivors only and leaves the report unchanged",()=>{
  const sure=indexLibrary({...library,wear:{...library.wear,injuryChance:1,injuryPerEnd:0}});
  const result=trial();
  result.party[0]!.condition="dead";
  result.log=result.party.map((h):ExpeditionEvent=>({
    floor:1,room:1,kind:"combat",text:"Down",combat:{kind:"downed",target:h.id,round:1,text:"Down"},
  }));
  const before=structuredClone(result);
  const row=floorCounts();
  recordFloor(sure,row,result,4,1);
  expect(row).toMatchObject({injured:3,hurtTrips:1,dead:1});
  expect(result).toEqual(before);
  for(const outcome of ["holed","wiped"] as const) recordFloor(sure,row,{...result,outcome},4,1);
  expect(row).toMatchObject({sent:3,injured:3,hurtTrips:1,holed:1,wiped:1});
});

it("identifies a retreat before the destination without counting a visit",()=>{
  const result=trial();
  result.orders={...DEFAULT_ORDERS,targetFloor:6};
  result.outcome="retreated";
  result.log=[{floor:1,room:1,kind:"retreat",text:"Retreat",turn:{cause:"immune"}}];
  const row=floorCounts();
  recordFloor(ix,row,result,4,1);
  expect(row).toMatchObject({earlyRetreat:1,retreated:1,immune:1,visited:0,success:0});
});
