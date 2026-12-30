import assert from "node:assert/strict";
import {timeFixture} from "./timeFixture";
import * as work from "../src/sim/town/localWork";
import type {TownState} from "../src/sim/town";

// Also runs against M14.50, before workerIndex existed.
type Eligible=(h:TownState["roster"][number],home:string,job:number)=>boolean;
const indexed=(work as {workerIndex?:(t:TownState)=>{eligible:Eligible}}).workerIndex;
const town=timeFixture("mended");
const member=town.families![0]!.members[0]!;
const sample=town.roster;
town.roster=Array.from({length:30},(_,i)=>({...sample[i%sample.length]!,id:"worker-"+i}));
town.people={};
town.homes={};
for(const count of [100,500,1000]){
  for(let i=0;i<count;i++){
    const id="test-"+i;
    town.homes[id]={local:true,address:id};
    town.people[id]={id,owner:member,name:id,role:"friend",life:{home:id,born:-9000,trade:"baker"}};
  }
  const times=[];
  let matches=0;
  for(let n=0;n<13;n++){
    const start=process.cpuUsage();
    const rows=work.businesses(town);
    const eligible=indexed?.(town).eligible??work.available.bind(null,town);
    matches=0;
    for(const {shop} of rows)for(const hero of town.roster)if(eligible(hero,shop.home,0))matches++;
    const elapsed=process.cpuUsage(start);
    const ms=(elapsed.user+elapsed.system)/1000;
    assert.equal(rows.length,count);
    if(n>=2)times.push(ms);
  }
  console.log({count,matches,medianMs:times.sort((a,b)=>a-b)[5]!.toFixed(2)});
}
